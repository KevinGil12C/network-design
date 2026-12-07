/* ==========================================================================
 * Simulador L2/L3/L4: ARP, MAC learning, 802.1Q, routing LPM, ICMP, ACL,
 * validación estricta de segmentos y pérdida de paquetes (Packet Loss)
 * Autor: Kevin Jesus Coyote Gil (KevinGil12C) — MIT License 2026
 * ========================================================================== */

import type {
  BgpRoute,
  Device,
  DeviceInterface,
  FirewallRule,
  IspProfile,
  Link,
  NatTranslationTrace,
  PacketFailureCategory,
  OspfRoute,
  PacketLogEntry,
  PacketResult,
  PingBurstResult,
  RipRoute,
  StaticRoute,
  TraceStep,
} from '../types/network';
import {
  detectIpConflicts,
  evaluateSameSegment,
  intToIp,
  ipInSubnet,
  ipToInt,
  ipv6SamePrefix,
  isValidIp,
  isValidIpv6,
  maskToPrefix,
  networkInt,
  parseCidr,
} from './subnetting';
import { isRouterLike, isSwitch } from './deviceFactory';
import {
  bgpRouteMatches,
  computeBgpTables,
  type BgpTables,
} from './bgpEngine';
import {
  computeOspfTables,
  computeRipTables,
  isInterfaceOperational,
  ospfRouteMatches,
  ripRouteMatches,
  type OspfTables,
  type RipTables,
} from './routingEngine';
import { computeSpanningTree } from './topologyEngine';

export interface RouteLookup {
  type: 'connected' | 'static' | 'default' | 'bgp' | 'ospf' | 'rip' | 'none';
  interfaceId?: string;
  nextHop?: string;
  route?: StaticRoute;
  dynamicRoute?: RipRoute;
  ospfRoute?: OspfRoute;
  bgpRoute?: BgpRoute;
}

export interface PathResult {
  devices: string[];
  links: Link[];
}

export interface TracerouteHop {
  hop: number;
  deviceId: string;
  deviceName: string;
  ip: string;
  rtt: number;
}

export interface TracerouteResult {
  success: boolean;
  hops: TracerouteHop[];
  diagnosis?: string;
}

export interface SimulatePacketOptions {
  protocol?: PacketResult['protocol'];
  port?: number;
  serviceLabel?: string;
  respectPacketLoss?: boolean;
}

export interface IspPublicTarget {
  ip: string;
  kind: 'publicDns' | 'natPool' | 'host';
  cloud: Device;
  isp: IspProfile;
}

function getDevice(devices: Device[], id: string): Device | undefined {
  return devices.find((d) => d.id === id);
}

function getIface(device: Device, id: string): DeviceInterface | undefined {
  return device.interfaces.find((i) => i.id === id);
}

function prefixOf(iface: DeviceInterface): number {
  return iface.mask ? maskToPrefix(iface.mask) ?? 24 : 24;
}

function ipOf(device: Device): { iface: DeviceInterface; ip: string } | null {
  const iface = device.interfaces.find((i) => i.enabled && i.ip && isValidIp(i.ip));
  return iface?.ip ? { iface, ip: iface.ip } : null;
}

function selectSourceInterface(device: Device, targetIp: string): DeviceInterface | null {
  const withIp = device.interfaces.filter((i) => i.enabled && i.ip && isValidIp(i.ip));
  if (withIp.length === 0) return null;
  const direct = withIp.find((i) => ipInSubnet(targetIp, i.ip!, prefixOf(i)));
  if (direct) return direct;
  const withGateway = withIp.find((i) => i.gateway && isValidIp(i.gateway));
  return withGateway ?? withIp[0];
}

function linkEndpoints(
  link: Link,
  devices: Device[],
): { source: Device; sourceIface: DeviceInterface; target: Device; targetIface: DeviceInterface } | null {
  const source = getDevice(devices, link.source);
  const target = getDevice(devices, link.target);
  if (!source || !target) return null;
  const sourceIface = getIface(source, link.sourceInterface);
  const targetIface = getIface(target, link.targetInterface);
  if (!sourceIface || !targetIface) return null;
  return { source, sourceIface, target, targetIface };
}

export function defaultLinkLatencyMs(link: Link, devices: Device[]): number {
  if (typeof link.latencyMs === 'number' && Number.isFinite(link.latencyMs) && link.latencyMs >= 0) {
    return link.latencyMs;
  }
  const source = getDevice(devices, link.source);
  const target = getDevice(devices, link.target);
  if (source?.type === 'cloud' || target?.type === 'cloud' || link.media === 'serial') {
    return 45;
  }
  if (link.media === 'fiber') {
    return link.lengthM > 500 ? 5 : 2;
  }
  return 1;
}

export function defaultLinkBandwidthMbps(link: Link): number {
  if (typeof link.bandwidthMbps === 'number' && Number.isFinite(link.bandwidthMbps) && link.bandwidthMbps > 0) {
    return link.bandwidthMbps;
  }
  if (link.media === 'fiber') return 10000;
  if (link.media === 'serial') return 100;
  return 1000;
}

interface PathState {
  deviceId: string;
  vlan: number | null;
}

function stateKey(state: PathState): string {
  return `${state.deviceId}|${state.vlan === null ? 'tag' : state.vlan}`;
}

function accessVlan(device: Device, iface: DeviceInterface): number | null {
  if (iface.mode === 'trunk') return null;
  if (typeof iface.vlan === 'number') return iface.vlan;
  return isSwitch(device) ? 1 : null;
}

export function findPath(
  sourceId: string,
  targetId: string,
  devices: Device[],
  links: Link[],
  requireOperational = true,
  enforceVlan = true,
  blockedLinkIds?: Set<string>,
): PathResult | null {
  if (sourceId === targetId) return { devices: [sourceId], links: [] };
  const adjacency = new Map<
    string,
    Array<{ link: Link; other: string; iface: DeviceInterface; otherIface: DeviceInterface }>
  >();
  for (const link of links) {
    if (blockedLinkIds?.has(link.id)) continue;
    if (requireOperational && link.status !== 'up') continue;
    const endpoints = linkEndpoints(link, devices);
    if (!endpoints) continue;
    if (requireOperational && (!endpoints.sourceIface.enabled || !endpoints.targetIface.enabled)) continue;
    if (!adjacency.has(link.source)) adjacency.set(link.source, []);
    if (!adjacency.has(link.target)) adjacency.set(link.target, []);
    adjacency.get(link.source)!.push({
      link,
      other: link.target,
      iface: endpoints.sourceIface,
      otherIface: endpoints.targetIface,
    });
    adjacency.get(link.target)!.push({
      link,
      other: link.source,
      iface: endpoints.targetIface,
      otherIface: endpoints.sourceIface,
    });
  }

  const start: PathState = { deviceId: sourceId, vlan: null };
  const queue: PathState[] = [start];
  const visited = new Set<string>([stateKey(start)]);
  const previous = new Map<
    string,
    { prevKey: string; prevState: PathState; link: Link; state: PathState }
  >();
  let foundKey: string | null = null;

  while (queue.length > 0) {
    const current = queue.shift()!;
    const currentDevice = getDevice(devices, current.deviceId);
    if (!currentDevice) continue;
    if (current.deviceId === targetId) {
      foundKey = stateKey(current);
      break;
    }
    for (const edge of adjacency.get(current.deviceId) ?? []) {
      const nextDevice = getDevice(devices, edge.other);
      if (!nextDevice) continue;
      let nextVlan: number | null = null;

      if (enforceVlan) {
        if (isSwitch(currentDevice) && isSwitch(nextDevice)) {
          const outgoing = accessVlan(currentDevice, edge.iface);
          const incoming = accessVlan(nextDevice, edge.otherIface);
          if (current.vlan !== null && outgoing !== null && current.vlan !== outgoing) continue;
          if (current.vlan !== null && incoming !== null && current.vlan !== incoming) continue;
          nextVlan = incoming ?? current.vlan ?? outgoing;
        } else if (isSwitch(nextDevice)) {
          nextVlan = accessVlan(nextDevice, edge.otherIface) ?? current.vlan;
        } else if (isSwitch(currentDevice)) {
          const outgoing = accessVlan(currentDevice, edge.iface);
          if (current.vlan !== null && outgoing !== null && current.vlan !== outgoing) continue;
          nextVlan = null;
        } else {
          nextVlan = null;
        }
      }

      const nextState: PathState = { deviceId: edge.other, vlan: nextVlan };
      const key = stateKey(nextState);
      if (visited.has(key)) continue;
      visited.add(key);
      previous.set(key, {
        prevKey: stateKey(current),
        prevState: current,
        link: edge.link,
        state: nextState,
      });
      queue.push(nextState);
    }
  }

  if (!foundKey) return null;

  const devicePath: string[] = [];
  const linkPath: Link[] = [];
  let cursorKey: string | undefined = foundKey;
  let guard = 0;
  while (cursorKey && guard < 128) {
    guard += 1;
    const entry = previous.get(cursorKey);
    if (!entry) break;
    devicePath.unshift(entry.state.deviceId);
    linkPath.unshift(entry.link);
    cursorKey = entry.prevKey;
  }
  devicePath.unshift(sourceId);
  return { devices: devicePath, links: linkPath };
}

