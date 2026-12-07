/* ==========================================================================
 * Motor matemático IPv4 / CIDR / VLSM / Supernetting
 * 100% puro: sin dependencias de React ni del store.
 * Autor: Kevin Jesus Coyote Gil (KevinGil12C) — MIT License 2026
 * ========================================================================== */

import type {
  Device,
  IpConflict,
  SubnetZone,
  VlsmAllocation,
  VlsmRequest,
} from '../types/network';

const OCTET_RE = /^(0|[1-9]\d{0,2})$/;

export interface ParsedCidr {
  ip: string;
  prefix: number;
}

export interface SubnetInfo {
  ip: string;
  prefix: number;
  cidr: string;
  mask: string;
  wildcard: string;
  network: string;
  broadcast: string;
  firstHost: string;
  lastHost: string;
  hostCount: number;
  totalAddresses: number;
  networkInt: number;
  broadcastInt: number;
  isPrivate: boolean;
}

export interface BinaryBit {
  bit: string;
  role: 'network' | 'host';
  index: number;
}

export interface BinaryOctet {
  value: number;
  bits: BinaryBit[];
}

export interface VlsmFailure {
  name: string;
  hosts: number;
  reason: string;
}

export interface VlsmResult {
  allocations: VlsmAllocation[];
  failed: VlsmFailure[];
}

export function isValidIp(ip: string): boolean {
  if (typeof ip !== 'string') return false;
  const parts = ip.trim().split('.');
  if (parts.length !== 4) return false;
  return parts.every((part) => OCTET_RE.test(part) && Number(part) <= 255);
}

export function ipToInt(ip: string): number | null {
  if (!isValidIp(ip)) return null;
  const [a, b, c, d] = ip.trim().split('.').map(Number);
  return (((a << 24) >>> 0) + (b << 16) + (c << 8) + d) >>> 0;
}

export function intToIp(value: number): string {
  const n = value >>> 0;
  return [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255].join('.');
}

export function isValidPrefix(prefix: number): boolean {
  return Number.isInteger(prefix) && prefix >= 0 && prefix <= 32;
}

export function prefixToMask(prefix: number): string {
  if (!isValidPrefix(prefix)) return '0.0.0.0';
  if (prefix === 0) return '0.0.0.0';
  const mask = (0xffffffff << (32 - prefix)) >>> 0;
  return intToIp(mask);
}

export function maskToPrefix(mask: string): number | null {
  const value = ipToInt(mask);
  if (value === null) return null;
  if (value === 0) return 0;
  const inverse = (~value) >>> 0;
  if ((inverse & (inverse + 1)) !== 0) return null;
  let ones = 0;
  let n = value;
  while (n > 0) {
    ones += n & 1;
    n >>>= 1;
  }
  return ones;
}

export function prefixToWildcard(prefix: number): string {
  if (!isValidPrefix(prefix)) return '255.255.255.255';
  const mask = prefix === 0 ? 0 : (0xffffffff << (32 - prefix)) >>> 0;
  return intToIp((~mask) >>> 0);
}

export function totalAddresses(prefix: number): number {
  if (!isValidPrefix(prefix)) return 0;
  return 2 ** (32 - prefix);
}

export function hostCount(prefix: number): number {
  if (!isValidPrefix(prefix)) return 0;
  if (prefix === 32) return 1;
  if (prefix === 31) return 2;
  return Math.max(0, 2 ** (32 - prefix) - 2);
}

export function networkInt(ip: string, prefix: number): number | null {
  const value = ipToInt(ip);
  if (value === null || !isValidPrefix(prefix)) return null;
  if (prefix === 0) return 0;
  const mask = (0xffffffff << (32 - prefix)) >>> 0;
  return (value & mask) >>> 0;
}

export function broadcastInt(ip: string, prefix: number): number | null {
  const net = networkInt(ip, prefix);
  if (net === null) return null;
  const size = totalAddresses(prefix);
  return (net + size - 1) >>> 0;
}

