/* ==========================================================================
 * Intérprete CLI: Cisco IOS · Linux Bash · Windows CMD
 * Autor: Kevin Jesus Coyote Gil (KevinGil12C) — MIT License 2026
 * ========================================================================== */

import type { Device, DeviceInterface, Link, PacketResult, Vlan } from '../types/network';
import {
  ipInSubnet,
  isValidIp,
  isValidPrefix,
  maskToPrefix,
  networkInt,
  prefixToMask,
} from './subnetting';
import { DEVICE_META, isSwitch } from './deviceFactory';
import { simulatePing, simulatePingBurst, simulateTraceroute } from './packetEngine';
import {
  applyDhcpRelease,
  applyDhcpResult,
  findDeviceByIp,
  requestDhcpForDevice,
  resolveDns,
} from './servicesEngine';

export type CiscoMode = 'user' | 'privileged' | 'config' | 'config-if' | 'config-vlan';

export interface CiscoSession {
  mode: CiscoMode;
  iface?: string;
  vlan?: number;
}

export interface CliRuntime {
  getDevices: () => Device[];
  getLinks: () => Link[];
  setDevices: (updater: (devices: Device[]) => Device[]) => void;
  notify?: (message: string, type?: 'info' | 'success' | 'warning' | 'error') => void;
  onPacketResult?: (result: PacketResult) => void;
}

export interface CliRunResult {
  output: string[];
  session: CiscoSession;
  clear?: boolean;
}

export function createCiscoSession(): CiscoSession {
  return { mode: 'user' };
}

function getDevice(runtime: CliRuntime, id: string): Device | undefined {
  return runtime.getDevices().find((d) => d.id === id);
}

function updateDevice(runtime: CliRuntime, id: string, updater: (device: Device) => Device): void {
  runtime.setDevices((devices) => devices.map((d) => (d.id === id ? updater(d) : d)));
}

function ifacePrefix(iface: DeviceInterface): number {
  return iface.mask ? maskToPrefix(iface.mask) ?? 24 : 24;
}

export function matchInterface(device: Device, token: string): DeviceInterface | undefined {
  const clean = token.trim();
  const lower = clean.toLowerCase();
  const exact = device.interfaces.find((i) => i.name.toLowerCase() === lower);
  if (exact) return exact;
  const aliasMap: Array<[RegExp, string]> = [
    [/^gi/i, 'GigabitEthernet'],
    [/^gigabitethernet/i, 'GigabitEthernet'],
    [/^fa/i, 'FastEthernet'],
    [/^fastethernet/i, 'FastEthernet'],
    [/^eth/i, 'eth'],
    [/^se/i, 'Serial'],
    [/^serial/i, 'Serial'],
  ];
  for (const [regex, prefix] of aliasMap) {
    if (regex.test(clean)) {
      const suffix = clean.replace(regex, '');
      const candidate = device.interfaces.find(
        (i) => i.name.toLowerCase() === `${prefix}${suffix}`.toLowerCase(),
      );
      if (candidate) return candidate;
    }
  }
  return device.interfaces.find((i) => i.name.toLowerCase().includes(lower));
}

export function ciscoPrompt(device: Device, session: CiscoSession): string {
  const host = device.config.hostname || device.name.toLowerCase();
  switch (session.mode) {
    case 'privileged':
      return `${host}#`;
    case 'config':
      return `${host}(config)#`;
    case 'config-if':
      return `${host}(config-if)#`;
    case 'config-vlan':
      return `${host}(config-vlan)#`;
    default:
      return `${host}>`;
  }
}

function interfaceBrief(device: Device): string[] {
  const lines = ['Interface              IP-Address      OK? Method Status                Protocol'];
  for (const iface of device.interfaces) {
    const ip = iface.ip ?? 'unassigned';
    const method = iface.dhcp ? 'DHCP' : iface.ip ? 'manual' : 'unset';
    const status = iface.enabled ? 'up' : 'administratively down';
    lines.push(
      `${iface.name.padEnd(22)} ${ip.padEnd(15)} YES ${method.padEnd(6)} ${status.padEnd(21)} ${iface.enabled ? 'up' : 'down'}`,
    );
  }
  return lines;
}

function routeTable(device: Device): string[] {
  const lines = ['Codes: C - connected, S - static, S* - default'];
  for (const iface of device.interfaces) {
    if (!iface.enabled || !iface.ip || !iface.mask) continue;
    const prefix = ifacePrefix(iface);
    const net = networkInt(iface.ip, prefix);
    if (net === null) continue;
    lines.push(
      `C    ${(intToIp(net) + '/' + prefix).padEnd(18)} is directly connected, ${iface.name}`,
    );
  }
  for (const route of device.config.staticRoutes) {
    const isDefault = route.destination === '0.0.0.0' && route.prefix === 0;
    lines.push(
      `${isDefault ? 'S*  ' : 'S   '} ${(route.destination + '/' + route.prefix).padEnd(18)} [1/0] via ${route.nextHop}`,
    );
  }
  if (lines.length === 1) lines.push('Gateway of last resort is not set');
  return lines;
}

function intToIp(value: number): string {
  const n = value >>> 0;
  return [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255].join('.');
}

function vlanTable(device: Device): string[] {
  const lines = ['VLAN Name                             Status    Ports', '---- -------------------------------- --------- -------------------------------'];
  for (const vlan of device.config.vlans) {
    const ports = device.interfaces
      .filter((i) => i.mode !== 'trunk' && (i.vlan ?? 1) === vlan.id)
      .map((i) => i.name.replace('FastEthernet', 'Fa').replace('GigabitEthernet', 'Gi'))
      .join(', ');
    lines.push(
      `${String(vlan.id).padEnd(4)} ${vlan.name.slice(0, 32).padEnd(32)} active    ${ports || '—'}`,
    );
  }
  return lines;
}