export function findRoute(
  device: Device,
  destination: string,
  dynamicRoutes?: RipRoute[],
  ospfRoutes?: OspfRoute[],
  links?: Link[],
  bgpRoutes?: BgpRoute[],
): RouteLookup {
  if (!isValidIp(destination)) return { type: 'none' };
  let connected: DeviceInterface | undefined;
  for (const iface of device.interfaces) {
    if (!iface.enabled || !iface.ip || !isValidIp(iface.ip)) continue;
    if (ipInSubnet(destination, iface.ip, prefixOf(iface))) {
      connected = iface;
      break;
    }
  }
  if (connected) return { type: 'connected', interfaceId: connected.id };

  const candidates = device.config.staticRoutes
    .filter((route) => isValidIp(route.destination) && ipInSubnet(destination, route.destination, route.prefix))
    .sort((a, b) => b.prefix - a.prefix);

  if (candidates.length > 0) {
    const route = candidates[0];
    const isDefault = route.destination === '0.0.0.0' && route.prefix === 0;
    return {
      type: isDefault ? 'default' : 'static',
      interfaceId: route.interfaceId,
      nextHop: route.nextHop,
      route,
    };
  }

  const bgp = (bgpRoutes ?? [])
    .filter((route) => bgpRouteMatches(route, destination))
    .sort(
      (a, b) =>
        a.asPath.length - b.asPath.length ||
        b.localPref - a.localPref ||
        a.nextHop.localeCompare(b.nextHop),
    );
  if (bgp.length > 0) {
    const route = bgp[0];
    return {
      type: 'bgp',
      interfaceId: route.interfaceId,
      nextHop: route.nextHop,
      bgpRoute: route,
    };
  }

  const ospf = (ospfRoutes ?? [])
    .filter((route) => ospfRouteMatches(route, destination))
    .sort((a, b) => b.prefix - a.prefix || a.metric - b.metric);
  if (ospf.length > 0) {
    const route = ospf[0];
    return {
      type: 'ospf',
      interfaceId: route.interfaceId,
      nextHop: route.nextHop,
      ospfRoute: route,
    };
  }

  const dynamic = (dynamicRoutes ?? [])
    .filter((route) => ripRouteMatches(route, destination))
    .sort((a, b) => b.prefix - a.prefix || a.metric - b.metric);
  if (dynamic.length > 0) {
    const route = dynamic[0];
    return {
      type: 'rip',
      interfaceId: route.interfaceId,
      nextHop: route.nextHop,
      dynamicRoute: route,
    };
  }

  const failover = device.config.wanFailover;
  if (failover?.enabled && links) {
    for (const interfaceId of [failover.primaryInterfaceId, failover.backupInterfaceId]) {
      if (!isInterfaceOperational(device, interfaceId, links)) continue;
      const iface = device.interfaces.find((item) => item.id === interfaceId);
      if (!iface?.gateway || !isValidIp(iface.gateway)) continue;
      return {
        type: 'default',
        interfaceId: iface.id,
        nextHop: iface.gateway,
        route: {
          id: 'wan-failover',
          destination: '0.0.0.0',
          prefix: 0,
          nextHop: iface.gateway,
          interfaceId: iface.id,
          metric: 1,
        },
      };
    }
  }
  return { type: 'none' };
}

function isPriorityTraffic(link: Link, protocol: string, port?: number): boolean {
  const qos = link.qos;
  if (!qos?.enabled || port === undefined) return false;
  if ((qos.criticalPorts ?? []).includes(port)) return true;
  if (!qos.voice) return false;
  if (port === 5060 || port === 5061) return true;
  return protocol === 'UDP' && port >= 16384 && port <= 32767;
}

function ruleMatches(value: string, ip: string): boolean {
  if (!value || value === 'any' || value === '*') return true;
  if (value.includes('/')) {
    const parsed = parseCidr(value);
    if (!parsed) return false;
    return ipInSubnet(ip, parsed.ip, parsed.prefix);
  }
  return value === ip;
}

function portMatches(rulePort: string | undefined, port: number | undefined): boolean {
  if (!rulePort || rulePort.trim() === '' || rulePort.trim() === 'any' || rulePort.trim() === '*') {
    return true;
  }
  if (port === undefined) return false;
  const tokens = rulePort
    .split(',')
    .map((t) => t.trim())
    .filter(Boolean);
  for (const token of tokens) {
    if (token.includes('-')) {
      const [startStr, endStr] = token.split('-');
      const start = Number(startStr);
      const end = Number(endStr);
      if (!Number.isNaN(start) && !Number.isNaN(end) && port >= start && port <= end) {
        return true;
      }
    } else if (Number(token) === port) {
      return true;
    }
  }
  return false;
}

export function findBlockingRule(
  device: Device,
  protocol: 'ICMP' | 'TCP' | 'UDP',
  sourceIp: string,
  destIp: string,
  port?: number,
): FirewallRule | null {
  const isFirewallDevice = device.type === 'firewall';
  if (!isFirewallDevice && !device.config.services.firewallEnabled) return null;
  for (const rule of device.config.firewallRules) {
    if (!rule.enabled || rule.action !== 'deny') continue;
    if (rule.protocol !== 'any' && rule.protocol.toUpperCase() !== protocol) continue;
    if (!ruleMatches(rule.source, sourceIp)) continue;
    if (!ruleMatches(rule.destination, destIp)) continue;
    if (!portMatches(rule.port, port)) continue;
    return rule;
  }
  return null;
}

/**
 * Puertos TCP/UDP que el dispositivo tiene realmente abiertos según sus
 * servicios habilitados. Permite que el motor rechace conexiones a servicios
 * apagados en lugar de asumir que todo destino responde.
 */
export function openServicePorts(device: Device): Map<number, string> {
  const ports = new Map<number, string>();
  const services = device.config.services;
  if (services.http.enabled) {
    ports.set(services.http.port, 'HTTP');
    if (services.http.httpsEnabled) ports.set(services.http.httpsPort ?? 443, 'HTTPS');
  }
  if (services.dns.enabled) ports.set(53, 'DNS');
  if (services.dhcp.enabled) ports.set(67, 'DHCP');
  if (services.database.enabled) ports.set(services.database.port, 'Base de datos');
  if (services.mail.enabled) {
    ports.set(services.mail.smtpPort, 'SMTP');
    ports.set(services.mail.imapPort, 'IMAP');
    ports.set(services.mail.pop3Port, 'POP3');
  }
  if (services.fileServer.enabled) ports.set(services.fileServer.port, 'Archivos');
  if (services.syslog.enabled) ports.set(514, 'Syslog');
  if (services.pbx.enabled) {
    ports.set(5060, 'SIP');
    ports.set(5061, 'SIP-TLS');
  }
  if (device.config.sshEnabled) ports.set(22, 'SSH');
  return ports;
}

export function servicePortStatus(
  device: Device,
  port: number,
): { open: boolean; label?: string } {
  const label = openServicePorts(device).get(port);
  return label ? { open: true, label } : { open: false };
}

function matchNatValue(value: string, ip: string): boolean {
  if (!value || value === 'any' || value === '*') return true;
  if (value.includes('/')) {
    const parsed = parseCidr(value);
    return parsed ? ipInSubnet(ip, parsed.ip, parsed.prefix) : false;
  }
  return value === ip;
}

function isPublicSimulationIp(ip: string): boolean {
  const value = ipToInt(ip);
  if (value === null) return false;
  const first = value >>> 24;
  const second = (value >>> 16) & 0xff;
  if (first === 0 || first === 10 || first === 127 || first >= 224) return false;
  if (first === 169 && second === 254) return false;
  if (first === 172 && second >= 16 && second <= 31) return false;
  if (first === 192 && second === 168) return false;
  if (first === 100 && second >= 64 && second <= 127) return false;
  return true;
}

export function findIspPublicTarget(ipInput: string, devices: Device[]): IspPublicTarget | null {
  const ip = ipInput.trim();
  if (!isPublicSimulationIp(ip)) return null;
  for (const cloud of devices) {
    if (cloud.type !== 'cloud') continue;
    const isp = cloud.config.services.isp;
    if (!isp) continue;
    if (isp.publicDns.trim() === ip) return { ip, kind: 'publicDns', cloud, isp };
    if (isp.natPool.trim() === ip) return { ip, kind: 'natPool', cloud, isp };
    if (isp.publicWebHosts.some((record) => record.type === 'A' && record.value.trim() === ip)) {
      return { ip, kind: 'host', cloud, isp };
    }
  }
  return null;
}

export function isIspPublicIp(ip: string, devices: Device[]): boolean {
  return findIspPublicTarget(ip, devices) !== null;
}

