/* ==========================================================================
 * RIP (Routing Information Protocol) — distance vector simplificado.
 * ========================================================================== */

import type { Device, Link, OspfRoute, RipRoute } from '../types/network';
import { isRouterLike } from './deviceFactory';
import {
  intToIp,
  ipInSubnet,
  isValidIp,
  maskToPrefix,
  networkInt,
  parseCidr,
} from './subnetting';

export type RipTables = Record<string, RipRoute[]>;
export type OspfTables = Record<string, OspfRoute[]>;

interface NetworkPrefix {
  destination: string;
  prefix: number;
  interfaceId?: string;
}

interface Neighbor {
  deviceId: string;
  nextHopIp: string;
  localInterfaceId?: string;
}

function connectedNetworks(device: Device): NetworkPrefix[] {
  const result: NetworkPrefix[] = [];
  for (const iface of device.interfaces) {
    if (!iface.enabled || !iface.ip || !isValidIp(iface.ip) || !iface.mask) continue;
    const prefix = maskToPrefix(iface.mask) ?? 24;
    const network = networkInt(iface.ip, prefix);
    if (network === null) continue;
    result.push({ destination: intToIp(network), prefix, interfaceId: iface.id });
  }
  return result;
}

function isInConfiguredNetworks(
  configured: string[],
  destination: string,
  prefix: number,
): boolean {
  if (configured.length === 0) return false;
  return configured.some((entry) => {
    const parsed = parseCidr(entry);
    if (!parsed) return false;
    const network = networkInt(parsed.ip, parsed.prefix);
    if (network === null) return false;
    const advertisedNetwork = intToIp(network);
    if (parsed.prefix === 0) return true;
    return parsed.prefix === prefix && advertisedNetwork === destination;
  });
}

function isAdvertised(device: Device, destination: string, prefix: number): boolean {
  return isInConfiguredNetworks(device.config.rip?.networks ?? [], destination, prefix);
}

function sameNetwork(a: NetworkPrefix, b: NetworkPrefix): boolean {
  return a.destination === b.destination && a.prefix === b.prefix;
}

export function computeRipTables(devices: Device[], links: Link[]): RipTables {
  const routers = devices.filter((device) => isRouterLike(device) && device.config.rip?.enabled);
  if (routers.length === 0) return {};

  const routerIds = new Set(routers.map((device) => device.id));
  const adjacency = new Map<string, Neighbor[]>();
  for (const router of routers) adjacency.set(router.id, []);

  for (const link of links) {
    if (link.status !== 'up') continue;
    if (!routerIds.has(link.source) || !routerIds.has(link.target)) continue;
    const source = devices.find((device) => device.id === link.source);
    const target = devices.find((device) => device.id === link.target);
    if (!source || !target) continue;
    const sourceIface = source.interfaces.find((iface) => iface.id === link.sourceInterface);
    const targetIface = target.interfaces.find((iface) => iface.id === link.targetInterface);
    if (!sourceIface?.enabled || !targetIface?.enabled) continue;
    if (!sourceIface.ip || !targetIface.ip || !isValidIp(sourceIface.ip) || !isValidIp(targetIface.ip)) {
      continue;
    }
    adjacency.get(source.id)!.push({
      deviceId: target.id,
      nextHopIp: targetIface.ip,
      localInterfaceId: sourceIface.id,
    });
    adjacency.get(target.id)!.push({
      deviceId: source.id,
      nextHopIp: sourceIface.ip,
      localInterfaceId: targetIface.id,
    });
  }

  const ownNetworks = new Map<string, NetworkPrefix[]>();
  const seeds = new Map<string, NetworkPrefix[]>();
  const tables: RipTables = {};
  for (const router of routers) {
    const networks = connectedNetworks(router);
    ownNetworks.set(router.id, networks);
    seeds.set(
      router.id,
      networks.filter((network) => isAdvertised(router, network.destination, network.prefix)),
    );
    tables[router.id] = [];
  }

  for (let iteration = 0; iteration < routers.length; iteration += 1) {
    let changed = false;
    for (const router of routers) {
      for (const neighbor of adjacency.get(router.id) ?? []) {
        const candidates: RipRoute[] = [
          ...(seeds.get(neighbor.deviceId) ?? []).map((network) => ({
            destination: network.destination,
            prefix: network.prefix,
            nextHop: neighbor.nextHopIp,
            interfaceId: neighbor.localInterfaceId,
            metric: 1,
            viaDeviceId: neighbor.deviceId,
          })),
          ...(tables[neighbor.deviceId] ?? [])
            .filter((route) => route.viaDeviceId !== router.id)
            .map((route) => ({
              destination: route.destination,
              prefix: route.prefix,
              nextHop: neighbor.nextHopIp,
              interfaceId: neighbor.localInterfaceId,
              metric: route.metric + 1,
              viaDeviceId: neighbor.deviceId,
            })),
        ];

        for (const candidate of candidates) {
          if (
            (ownNetworks.get(router.id) ?? []).some((network) =>
              sameNetwork(network, candidate),
            )
          ) {
            continue;
          }
          const existing = tables[router.id].find(
            (route) =>
              route.destination === candidate.destination && route.prefix === candidate.prefix,
          );
          if (!existing || candidate.metric < existing.metric) {
            if (existing) {
              Object.assign(existing, candidate);
            } else {
              tables[router.id].push(candidate);
            }
            changed = true;
          }
        }
      }
    }
    if (!changed) break;
  }

  for (const routes of Object.values(tables)) {
    routes.sort((a, b) => b.prefix - a.prefix || a.metric - b.metric);
  }
  return tables;
}

