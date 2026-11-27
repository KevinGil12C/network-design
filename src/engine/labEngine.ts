import type {
  Device,
  DeviceInterface,
  FirewallRule,
  LabObjective,
  LabResult,
  LabScenario,
  Link,
  PacketResult,
  SubnetZone,
  TutorialContext,
} from '../types/network';
import { isSwitch } from './deviceFactory';
import { findBlockingRule, simulatePing } from './packetEngine';
import { ipInSubnet, maskToPrefix, subnetsOverlap } from './subnetting';

export interface LabInterfaceMatch {
  prefix?: number;
  gateway?: string;
  vlan?: number;
  mode?: DeviceInterface['mode'];
  enabled?: boolean;
}

export interface LabInterfaceRef {
  device: Device;
  iface: DeviceInterface;
}

export function getLabContext(
  devices: Device[],
  links: Link[],
  zones: SubnetZone[],
): TutorialContext {
  return {
    devices: Array.isArray(devices) ? devices : [],
    links: Array.isArray(links) ? links : [],
    zones: Array.isArray(zones) ? zones : [],
  };
}

export function findDevice(
  ctx: TutorialContext,
  deviceId: string,
): Device | undefined {
  return ctx.devices.find((device) => device.id === deviceId);
}

export function findInterface(
  device: Device | undefined,
  interfaceId: string,
): DeviceInterface | undefined {
  return device?.interfaces.find((iface) => iface.id === interfaceId);
}

export function interfacePrefix(iface: DeviceInterface | undefined): number | null {
  return iface?.mask ? maskToPrefix(iface.mask) : null;
}

export function findInterfaceByIp(
  devices: Device[],
  ip: string,
  prefix?: number,
): LabInterfaceRef | null {
  for (const device of devices) {
    for (const iface of device.interfaces) {
      if (iface.enabled === false || iface.ip !== ip) continue;
      if (prefix !== undefined && interfacePrefix(iface) !== prefix) continue;
      return { device, iface };
    }
  }
  return null;
}

export function findInterfacesInSubnet(
  devices: Device[],
  network: string,
  prefix: number,
): LabInterfaceRef[] {
  const refs: LabInterfaceRef[] = [];
  for (const device of devices) {
    for (const iface of device.interfaces) {
      if (iface.enabled === false || !iface.ip) continue;
      if (ipInSubnet(iface.ip, network, prefix)) refs.push({ device, iface });
    }
  }
  return refs;
}

export function hasInterfaceConfig(
  device: Device | undefined,
  ip: string,
  match: LabInterfaceMatch = {},
): boolean {
  if (!device || !Array.isArray(device.interfaces)) return false;
  if (match.enabled === false) return false;
  return device.interfaces.some((iface) => {
    if (iface.enabled === false || iface.ip !== ip) return false;
    if (match.prefix !== undefined && interfacePrefix(iface) !== match.prefix) return false;
    if (match.gateway !== undefined && iface.gateway !== match.gateway) return false;
    if (match.vlan !== undefined && iface.vlan !== match.vlan) return false;
    if (match.mode !== undefined && iface.mode !== match.mode) return false;
    return true;
  });
}

export function hasGateway(
  device: Device | undefined,
  ip: string,
  gateway: string,
  prefix?: number,
): boolean {
  return hasInterfaceConfig(device, ip, { gateway, prefix });
}

export function hasVlan(device: Device | undefined, vlanId: number): boolean {
  return Boolean(device?.config?.vlans?.some((vlan) => vlan.id === vlanId));
}

export function hasTrunkInterface(
  device: Device | undefined,
  interfaceId?: string,
): boolean {
  if (!device || !Array.isArray(device.interfaces)) return false;
  return device.interfaces.some(
    (iface) =>
      iface.mode === 'trunk' &&
      iface.enabled !== false &&
      (interfaceId === undefined || iface.id === interfaceId),
  );
}

export function accessVlanForEndpoint(
  ctx: TutorialContext,
  deviceId: string,
): number | null {
  const link = ctx.links.find(
    (item) =>
      item.status === 'up' && (item.source === deviceId || item.target === deviceId),
  );
  if (!link) return null;
  const switchId = link.source === deviceId ? link.target : link.source;
  const switchDevice = findDevice(ctx, switchId);
  if (!switchDevice || !isSwitch(switchDevice)) return null;
  const interfaceId =
    link.source === deviceId ? link.targetInterface : link.sourceInterface;
  const iface = findInterface(switchDevice, interfaceId);
  if (!iface || iface.mode === 'trunk' || typeof iface.vlan !== 'number') return null;
  return iface.vlan;
}

export function isTrunkBetween(
  ctx: TutorialContext,
  deviceAId: string,
  deviceBId: string,
): boolean {
  return ctx.links.some((link) => {
    const connectsA =
      (link.source === deviceAId && link.target === deviceBId) ||
      (link.source === deviceBId && link.target === deviceAId);
    if (!connectsA || link.status !== 'up') return false;
    const source = findDevice(ctx, link.source);
    const target = findDevice(ctx, link.target);
    return (
      hasTrunkInterface(source, link.sourceInterface) &&
      hasTrunkInterface(target, link.targetInterface)
    );
  });
}

export function hasRipConfig(
  device: Device | undefined,
  networks: string[],
): boolean {
  const config = device?.config?.rip;
  return Boolean(
    config?.enabled && networks.every((network) => config.networks.includes(network)),
  );
}

export function hasOspfConfig(
  device: Device | undefined,
  area: number,
  networks: string[],
): boolean {
  const config = device?.config?.ospf;
  return Boolean(
    config?.enabled &&
      config.area === area &&
      networks.every((network) => config.networks.includes(network)),
  );
}