function sourceReachesGateway(
  source: Device,
  gateway: Device,
  devices: Device[],
  links: Link[],
): boolean {
  const sourceIface = ipOf(source)?.iface;
  if (!sourceIface?.ip) return false;
  if (
    sourceIface.gateway &&
    gateway.interfaces.some((iface) => iface.enabled && iface.ip === sourceIface.gateway)
  ) {
    return true;
  }
  if (!isRouterLike(source)) return false;
  const gatewayIp = ipOf(gateway)?.ip;
  if (!gatewayIp) return false;
  return (
    findRoute(source, gatewayIp, undefined, undefined, links).type !== 'none' &&
    findPath(source.id, gateway.id, devices, links) !== null
  );
}

function gatewayReachesCloud(
  gateway: Device,
  cloud: Device,
  devices: Device[],
  links: Link[],
): boolean {
  const cloudIp = ipOf(cloud)?.ip;
  if (!cloudIp) return false;
  const route = findRoute(gateway, cloudIp, undefined, undefined, links);
  if (route.type === 'none') return false;
  return findPath(gateway.id, cloud.id, devices, links) !== null;
}

function simulateIspPublicPacket(
  source: Device,
  publicTarget: IspPublicTarget,
  devices: Device[],
  links: Link[],
  options: SimulatePacketOptions,
): PacketResult {
  const protocol = options.protocol ?? 'ICMP';
  const port = options.port;
  const serviceLabel = options.serviceLabel;
  const protoDisplay =
    protocol === 'ICMP'
      ? serviceLabel || 'ICMP'
      : `${protocol}${port ? `:${port}` : ''}${serviceLabel ? ` ${serviceLabel}` : ''}`;
  const targetIp = publicTarget.ip;
  const steps: TraceStep[] = [];
  const sourceIface = selectSourceInterface(source, targetIp);

  if (!sourceIface?.ip) {
    steps.push(step('L3', 'Origen sin IP', `${source.name} no tiene una dirección IP válida.`, 'drop', source.id));
    return fail(steps, `${source.name} no tiene dirección IP configurada.`, source.id, targetIp, {
      protocol,
      port,
      serviceLabel,
      targetIp,
      targetCidr: `${targetIp}/32`,
      dropDeviceId: source.id,
      failureCategory: 'ip-config',
      statusLabel: 'RECHAZADO: Origen sin IP',
    });
  }

  const sourceIp = sourceIface.ip;
  const sourceCidr = `${sourceIp}/${prefixOf(sourceIface)}`;
  const baseExtra: FailExtra = {
    protocol,
    port,
    serviceLabel,
    sourceIp,
    sourceCidr,
    targetIp,
    targetCidr: `${targetIp}/32`,
  };

  steps.push(
    step(
      'L3',
      'Destino público simulado',
      `${targetIp} publicado por ${publicTarget.cloud.name} (${publicTarget.kind}).`,
      'ok',
      publicTarget.cloud.id,
    ),
  );

  const natGateways = devices.filter(
    (device) =>
      (device.type === 'router' || device.type === 'firewall') &&
      device.config.services.nat?.enabled &&
      device.config.services.nat.rules.some(
        (rule) => rule.enabled && matchNatValue(rule.insideLocal, sourceIp),
      ),
  );
  if (natGateways.length === 0) {
    steps.push(
      step(
        'L3',
        'Sin NAT hacia ISP',
        `Ningún router/firewall tiene NAT habilitado para ${sourceIp}.`,
        'drop',
        source.id,
      ),
    );
    return fail(
      steps,
      `No hay un router o firewall con NAT habilitado para traducir ${sourceIp} hacia ${targetIp}.`,
      source.id,
      targetIp,
      { ...baseExtra, failureCategory: 'other', statusLabel: 'RECHAZADO: Sin NAT hacia ISP' },
    );
  }

  const gateway = natGateways.find(
    (device) =>
      sourceReachesGateway(source, device, devices, links) &&
      gatewayReachesCloud(device, publicTarget.cloud, devices, links),
  );
  if (!gateway) {
    steps.push(
      step(
        'L3',
        'Sin ruta hacia ISP',
        `Ningún gateway con NAT tiene ruta operativa hacia ${publicTarget.cloud.name}.`,
        'drop',
        source.id,
      ),
    );
    return fail(
      steps,
      `El tráfico hacia ${targetIp} no encuentra un gateway con ruta hacia ${publicTarget.cloud.name}.`,
      source.id,
      targetIp,
      {
        ...baseExtra,
        failureCategory: 'no-route',
        statusLabel: 'RECHAZADO: Sin Ruta hacia ISP',
        icmpUnreachableFrom: natGateways[0]?.name,
      },
    );
  }

  const blockingRule = findBlockingRule(gateway, protocol, sourceIp, targetIp, port);
  if (blockingRule) {
    steps.push(
      step(
        'L4',
        'ACL / Firewall',
        `${gateway.name} bloquea ${protoDisplay} (${blockingRule.description || blockingRule.id}).`,
        'drop',
        gateway.id,
      ),
    );
    return fail(steps, `Bloqueado por Firewall en ${gateway.name}.`, source.id, targetIp, {
      ...baseExtra,
      failureCategory: 'firewall',
      statusLabel: 'RECHAZADO: Firewall/Puerto Cerrado',
    });
  }

  const natRule = gateway.config.services.nat.rules.find(
    (rule) => rule.enabled && matchNatValue(rule.insideLocal, sourceIp),
  )!;
  const sourcePath = findPath(source.id, gateway.id, devices, links)!;
  const ispPath = findPath(gateway.id, publicTarget.cloud.id, devices, links)!;
  const path: PathResult = {
    devices: [...sourcePath.devices, ...ispPath.devices.slice(1)],
    links: [...sourcePath.links, ...ispPath.links],
  };
  const cloudIp = ipOf(publicTarget.cloud)?.ip ?? targetIp;
  const route = findRoute(gateway, cloudIp, undefined, undefined, links);
  const routeText =
    route.type === 'connected'
      ? `ruta conectada a ${cloudIp}`
      : route.type === 'default'
        ? `ruta por defecto vía ${route.nextHop}`
        : `ruta ${route.type} hacia ${cloudIp}`;
  const translatedPort = protocol === 'ICMP' ? undefined : patPortFor(sourceIp, port);

  steps.push(
    step(
      'L1',
      'Enlaces al ISP',
      `${path.links.length} enlace(s) operativos hasta ${publicTarget.cloud.name}.`,
      'ok',
      gateway.id,
    ),
  );
  steps.push(
    step(
      'L3',
      natRule.type === 'pat' ? 'NAT PAT (overload)' : 'NAT estático (SNAT)',
      `${gateway.name}: ${sourceIp}${port ? `:${port}` : ''} → ${natRule.insideGlobal}${
        translatedPort ? `:${translatedPort}` : ''
      }`,
      'ok',
      gateway.id,
    ),
  );
  steps.push(
    step(
      'L3',
      `${gateway.name} (L3)`,
      `LPM: ${routeText} · origen ${natRule.insideGlobal} → destino ${targetIp}`,
      'ok',
      gateway.id,
    ),
  );
  steps.push(
    step(
      'L4',
      'Respuesta',
      protocol === 'ICMP'
        ? `ICMP Echo Reply ${targetIp} → ${sourceIp}`
        : `${protoDisplay} respuesta ${targetIp} → ${sourceIp}`,
      'ok',
      publicTarget.cloud.id,
    ),
  );

  return {
    success: true,
    steps,
    natTranslations: [
      {
        deviceId: gateway.id,
        deviceName: gateway.name,
        direction: 'snat',
        ruleType: natRule.type,
        originalIp: sourceIp,
        translatedIp: natRule.insideGlobal,
        originalPort: port,
        translatedPort,
      },
    ],
    rttMs: Number((18.5 + path.links.length * 11).toFixed(1)),
    pathDeviceIds: path.devices,
    pathLinkIds: path.links.map((link) => link.id),
    protocol,
    port,
    serviceLabel,
    sourceId: source.id,
    targetId: targetIp,
    sourceIp,
    sourceCidr,
    targetIp,
    targetCidr: `${targetIp}/32`,
    statusLabel: 'CONECTADO',
  };
}

function patPortFor(ip: string, port?: number): number {
  const base = (ipToInt(ip) ?? 0) + (port ?? 0);
  return 40000 + (Math.abs(base) % 20000);
}

function vlanOf(device: Device, iface: DeviceInterface): number | null {
  if (iface.mode === 'trunk') return null;
  if (typeof iface.vlan === 'number') return iface.vlan;
  if (isSwitch(device)) return 1;
  return null;
}

function switchHasVlan(device: Device, vlan: number): boolean {
  if (vlan === 1 && device.config.vlans.length === 0) return true;
  return device.config.vlans.some((v) => v.id === vlan);
}

function step(
  layer: TraceStep['layer'],
  title: string,
  detail: string,
  status: TraceStep['status'] = 'ok',
  deviceId?: string,
  linkId?: string,
): TraceStep {
  return {
    id: `step-${Math.random().toString(36).slice(2, 10)}`,
    layer,
    title,
    detail,
    status,
    deviceId,
    linkId,
  };
}

