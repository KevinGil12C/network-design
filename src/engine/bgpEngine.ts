import type { BgpRoute, Device, Link } from '../types/network';
import { isRouterLike } from './deviceFactory';
import type { OspfTables, RipTables } from './routingEngine';
import { intToIp, isValidIp, ipInSubnet, networkInt, parseCidr } from './subnetting';

export type BgpTables = Record<string, BgpRoute[]>;

interface BgpPeer {
  device: Device;
  localInterfaceId: string;
  peerIp: string;
}

const ORIGIN_RANK: Record<BgpRoute['origin'], number> = { igp: 0, egp: 1, incomplete: 2 };

function routeKey(route: BgpRoute): string {
  return `${route.destination}/${route.prefix}`;
}

function sameRoutes(a: BgpRoute[], b: BgpRoute[]): boolean {
  if (a.length !== b.length) return false;
  const serialize = (routes: BgpRoute[]) =>
    routes
      .map((route) => `${routeKey(route)}:${route.asPath.join(',')}:${route.nextHop}`)
      .sort()
      .join('|');
  return serialize(a) === serialize(b);
}

function selectBest(routes: BgpRoute[]): BgpRoute[] {
  const groups = new Map<string, BgpRoute[]>();
  for (const route of routes) {
    const key = routeKey(route);
    const group = groups.get(key) ?? [];
    group.push(route);
    groups.set(key, group);
  }
  const selected: BgpRoute[] = [];
  for (const group of groups.values()) {
    group.sort(
      (a, b) =>
        a.asPath.length - b.asPath.length ||
        b.localPref - a.localPref ||
        ORIGIN_RANK[a.origin] - ORIGIN_RANK[b.origin] ||
        a.nextHop.localeCompare(b.nextHop),
    );
    selected.push(group[0]);
  }
  return selected.sort((a, b) => b.prefix - a.prefix || a.destination.localeCompare(b.destination));
}

function originRoutes(
  device: Device,
  ospfTables: OspfTables,
  ripTables: RipTables,
): BgpRoute[] {
  const bgp = device.config.bgp;
  if (!bgp?.enabled) return [];
  const asn = bgp.asn;
  const localIp = device.interfaces.find((iface) => iface.enabled && iface.ip)?.ip ?? '0.0.0.0';
  const routes: BgpRoute[] = [];

  for (const entry of bgp.networks ?? []) {
    const parsed = parseCidr(entry);
    if (!parsed) continue;
    const network = networkInt(parsed.ip, parsed.prefix);
    if (network === null) continue;
    routes.push({
      destination: intToIp(network),
      prefix: parsed.prefix,
      nextHop: localIp,
      asPath: [asn],
      localPref: bgp.localPref ?? 100,
      origin: 'egp',
    });
  }

  if (bgp.redistribute?.ospf) {
    for (const route of ospfTables[device.id] ?? []) {
      routes.push({
        destination: route.destination,
        prefix: route.prefix,
        nextHop: route.nextHop,
        asPath: [asn],
        localPref: bgp.localPref ?? 100,
        origin: 'igp',
        viaDeviceId: route.viaDeviceId,
      });
    }
  }

  if (bgp.redistribute?.rip) {
    for (const route of ripTables[device.id] ?? []) {
      routes.push({
        destination: route.destination,
        prefix: route.prefix,
        nextHop: route.nextHop,
        asPath: [asn],
        localPref: bgp.localPref ?? 100,
        origin: 'incomplete',
        viaDeviceId: route.viaDeviceId,
      });
    }
  }

  return routes;
}

export function computeBgpTables(
  devices: Device[],
  links: Link[],
  ospfTables: OspfTables = {},
  ripTables: RipTables = {},
): BgpTables {
  const routers = devices.filter((device) => isRouterLike(device) && device.config.bgp?.enabled);
  if (routers.length === 0) return {};

  const peers = new Map<string, BgpPeer[]>();
  for (const router of routers) peers.set(router.id, []);

  for (const link of links) {
    if (link.status !== 'up') continue;
    const source = routers.find((device) => device.id === link.source);
    const target = routers.find((device) => device.id === link.target);
    if (!source || !target) continue;
    const sourceIface = source.interfaces.find((iface) => iface.id === link.sourceInterface);
    const targetIface = target.interfaces.find((iface) => iface.id === link.targetInterface);
    if (!sourceIface?.enabled || !targetIface?.enabled) continue;
    if (!sourceIface.ip || !targetIface.ip || !isValidIp(sourceIface.ip) || !isValidIp(targetIface.ip)) {
      continue;
    }
    const sourcePeer = (source.config.bgp?.neighbors ?? []).find(
      (neighbor) =>
        neighbor.ip === targetIface.ip && neighbor.remoteAs === target.config.bgp?.asn,
    );
    const targetPeer = (target.config.bgp?.neighbors ?? []).find(
      (neighbor) =>
        neighbor.ip === sourceIface.ip && neighbor.remoteAs === source.config.bgp?.asn,
    );
    if (!sourcePeer || !targetPeer) continue;
    peers.get(source.id)!.push({
      device: target,
      localInterfaceId: sourceIface.id,
      peerIp: targetIface.ip,
    });
    peers.get(target.id)!.push({
      device: source,
      localInterfaceId: targetIface.id,
      peerIp: sourceIface.ip,
    });
  }

  const tables = new Map<string, BgpRoute[]>();
  for (const router of routers) {
    tables.set(router.id, originRoutes(router, ospfTables, ripTables));
  }

  for (let round = 0; round <= routers.length * 3; round += 1) {
    let changed = false;
    for (const router of routers) {
      const asn = router.config.bgp?.asn;
      if (!asn) continue;
      const received: BgpRoute[] = [...originRoutes(router, ospfTables, ripTables)];
      for (const peer of peers.get(router.id) ?? []) {
        const peerAsn = peer.device.config.bgp?.asn;
        if (!peerAsn) continue;
        for (const route of tables.get(peer.device.id) ?? []) {
          if (route.asPath.includes(asn)) continue;
          const asPath =
            route.asPath[0] === peerAsn ? route.asPath : [peerAsn, ...route.asPath];
          received.push({
            destination: route.destination,
            prefix: route.prefix,
            nextHop: peer.peerIp,
            interfaceId: peer.localInterfaceId,
            asPath,
            localPref: route.localPref,
            origin: route.origin,
            viaDeviceId: peer.device.id,
          });
        }
      }
      const best = selectBest(received);
      if (!sameRoutes(tables.get(router.id) ?? [], best)) {
        tables.set(router.id, best);
        changed = true;
      }
    }
    if (!changed) break;
  }

  const result: BgpTables = {};
  for (const router of routers) result[router.id] = tables.get(router.id) ?? [];
  return result;
}

export function bgpRouteMatches(route: BgpRoute, destination: string): boolean {
  if (!isValidIp(destination)) return false;
  return ipInSubnet(destination, route.destination, route.prefix);
}