function resolveTarget(
  token: string,
  devices: Device[],
): { device: Device; ip: string } | null {
  const clean = token.trim();
  const byIp = findDeviceByIp(devices, clean);
  if (byIp) {
    const iface = byIp.interfaces.find((i) => i.ip === clean);
    return iface ? { device: byIp, ip: clean } : null;
  }
  const byName = devices.find(
    (d) =>
      d.name.toLowerCase() === clean.toLowerCase() ||
      d.config.hostname.toLowerCase() === clean.toLowerCase(),
  );
  if (byName) {
    const iface = byName.interfaces.find((i) => i.enabled && i.ip);
    if (iface?.ip) return { device: byName, ip: iface.ip };
  }
  const dns = resolveDns(clean, devices);
  if (dns.success && dns.ip) {
    const device = findDeviceByIp(devices, dns.ip);
    if (device) return { device, ip: dns.ip };
  }
  return null;
}

function parsePingArgs(args: string[], defaultCount: number): { target: string; count: number } {
  let count = defaultCount;
  let target = '';
  for (let i = 0; i < args.length; i += 1) {
    const token = args[i];
    if ((token === '-n' || token === '-c' || token.toLowerCase() === 'repeat') && args[i + 1]) {
      const parsed = Number(args[i + 1]);
      if (Number.isInteger(parsed) && parsed >= 1) {
        count = Math.min(50, parsed);
      }
      i += 1;
      continue;
    }
    if (!token.startsWith('-') && !target) {
      target = token;
    }
  }
  return { target, count };
}

function ciscoPing(device: Device, args: string[], runtime: CliRuntime): string[] {
  const { target: token, count } = parsePingArgs(args, 5);
  const devices = runtime.getDevices();
  const links = runtime.getLinks();
  const target = resolveTarget(token, devices);
  if (!target) {
    return [`% Unrecognized host or address, or protocol not running: ${token}`];
  }
  const burst = simulatePingBurst(device.id, target.device.id, devices, links, count);
  burst.results.forEach((r) => runtime.onPacketResult?.(r));
  const symbols = burst.results.map((r) => (r.success ? '!' : '.')).join('');
  const lines = [
    'Type escape sequence to abort.',
    `Sending ${burst.sent}, 100-byte ICMP Echos to ${target.ip}, timeout is 2 seconds:`,
    symbols,
  ];
  const successPct = Math.round((burst.received / burst.sent) * 100);
  if (burst.received > 0) {
    lines.push(
      `Success rate is ${successPct} percent (${burst.received}/${burst.sent}), round-trip min/avg/max = ${burst.minMs}/${burst.avgMs}/${burst.maxMs} ms`,
    );
  } else {
    lines.push(`Success rate is 0 percent (0/${burst.sent})`);
  }
  const firstFail = burst.results.find((r) => !r.success);
  if (firstFail?.diagnosis) lines.push(`% ${firstFail.diagnosis}`);
  return lines;
}

function ciscoTraceroute(device: Device, token: string, runtime: CliRuntime): string[] {
  const devices = runtime.getDevices();
  const links = runtime.getLinks();
  const target = resolveTarget(token, devices);
  if (!target) return [`% Unrecognized host or address: ${token}`];
  const trace = simulateTraceroute(device.id, target.device.id, devices, links);
  if (!trace.success) {
    return [`Tracing route to ${target.ip}`, `% ${trace.diagnosis ?? 'Destino inalcanzable'}`];
  }
  const lines = [`Tracing route to ${target.ip} over a maximum of 30 hops:`];
  for (const hop of trace.hops) {
    lines.push(
      `  ${String(hop.hop).padStart(2)}  ${hop.rtt} ms  ${hop.rtt + 1} ms  ${hop.rtt + 2} ms  ${hop.ip} (${hop.deviceName})`,
    );
  }
  lines.push('Trace complete.');
  return lines;
}

function ensureVlan(device: Device, vlanId: number): Vlan[] {
  if (device.config.vlans.some((v) => v.id === vlanId)) return device.config.vlans;
  return [...device.config.vlans, { id: vlanId, name: `VLAN${String(vlanId).padStart(4, '0')}` }];
}