interface NatPlan {
  translations: NatTranslationTrace[];
  effectiveSourceIp: string;
  effectiveTargetIp: string;
  steps: TraceStep[];
}

function planNat(
  path: PathResult,
  source: Device,
  target: Device,
  sourceIp: string,
  targetIp: string,
  protocol: PacketResult['protocol'],
  port: number | undefined,
  devices: Device[],
): NatPlan {
  const translations: NatTranslationTrace[] = [];
  const steps: TraceStep[] = [];
  let effectiveSourceIp = sourceIp;
  let effectiveTargetIp = targetIp;

  for (const deviceId of path.devices) {
    if (deviceId === source.id || deviceId === target.id) continue;
    const device = getDevice(devices, deviceId);
    if (!device) continue;
    const nat = device.config.services.nat;
    if (!nat?.enabled) continue;

    for (const rule of nat.rules) {
      if (!rule.enabled) continue;
      if (rule.type === 'static') {
        if (matchNatValue(rule.insideLocal, effectiveSourceIp) && effectiveSourceIp !== rule.insideGlobal) {
          steps.push(
            step(
              'L3',
              'NAT estático (SNAT)',
              `${device.name}: ${effectiveSourceIp} → ${rule.insideGlobal}`,
              'ok',
              device.id,
            ),
          );
          translations.push({
            deviceId: device.id,
            deviceName: device.name,
            direction: 'snat',
            ruleType: 'static',
            originalIp: effectiveSourceIp,
            translatedIp: rule.insideGlobal,
          });
          effectiveSourceIp = rule.insideGlobal;
        }
        if (matchNatValue(rule.insideGlobal, effectiveTargetIp) && effectiveTargetIp !== rule.insideLocal) {
          steps.push(
            step(
              'L3',
              'NAT estático (DNAT)',
              `${device.name}: ${effectiveTargetIp} → ${rule.insideLocal}`,
              'ok',
              device.id,
            ),
          );
          translations.push({
            deviceId: device.id,
            deviceName: device.name,
            direction: 'dnat',
            ruleType: 'static',
            originalIp: effectiveTargetIp,
            translatedIp: rule.insideLocal,
          });
          effectiveTargetIp = rule.insideLocal;
        }
      } else if (matchNatValue(rule.insideLocal, effectiveSourceIp) && effectiveSourceIp !== rule.insideGlobal) {
        const translatedPort = protocol === 'ICMP' ? undefined : patPortFor(effectiveSourceIp, port);
        steps.push(
          step(
            'L3',
            'NAT PAT (overload)',
            `${device.name}: ${effectiveSourceIp}${port ? `:${port}` : ''} → ${rule.insideGlobal}${
              translatedPort ? `:${translatedPort}` : ''
            }`,
            'ok',
            device.id,
          ),
        );
        translations.push({
          deviceId: device.id,
          deviceName: device.name,
          direction: 'snat',
          ruleType: 'pat',
          originalIp: effectiveSourceIp,
          translatedIp: rule.insideGlobal,
          originalPort: port,
          translatedPort,
        });
        effectiveSourceIp = rule.insideGlobal;
      }
    }
  }

  return { translations, effectiveSourceIp, effectiveTargetIp, steps };
}

interface FailExtra {
  path?: PathResult;
  protocol?: PacketResult['protocol'];
  port?: number;
  serviceLabel?: string;
  sourceIp?: string;
  sourceCidr?: string;
  targetIp?: string;
  targetCidr?: string;
  dropDeviceId?: string;
  dropLinkId?: string;
  failureCategory?: PacketFailureCategory;
  statusLabel?: string;
  icmpUnreachableFrom?: string;
  natTranslations?: NatTranslationTrace[];
}

function fail(
  steps: TraceStep[],
  diagnosis: string,
  sourceId: string,
  targetId: string,
  extra: FailExtra = {},
): PacketResult {
  return {
    success: false,
    steps,
    natTranslations: extra.natTranslations,
    diagnosis,
    pathDeviceIds: extra.path?.devices ?? [sourceId],
    pathLinkIds: extra.path?.links.map((l) => l.id) ?? [],
    protocol: extra.protocol ?? 'ICMP',
    port: extra.port,
    serviceLabel: extra.serviceLabel,
    sourceId,
    targetId,
    sourceIp: extra.sourceIp,
    sourceCidr: extra.sourceCidr,
    targetIp: extra.targetIp,
    targetCidr: extra.targetCidr,
    dropDeviceId: extra.dropDeviceId,
    dropLinkId: extra.dropLinkId,
    failureCategory: extra.failureCategory ?? 'other',
    statusLabel: extra.statusLabel ?? 'RECHAZADO',
    icmpUnreachableFrom: extra.icmpUnreachableFrom,
  };
}