interface OspfNeighbor extends Neighbor {
  cost: number;
}

function ospfLinkCost(link: Link): number {
  const bandwidth =
    typeof link.bandwidthMbps === 'number' && link.bandwidthMbps > 0
      ? link.bandwidthMbps
      : link.media === 'fiber'
        ? 10000
        : link.media === 'serial'
          ? 100
          : 1000;
  return Math.max(1, Math.round(100 / bandwidth));
}

export function isInterfaceOperational(
  device: Device,
  interfaceId: string | undefined,
  links: Link[],
): boolean {
  if (!interfaceId) return false;
  const iface = device.interfaces.find((item) => item.id === interfaceId);
  if (!iface?.enabled) return false;
  return links.some(
    (link) =>
      link.status === 'up' &&
      ((link.source === device.id && link.sourceInterface === interfaceId) ||
        (link.target === device.id && link.targetInterface === interfaceId)),
  );
}

export function computeOspfTables(devices: Device[], links: Link[]): OspfTables {
  const routers = devices.filter((device) => isRouterLike(device) && device.config.ospf?.enabled);
  if (routers.length === 0) return {};

  const routerIds = new Set(routers.map((device) => device.id));
  const adjacency = new Map<string, OspfNeighbor[]>();
  for (const router of routers) adjacency.set(router.id, []);

  for (const link of links) {
    if (link.status !== 'up') continue;
    if (!routerIds.has(link.source) || !routerIds.has(link.target)) continue;
    const source = devices.find((device) => device.id === link.source);
    const target = devices.find((device) => device.id === link.target);
    if (!source || !target) continue;
    const sourceIface = source.interfaces.find((iface) => iface.id === link.sourceInterface);
    const targetIface = target.interfaces.find((iface) => iface.id === link.targetInterface);
    if (!sourceIface?.enabled || !targetIface?.enabled) continue;
    if (!sourceIface.ip || !targetIface.ip || !isValidIp(sourceIface.ip) || !isValidIp(targetIface.ip)) {
      continue;
    }
    const cost = ospfLinkCost(link);
    adjacency.get(source.id)!.push({
      deviceId: target.id,
      nextHopIp: targetIface.ip,
      localInterfaceId: sourceIface.id,
      cost,
    });
    adjacency.get(target.id)!.push({
      deviceId: source.id,
      nextHopIp: sourceIface.ip,
      localInterfaceId: targetIface.id,
      cost,
    });
  }

  const ownNetworks = new Map<string, NetworkPrefix[]>();
  const seeds = new Map<string, NetworkPrefix[]>();
  for (const router of routers) {
    const networks = connectedNetworks(router);
    ownNetworks.set(router.id, networks);
    seeds.set(
      router.id,
      networks.filter((network) =>
        isInConfiguredNetworks(deviceOspfNetworks(router), network.destination, network.prefix),
      ),
    );
  }

  const tables: OspfTables = {};
  for (const source of routers) {
    const distance = new Map<string, number>([[source.id, 0]]);
    const nextHopByRouter = new Map<string, string>();
    const interfaceByRouter = new Map<string, string | undefined>();
    const visited = new Set<string>();

    while (visited.size < routerIds.size) {
      let current: string | null = null;
      let best = Number.POSITIVE_INFINITY;
      for (const [routerId, cost] of distance) {
        if (!visited.has(routerId) && cost < best) {
          best = cost;
          current = routerId;
        }
      }
      if (!current) break;
      visited.add(current);
      for (const neighbor of adjacency.get(current) ?? []) {
        if (visited.has(neighbor.deviceId)) continue;
        const candidate = best + neighbor.cost;
        if (candidate < (distance.get(neighbor.deviceId) ?? Number.POSITIVE_INFINITY)) {
          distance.set(neighbor.deviceId, candidate);
          nextHopByRouter.set(neighbor.deviceId, neighbor.nextHopIp);
          interfaceByRouter.set(neighbor.deviceId, neighbor.localInterfaceId);
        }
      }
    }

    const routes: OspfRoute[] = [];
    for (const destinationRouter of routers) {
      if (destinationRouter.id === source.id) continue;
      const cost = distance.get(destinationRouter.id);
      const nextHop = nextHopByRouter.get(destinationRouter.id);
      if (cost === undefined || !nextHop) continue;
      for (const network of seeds.get(destinationRouter.id) ?? []) {
        if (
          (ownNetworks.get(source.id) ?? []).some((item) => sameNetwork(item, network))
        ) {
          continue;
        }
        routes.push({
          destination: network.destination,
          prefix: network.prefix,
          nextHop,
          interfaceId: interfaceByRouter.get(destinationRouter.id),
          metric: cost + 1,
          cost,
          viaDeviceId: destinationRouter.id,
        });
      }
    }
    routes.sort((a, b) => b.prefix - a.prefix || a.metric - b.metric);
    tables[source.id] = routes;
  }
  return tables;
}

function deviceOspfNetworks(device: Device): string[] {
  return device.config.ospf?.networks ?? [];
}

export function ospfRouteMatches(route: OspfRoute, destination: string): boolean {
  if (!isValidIp(destination)) return false;
  return ipInSubnet(destination, route.destination, route.prefix);
}

export function ripRouteMatches(route: RipRoute, destination: string): boolean {
  if (!isValidIp(destination)) return false;
  return ipInSubnet(destination, route.destination, route.prefix);
}
