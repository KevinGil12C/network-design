import type {
  Device,
  DeviceInterface,
  Link,
  PacketLogEntry,
  SyslogEntry,
  SyslogSeverity,
} from '../types/network';
import { detectIpConflicts, isApipa } from './subnetting';

const SEVERITY_ORDER: Record<SyslogSeverity, number> = { error: 0, warning: 1, info: 2 };
const RECENT_LOG_WINDOW_MS = 5 * 60 * 1000;

export function createAlertId(
  prefix: string,
  timestamp = Date.now(),
  random = Math.random(),
): string {
  const seed = Math.max(0, Math.min(0xffffff, Math.floor(random * 0xffffff)))
    .toString(36)
    .padStart(4, '0');
  return `${prefix}-${timestamp.toString(36)}-${seed}`;
}

function lossPercentFrom(log: PacketLogEntry): number | null {
  const text = `${log.detail ?? ''} ${log.statusLabel ?? ''}`;
  if (!/(pérdida|perdida|loss|20\s*%)/i.test(text)) return null;
  const values = Array.from(
    text.matchAll(/(\d+(?:[.,]\d+)?)\s*%/g),
    (match) => Number(match[1].replace(',', '.')),
  ).filter((value) => Number.isFinite(value));
  return values.length > 0 ? Math.max(...values) : null;
}

function isRecentLog(log: PacketLogEntry, now: number): boolean {
  return log.timestamp >= now - RECENT_LOG_WINDOW_MS && log.timestamp <= now;
}

function neighborGatewayIps(devices: Device[], links: Link[]): Map<string, Set<string>> {
  const byId = new Map(devices.map((device) => [device.id, device]));
  const result = new Map<string, Set<string>>();

  const register = (deviceId: string, interfaceId: string, neighborId: string): void => {
    const key = `${deviceId}|${interfaceId}`;
    const ips = result.get(key) ?? new Set<string>();
    const neighbor = byId.get(neighborId);
    if (neighbor) {
      for (const iface of neighbor.interfaces) {
        if (iface.ip) ips.add(iface.ip);
      }
    }
    result.set(key, ips);
  };

  for (const link of links) {
    register(link.source, link.sourceInterface, link.target);
    register(link.target, link.targetInterface, link.source);
  }
  return result;
}

function interfaceSource(device: Device, iface?: DeviceInterface): string {
  return iface ? `${device.name}/${iface.name}` : device.name;
}

export function detectNetworkAlerts(
  devices: Device[],
  links: Link[],
  packetLogs: PacketLogEntry[],
  now?: number,
): SyslogEntry[] {
  const createdAt = typeof now === 'number' && Number.isFinite(now) ? now : Date.now();
  const entries: SyslogEntry[] = [];
  const seen = new Set<string>();
  let sequence = 0;

  const add = (
    severity: SyslogSeverity,
    prefix: string,
    source: string,
    message: string,
  ): void => {
    const key = `${source}\u0000${message}`;
    if (seen.has(key)) return;
    seen.add(key);
    sequence += 1;
    entries.push({
      id: createAlertId(prefix, createdAt, sequence / 100000),
      timestamp: createdAt,
      severity,
      source,
      message,
    });
  };

  for (const link of links) {
    if (link.status !== 'down') continue;
    const label = link.label ? ` (${link.label})` : '';
    add('error', 'link', `link:${link.id}`, `Enlace caído${label}: ${link.source} -> ${link.target}.`);
  }

  for (const device of devices) {
    if (device.status === 'error') {
      add('error', 'device', device.name, `Dispositivo ${device.name} en estado error.`);
    }
  }

  for (const conflict of detectIpConflicts(devices)) {
    const names = conflict.deviceIds.map(
      (id) => devices.find((device) => device.id === id)?.name ?? id,
    );
    add('error', 'ip-conflict', `ip:${conflict.ip}`, `IP duplicada ${conflict.ip} en ${names.join(', ')}.`);
  }

  for (const device of devices) {
    for (const iface of device.interfaces) {
      if (iface.ip && isApipa(iface.ip)) {
        add(
          'warning',
          'apipa',
          interfaceSource(device, iface),
          `Dirección APIPA ${iface.ip} detectada en ${device.name} (${iface.name}).`,
        );
      }
      if (iface.dhcp && !iface.gateway) {
        add(
          'warning',
          'dhcp',
          interfaceSource(device, iface),
          `DHCP activo sin gateway en ${device.name} (${iface.name}).`,
        );
      }
    }
  }

  const gatewayIps = neighborGatewayIps(devices, links);
  for (const device of devices) {
    for (const iface of device.interfaces) {
      if (!iface.gateway) continue;
      const ips = gatewayIps.get(`${device.id}|${iface.id}`);
      if (ips?.has(iface.gateway)) continue;
      add(
        'warning',
        'gateway',
        interfaceSource(device, iface),
        `Gateway ${iface.gateway} no corresponde a ningún vecino de ${device.name} (${iface.name}).`,
      );
    }
  }

  for (const log of packetLogs) {
    if (log.success || !isRecentLog(log, createdAt)) continue;
    const loss = lossPercentFrom(log);
    if (loss === null || loss < 20) continue;
    add(
      'warning',
      'packet-loss',
      `packet:${log.sourceName}`,
      `Pérdida de paquetes ${loss}% en ${log.sourceName} -> ${log.targetName}.`,
    );
  }

  return entries.sort(
    (a, b) => SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity] || a.timestamp - b.timestamp,
  );
}