export function simulatePacket(
  sourceId: string,
  targetId: string,
  devices: Device[],
  links: Link[],
  options: SimulatePacketOptions = {},
): PacketResult {
  const protocol = options.protocol ?? 'ICMP';
  const port = options.port;
  const serviceLabel = options.serviceLabel;
  const respectPacketLoss = options.respectPacketLoss ?? true;
  const protoDisplay =
    protocol === 'ICMP'
      ? serviceLabel || 'ICMP'
      : `${protocol}${port ? `:${port}` : ''}${serviceLabel ? ` ${serviceLabel}` : ''}`;

  const steps: TraceStep[] = [];
  const stp = computeSpanningTree(devices, links);
  const blockedLinks = new Set(stp.blockedLinkIds);
  const ripTables: RipTables = computeRipTables(devices, links);
  const ospfTables: OspfTables = computeOspfTables(devices, links);
  const bgpTables: BgpTables = computeBgpTables(devices, links, ospfTables, ripTables);
  const source = getDevice(devices, sourceId);
  const target = getDevice(devices, targetId);

  if (!source) {
    return fail(steps, 'El dispositivo de origen no existe.', sourceId, targetId, {
      protocol,
      port,
      serviceLabel,
      failureCategory: 'ip-config',
      statusLabel: 'RECHAZADO: Origen inexistente',
    });
  }
  if (!target) {
    const publicTarget = findIspPublicTarget(targetId, devices);
    if (publicTarget) {
      return simulateIspPublicPacket(source, publicTarget, devices, links, {
        protocol,
        port,
        serviceLabel,
        respectPacketLoss,
      });
    }
    return fail(steps, 'El dispositivo de destino no existe.', sourceId, targetId, {
      protocol,
      port,
      serviceLabel,
      dropDeviceId: source.id,
      failureCategory: 'ip-config',
      statusLabel: 'RECHAZADO: Destino inexistente',
    });
  }

  const targetIpInfo = ipOf(target);
  const sourceIface = targetIpInfo ? selectSourceInterface(source, targetIpInfo.ip) : ipOf(source)?.iface ?? null;

  if (source.id === target.id) {
    const selfIp = sourceIface?.ip ?? '127.0.0.1';
    const selfPrefix = sourceIface ? prefixOf(sourceIface) : 8;
    const selfNet = sourceIface?.ip ? networkInt(sourceIface.ip, selfPrefix) : null;
    const selfCidr = selfNet !== null ? `${intToIp(selfNet)}/${selfPrefix}` : '127.0.0.0/8';
    steps.push(step('L3', 'Origen = Destino', `Tráfico ${protoDisplay} local (loopback ${selfIp}).`, 'ok', source.id));
    return {
      success: true,
      steps,
      rttMs: 0.1,
      pathDeviceIds: [source.id],
      pathLinkIds: [],
      protocol,
      port,
      serviceLabel,
      sourceId,
      targetId,
      sourceIp: selfIp,
      sourceCidr: selfCidr,
      targetIp: selfIp,
      targetCidr: selfCidr,
      statusLabel: 'CONECTADO',
    };
  }

  if (!targetIpInfo) {
    steps.push(step('L3', 'Destino sin IP', `${target.name} no tiene una dirección IP válida.`, 'drop', target.id));
    return fail(
      steps,
      `${target.name} no tiene dirección IP configurada. Asigna una IP estática o habilita DHCP.`,
      sourceId,
      targetId,
      {
        protocol,
        port,
        serviceLabel,
        dropDeviceId: target.id,
        failureCategory: 'ip-config',
        statusLabel: 'RECHAZADO: Destino sin IP',
      },
    );
  }

  if (!sourceIface || !sourceIface.ip) {
    steps.push(step('L3', 'Origen sin IP', `${source.name} no tiene una dirección IP válida.`, 'drop', source.id));
    return fail(
      steps,
      `${source.name} no tiene dirección IP configurada. Asigna una IP estática o habilita DHCP.`,
      sourceId,
      targetId,
      {
        protocol,
        port,
        serviceLabel,
        targetIp: targetIpInfo.ip,
        dropDeviceId: source.id,
        failureCategory: 'ip-config',
        statusLabel: 'RECHAZADO: Origen sin IP',
      },
    );
  }

  if (protocol !== 'ICMP' && typeof port === 'number') {
    const service = servicePortStatus(target, port);
    if (!service.open) {
      const reason = `RECHAZADO (Puerto cerrado): ${target.name} (${targetIpInfo.ip}) no tiene ningún servicio escuchando en ${protocol}:${port}. Se devuelve RST / ICMP Port Unreachable.`;
      steps.push(step('L4', 'Puerto cerrado', reason, 'drop', target.id));
      return fail(steps, reason, sourceId, targetId, {
        protocol,
        port,
        serviceLabel,
        targetIp: targetIpInfo.ip,
        targetCidr: `${targetIpInfo.ip}/${prefixOf(targetIpInfo.iface)}`,
        dropDeviceId: target.id,
        failureCategory: 'port-closed',
        statusLabel: 'RECHAZADO: Puerto Cerrado',
      });
    }
    steps.push(
      step(
        'L4',
        'Servicio disponible',
        `${target.name} escucha ${service.label ?? protocol} en ${protocol}:${port}.`,
        'ok',
        target.id,
      ),
    );
  }

  const sourceIp = sourceIface.ip;
  const sourcePrefix = prefixOf(sourceIface);
  const targetPrefix = prefixOf(targetIpInfo.iface);
  const segment = evaluateSameSegment(sourceIp, sourcePrefix, targetIpInfo.ip, targetPrefix);
  const sourceCidr = segment?.sourceCidr ?? `${sourceIp}/${sourcePrefix}`;
  const targetCidr = segment?.targetCidr ?? `${targetIpInfo.ip}/${targetPrefix}`;

  const baseExtra: FailExtra = {
    protocol,
    port,
    serviceLabel,
    sourceIp,
    sourceCidr,
    targetIp: targetIpInfo.ip,
    targetCidr,
  };

  steps.push(
    step(
      'L1',
      'Capa física',
      `${source.name} · ${sourceIface.name} up · ${sourceIface.speed} · ${protoDisplay}`,
      'ok',
      source.id,
    ),
  );

  const conflicts = detectIpConflicts(devices);
  const sourceConflict = conflicts.find((c) => c.ip === sourceIp);
  const targetConflict = conflicts.find((c) => c.ip === targetIpInfo.ip);
  if (sourceConflict) {
    steps.push(step('L3', 'Conflicto de IP', `La IP ${sourceIp} está duplicada en la red.`, 'drop', source.id));
    return fail(
      steps,
      `Conflicto de IP: ${sourceIp} está asignada a más de un equipo. Corrige la duplicidad para restaurar la conectividad.`,
      sourceId,
      targetId,
      { ...baseExtra, dropDeviceId: source.id, failureCategory: 'ip-config', statusLabel: 'RECHAZADO: Conflicto IP' },
    );
  }
  if (targetConflict) {
    steps.push(step('L3', 'Conflicto de IP en destino', `La IP ${targetIpInfo.ip} está duplicada.`, 'drop', target.id));
    return fail(
      steps,
      `Conflicto de IP: ${targetIpInfo.ip} está duplicada. ${target.name} no puede responder de forma fiable.`,
      sourceId,
      targetId,
      { ...baseExtra, dropDeviceId: target.id, failureCategory: 'ip-config', statusLabel: 'RECHAZADO: Conflicto IP' },
    );
  }
  if (sourceIp.startsWith('169.254.')) {
    steps.push(step('L3', 'APIPA detectada', `${source.name} usa ${sourceIp} (169.254.0.0/16).`, 'drop', source.id));
    return fail(
      steps,
      `${source.name} tiene una dirección APIPA ${sourceIp}. No obtuvo respuesta DHCP; verifica el servidor DHCP y el enlace.`,
      sourceId,
      targetId,
      { ...baseExtra, dropDeviceId: source.id, failureCategory: 'ip-config', statusLabel: 'RECHAZADO: APIPA en origen' },
    );
  }
  if (targetIpInfo.ip.startsWith('169.254.')) {
    steps.push(step('L3', 'APIPA en destino', `${target.name} usa ${targetIpInfo.ip}.`, 'drop', target.id));
    return fail(
      steps,
      `${target.name} tiene una dirección APIPA ${targetIpInfo.ip}; el destino no es alcanzable de forma estable.`,
      sourceId,
      targetId,
      { ...baseExtra, dropDeviceId: target.id, failureCategory: 'ip-config', statusLabel: 'RECHAZADO: APIPA en destino' },
    );
  }

  // =========================================================================
  // VALIDACIÓN ESTRICTA DE SEGMENTACIÓN Y MÁSCARAS (AND bit a bit)
  // =========================================================================
  const sameSegment = segment ? segment.sameSegment : ipInSubnet(targetIpInfo.ip, sourceIp, sourcePrefix);
  const sourceThinksLocal = segment ? segment.sourceThinksLocal : sameSegment;

  steps.push(
    step(
      'L3',
      'Evaluación de segmento (AND máscara)',
      sameSegment
        ? `Origen ${sourceIp} (${sourceCidr}) y destino ${targetIpInfo.ip} (${targetCidr}) pertenecen al MISMO segmento.`
        : `Origen ${sourceIp} (${sourceCidr}) y destino ${targetIpInfo.ip} (${targetCidr}) están en DIFERENTES segmentos.`,
      sameSegment ? 'ok' : 'warn',
      source.id,
    ),
  );

  if (!sourceThinksLocal && !isRouterLike(source)) {
    const gw = sourceIface.gateway;
    const gwValid = Boolean(gw && isValidIp(gw) && ipInSubnet(gw, sourceIp, sourcePrefix));
    if (!gwValid) {
      const reason = `RECHAZADO (Fuera de segmento): La IP destino ${targetIpInfo.ip} no pertenece a la subred ${sourceCidr} y el equipo no tiene un Default Gateway válido para enrutar fuera de su segmento.`;
      steps.push(step('L3', 'Rechazado en origen (Fuera de segmento)', reason, 'drop', source.id));
      return fail(steps, reason, sourceId, targetId, {
        ...baseExtra,
        dropDeviceId: source.id,
        failureCategory: gw ? 'invalid-gateway' : 'segment-no-gateway',
        statusLabel: 'RECHAZADO: Diferente Segmento sin Gateway',
      });
    }
    steps.push(
      step('L3', 'Enrutamiento vía Default Gateway', `${source.name} enviará el tráfico ${protoDisplay} a su gateway ${gw}.`, 'ok', source.id),
    );
  }

  if (!sameSegment && sourceThinksLocal && !isRouterLike(source)) {
    // Mismatch de máscara entre origen y destino
    const gw = sourceIface.gateway;
    const gwValid = Boolean(gw && isValidIp(gw) && ipInSubnet(gw, sourceIp, sourcePrefix));
    if (!gwValid) {
      const reason = `RECHAZADO (Fuera de segmento): La IP destino ${targetIpInfo.ip} pertenece a ${targetCidr} (máscara distinta a ${sourceCidr}) y el equipo no tiene un Default Gateway válido para enrutar fuera de su segmento.`;
      steps.push(step('L3', 'Conflicto de máscara / segmento', reason, 'drop', source.id));
      return fail(steps, reason, sourceId, targetId, {
        ...baseExtra,
        dropDeviceId: source.id,
        failureCategory: 'segment-no-gateway',
        statusLabel: 'RECHAZADO: Diferente Segmento sin Gateway',
      });
    }
  }

  const srcBlock = findBlockingRule(source, protocol, sourceIp, targetIpInfo.ip, port);
  if (srcBlock) {
    steps.push(
      step('L4', 'Firewall local', `Regla DENY en ${source.name}: ${srcBlock.description || srcBlock.id}`, 'drop', source.id),
    );
    return fail(
      steps,
      `Bloqueado por Firewall local en ${source.name}: una regla ACL deniega el tráfico ${protoDisplay} hacia ${targetIpInfo.ip}.`,
      sourceId,
      targetId,
      {
        ...baseExtra,
        dropDeviceId: source.id,
        failureCategory: 'firewall',
        statusLabel: 'RECHAZADO: Firewall/Puerto Cerrado',
      },
    );
  }

  const path = findPath(sourceId, targetId, devices, links, true, true, blockedLinks);
  if (!path) {
    // ¿Existe un camino físico operativo ignorando VLANs? -> VLAN Aislada sin Inter-VLAN Routing!
    const operationalNoVlan = findPath(sourceId, targetId, devices, links, true, false, blockedLinks);
    if (operationalNoVlan) {
      const swNode = operationalNoVlan.devices
        .map((id) => getDevice(devices, id))
        .find((d) => d && isSwitch(d));
      const routerNode = operationalNoVlan.devices
        .map((id) => getDevice(devices, id))
        .find((d) => d && isRouterLike(d));
      const dropNode = routerNode ?? swNode ?? source;
      const reason = routerNode
        ? `ICMP Destination Unreachable desde ${routerNode.name}: Las interfaces están en VLANs aisladas sin Inter-VLAN Routing operativo.`
        : `RECHAZADO (VLAN Aislada): Existe enlace físico entre ${source.name} y ${target.name}, pero están en VLANs aisladas sin puerto Trunk o Inter-VLAN Routing.`;
      steps.push(step('L2', 'VLAN Aislada', reason, 'drop', dropNode.id));
      return fail(steps, reason, sourceId, targetId, {
        ...baseExtra,
        path: operationalNoVlan,
        dropDeviceId: dropNode.id,
        failureCategory: 'vlan-isolated',
        statusLabel: 'RECHAZADO: VLAN Aislada',
        icmpUnreachableFrom: routerNode?.name,
      });
    }

    const physical = findPath(sourceId, targetId, devices, links, false, false, blockedLinks);
    if (physical) {
      const broken = physical.links.find((link) => {
        const endpoints = linkEndpoints(link, devices);
        return (
          link.status !== 'up' ||
          !endpoints ||
          !endpoints.sourceIface.enabled ||
          !endpoints.targetIface.enabled
        );
      });
      if (broken) {
        const endpoints = linkEndpoints(broken, devices);
        const downIface = endpoints
          ? !endpoints.sourceIface.enabled
            ? `${endpoints.source.name} ${endpoints.sourceIface.name}`
            : !endpoints.targetIface.enabled
              ? `${endpoints.target.name} ${endpoints.targetIface.name}`
              : null
          : null;
        const reason = downIface
          ? `Puerto ${downIface} apagado (shutdown).`
          : `El enlace ${endpoints?.source.name ?? ''} ↔ ${endpoints?.target.name ?? ''} está caído.`;
        steps.push(step('L1', 'Enlace caído', reason, 'drop', undefined, broken.id));
        return fail(steps, reason, sourceId, targetId, {
          ...baseExtra,
          path: physical,
          dropLinkId: broken.id,
          failureCategory: 'link-down',
          statusLabel: 'RECHAZADO: Enlace Caído',
        });
      }
    }
    steps.push(step('L1', 'Sin camino físico', 'No existe un enlace operativo entre origen y destino.', 'drop', source.id));
    return fail(
      steps,
      `No hay un camino físico operativo entre ${source.name} y ${target.name}. Conecta los equipos o revisa el cableado.`,
      sourceId,
      targetId,
      {
        ...baseExtra,
        dropDeviceId: source.id,
        failureCategory: 'link-down',
        statusLabel: 'RECHAZADO: Sin Enlace Físico',
      },
    );
  }

  if (stp.blockedLinkIds.length > 0) {
    const rootName = stp.rootBridgeId
      ? (getDevice(devices, stp.rootBridgeId)?.name ?? stp.rootBridgeId)
      : '—';
    steps.push(
      step(
        'L2',
        'Spanning Tree (STP)',
        `${stp.blockedLinkIds.length} enlace(s) redundante(s) bloqueado(s) · root bridge ${rootName}`,
        'ok',
        stp.rootBridgeId ?? undefined,
      ),
    );
  }

  const natPlan = planNat(path, source, target, sourceIp, targetIpInfo.ip, protocol, port, devices);

  const transitDevices = path.devices.slice(1, -1);
  const hasRouterTransit = transitDevices.some((id) => {
    const d = getDevice(devices, id);
    return d ? isRouterLike(d) : false;
  });
  if (!sameSegment && !isRouterLike(source) && !isRouterLike(target) && !hasRouterTransit) {
    const reason = `RECHAZADO (Sin Router L3): El destino ${targetIpInfo.ip} (${targetCidr}) está en otra subred respecto a ${sourceCidr} y no existe ningún Router o Switch L3 en el camino.`;
    steps.push(step('L3', 'Sin router L3 en el camino', reason, 'drop', source.id));
    return fail(steps, reason, sourceId, targetId, {
      ...baseExtra,
      path,
      dropDeviceId: source.id,
      failureCategory: 'no-route',
      statusLabel: 'RECHAZADO: Diferente Segmento sin Router',
    });
  }

  if (!sameSegment && !isRouterLike(target)) {
    const dstGw = targetIpInfo.iface.gateway;
    if (!dstGw || !isValidIp(dstGw) || !ipInSubnet(dstGw, targetIpInfo.ip, targetPrefix)) {
      const reason = `RECHAZADO (Retorno sin Gateway): El paquete llegó a ${target.name} (${targetCidr}), pero el destino no tiene un Default Gateway válido para responder hacia ${sourceCidr}.`;
      steps.push(step('L3', 'Gateway de retorno inválido', reason, 'drop', target.id));
      return fail(steps, reason, sourceId, targetId, {
        ...baseExtra,
        path,
        dropDeviceId: target.id,
        failureCategory: 'invalid-gateway',
        statusLabel: 'RECHAZADO: Destino sin Gateway',
      });
    }
  }

  // Evaluar cada enlace del camino: capa física, VLANs, latencia y PACKET LOSS
  let totalLatencyMs = 0;

  for (const link of path.links) {
    const endpoints = linkEndpoints(link, devices);
    if (!endpoints) {
      steps.push(step('L1', 'Enlace inválido', 'El enlace apunta a interfaces inexistentes.', 'drop', undefined, link.id));
      return fail(steps, 'Enlace con interfaces inválidas. Elimínalo y vuelve a conectar.', sourceId, targetId, {
        ...baseExtra,
        path,
        dropLinkId: link.id,
        failureCategory: 'link-down',
        statusLabel: 'RECHAZADO: Enlace Inválido',
      });
    }
    if (link.media === 'console') {
      steps.push(step('L1', 'Cable consola', 'El cable consola no transporta tráfico de datos.', 'drop', undefined, link.id));
      return fail(
        steps,
        `El enlace ${endpoints.source.name} ↔ ${endpoints.target.name} usa cable de consola. Usa un cable de red (Cat6/fibra).`,
        sourceId,
        targetId,
        {
          ...baseExtra,
          path,
          dropLinkId: link.id,
          failureCategory: 'link-down',
          statusLabel: 'RECHAZADO: Cable Consola',
        },
      );
    }
    if (link.media === 'cat6' && link.lengthM > 100) {
      steps.push(
        step('L1', 'Distancia excedida', `UTP Cat6 de ${link.lengthM} m supera el límite de 100 m.`, 'drop', undefined, link.id),
      );
      return fail(
        steps,
        `Cable UTP Cat6 de ${link.lengthM} m excede los 100 m permitidos en ${endpoints.source.name} ↔ ${endpoints.target.name}. Usa fibra o agrega un switch intermedio.`,
        sourceId,
        targetId,
        {
          ...baseExtra,
          path,
          dropLinkId: link.id,
          failureCategory: 'link-down',
          statusLabel: 'RECHAZADO: Distancia Cat6 > 100m',
        },
      );
    }
    if (link.media === 'serial' && (!isRouterLike(endpoints.source) || !isRouterLike(endpoints.target))) {
      steps.push(step('L1', 'Serial inválido', 'El enlace serial requiere routers en ambos extremos.', 'drop', undefined, link.id));
      return fail(
        steps,
        `Enlace serial inválido entre ${endpoints.source.name} y ${endpoints.target.name}. Conecta routers con interfaces seriales.`,
        sourceId,
        targetId,
        {
          ...baseExtra,
          path,
          dropLinkId: link.id,
          failureCategory: 'link-down',
          statusLabel: 'RECHAZADO: Serial Inválido',
        },
      );
    }

    const sourceVlan = vlanOf(endpoints.source, endpoints.sourceIface);
    const targetVlan = vlanOf(endpoints.target, endpoints.targetIface);
    if (
      isSwitch(endpoints.source) &&
      isSwitch(endpoints.target) &&
      sourceVlan !== null &&
      targetVlan !== null &&
      sourceVlan !== targetVlan
    ) {
      steps.push(
        step(
          'L2',
          'VLAN mismatch',
          `${endpoints.source.name} usa VLAN ${sourceVlan} y ${endpoints.target.name} usa VLAN ${targetVlan}.`,
          'drop',
          undefined,
          link.id,
        ),
      );
      return fail(
        steps,
        `VLAN mismatch entre ${endpoints.source.name} (VLAN ${sourceVlan}) y ${endpoints.target.name} (VLAN ${targetVlan}). Configura un puerto trunk o iguala las VLAN de acceso.`,
        sourceId,
        targetId,
        {
          ...baseExtra,
          path,
          dropLinkId: link.id,
          failureCategory: 'vlan-isolated',
          statusLabel: 'RECHAZADO: VLAN Aislada',
        },
      );
    }

    if (isSwitch(endpoints.source) && sourceVlan !== null && !switchHasVlan(endpoints.source, sourceVlan)) {
      steps.push(step('L2', 'VLAN inexistente', `${endpoints.source.name} no tiene creada la VLAN ${sourceVlan}.`, 'drop', endpoints.source.id, link.id));
      return fail(
        steps,
        `La VLAN ${sourceVlan} no está configurada en ${endpoints.source.name}. Créala antes de asignarla al puerto.`,
        sourceId,
        targetId,
        {
          ...baseExtra,
          path,
          dropDeviceId: endpoints.source.id,
          dropLinkId: link.id,
          failureCategory: 'vlan-isolated',
          statusLabel: 'RECHAZADO: VLAN Aislada',
        },
      );
    }
    if (isSwitch(endpoints.target) && targetVlan !== null && !switchHasVlan(endpoints.target, targetVlan)) {
      steps.push(step('L2', 'VLAN inexistente', `${endpoints.target.name} no tiene creada la VLAN ${targetVlan}.`, 'drop', endpoints.target.id, link.id));
      return fail(
        steps,
        `La VLAN ${targetVlan} no está configurada en ${endpoints.target.name}. Créala antes de asignarla al puerto.`,
        sourceId,
        targetId,
        {
          ...baseExtra,
          path,
          dropDeviceId: endpoints.target.id,
          dropLinkId: link.id,
          failureCategory: 'vlan-isolated',
          statusLabel: 'RECHAZADO: VLAN Aislada',
        },
      );
    }

    // Simulación de pérdida de paquetes (Packet Loss) por enlace
    const priorityTraffic = isPriorityTraffic(link, protocol, port);
    const lossPct = Math.max(
      0,
      Math.min(100, (link.packetLossPercent ?? 0) * (priorityTraffic ? 0.2 : 1)),
    );
    const linkLatency = defaultLinkLatencyMs(link, devices);
    const jitter = respectPacketLoss ? (Math.random() - 0.5) * Math.max(0.4, linkLatency * 0.16) : 0;
    const bw = defaultLinkBandwidthMbps(link);
    // 1000 bytes útiles (ICMP/payload medio) serializados a la velocidad del enlace.
    const serializationMs =
      ((8000 / (bw * 1_000_000)) * 1000) * (priorityTraffic ? 0.25 : 1);
    const effectiveLatency = Math.max(0.2, linkLatency + jitter + serializationMs);
    totalLatencyMs += effectiveLatency;

    if (respectPacketLoss && lossPct > 0 && Math.random() * 100 < lossPct) {
      const lossMsg = `PERDIDO (Timeout): Paquete descartado en el enlace ${endpoints.source.name} ↔ ${endpoints.target.name} por pérdida de enlace (${lossPct}% packet loss).`;
      steps.push(step('L1', 'Pérdida de paquete (Packet Loss)', lossMsg, 'drop', undefined, link.id));
      return fail(steps, lossMsg, sourceId, targetId, {
        ...baseExtra,
        path,
        dropLinkId: link.id,
        failureCategory: 'packet-loss',
        statusLabel: 'PERDIDO (Timeout)',
      });
    }

    steps.push(
      step(
        'L1',
        'Enlace',
        `${endpoints.source.name}:${endpoints.sourceIface.name} → ${endpoints.target.name}:${endpoints.targetIface.name} · ${link.media.toUpperCase()} ${link.lengthM} m · ${effectiveLatency.toFixed(1)} ms · ${bw} Mbps${serializationMs >= 0.01 ? ` · serialización ${serializationMs.toFixed(2)} ms` : ''}${lossPct > 0 ? ` · loss ${lossPct.toFixed(1)}%` : ''}${priorityTraffic ? ' · QoS EF (priority queue)' : ''}`,
        'ok',
        undefined,
        link.id,
      ),
    );
    if (isSwitch(endpoints.source) || isSwitch(endpoints.target)) {
      const vlan = sourceVlan ?? targetVlan ?? 1;
      steps.push(
        step(
          'L2',
          'Conmutación 802.1Q',
          `MAC learning · dominio VLAN ${vlan}${sourceVlan === null || targetVlan === null ? ' (trunk 802.1Q)' : ''}`,
          'ok',
          undefined,
          link.id,
        ),
      );
    }
  }

  if (natPlan.steps.length > 0) {
    steps.push(...natPlan.steps);
  }

  steps.push(
    step(
      'L2',
      'ARP resuelto',
      sameSegment
        ? `${source.name} resuelve por ARP la MAC de ${targetIpInfo.ip} (${targetIpInfo.iface.mac}).`
        : `${source.name} resuelve por ARP la MAC de su gateway ${sourceIface.gateway ?? 'L3'}.`,
      'ok',
      source.id,
    ),
  );

  for (const deviceId of path.devices) {
    if (deviceId === sourceId) continue;
    const device = getDevice(devices, deviceId);
    if (!device) continue;

    if (isSwitch(device) && !isRouterLike(device)) {
      const vlansOnPath = path.links
        .filter((l) => l.source === device.id || l.target === device.id)
        .map((l) => {
          const endpoints = linkEndpoints(l, devices);
          if (!endpoints) return null;
          const iface = endpoints.source.id === device.id ? endpoints.sourceIface : endpoints.targetIface;
          return vlanOf(device, iface);
        })
        .filter((v): v is number => v !== null);
      const summary = vlansOnPath.length ? vlansOnPath.join(', ') : 'trunk';
      steps.push(
        step('L2', `${device.name} (switch)`, `Reenvía la trama por la tabla MAC · VLAN ${summary}`, 'ok', device.id),
      );
      continue;
    }

    if (isRouterLike(device) && device.id !== targetId) {
      const routeTarget = natPlan.effectiveTargetIp;
      const route = findRoute(
        device,
        routeTarget,
        ripTables[device.id],
        ospfTables[device.id],
        links,
        bgpTables[device.id],
      );
      if (route.type === 'none') {
        const unreachableMsg = `ICMP Destination Unreachable desde ${device.name}: No tiene ruta hacia el segmento ${targetCidr}. Agrega una ruta estática o gateway por defecto.`;
        steps.push(step('L3', 'ICMP Destination Unreachable', unreachableMsg, 'drop', device.id));
        return fail(steps, unreachableMsg, sourceId, targetId, {
          ...baseExtra,
          path,
          dropDeviceId: device.id,
          failureCategory: 'no-route',
          statusLabel: 'RECHAZADO: Sin Ruta (ICMP Unreachable)',
          icmpUnreachableFrom: device.name,
          natTranslations: natPlan.translations,
        });
      }
      const rule = findBlockingRule(device, protocol, natPlan.effectiveSourceIp, natPlan.effectiveTargetIp, port);
      if (rule) {
        steps.push(
          step(
            'L4',
            'ACL / Firewall',
            `${device.name} bloquea ${protoDisplay} (${rule.description || 'regla DENY'}).`,
            'drop',
            device.id,
          ),
        );
        return fail(
          steps,
          `Bloqueado por Firewall en ${device.name}: la regla ACL deniega ${protoDisplay} de ${natPlan.effectiveSourceIp} hacia ${natPlan.effectiveTargetIp}.`,
          sourceId,
          targetId,
          {
            ...baseExtra,
            path,
            dropDeviceId: device.id,
            failureCategory: 'firewall',
            statusLabel: 'RECHAZADO: Firewall/Puerto Cerrado',
            natTranslations: natPlan.translations,
          },
        );
      }
      const routeText =
        route.type === 'connected'
          ? 'ruta conectada'
          : route.type === 'default'
            ? `ruta por defecto vía ${route.nextHop}`
            : route.type === 'bgp'
              ? `BGP ${route.bgpRoute?.destination}/${route.bgpRoute?.prefix} vía ${route.nextHop} (AS-PATH ${route.bgpRoute?.asPath.join(' ') || '—'})`
              : route.type === 'ospf'
                ? `OSPF ${route.ospfRoute?.destination}/${route.ospfRoute?.prefix} vía ${route.nextHop} (cost ${route.ospfRoute?.cost})`
                : route.type === 'rip'
                  ? `RIP ${route.dynamicRoute?.destination}/${route.dynamicRoute?.prefix} vía ${route.nextHop} (métrica ${route.dynamicRoute?.metric})`
                  : `ruta estática ${route.route?.destination}/${route.route?.prefix} vía ${route.nextHop}`;
      steps.push(
        step(
          'L3',
          `${device.name} (L3)`,
          `LPM: ${routeText} · TTL decrementado · origen ${natPlan.effectiveSourceIp} → destino ${routeTarget}`,
          'ok',
          device.id,
        ),
      );
    }
  }

  // Evaluar firewall en destino
  const dstBlock = findBlockingRule(target, protocol, natPlan.effectiveSourceIp, natPlan.effectiveTargetIp, port);
  if (dstBlock) {
    steps.push(
      step(
        'L4',
        'Firewall de destino',
        `Regla DENY en ${target.name}: ${dstBlock.description || 'tráfico entrante denegado'}`,
        'drop',
        target.id,
      ),
    );
    return fail(
      steps,
      `Bloqueado por Firewall local en ${target.name}: la ACL de entrada deniega ${protoDisplay} desde ${natPlan.effectiveSourceIp}.`,
      sourceId,
      targetId,
      {
        ...baseExtra,
        path,
        dropDeviceId: target.id,
        failureCategory: 'firewall',
        statusLabel: 'RECHAZADO: Firewall/Puerto Cerrado',
        natTranslations: natPlan.translations,
      },
    );
  }

  const ttl = Math.max(1, 128 - path.devices.length);
  steps.push(
    step(
      'L3',
      'Entrega final',
      `${protoDisplay} entregado a ${target.name} (${targetIpInfo.ip}) · TTL ${ttl}`,
      'ok',
      target.id,
    ),
  );
  steps.push(
    step(
      'L4',
      'Respuesta',
      protocol === 'ICMP'
        ? `ICMP Echo Reply ${targetIpInfo.ip} → ${sourceIp}`
        : `${protoDisplay} ACK/Respuesta ${targetIpInfo.ip} → ${sourceIp}`,
      'ok',
      target.id,
    ),
  );

  // RTT ida y vuelta (2x latencia de enlaces + overhead de procesamiento por salto)
  const rtt = Number(Math.max(0.2, totalLatencyMs * 2 + path.devices.length * 0.25).toFixed(1));

  return {
    success: true,
    steps,
    natTranslations: natPlan.translations,
    rttMs: rtt,
    pathDeviceIds: path.devices,
    pathLinkIds: path.links.map((l) => l.id),
    protocol,
    port,
    serviceLabel,
    sourceId,
    targetId,
    sourceIp,
    sourceCidr,
    targetIp: targetIpInfo.ip,
    targetCidr,
    statusLabel: 'CONECTADO',
  };
}

