import type { Device, Link } from '../types/network';

export interface SnmpGetResult {
  ok: boolean;
  oid: string;
  name?: string;
  value?: string | number;
  error?: string;
}

export interface SnmpTrapEvent {
  id: string;
  oid: string;
  trapType: 'linkDown' | 'linkUp' | 'coldStart';
  sourceDeviceId: string;
  sourceDeviceName: string;
  targetIp: string;
  interfaceName: string;
  ifIndex: number;
  timestamp: number;
}

export interface SnmpPollSample {
  deviceId: string;
  deviceName: string;
  cycle: number;
  elapsedSeconds: number;
  sysName: string;
  downInterfaces: { ifIndex: number; name: string }[];
}

export function isInterfaceOperUp(device: Device, ifaceIndex: number, links: Link[]): boolean {
  const iface = device.interfaces[ifaceIndex];
  if (!iface || iface.enabled === false) return false;
  const attached = links.filter(
    (l) =>
      (l.source === device.id && l.sourceInterface === iface.id) ||
      (l.target === device.id && l.targetInterface === iface.id),
  );
  if (attached.length === 0) return true;
  return attached.some((l) => l.status === 'up');
}

/**
 * Ejecuta una consulta SNMP GET simulada (MIB-II) contra un dispositivo.
 */
export function snmpGet(
  device: Device,
  community: string,
  oid: string,
  links: Link[],
): SnmpGetResult {
  const snmp = device.config.snmp;
  if (!snmp?.enabled) {
    return { ok: false, oid, error: `Agente SNMP deshabilitado en ${device.name}` };
  }
  if (snmp.community !== community) {
    return { ok: false, oid, error: `Comunidad SNMP inválida en ${device.name}` };
  }

  if (oid === '1.3.6.1.2.1.1.1.0') {
    return { ok: true, oid, name: 'sysDescr.0', value: `${device.type} (${device.name})` };
  }
  if (oid === '1.3.6.1.2.1.1.5.0') {
    return { ok: true, oid, name: 'sysName.0', value: device.config.hostname || device.name };
  }
  if (oid === '1.3.6.1.2.1.2.1.0') {
    return { ok: true, oid, name: 'ifNumber.0', value: device.interfaces.length };
  }

  const ifDescrMatch = oid.match(/^1\.3\.6\.1\.2\.1\.2\.2\.1\.2\.(\d+)$/);
  if (ifDescrMatch) {
    const idx = Number(ifDescrMatch[1]) - 1;
    const iface = device.interfaces[idx];
    if (!iface) return { ok: false, oid, error: `noSuchInstance (${oid})` };
    return { ok: true, oid, name: `ifDescr.${idx + 1}`, value: iface.name };
  }

  const ifOperMatch = oid.match(/^1\.3\.6\.1\.2\.1\.2\.2\.1\.8\.(\d+)$/);
  if (ifOperMatch) {
    const idx = Number(ifOperMatch[1]) - 1;
    const iface = device.interfaces[idx];
    if (!iface) return { ok: false, oid, error: `noSuchInstance (${oid})` };
    const oper = isInterfaceOperUp(device, idx, links) ? 1 : 2; // 1=up, 2=down
    return { ok: true, oid, name: `ifOperStatus.${idx + 1}`, value: oper };
  }

  return { ok: false, oid, error: `noSuchObject (${oid})` };
}

/**
 * Simula el sondeo (polling) periódico de dispositivos SNMP cada intervalSeconds.
 */
export function pollSnmpDevices(
  devices: Device[],
  links: Link[],
  community: string,
  intervalSeconds = 60,
  elapsedSeconds = 60,
): SnmpPollSample[] {
  const cycle = Math.max(1, Math.floor(elapsedSeconds / Math.max(1, intervalSeconds)));
  const samples: SnmpPollSample[] = [];

  for (const device of devices) {
    const snmp = device.config.snmp;
    if (!snmp?.enabled || snmp.community !== community) continue;
    const sysNameRes = snmpGet(device, community, '1.3.6.1.2.1.1.5.0', links);
    const downInterfaces: { ifIndex: number; name: string }[] = [];
    for (let i = 0; i < device.interfaces.length; i += 1) {
      const operRes = snmpGet(device, community, `1.3.6.1.2.1.2.2.1.8.${i + 1}`, links);
      if (operRes.ok && operRes.value === 2) {
        downInterfaces.push({ ifIndex: i + 1, name: device.interfaces[i].name });
      }
    }
    samples.push({
      deviceId: device.id,
      deviceName: device.name,
      cycle,
      elapsedSeconds: cycle * intervalSeconds,
      sysName: String(sysNameRes.value ?? device.name),
      downInterfaces,
    });
  }

  return samples;
}

/**
 * Genera un trap SNMP linkDown (RFC 2863 / 3416) cuando una interfaz cae.
 */
export function emitLinkDownTrap(
  device: Device,
  ifIndex: number,
  timestamp = Date.now(),
): SnmpTrapEvent | null {
  const snmp = device.config.snmp;
  if (!snmp?.enabled || !snmp.trapsEnabled || !snmp.trapTarget) return null;
  const iface = device.interfaces[ifIndex - 1];
  if (!iface) return null;

  return {
    id: `trap-${device.id}-${ifIndex}-${timestamp}`,
    oid: '1.3.6.1.6.3.1.1.5.3',
    trapType: 'linkDown',
    sourceDeviceId: device.id,
    sourceDeviceName: device.config.hostname || device.name,
    targetIp: snmp.trapTarget,
    interfaceName: iface.name,
    ifIndex,
    timestamp,
  };
}