export function runCiscoCommand(
  rawInput: string,
  session: CiscoSession,
  deviceId: string,
  runtime: CliRuntime,
): CliRunResult {
  const input = rawInput.trim();
  if (!input) return { output: [], session };

  const device = getDevice(runtime, deviceId);
  if (!device) return { output: ['% Dispositivo no encontrado'], session };

  let working = input;
  const doMode = /^do\s+/i.test(working) && session.mode.startsWith('config');
  if (doMode) working = working.replace(/^do\s+/i, '');

  const parts = working.split(/\s+/);
  const cmd = parts[0].toLowerCase();
  const args = parts.slice(1);

  if (cmd === 'clear' || cmd === 'cls') return { output: [], session, clear: true };
  if (cmd === '?') {
    return {
      output: [
        'Comandos disponibles: enable, configure terminal, hostname, interface, ip address,',
        'no shutdown, switchport, vlan, ip route, show, ping, traceroute, end, exit',
      ],
      session,
    };
  }

  if (session.mode === 'user' && !doMode) {
    if (cmd === 'enable' || cmd === 'en') {
      return { output: ['Password: ******', 'Acceso privilegiado concedido.'], session: { ...session, mode: 'privileged' } };
    }
    if (cmd === 'exit' || cmd === 'logout') return { output: [], session };
    if (cmd === 'ping') return { output: ciscoPing(device, args, runtime), session };
    if (cmd === 'show' || cmd === 'sh') {
      return { output: ['% Invalid input: primero ejecuta "enable" para comandos show completos.'], session };
    }
    return { output: [`% Invalid input detected at '^' marker. ("${input}")`], session };
  }

  if (session.mode === 'privileged' && !doMode) {
    if (cmd === 'disable') return { output: [], session: { ...session, mode: 'user' } };
    if (cmd === 'exit' || cmd === 'logout') return { output: [], session: { ...session, mode: 'user' } };
    if ((cmd === 'configure' && (args[0] ?? '').toLowerCase().startsWith('t')) || cmd === 'conf' || cmd === 'config') {
      return { output: ['Enter configuration commands, one per line. End with CNTL/Z.'], session: { ...session, mode: 'config', iface: undefined, vlan: undefined } };
    }
    if (cmd === 'write' || (cmd === 'copy' && (args[0] ?? '').toLowerCase() === 'run')) {
      return { output: ['Building configuration...', 'Configuration saved to NVRAM [OK]'], session };
    }
    if (cmd === 'show' || cmd === 'sh') {
      const sub = (args[0] ?? '').toLowerCase();
      if (sub === 'run' || sub === 'running-config' || sub === 'running') {
        return { output: generateCiscoPreview(device).split('\n'), session };
      }
      if (sub === 'ip' && (args[1] ?? '').toLowerCase().startsWith('int')) {
        return { output: interfaceBrief(device), session };
      }
      if (sub === 'ip' && (args[1] ?? '').toLowerCase() === 'route') {
        return { output: routeTable(device), session };
      }
      if (sub === 'vlan') return { output: vlanTable(device), session };
      if (sub === 'arp') {
        const neighbors = device.interfaces
          .filter((i) => i.ip)
          .map((i) => `Internet  ${i.ip}  -  ${i.mac}  ARPA   ${i.name}`);
        return { output: neighbors.length ? neighbors : ['No ARP entries'], session };
      }
      if (sub === 'version') {
        return { output: ['Network Design IOS-XE Simulator, Version 1.0.0', 'Copyright (c) 2026 Kevin Jesus Coyote Gil (KevinGil12C)'], session };
      }
      return { output: [`% Invalid show command: show ${args.join(' ')}`], session };
    }
    if (cmd === 'ping') return { output: ciscoPing(device, args, runtime), session };
    if (cmd === 'traceroute' || cmd === 'tracert') {
      return { output: ciscoTraceroute(device, args[0] ?? '', runtime), session };
    }
    return { output: [`% Invalid input detected at '^' marker. ("${input}")`], session };
  }

  if (session.mode === 'config' && !doMode) {
    if (cmd === 'exit') return { output: [], session: { ...session, mode: 'privileged' } };
    if (cmd === 'end') return { output: [], session: { ...session, mode: 'privileged', iface: undefined, vlan: undefined } };
    if (cmd === 'hostname') {
      const name = args.join('-');
      if (!name) return { output: ['% Nombre inválido'], session };
      updateDevice(runtime, device.id, (d) => ({ ...d, name, config: { ...d.config, hostname: name } }));
      return { output: [], session };
    }
    if (cmd === 'interface' || cmd === 'int') {
      const iface = matchInterface(device, args.join(' '));
      if (!iface) return { output: [`% Interface no encontrada: ${args.join(' ')}`], session };
      return { output: [], session: { ...session, mode: 'config-if', iface: iface.name } };
    }
    if (cmd === 'vlan') {
      const id = Number(args[0]);
      if (!Number.isInteger(id) || id < 1 || id > 4094) {
        return { output: ['% VLAN ID inválido (1-4094)'], session };
      }
      updateDevice(runtime, device.id, (d) => ({
        ...d,
        config: { ...d.config, vlans: ensureVlan(d, id) },
      }));
      return { output: [], session: { ...session, mode: 'config-vlan', vlan: id } };
    }
    if (cmd === 'ip' && (args[0] ?? '').toLowerCase() === 'route') {
      const dest = args[1];
      const mask = args[2];
      const nextHop = args[3];
      if (!dest || !mask || !nextHop) {
        return { output: ['% Uso: ip route <destino> <máscara> <next-hop>'], session };
      }
      const prefix = maskToPrefix(mask);
      if (!isValidIp(dest) || prefix === null || !isValidIp(nextHop)) {
        return { output: ['% Ruta inválida: revisa destino, máscara y next-hop'], session };
      }
      updateDevice(runtime, device.id, (d) => ({
        ...d,
        config: {
          ...d.config,
          staticRoutes: [
            ...d.config.staticRoutes,
            {
              id: `route-${Math.random().toString(36).slice(2, 8)}`,
              destination: dest,
              prefix,
              nextHop,
              metric: 1,
            },
          ],
        },
      }));
      return { output: [`Ruta estática instalada: ${dest}/${prefix} vía ${nextHop}`], session };
    }
    if (cmd === 'no' && (args[0] ?? '').toLowerCase() === 'ip' && (args[1] ?? '').toLowerCase() === 'route') {
      const dest = args[2];
      updateDevice(runtime, device.id, (d) => ({
        ...d,
        config: { ...d.config, staticRoutes: d.config.staticRoutes.filter((r) => r.destination !== dest) },
      }));
      return { output: [`Ruta ${dest ?? ''} eliminada`], session };
    }
    if (cmd === 'enable' && (args[0] ?? '').toLowerCase() === 'secret') {
      updateDevice(runtime, device.id, (d) => ({
        ...d,
        config: { ...d.config, enableSecret: args[1] ?? '' },
      }));
      return { output: [], session };
    }
    if (cmd === 'access-list') {
      return { output: ['% Usa el Inspector visual para editar ACLs con validación de tipos.'], session };
    }
    if (cmd === 'exit') return { output: [], session: { ...session, mode: 'privileged' } };
    return { output: [`% Invalid input detected at '^' marker. ("${input}")`], session };
  }

  if (session.mode === 'config-if') {
    const iface = session.iface ? matchInterface(device, session.iface) : undefined;
    if (!iface) return { output: ['% Interfaz de contexto perdida'], session: { ...session, mode: 'config' } };
    if (cmd === 'exit') return { output: [], session: { ...session, mode: 'config', iface: undefined } };
    if (cmd === 'end') return { output: [], session: { ...session, mode: 'privileged', iface: undefined } };
    if (cmd === 'ip' && (args[0] ?? '').toLowerCase() === 'address') {
      const ip = args[1];
      const mask = args[2];
      if (!ip || !mask || !isValidIp(ip) || maskToPrefix(mask) === null) {
        return { output: ['% Dirección IP o máscara inválida'], session };
      }
      updateDevice(runtime, device.id, (d) => ({
        ...d,
        interfaces: d.interfaces.map((i) => (i.id === iface.id ? { ...i, ip, mask, dhcp: false } : i)),
      }));
      return { output: [], session };
    }
    if (cmd === 'no' && (args[0] ?? '').toLowerCase() === 'ip' && (args[1] ?? '').toLowerCase() === 'address') {
      updateDevice(runtime, device.id, (d) => ({
        ...d,
        interfaces: d.interfaces.map((i) => (i.id === iface.id ? { ...i, ip: undefined, mask: undefined } : i)),
      }));
      return { output: [], session };
    }
    if (cmd === 'shutdown') {
      updateDevice(runtime, device.id, (d) => ({
        ...d,
        interfaces: d.interfaces.map((i) => (i.id === iface.id ? { ...i, enabled: false } : i)),
      }));
      return { output: [`% ${iface.name} administratively down`], session };
    }
    if (cmd === 'no' && (args[0] ?? '').toLowerCase() === 'shutdown') {
      updateDevice(runtime, device.id, (d) => ({
        ...d,
        interfaces: d.interfaces.map((i) => (i.id === iface.id ? { ...i, enabled: true } : i)),
      }));
      return { output: [`% ${iface.name} up`], session };
    }
    if (cmd === 'description') {
      const description = args.join(' ');
      updateDevice(runtime, device.id, (d) => ({
        ...d,
        interfaces: d.interfaces.map((i) => (i.id === iface.id ? { ...i, description } : i)),
      }));
      return { output: [], session };
    }
    if (cmd === 'switchport' && (args[0] ?? '').toLowerCase() === 'mode') {
      const mode = (args[1] ?? '').toLowerCase();
      if (mode !== 'access' && mode !== 'trunk') return { output: ['% Modo inválido'], session };
      updateDevice(runtime, device.id, (d) => ({
        ...d,
        interfaces: d.interfaces.map((i) =>
          i.id === iface.id ? { ...i, mode, vlan: mode === 'trunk' ? undefined : i.vlan ?? 1 } : i,
        ),
      }));
      return { output: [], session };
    }
    if (cmd === 'switchport' && (args[0] ?? '').toLowerCase() === 'access' && (args[1] ?? '').toLowerCase() === 'vlan') {
      const vlanId = Number(args[2]);
      if (!Number.isInteger(vlanId) || vlanId < 1 || vlanId > 4094) {
        return { output: ['% VLAN inválida'], session };
      }
      updateDevice(runtime, device.id, (d) => ({
        ...d,
        config: { ...d.config, vlans: ensureVlan(d, vlanId) },
        interfaces: d.interfaces.map((i) => (i.id === iface.id ? { ...i, mode: 'access', vlan: vlanId } : i)),
      }));
      return { output: [], session };
    }
    if (cmd === 'switchport' && (args[0] ?? '').toLowerCase() === 'trunk' && (args[1] ?? '').toLowerCase() === 'allowed') {
      updateDevice(runtime, device.id, (d) => ({
        ...d,
        interfaces: d.interfaces.map((i) => (i.id === iface.id ? { ...i, mode: 'trunk' } : i)),
      }));
      return { output: [`% ${iface.name} trunk permitiendo todas las VLANs`], session };
    }
    if (cmd === 'ip' && (args[0] ?? '').toLowerCase() === 'helper-address') {
      return { output: ['% DHCP relay simulado: el servidor DHCP remoto recibirá los DISCOVER.'], session };
    }
    return { output: [`% Invalid input detected at '^' marker. ("${input}")`], session };
  }

  if (session.mode === 'config-vlan') {
    if (cmd === 'exit' || cmd === 'end') {
      return { output: [], session: { ...session, mode: cmd === 'end' ? 'privileged' : 'config', vlan: undefined } };
    }
    if (cmd === 'name') {
      const name = args.join(' ');
      const vlanId = session.vlan;
      if (vlanId === undefined) return { output: ['% Sin contexto de VLAN'], session };
      updateDevice(runtime, device.id, (d) => ({
        ...d,
        config: {
          ...d.config,
          vlans: d.config.vlans.map((v) => (v.id === vlanId ? { ...v, name } : v)),
        },
      }));
      return { output: [], session };
    }
    if (cmd === 'no' && (args[0] ?? '').toLowerCase() === 'shutdown') {
      return { output: [], session };
    }
    return { output: [`% Invalid input detected at '^' marker. ("${input}")`], session };
  }

  return { output: [`% Comando no reconocido: ${input}`], session };
}