export function getSubnetInfo(ip: string, prefix: number): SubnetInfo | null {
  const value = ipToInt(ip);
  if (value === null || !isValidPrefix(prefix)) return null;
  const net = networkInt(ip, prefix);
  const bcast = broadcastInt(ip, prefix);
  if (net === null || bcast === null) return null;
  const size = totalAddresses(prefix);
  const first = prefix >= 31 ? net : net + 1;
  const last = prefix >= 31 ? bcast : bcast - 1;
  const [o1] = intToIp(net).split('.').map(Number);
  const isPrivate =
    o1 === 10 ||
    (o1 === 172 && net >= ipToInt('172.16.0.0')! && net <= ipToInt('172.31.255.255')!) ||
    (o1 === 192 && net >= ipToInt('192.168.0.0')! && net <= ipToInt('192.168.255.255')!);
  return {
    ip: intToIp(value),
    prefix,
    cidr: `${intToIp(net)}/${prefix}`,
    mask: prefixToMask(prefix),
    wildcard: prefixToWildcard(prefix),
    network: intToIp(net),
    broadcast: intToIp(bcast),
    firstHost: intToIp(first),
    lastHost: intToIp(last),
    hostCount: hostCount(prefix),
    totalAddresses: size,
    networkInt: net,
    broadcastInt: bcast,
    isPrivate,
  };
}

export function parseCidr(input: string): ParsedCidr | null {
  const trimmed = input.trim();
  const slash = trimmed.indexOf('/');
  if (slash === -1) {
    if (!isValidIp(trimmed)) return null;
    return { ip: trimmed, prefix: 32 };
  }
  const ip = trimmed.slice(0, slash);
  const prefix = Number(trimmed.slice(slash + 1));
  if (!isValidIp(ip) || !isValidPrefix(prefix)) return null;
  return { ip, prefix };
}

export function formatCidr(ip: string, prefix: number): string {
  return `${ip}/${prefix}`;
}

export function ipInSubnet(ip: string, network: string, prefix: number): boolean {
  const target = ipToInt(ip);
  const net = networkInt(network, prefix);
  const bcast = broadcastInt(network, prefix);
  if (target === null || net === null || bcast === null) return false;
  return target >= net && target <= bcast;
}

export interface SegmentCheckResult {
  sameSegment: boolean;
  sourceThinksLocal: boolean;
  targetThinksLocal: boolean;
  sourceNetwork: string;
  sourcePrefix: number;
  sourceCidr: string;
  targetNetwork: string;
  targetPrefix: number;
  targetCidr: string;
}

export function evaluateSameSegment(
  sourceIp: string,
  sourceMaskOrPrefix: string | number,
  targetIp: string,
  targetMaskOrPrefix: string | number,
): SegmentCheckResult | null {
  const srcPrefix =
    typeof sourceMaskOrPrefix === 'number'
      ? sourceMaskOrPrefix
      : maskToPrefix(sourceMaskOrPrefix);
  const dstPrefix =
    typeof targetMaskOrPrefix === 'number'
      ? targetMaskOrPrefix
      : maskToPrefix(targetMaskOrPrefix);
  if (srcPrefix === null || dstPrefix === null) return null;

  const srcInt = ipToInt(sourceIp);
  const dstInt = ipToInt(targetIp);
  const srcNetInt = networkInt(sourceIp, srcPrefix);
  const dstNetInt = networkInt(targetIp, dstPrefix);
  if (srcInt === null || dstInt === null || srcNetInt === null || dstNetInt === null) return null;

  const srcMaskInt = srcPrefix === 0 ? 0 : (0xffffffff << (32 - srcPrefix)) >>> 0;
  const dstMaskInt = dstPrefix === 0 ? 0 : (0xffffffff << (32 - dstPrefix)) >>> 0;

  // Bitwise AND with each host's respective mask
  const sourceThinksLocal = ((dstInt & srcMaskInt) >>> 0) === srcNetInt;
  const targetThinksLocal = ((srcInt & dstMaskInt) >>> 0) === dstNetInt;
  const sameSegment = sourceThinksLocal && targetThinksLocal && srcNetInt === dstNetInt && srcPrefix === dstPrefix;

  const sourceNetwork = intToIp(srcNetInt);
  const targetNetwork = intToIp(dstNetInt);

  return {
    sameSegment,
    sourceThinksLocal,
    targetThinksLocal,
    sourceNetwork,
    sourcePrefix: srcPrefix,
    sourceCidr: `${sourceNetwork}/${srcPrefix}`,
    targetNetwork,
    targetPrefix: dstPrefix,
    targetCidr: `${targetNetwork}/${dstPrefix}`,
  };
}

export function ipInAnySubnet(
  ip: string,
  subnets: Array<{ network: string; prefix: number }>,
): boolean {
  return subnets.some((s) => ipInSubnet(ip, s.network, s.prefix));
}

