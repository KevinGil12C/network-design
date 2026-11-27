/* ==========================================================================
 * Spanning Tree simplificado (STP/RSTP) para prevención de bucles L2.
 * ========================================================================== */

import type { Device, Link } from '../types/network';
import { isSwitch } from './deviceFactory';

export interface SpanningTreeResult {
  rootBridgeId: string | null;
  blockedLinkIds: string[];
  pathCostByDevice: Map<string, number>;
}

interface Edge {
  other: string;
  link: Link;
  cost: number;
}

function linkCost(link: Link): number {
  const bandwidth =
    typeof link.bandwidthMbps === 'number' && link.bandwidthMbps > 0
      ? link.bandwidthMbps
      : link.media === 'fiber'
        ? 10000
        : link.media === 'serial'
          ? 100
          : 1000;
  return Math.max(1, Math.round(1000 / bandwidth));
}

function compareBridge(a: Device, b: Device): number {
  const priorityA = a.config.stp?.priority ?? 32768;
  const priorityB = b.config.stp?.priority ?? 32768;
  if (priorityA !== priorityB) return priorityA - priorityB;
  const macA = a.interfaces[0]?.mac ?? '';
  const macB = b.interfaces[0]?.mac ?? '';
  if (macA !== macB) return macA.localeCompare(macB);
  return a.id.localeCompare(b.id);
}

export function computeSpanningTree(devices: Device[], links: Link[]): SpanningTreeResult {
  const switches = devices.filter((device) => isSwitch(device) && device.config.stp?.enabled !== false);
  if (switches.length === 0) {
    return { rootBridgeId: null, blockedLinkIds: [], pathCostByDevice: new Map() };
  }

  const participating = new Set(switches.map((device) => device.id));
  const root = [...switches].sort(compareBridge)[0];
  const adjacency = new Map<string, Edge[]>();
  for (const device of switches) adjacency.set(device.id, []);

  for (const link of links) {
    if (link.status !== 'up') continue;
    if (!participating.has(link.source) || !participating.has(link.target)) continue;
    const source = devices.find((device) => device.id === link.source);
    const target = devices.find((device) => device.id === link.target);
    if (!source || !target) continue;
    const sourceIface = source.interfaces.find((iface) => iface.id === link.sourceInterface);
    const targetIface = target.interfaces.find((iface) => iface.id === link.targetInterface);
    if (!sourceIface?.enabled || !targetIface?.enabled) continue;
    const cost = linkCost(link);
    adjacency.get(link.source)!.push({ other: link.target, link, cost });
    adjacency.get(link.target)!.push({ other: link.source, link, cost });
  }

  const distance = new Map<string, number>([[root.id, 0]]);
  const parentLink = new Map<string, Link>();
  const visited = new Set<string>();

  while (visited.size < participating.size) {
    let current: string | null = null;
    let best = Number.POSITIVE_INFINITY;
    for (const [deviceId, cost] of distance) {
      if (!visited.has(deviceId) && cost < best) {
        best = cost;
        current = deviceId;
      }
    }
    if (!current) break;
    visited.add(current);
    for (const edge of adjacency.get(current) ?? []) {
      if (visited.has(edge.other)) continue;
      const candidate = best + edge.cost;
      if (candidate < (distance.get(edge.other) ?? Number.POSITIVE_INFINITY)) {
        distance.set(edge.other, candidate);
        parentLink.set(edge.other, edge.link);
      }
    }
  }

  const treeLinkIds = new Set(Array.from(parentLink.values()).map((link) => link.id));
  const blockedLinkIds = links
    .filter(
      (link) =>
        participating.has(link.source) &&
        participating.has(link.target) &&
        !treeLinkIds.has(link.id),
    )
    .map((link) => link.id);

  return { rootBridgeId: root.id, blockedLinkIds, pathCostByDevice: distance };
}