function windowsIpconfig(device: Device, all: boolean): string[] {
  const lines = ['Configuración IP de Windows', ''];
  for (const iface of device.interfaces) {
    if (!iface.enabled) continue;
    const prefix = ifacePrefix(iface);
    lines.push(`Adaptador de Ethernet ${iface.name}:`);
    if (iface.description) lines.push(`   Descripción . . . . . . . . . . : ${iface.description}`);
    lines.push(`   Dirección física. . . . . . . . : ${iface.mac}`);
    lines.push(`   DHCP habilitado . . . . . . . . : ${iface.dhcp ? 'Sí' : 'No'}`);
    lines.push(`   Dirección IPv4. . . . . . . . . : ${iface.ip ?? 'Sin dirección'}`);
    if (iface.ip) {
      lines.push(`   Máscara de subred . . . . . . . : ${iface.mask ?? prefixToMask(prefix)}`);
      lines.push(`   Puerta de enlace predeterminada : ${iface.gateway ?? 'Sin gateway'}`);
    }
    if (all) {
      lines.push(`   Velocidad . . . . . . . . . . . : ${iface.speed}`);
      lines.push(`   Estado. . . . . . . . . . . . . : ${iface.enabled ? 'Conectado' : 'Desconectado'}`);
      lines.push(`   Prefijo de subred . . . . . . . : /${prefix}`);
    }
    lines.push('');
  }
  return lines;
}