export function subnetsOverlap(
  a: { network: string; prefix: number },
  b: { network: string; prefix: number },
): boolean {
  const aNet = networkInt(a.network, a.prefix);
  const aBcast = broadcastInt(a.network, a.prefix);
  const bNet = networkInt(b.network, b.prefix);
  const bBcast = broadcastInt(b.network, b.prefix);
  if (aNet === null || aBcast === null || bNet === null || bBcast === null) return false;
  return aNet <= bBcast && bNet <= aBcast;
}

export function findOverlappingZones(
  zones: SubnetZone[],
): Array<{ a: SubnetZone; b: SubnetZone }> {
  const result: Array<{ a: SubnetZone; b: SubnetZone }> = [];
  for (let i = 0; i < zones.length; i += 1) {
    for (let j = i + 1; j < zones.length; j += 1) {
      if (subnetsOverlap(zones[i], zones[j])) {
        result.push({ a: zones[i], b: zones[j] });
      }
    }
  }
  return result;
}

export function prefixForHosts(hosts: number): number {
  const safe = Math.max(1, Math.floor(hosts));
  for (let prefix = 32; prefix >= 0; prefix -= 1) {
    if (hostCount(prefix) >= safe) return prefix;
  }
  return 0;
}

export function calculateVlsm(
  baseIp: string,
  basePrefix: number,
  requests: VlsmRequest[],
): VlsmResult {
  const baseNet = networkInt(baseIp, basePrefix);
  const baseBcast = broadcastInt(baseIp, basePrefix);
  if (baseNet === null || baseBcast === null) {
    return {
      allocations: [],
      failed: requests.map((r) => ({ ...r, reason: 'Red base inválida' })),
    };
  }

  const sorted = [...requests]
    .map((r) => ({ ...r, hosts: Math.max(1, Math.floor(Number(r.hosts) || 0)) }))
    .sort((a, b) => b.hosts - a.hosts || a.name.localeCompare(b.name));

  const allocations: VlsmAllocation[] = [];
  const failed: VlsmFailure[] = [];
  let cursor = baseNet;

  for (const req of sorted) {
    const prefix = prefixForHosts(req.hosts);
    const size = totalAddresses(prefix);
    const aligned = Math.ceil(cursor / size) * size;
    const end = aligned + size - 1;

    if (prefix < basePrefix || aligned < baseNet || end > baseBcast) {
      failed.push({
        name: req.name,
        hosts: req.hosts,
        reason: 'No hay espacio contiguo suficiente dentro de la red base',
      });
      continue;
    }

    const info = getSubnetInfo(intToIp(aligned), prefix);
    if (!info) {
      failed.push({ name: req.name, hosts: req.hosts, reason: 'Cálculo inválido' });
      continue;
    }

    allocations.push({
      name: req.name,
      hostsRequested: req.hosts,
      network: info.network,
      prefix,
      mask: info.mask,
      wildcard: info.wildcard,
      firstHost: info.firstHost,
      lastHost: info.lastHost,
      broadcast: info.broadcast,
      usableHosts: info.hostCount,
      utilization: info.hostCount > 0 ? Math.min(100, (req.hosts / info.hostCount) * 100) : 0,
    });

    cursor = end + 1;
  }

  return { allocations, failed };
}

export function calculateSupernet(
  subnets: Array<{ network: string; prefix: number }>,
): { network: string; prefix: number } | null {
  if (subnets.length === 0) return null;
  const ranges: Array<{ net: number; bcast: number }> = [];
  for (const s of subnets) {
    const net = networkInt(s.network, s.prefix);
    const bcast = broadcastInt(s.network, s.prefix);
    if (net === null || bcast === null) return null;
    ranges.push({ net, bcast });
  }
  const start = Math.min(...ranges.map((r) => r.net));
  const end = Math.max(...ranges.map((r) => r.bcast));
  const maxPrefix = Math.min(...subnets.map((s) => s.prefix));
  for (let prefix = maxPrefix; prefix >= 0; prefix -= 1) {
    const net = networkInt(intToIp(start), prefix);
    const bcast = broadcastInt(intToIp(start), prefix);
    if (net === null || bcast === null) continue;
    if (start >= net && end <= bcast) return { network: intToIp(net), prefix };
  }
  return { network: '0.0.0.0', prefix: 0 };
}

export function toBinaryBreakdown(ip: string, prefix: number): BinaryOctet[] {
  const value = ipToInt(ip);
  if (value === null) return [];
  return [24, 16, 8, 0].map((shift, octetIndex) => {
    const octet = (value >>> shift) & 255;
    const bits: BinaryBit[] = [];
    for (let i = 7; i >= 0; i -= 1) {
      const globalIndex = octetIndex * 8 + (7 - i);
      bits.push({
        bit: String((octet >>> i) & 1),
        role: globalIndex < prefix ? 'network' : 'host',
        index: globalIndex,
      });
    }
    return { value: octet, bits };
  });
}