export function simulatePublicIpPing(
  sourceId: string,
  targetIp: string,
  devices: Device[],
  links: Link[],
): PacketResult {
  return simulatePacket(sourceId, targetIp, devices, links, {
    protocol: 'ICMP',
    respectPacketLoss: false,
  });
}

export function simulatePing(
  sourceId: string,
  targetId: string,
  devices: Device[],
  links: Link[],
  protocol: PacketResult['protocol'] = 'ICMP',
): PacketResult {
  return simulatePacket(sourceId, targetId, devices, links, { protocol, respectPacketLoss: true });
}

export function simulatePingBurst(
  sourceId: string,
  targetId: string,
  devices: Device[],
  links: Link[],
  count = 4,
): PingBurstResult {
  const safeCount = Math.max(1, Math.min(50, Math.floor(count)));
  const results: PacketResult[] = [];
  for (let i = 0; i < safeCount; i += 1) {
    results.push(simulatePacket(sourceId, targetId, devices, links, { protocol: 'ICMP', respectPacketLoss: true }));
  }
  const receivedResults = results.filter((r) => r.success);
  const sent = results.length;
  const received = receivedResults.length;
  const lost = sent - received;
  const lossPercent = Math.round((lost / sent) * 100);
  const rtts = receivedResults.map((r) => r.rttMs ?? 1);
  const minMs = rtts.length ? Number(Math.min(...rtts).toFixed(1)) : 0;
  const maxMs = rtts.length ? Number(Math.max(...rtts).toFixed(1)) : 0;
  const avgMs = rtts.length
    ? Number((rtts.reduce((acc, v) => acc + v, 0) / rtts.length).toFixed(1))
    : 0;

  const summary =
    received > 0
      ? `Enviados = ${sent}, Recibidos = ${received}, Perdidos = ${lost} (${lossPercent}% perdidos), Mín = ${minMs}ms, Máx = ${maxMs}ms, Prom = ${avgMs}ms`
      : `Enviados = ${sent}, Recibidos = 0, Perdidos = ${lost} (100% perdidos)`;

  return {
    sourceId,
    targetId,
    sent,
    received,
    lost,
    lossPercent,
    minMs,
    maxMs,
    avgMs,
    results,
    summary,
  };
}