function pingOutputWindows(device: Device, args: string[], runtime: CliRuntime): string[] {
  const { target: token, count } = parsePingArgs(args, 4);
  const devices = runtime.getDevices();
  const links = runtime.getLinks();
  const target = resolveTarget(token, devices);
  if (!target) {
    return [`Haciendo ping a ${token} [${token}] con 32 bytes de datos:`, 'No se puede resolver el nombre de host de destino.'];
  }
  const burst = simulatePingBurst(device.id, target.device.id, devices, links, count);
  burst.results.forEach((r) => runtime.onPacketResult?.(r));
  const lines = [`Haciendo ping a ${target.ip} con 32 bytes de datos (${burst.sent} paquetes):`];
  for (const r of burst.results) {
    if (r.success) {
      lines.push(
        `Respuesta desde ${target.ip}: bytes=32 tiempo=${r.rttMs ?? 1}ms TTL=${Math.max(1, 128 - r.pathDeviceIds.length)}`,
      );
    } else if (r.icmpUnreachableFrom) {
      lines.push(`Respuesta desde ${r.icmpUnreachableFrom}: Host de destino inaccesible (ICMP Unreachable).`);
    } else if (r.failureCategory === 'segment-no-gateway' || r.failureCategory === 'invalid-gateway') {
      lines.push(`PING: error en la transmisión. Error general (Fuera de segmento sin Gateway).`);
    } else {
      lines.push('Tiempo de espera agotado para esta solicitud.');
    }
  }
  lines.push('');
  lines.push(`Estadísticas de ping para ${target.ip}:`);
  lines.push(
    `    Paquetes: Enviados = ${burst.sent}, Recibidos = ${burst.received}, Perdidos = ${burst.lost} (${burst.lossPercent}% perdidos),`,
  );
  if (burst.received > 0) {
    lines.push(
      `Tiempo aproximado de ida y vuelta en milisegundos: mínimo = ${burst.minMs}ms, máximo = ${burst.maxMs}ms, promedio = ${burst.avgMs}ms`,
    );
  }
  const firstFail = burst.results.find((r) => !r.success);
  if (firstFail?.diagnosis) lines.push(`Diagnóstico: ${firstFail.diagnosis}`);
  return lines;
}

function tracertOutput(device: Device, token: string, runtime: CliRuntime): string[] {
  const devices = runtime.getDevices();
  const links = runtime.getLinks();
  const target = resolveTarget(token, devices);
  if (!target) return [`No se puede resolver el nombre de host de destino ${token}.`];
  const trace = simulateTraceroute(device.id, target.device.id, devices, links);
  if (!trace.success) {
    return [`Traza completa a ${target.ip}:`, trace.diagnosis ?? 'Destino inalcanzable.'];
  }
  const lines = [`Traza a ${target.ip} sobre un máximo de 30 saltos:`];
  for (const hop of trace.hops) {
    lines.push(`  ${String(hop.hop).padStart(2)}    ${hop.rtt} ms    ${hop.rtt + 1} ms    ${hop.rtt + 2} ms  ${hop.ip} (${hop.deviceName})`);
  }
  lines.push('Traza completa.');
  return lines;
}

function arpOutput(device: Device, devices: Device[]): string[] {
  const lines = ['Interfaz: 192.168.1.1 --- 0x4', '  Dirección IP           Dirección física      Tipo'];
  for (const other of devices) {
    if (other.id === device.id) continue;
    for (const iface of other.interfaces) {
      if (!iface.ip) continue;
      const localHas = device.interfaces.some(
        (i) => i.ip && ipInSubnet(iface.ip!, i.ip, ifacePrefix(i)),
      );
      if (localHas) {
        lines.push(`  ${iface.ip.padEnd(22)} ${iface.mac.padEnd(21)} dinámico`);
      }
    }
  }
  if (lines.length === 2) lines.push('  (sin entradas ARP)');
  return lines;
}