export function binaryString(ip: string): string {
  const value = ipToInt(ip);
  if (value === null) return '';
  return [24, 16, 8, 0].map((s) => ((value >>> s) & 255).toString(2).padStart(8, '0')).join('.');
}

export function detectIpConflicts(devices: Device[]): IpConflict[] {
  const map = new Map<string, { deviceIds: string[]; interfaceIds: string[] }>();
  for (const device of devices) {
    for (const iface of device.interfaces) {
      if (!iface.ip || !isValidIp(iface.ip)) continue;
      if (iface.ip.startsWith('169.254.')) continue;
      const entry = map.get(iface.ip) ?? { deviceIds: [], interfaceIds: [] };
      if (!entry.deviceIds.includes(device.id)) entry.deviceIds.push(device.id);
      entry.interfaceIds.push(iface.id);
      map.set(iface.ip, entry);
    }
  }
  const conflicts: IpConflict[] = [];
  map.forEach((entry, ip) => {
    if (entry.deviceIds.length > 1) {
      conflicts.push({ ip, deviceIds: entry.deviceIds, interfaceIds: entry.interfaceIds });
    }
  });
  return conflicts;
}

export function isApipa(ip?: string): boolean {
  return Boolean(ip && ip.startsWith('169.254.'));
}

export function deriveApipa(mac: string): string {
  let hash = 0;
  for (let i = 0; i < mac.length; i += 1) {
    hash = (hash * 31 + mac.charCodeAt(i)) >>> 0;
  }
  const x = (hash >>> 8) & 255 || 1;
  const y = hash & 255 || 2;
  return `169.254.${x}.${y}`;
}

export function macToHex(mac: string): string {
  return mac.replace(/[^0-9a-f]/gi, '').toUpperCase().padEnd(12, '0').slice(0, 12);
}

export function nextIp(ip: string, offset = 1): string {
  const value = ipToInt(ip);
  if (value === null) return ip;
  return intToIp((value + offset) >>> 0);
}

export function usableHosts(prefix: number): string[] {
  const info = getSubnetInfo(intToIp(0), prefix);
  if (!info) return [];
  return [info.firstHost, info.lastHost];
}

export function ipSort(a: string, b: string): number {
  return (ipToInt(a) ?? 0) - (ipToInt(b) ?? 0);
}

export function summarizeSubnet(network: string, prefix: number): string {
  const info = getSubnetInfo(network, prefix);
  if (!info) return '—';
  return `${info.cidr} · ${info.mask} · hosts ${info.firstHost} – ${info.lastHost}`;
}

/**
 * Expande una dirección IPv6 abreviada (ej. 2001:db8:1::10) a 8 hextetos de 4 dígitos hex.
 */
export function expandIpv6(address: string): string[] | null {
  const clean = address.trim().toLowerCase().split('/')[0];
  if (!clean) return null;
  const parts = clean.split('::');
  if (parts.length > 2) return null;
  const left = parts[0] ? parts[0].split(':') : [];
  const right = parts.length === 2 && parts[1] ? parts[1].split(':') : [];
  const missing = 8 - (left.length + right.length);
  if (parts.length === 1 && left.length !== 8) return null;
  if (parts.length === 2 && missing < 1) return null;
  const full =
    parts.length === 2
      ? [...left, ...Array<string>(missing).fill('0'), ...right]
      : left;
  if (full.length !== 8) return null;
  const hexRe = /^[0-9a-f]{1,4}$/;
  if (!full.every((h) => hexRe.test(h))) return null;
  return full.map((h) => h.padStart(4, '0'));
}

export function isValidIpv6(address: string): boolean {
  return expandIpv6(address) !== null;
}

export function ipv6SamePrefix(a: string, b: string, prefix: number): boolean {
  if (prefix < 0 || prefix > 128) return false;
  const ea = expandIpv6(a);
  const eb = expandIpv6(b);
  if (!ea || !eb) return false;
  const bitsA = ea.map((h) => parseInt(h, 16).toString(2).padStart(16, '0')).join('');
  const bitsB = eb.map((h) => parseInt(h, 16).toString(2).padStart(16, '0')).join('');
  return bitsA.slice(0, prefix) === bitsB.slice(0, prefix);
}