export function packetResultToLogEntry(
  result: PacketResult,
  devices: Device[],
  overrideStatus?: string,
  overrideProtocol?: string,
): PacketLogEntry {
  const source = getDevice(devices, result.sourceId);
  const target = getDevice(devices, result.targetId);
  const protocolLabel =
    overrideProtocol ??
    (result.protocol === 'ICMP'
      ? result.serviceLabel || 'ICMP'
      : `${result.protocol}${result.port ? `:${result.port}` : ''}${result.serviceLabel ? ` ${result.serviceLabel}` : ''}`);

  return {
    id: `plog-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    timestamp: Date.now(),
    sourceName: source?.name ?? result.sourceId,
    sourceIp: result.sourceIp ?? deviceIp(source!) ?? 'sin IP',
    sourceSubnet: result.sourceCidr ?? '—',
    targetName: target?.name ?? result.targetId,
    targetIp: result.targetIp ?? (target ? deviceIp(target) ?? 'sin IP' : '—'),
    targetSubnet: result.targetCidr ?? '—',
    protocolLabel,
    hops: Math.max(0, result.pathDeviceIds.length - 1),
    latencyMs: result.rttMs,
    success: result.success,
    statusLabel: overrideStatus ?? result.statusLabel ?? (result.success ? 'CONECTADO' : 'RECHAZADO'),
    detail: result.diagnosis,
  };
}

export function simulateTraceroute(
  sourceId: string,
  targetId: string,
  devices: Device[],
  links: Link[],
): TracerouteResult {
  const result = simulatePacket(sourceId, targetId, devices, links, {
    protocol: 'ICMP',
    respectPacketLoss: false,
  });
  if (!result.success) {
    return { success: false, hops: [], diagnosis: result.diagnosis };
  }
  const hops: TracerouteHop[] = result.pathDeviceIds.map((id, index) => {
    const device = getDevice(devices, id);
    const ipInfo = device ? ipOf(device) : null;
    return {
      hop: index + 1,
      deviceId: id,
      deviceName: device?.name ?? id,
      ip: ipInfo?.ip ?? '*',
      rtt: Number((0.4 + index * 0.9).toFixed(1)),
    };
  });
  return { success: true, hops };
}

export function deviceIp(device: Device | undefined): string | undefined {
  if (!device) return undefined;
  return ipOf(device)?.ip;
}

export function effectiveVlan(device: Device, iface: DeviceInterface): number | null {
  return vlanOf(device, iface);
}

export function subnetOfInterface(iface: DeviceInterface): { network: string; prefix: number } | null {
  if (!iface.ip || !iface.mask) return null;
  const prefix = maskToPrefix(iface.mask);
  if (prefix === null) return null;
  const net = networkInt(iface.ip, prefix);
  if (net === null) return null;
  return { network: intToIp(net), prefix };
}

/**
 * Simula un ping ICMPv6 determinista entre dos dispositivos con interfaces IPv6 activas.
 */
export function simulatePingIpv6(
  sourceId: string,
  targetId: string,
  devices: Device[],
  links: Link[],
): { success: boolean; diagnosis: string; pathDeviceIds: string[] } {
  const source = getDevice(devices, sourceId);
  const target = getDevice(devices, targetId);
  if (!source || !target) {
    return { success: false, diagnosis: 'Origen o destino no encontrado.', pathDeviceIds: [] };
  }
  const srcIf = source.interfaces.find(
    (i) => i.enabled !== false && i.ipv6 && isValidIpv6(i.ipv6),
  );
  const dstIf = target.interfaces.find(
    (i) => i.enabled !== false && i.ipv6 && isValidIpv6(i.ipv6),
  );
  if (!srcIf?.ipv6) {
    return {
      success: false,
      diagnosis: `${source.name} no tiene una dirección IPv6 válida configurada.`,
      pathDeviceIds: [source.id],
    };
  }
  if (!dstIf?.ipv6) {
    return {
      success: false,
      diagnosis: `${target.name} no tiene una dirección IPv6 válida configurada.`,
      pathDeviceIds: [source.id],
    };
  }
  const path = findPath(sourceId, targetId, devices, links);
  if (!path) {
    return {
      success: false,
      diagnosis: `No hay camino físico operativo entre ${source.name} y ${target.name}.`,
      pathDeviceIds: [source.id],
    };
  }
  const srcPrefix = srcIf.ipv6Prefix ?? 64;
  const dstPrefix = dstIf.ipv6Prefix ?? 64;
  const sameSegment = ipv6SamePrefix(srcIf.ipv6, dstIf.ipv6, Math.min(srcPrefix, dstPrefix));
  if (!sameSegment) {
    const hasRouter = path.devices.slice(1, -1).some((id) => {
      const d = getDevice(devices, id);
      return d ? isRouterLike(d) : false;
    });
    if (!hasRouter) {
      return {
        success: false,
        diagnosis: `Prefijos IPv6 distintos sin router en el camino.`,
        pathDeviceIds: path.devices,
      };
    }
    if (!srcIf.ipv6Gateway || !isValidIpv6(srcIf.ipv6Gateway)) {
      return {
        success: false,
        diagnosis: `${source.name} no tiene gateway IPv6 válido para alcanzar otro prefijo.`,
        pathDeviceIds: [source.id],
      };
    }
    if (!dstIf.ipv6Gateway || !isValidIpv6(dstIf.ipv6Gateway)) {
      return {
        success: false,
        diagnosis: `${target.name} no tiene gateway IPv6 válido para devolver la respuesta.`,
        pathDeviceIds: path.devices,
      };
    }
  }
  return {
    success: true,
    diagnosis: `ICMPv6 Echo Reply recibido desde ${dstIf.ipv6}.`,
    pathDeviceIds: path.devices,
  };
}