function routePrint(device: Device): string[] {
  const lines = [
    '===========================================================================',
    'Lista de interfaces',
    '  9...' + (device.interfaces[0]?.mac ?? '') + ' ......Ethernet',
    '',
    '===========================================================================',
    'Rutas activas:',
    '  Destino de red        Máscara de red     Puerta de enlace     Interfaz',
  ];
  for (const iface of device.interfaces) {
    if (!iface.ip || !iface.mask) continue;
    const prefix = ifacePrefix(iface);
    const net = networkInt(iface.ip, prefix);
    if (net === null) continue;
    lines.push(`  ${intToIp(net).padEnd(21)} ${iface.mask.padEnd(18)} ${(iface.gateway ?? 'En vínculo').padEnd(20)} ${iface.ip}`);
  }
  lines.push('  0.0.0.0               0.0.0.0           ' + (device.interfaces.find((i) => i.gateway)?.gateway ?? 'En vínculo'));
  return lines;
}

export function runWindowsCommand(
  rawInput: string,
  deviceId: string,
  runtime: CliRuntime,
): CliRunResult {
  const input = rawInput.trim();
  const session = createCiscoSession();
  if (!input) return { output: [], session };
  const device = getDevice(runtime, deviceId);
  if (!device) return { output: ['Dispositivo no encontrado'], session };
  const parts = input.split(/\s+/);
  const cmd = parts[0].toLowerCase();
  const args = parts.slice(1);
  const flag = (args[0] ?? '').toLowerCase();

  if (cmd === 'cls' || cmd === 'clear') return { output: [], session, clear: true };
  if (cmd === 'help') {
    return {
      output: [
        'Comandos: ipconfig [/all|/release|/renew], ping, tracert, arp -a,',
        'nslookup, route print, ssh, hostname, whoami, cls',
      ],
      session,
    };
  }
  if (cmd === 'hostname') return { output: [device.name], session };
  if (cmd === 'whoami') return { output: [`${device.config.hostname}\\admin`], session };
  if (cmd === 'ipconfig') {
    if (flag === '/all' || flag === '/todo') return { output: windowsIpconfig(device, true), session };
    if (flag === '/release' || flag === '/liberar') {
      runtime.setDevices((devices) => applyDhcpRelease(devices, device.id));
      return { output: ['Windows IP Configuration', 'DHCP liberado en todos los adaptadores.'], session };
    }
    if (flag === '/renew' || flag === '/renovar') {
      const result = requestDhcpForDevice(device, runtime.getDevices());
      runtime.setDevices((devices) => applyDhcpResult(devices, device.id, result));
      return {
        output: [
          'Windows IP Configuration',
          ...result.steps.map((s) => `${s.phase}: ${s.detail}`),
          result.success ? `Nueva IP: ${result.ip}` : `APIPA asignada: ${result.ip}`,
        ],
        session,
      };
    }
    return { output: windowsIpconfig(device, false), session };
  }
  if (cmd === 'ping') return { output: pingOutputWindows(device, args, runtime), session };
  if (cmd === 'tracert' || cmd === 'traceroute') {
    return { output: tracertOutput(device, args[0] ?? '', runtime), session };
  }
  if (cmd === 'arp') return { output: arpOutput(device, runtime.getDevices()), session };
  if (cmd === 'route' && flag === 'print') return { output: routePrint(device), session };
  if (cmd === 'nslookup') {
    const name = args[0] ?? '';
    if (!name) return { output: ['Uso: nslookup <dominio>'], session };
    const dns = resolveDns(name, runtime.getDevices());
    if (!dns.success) {
      return {
        output: [`Servidor: ${dns.serverName ?? 'desconocido'}`, '*** No se puede encontrar el nombre.', ...dns.steps],
        session,
      };
    }
    return {
      output: [`Servidor: ${dns.serverName}`, `Nombre: ${name}`, `Address: ${dns.ip}`, ...dns.steps],
      session,
    };
  }
  if (cmd === 'ssh') {
    const target = resolveTarget(args[0] ?? '', runtime.getDevices());
    if (!target) return { output: [`No se puede resolver el host ${args[0] ?? ''}`], session };
    const result = simulatePing(device.id, target.device.id, runtime.getDevices(), runtime.getLinks());
    if (!result.success) {
      return { output: [`ssh: connect to host ${target.ip} port 22: Connection timed out`, result.diagnosis ?? ''], session };
    }
    return {
      output: [
        `Conectando a ${target.ip}...`,
        'The authenticity of host can\'t be established.',
        'Conexión SSH simulada establecida. Usa la consola del dispositivo para administrarlo.',
      ],
      session,
    };
  }
  return { output: [`'${cmd}' no se reconoce como un comando interno o externo.`], session };
}