export function hasStaticRoute(
  device: Device | undefined,
  destination: string,
  prefix: number,
  nextHop: string,
): boolean {
  return Boolean(
    device?.config?.staticRoutes?.some(
      (route) =>
        route.destination === destination &&
        route.prefix === prefix &&
        route.nextHop === nextHop,
    ),
  );
}

export function hasNatRule(
  device: Device | undefined,
  type: 'static' | 'pat',
  insideLocal: string,
  insideGlobal: string,
): boolean {
  const nat = device?.config?.services?.nat;
  return Boolean(
    nat?.enabled &&
      nat.rules.some(
        (rule) =>
          rule.enabled &&
          rule.type === type &&
          rule.insideLocal === insideLocal &&
          rule.insideGlobal === insideGlobal,
      ),
  );
}

export function hasDenyRule(
  device: Device | undefined,
  source: string,
  destination: string,
  protocol?: FirewallRule['protocol'],
): boolean {
  return Boolean(
    device?.config?.firewallRules?.some(
      (rule) =>
        rule.enabled &&
        rule.action === 'deny' &&
        rule.source === source &&
        rule.destination === destination &&
        (protocol === undefined || rule.protocol === protocol || rule.protocol === 'any'),
    ),
  );
}

export function isBlockedByFirewall(
  device: Device | undefined,
  protocol: 'ICMP' | 'TCP' | 'UDP',
  sourceIp: string,
  destinationIp: string,
  port?: number,
): boolean {
  if (!device) return false;
  return findBlockingRule(device, protocol, sourceIp, destinationIp, port) !== null;
}

export function hasWanFailover(
  device: Device | undefined,
  primaryInterfaceId: string,
  backupInterfaceId: string,
): boolean {
  const failover = device?.config?.wanFailover;
  return Boolean(
    failover?.enabled &&
      failover.primaryInterfaceId === primaryInterfaceId &&
      failover.backupInterfaceId === backupInterfaceId,
  );
}

export function linkIsUp(ctx: TutorialContext, linkId: string): boolean {
  return ctx.links.some((link) => link.id === linkId && link.status === 'up');
}

export function zoneExists(
  ctx: TutorialContext,
  network: string,
  prefix: number,
  vlanId?: number,
): boolean {
  return ctx.zones.some(
    (zone) =>
      zone.network === network &&
      zone.prefix === prefix &&
      (vlanId === undefined || zone.vlanId === vlanId),
  );
}

export function zonesCoverSubnets(
  zones: SubnetZone[],
  networks: Array<{ network: string; prefix: number }>,
): boolean {
  if (!Array.isArray(zones) || zones.length !== networks.length || networks.length === 0) {
    return false;
  }
  const found = networks.every((entry) =>
    zones.some((zone) => zone.network === entry.network && zone.prefix === entry.prefix),
  );
  if (!found) return false;
  for (let i = 0; i < networks.length; i += 1) {
    for (let j = i + 1; j < networks.length; j += 1) {
      if (subnetsOverlap(networks[i], networks[j])) return false;
    }
  }
  return true;
}

export function pingResult(
  ctx: TutorialContext,
  sourceId: string,
  targetId: string,
): PacketResult | null {
  try {
    return simulatePing(sourceId, targetId, ctx.devices, ctx.links);
  } catch {
    return null;
  }
}

export function pingWorks(
  ctx: TutorialContext,
  sourceId: string,
  targetId: string,
): boolean {
  return pingResult(ctx, sourceId, targetId)?.success === true;
}

export function pingBlockedBy(
  ctx: TutorialContext,
  sourceId: string,
  targetId: string,
  deviceId: string,
): boolean {
  const result = pingResult(ctx, sourceId, targetId);
  return Boolean(
    result &&
      !result.success &&
      result.dropDeviceId === deviceId &&
      result.failureCategory === 'firewall',
  );
}

export function pingHasTranslation(
  ctx: TutorialContext,
  sourceId: string,
  targetId: string,
  ruleType: 'static' | 'pat',
  direction?: 'snat' | 'dnat',
): boolean {
  const result = pingResult(ctx, sourceId, targetId);
  return Boolean(
    result?.success &&
      result.natTranslations?.some(
        (translation) =>
          translation.ruleType === ruleType &&
          (direction === undefined || translation.direction === direction),
      ),
  );
}

export function pingWithLinksDown(
  ctx: TutorialContext,
  sourceId: string,
  targetId: string,
  linkIds: string[],
): PacketResult | null {
  const down = new Set(linkIds);
  const links = ctx.links.map((link) =>
    down.has(link.id) ? { ...link, status: 'down' as const } : link,
  );
  try {
    return simulatePing(sourceId, targetId, ctx.devices, links);
  } catch {
    return null;
  }
}

export function evaluateObjective(
  objective: LabObjective | undefined | null,
  ctx: TutorialContext,
): boolean {
  if (!objective || typeof objective.validate !== 'function') return false;
  try {
    return objective.validate(ctx) === true;
  } catch {
    return false;
  }
}

export const safeValidate = evaluateObjective;

export function evaluateLab(
  scenario: LabScenario,
  devices: Device[],
  links: Link[],
  zones: SubnetZone[],
): LabResult {
  const ctx = getLabContext(devices, links, zones);
  const objectives = Array.isArray(scenario?.objectives) ? scenario.objectives : [];
  const completedSet = new Set<string>();
  for (const objective of objectives) {
    if (evaluateObjective(objective, ctx) && typeof objective?.id === 'string') {
      completedSet.add(objective.id);
    }
  }
  const completed = Array.from(completedSet);
  const total = objectives.length;
  const score = total === 0 ? 100 : Math.round((completed.length / total) * 100);
  return {
    completed,
    total,
    score: Math.max(0, Math.min(100, score)),
    passed: total === 0 || completed.length === total,
  };
}