export function runLinuxCommand(
  rawInput: string,
  deviceId: string,
  runtime: CliRuntime,
): CliRunResult {
  const input = rawInput.trim();
  const session = createCiscoSession();
  if (!input) return { output: [], session };
  const device = getDevice(runtime, deviceId);
  if (!device) return { output: ['Dispositivo no encontrado'], session };
  const parts = input.split(/\s+/);
  const cmd = parts[0].toLowerCase();
  const args = parts.slice(1);

  if (cmd === 'clear' || cmd === 'cls') return { output: [], session, clear: true };
  if (cmd === 'help' || cmd === '--help') {
    return {
      output: [
        'Comandos: ip addr, ip route, ifconfig, ping, traceroute, arp -a,',
        'nslookup, cat /etc/resolv.conf, dhclient, hostname, uname -a, clear',
      ],
      session,
    };
  }
  if (cmd === 'hostname') return { output: [device.name], session };
  if (cmd === 'whoami') return { output: ['admin'], session };
  if (cmd === 'uname') return { output: ['Linux network-design 6.8.0 #1 SMP x86_64 GNU/Linux'], session };
  if (cmd === 'ip' && (args[0] ?? '') === 'addr') {
    const lines: string[] = [];
    for (const iface of device.interfaces) {
      const prefix = ifacePrefix(iface);
      lines.push(`${iface.name}: <BROADCAST,MULTICAST,${iface.enabled ? 'UP' : 'DOWN'}> mtu 1500`);
      lines.push(`    link/ether ${iface.mac} brd ff:ff:ff:ff:ff:ff`);
      if (iface.ip) {
        lines.push(`    inet ${iface.ip}/${prefix} brd ${iface.mask ? prefixToMask(prefix) : ''} scope global ${iface.name}`);
      }
    }
    return { output: lines, session };
  }
  if (cmd === 'ip' && (args[0] ?? '') === 'route') {
    const lines: string[] = ['default via ' + (device.interfaces.find((i) => i.gateway)?.gateway ?? 'sin gateway') + ' dev eth0'];
    for (const iface of device.interfaces) {
      if (!iface.ip || !iface.mask) continue;
      const prefix = ifacePrefix(iface);
      const net = networkInt(iface.ip, prefix);
      if (net === null) continue;
      lines.push(`${intToIp(net)}/${prefix} dev ${iface.name} proto kernel scope link src ${iface.ip}`);
    }
    return { output: lines, session };
  }
  if (cmd === 'ifconfig' || (cmd === 'ip' && (args[0] ?? '') === 'a')) {
    const lines: string[] = [];
    for (const iface of device.interfaces) {
      const prefix = ifacePrefix(iface);
      lines.push(`${iface.name}: flags=<${iface.enabled ? 'UP' : 'DOWN'}> mtu 1500`);
      lines.push(`        inet ${iface.ip ?? 'sin IP'}/${prefix} netmask ${iface.mask ?? '—'}`);
      lines.push(`        ether ${iface.mac}`);
    }
    return { output: lines, session };
  }
  if (cmd === 'ping') {
    const { target: token, count } = parsePingArgs(args, 4);
    const devices = runtime.getDevices();
    const target = resolveTarget(token, devices);
    if (!target) return { output: [`ping: ${token}: Nombre o servicio desconocido`], session };
    const burst = simulatePingBurst(device.id, target.device.id, devices, runtime.getLinks(), count);
    burst.results.forEach((r) => runtime.onPacketResult?.(r));
    const lines = [`PING ${target.ip} (${target.ip}) 56(84) bytes of data.`];
    burst.results.forEach((r, idx) => {
      if (r.success) {
        lines.push(
          `64 bytes from ${target.ip}: icmp_seq=${idx + 1} ttl=${Math.max(1, 128 - r.pathDeviceIds.length)} time=${r.rttMs ?? 1} ms`,
        );
      } else if (r.icmpUnreachableFrom) {
        lines.push(`From ${r.icmpUnreachableFrom}: icmp_seq=${idx + 1} Destination Host Unreachable`);
      } else {
        lines.push(`Request timeout for icmp_seq ${idx + 1}`);
      }
    });
    lines.push(`--- ${target.ip} ping statistics ---`);
    lines.push(
      `Enviados = ${burst.sent}, Recibidos = ${burst.received}, Perdidos = ${burst.lost} (${burst.lossPercent}% perdidos)`,
    );
    if (burst.received > 0) {
      lines.push(`rtt min/avg/max = ${burst.minMs}/${burst.avgMs}/${burst.maxMs} ms`);
    }
    const firstFail = burst.results.find((r) => !r.success);
    if (firstFail?.diagnosis) lines.push(firstFail.diagnosis);
    return { output: lines, session };
  }
  if (cmd === 'traceroute' || cmd === 'tracert') {
    return { output: tracertOutput(device, args[0] ?? '', runtime), session };
  }
  if (cmd === 'arp') return { output: arpOutput(device, runtime.getDevices()), session };
  if (cmd === 'nslookup' || cmd === 'dig' || cmd === 'host') {
    const name = args[0] ?? '';
    if (!name) return { output: ['Uso: nslookup <dominio>'], session };
    const dns = resolveDns(name, runtime.getDevices());
    return {
      output: dns.success
        ? [`Server:\t\t${dns.serverName}`, `Name:\t${name}`, `Address:\t${dns.ip}`, ...dns.steps]
        : [`** server can't find ${name}: NXDOMAIN`, ...dns.steps],
      session,
    };
  }
  if (cmd === 'cat' && (args[0] ?? '').includes('resolv.conf')) {
    const dnsServer = runtime
      .getDevices()
      .find((d) => d.config.services.dns.enabled && d.interfaces.some((i) => i.ip));
    return { output: [`nameserver ${dnsServer?.interfaces.find((i) => i.ip)?.ip ?? '8.8.8.8'}`], session };
  }
  if (cmd === 'dhclient' || (cmd === 'sudo' && (args[0] ?? '') === 'dhclient')) {
    const result = requestDhcpForDevice(device, runtime.getDevices());
    runtime.setDevices((devices) => applyDhcpResult(devices, device.id, result));
    return {
      output: ['Internet Systems Consortium DHCP Client 4.4.3', ...result.steps.map((s) => `${s.phase} ${s.detail}`), `bound to ${result.ip}`],
      session,
    };
  }
  if (cmd === 'sudo') {
    return { output: [`sudo: ${args.slice(1).join(' ')}: operación simulada correctamente`], session };
  }
  return { output: [`bash: ${cmd}: command not found`], session };
}

export function generateCiscoPreview(device: Device): string {
  const lines: string[] = ['!', '! Network Design — generado automáticamente', '! Autor: Kevin Jesus Coyote Gil (KevinGil12C)', '!', 'version 15.2', 'service timestamps debug datetime msec', '!', `hostname ${device.config.hostname || device.name.toLowerCase()}`, '!'];
  if (device.config.enableSecret) {
    lines.push(`enable secret ${device.config.enableSecret}`);
    lines.push('!');
  }
  for (const iface of device.interfaces) {
    if (iface.kind === 'console') continue;
    lines.push(`interface ${iface.name}`);
    if (iface.description) lines.push(` description ${iface.description}`);
    if (isSwitch(device) && iface.kind === 'ethernet') {
      if (iface.mode === 'trunk') {
        lines.push(' switchport mode trunk');
      } else {
        lines.push(' switchport mode access');
        lines.push(` switchport access vlan ${iface.vlan ?? 1}`);
      }
    }
    if (iface.ip) {
      lines.push(` ip address ${iface.ip} ${iface.mask ?? '255.255.255.0'}`);
    }
    if (iface.gateway && !isSwitch(device) && device.type !== 'router') {
      lines.push(` ip default-gateway ${iface.gateway}`);
    }
    lines.push(iface.enabled ? ' no shutdown' : ' shutdown');
    lines.push('!');
  }
  for (const vlan of device.config.vlans) {
    if (vlan.id === 1) continue;
    lines.push(`vlan ${vlan.id}`);
    lines.push(` name ${vlan.name}`);
    lines.push('!');
  }
  for (const route of device.config.staticRoutes) {
    lines.push(`ip route ${route.destination} ${prefixToMask(route.prefix)} ${route.nextHop}`);
  }
  if (device.config.staticRoutes.length) lines.push('!');
  let aclIndex = 100;
  for (const rule of device.config.firewallRules) {
    if (!rule.enabled) continue;
    lines.push(
      `access-list ${aclIndex} ${rule.action} ${rule.protocol} ${rule.source} ${rule.destination}${
        rule.port ? ` eq ${rule.port}` : ''
      }`,
    );
    aclIndex += 1;
  }
  if (device.config.services.dhcp.enabled) {
    for (const pool of device.config.services.dhcp.pools) {
      lines.push(`ip dhcp pool ${pool.name}`);
      lines.push(` network ${pool.network} ${pool.mask}`);
      lines.push(` default-router ${pool.gateway}`);
      lines.push(` dns-server ${pool.dnsServer}`);
      for (const res of pool.reservations) {
        lines.push(` host ${res.ip} ${pool.mask}`);
        lines.push(` hardware-address ${res.mac}`);
      }
      lines.push('!');
    }
  }
  lines.push('end');
  return lines.join('\n');
}

export function generateLinuxPreview(device: Device): string {
  const lines: string[] = [
    '#!/usr/bin/env bash',
    '# Network Design — configuración Linux (iproute2)',
    '# Autor: Kevin Jesus Coyote Gil (KevinGil12C)',
    `hostnamectl set-hostname ${device.config.hostname || device.name.toLowerCase()}`,
    '',
  ];
  for (const iface of device.interfaces) {
    lines.push(`# ${iface.name} · ${iface.mac}`);
    lines.push(`ip link set dev ${iface.name} ${iface.enabled ? 'up' : 'down'}`);
    if (iface.ip) {
      const prefix = ifacePrefix(iface);
      lines.push(`ip addr flush dev ${iface.name}`);
      lines.push(`ip addr add ${iface.ip}/${prefix} dev ${iface.name}`);
      if (iface.gateway) lines.push(`ip route add default via ${iface.gateway} dev ${iface.name}`);
    }
    lines.push('');
  }
  for (const route of device.config.staticRoutes) {
    lines.push(`ip route add ${route.destination}/${route.prefix} via ${route.nextHop}`);
  }
  if (device.config.services.http.enabled) {
    lines.push('# Servicio HTTP');
    lines.push(`python3 -m http.server ${device.config.services.http.port} --bind 0.0.0.0 &`);
  }
  return lines.join('\n');
}

export function generateWindowsPreview(device: Device): string {
  const lines: string[] = [
    'REM Network Design — configuración Windows (netsh)',
    'REM Autor: Kevin Jesus Coyote Gil (KevinGil12C)',
    `hostname ${device.config.hostname || device.name.toLowerCase()}`,
    '',
  ];
  for (const iface of device.interfaces) {
    if (!iface.ip) continue;
    const prefix = ifacePrefix(iface);
    if (iface.gateway) {
      lines.push(
        `netsh interface ipv4 set address name="${iface.name}" static ${iface.ip} ${iface.mask ?? prefixToMask(prefix)} ${iface.gateway}`,
      );
    } else {
      lines.push(
        `netsh interface ipv4 set address name="${iface.name}" static ${iface.ip} ${iface.mask ?? prefixToMask(prefix)}`,
      );
    }
    lines.push(`netsh interface ipv4 set dns name="${iface.name}" static 8.8.8.8`);
  }
  for (const route of device.config.staticRoutes) {
    lines.push(
      `netsh interface ipv4 add route ${route.destination}/${route.prefix} "eth0" ${route.nextHop}`,
    );
  }
  return lines.join('\n');
}

export function generatePreview(device: Device): { language: string; code: string } {
  const terminal = DEVICE_META[device.type].terminal;
  if (terminal === 'linux') return { language: 'bash', code: generateLinuxPreview(device) };
  if (terminal === 'windows') return { language: 'cmd', code: generateWindowsPreview(device) };
  return { language: 'cisco', code: generateCiscoPreview(device) };
}

export function deviceShell(device: Device): 'cisco' | 'windows' | 'linux' | 'none' {
  return DEVICE_META[device.type].terminal;
}

export function maskFromPrefix(prefix: number): string {
  return isValidPrefix(prefix) ? prefixToMask(prefix) : '255.255.255.0';
}
