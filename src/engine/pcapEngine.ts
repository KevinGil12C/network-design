import type { PacketLogEntry, PingBurstResult, SimPacket } from '../types/network';
import { ipInSubnet, ipToInt, parseCidr } from './subnetting';

export interface CapturedPcapPacket {
  timeAbsoluteMs: number;
  source: string;
  destination: string;
  protocol: string;
  length: number;
  ttl?: number;
  sourcePort?: number;
  destinationPort?: number;
  info: string;
}

export interface PcapSource {
  logs?: PacketLogEntry[];
  packets?: SimPacket[];
  bursts?: PingBurstResult[];
  captured?: CapturedPcapPacket[];
  baseTime?: number;
}

export interface PcapRow {
  no: number;
  time: string;
  timeAbsoluteMs: number;
  timeRelativeMs: number;
  source: string;
  destination: string;
  protocol: string;
  length: number;
  info: string;
  streamId: string;
  status: 'ok' | 'fail';
  sourcePort?: number;
  destinationPort?: number;
  sequence?: number;
  ttl: number;
  hopCount?: number;
  latencyMs?: number;
  origin: 'log' | 'packet' | 'burst' | 'capture';
}

export interface PcapFilter {
  text?: string;
  ip?: string;
  protocol?: string;
  status?: string;
  streamId?: string;
}

export interface PcapStreamSummary {
  streamId: string;
  protocol: string;
  endpointA: string;
  endpointB: string;
  packets: number;
  bytes: number;
  firstTimeRelativeMs: number;
  lastTimeRelativeMs: number;
  successful: number;
  failed: number;
  status: 'ok' | 'fail' | 'mixed';
}

export interface PcapDocument {
  columns: string[];
  streams: PcapStreamSummary[];
  packets: Array<Record<string, string | number | undefined>>;
}

export const PCAP_COLUMNS = [
  'No.',
  'Time',
  'Source',
  'Destination',
  'Protocol',
  'Length',
  'Info',
] as const;

const PCAP_MAGIC_LITTLE_ENDIAN = 0xa1b2c3d4;
const PCAP_VERSION_MAJOR = 2;
const PCAP_VERSION_MINOR = 4;
const PCAP_SNAPLEN = 65535;
const PCAP_LINKTYPE_ETHERNET = 1;
const ETHERTYPE_IPV4 = 0x0800;
const IP_VERSION_IHL = 0x45;
const IP_FLAG_DONT_FRAGMENT = 0x4000;
const IP_TTL_DEFAULT = 64;
const IP_PROTOCOL_ICMP = 1;
const IP_PROTOCOL_TCP = 6;
const IP_PROTOCOL_UDP = 17;
const ICMP_ECHO_REQUEST_TYPE = 8;
const ICMP_DESTINATION_UNREACHABLE_TYPE = 3;
const ICMP_CODE_ZERO = 0;
const TCP_DATA_OFFSET_FIVE_WORDS = 5 << 4;
const TCP_FLAGS_PSH_ACK = 0x18;
const TCP_WINDOW_SIZE = 8192;
const ZERO_CHECKSUM = 0;
const ICMP_TRANSPORT_HEADER_BYTES = 8;
const TCP_TRANSPORT_HEADER_BYTES = 20;
const UDP_TRANSPORT_HEADER_BYTES = 8;
const ETHERNET_HEADER_BYTES = 14;
const IPV4_HEADER_BYTES = 20;
const PING_BURST_INTERVAL_MS = 1000;

interface PcapDraft {
  order: number;
  timeAbsoluteMs: number;
  source: string;
  destination: string;
  protocol: string;
  sourcePort?: number;
  destinationPort?: number;
  info: string;
  status: 'ok' | 'fail';
  sequence?: number;
  ttl: number;
  hopCount?: number;
  latencyMs?: number;
  length?: number;
  origin: PcapRow['origin'];
}

interface ProtocolLabel {
  protocol: string;
  port?: number;
  service?: string;
}

function hashString(value: string): number {
  let hash = 2166136261;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 16777619) >>> 0;
  }
  return hash >>> 0;
}

function parseProtocolLabel(label: string): ProtocolLabel {
  const trimmed = label.trim();
  const match = /^(ICMP|TCP|UDP)\b(?::(\d{1,5}))?(?:\s+(.*))?$/i.exec(trimmed);
  if (!match) {
    return { protocol: trimmed.toUpperCase() || 'OTHER', service: trimmed };
  }
  return {
    protocol: match[1].toUpperCase(),
    port: match[2] ? Number(match[2]) : undefined,
    service: match[3]?.trim(),
  };
}

function normalizeStatus(success: boolean): 'ok' | 'fail' {
  return success ? 'ok' : 'fail';
}

function joinInfo(parts: Array<string | undefined>): string {
  return parts.filter((part) => Boolean(part?.trim())).join(' · ');
}

function safeTimestamp(value: number | undefined, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function parseLabelPort(protocol: string, port: number | undefined): number | undefined {
  if (protocol === 'ICMP') return undefined;
  return typeof port === 'number' && port >= 0 && port <= 65535 ? port : undefined;
}

function draftSignature(draft: PcapDraft): string {
  return [
    draft.protocol.toUpperCase(),
    draft.source,
    draft.destination,
    draft.sourcePort ?? '',
    draft.destinationPort ?? '',
    draft.status,
  ].join('|');
}

function logToDraft(log: PacketLogEntry, order: number, baseTime: number): PcapDraft {
  const parsed = parseProtocolLabel(log.protocolLabel);
  const destinationPort = parseLabelPort(parsed.protocol, parsed.port);
  const sourceAddress = log.sourceIp || log.sourceName;
  const destinationAddress = log.targetIp || log.targetName;
  return {
    order,
    timeAbsoluteMs: safeTimestamp(log.timestamp, baseTime),
    source: sourceAddress,
    destination: destinationAddress,
    protocol: parsed.protocol,
    destinationPort,
    info: joinInfo([parsed.service, log.statusLabel, log.detail]),
    status: normalizeStatus(log.success),
    ttl: Math.max(1, IP_TTL_DEFAULT - Math.max(0, log.hops)),
    hopCount: log.hops,
    latencyMs: log.latencyMs,
    origin: 'log',
  };
}

function resultToDraft(
  result: SimPacket['result'],
  source: string,
  target: string,
  label: string,
  order: number,
  timeAbsoluteMs: number,
  sequence: number | undefined,
  origin: PcapRow['origin'],
): PcapDraft {
  const protocol = result?.protocol ? result.protocol.toUpperCase() : parseProtocolLabel(label).protocol;
  const destinationPort = parseLabelPort(protocol, result?.port ?? parseProtocolLabel(label).port);
  const statusLabel = result?.statusLabel ?? (result?.success === false ? 'RECHAZADO' : 'CONECTADO');
  const sourceAddress = result?.sourceIp || source;
  const destinationAddress = result?.targetIp || target;
  return {
    order,
    timeAbsoluteMs,
    source: sourceAddress,
    destination: destinationAddress,
    protocol,
    destinationPort,
    info: joinInfo([label, protocol === 'ICMP' ? 'Echo request' : undefined, statusLabel, result?.diagnosis]),
    status: normalizeStatus(result?.success !== false),
    sequence,
    ttl: Math.max(1, IP_TTL_DEFAULT - Math.max(0, (result?.pathDeviceIds.length ?? 1) - 1)),
    hopCount: result ? Math.max(0, result.pathDeviceIds.length - 1) : undefined,
    latencyMs: result?.rttMs,
    origin,
  };
}

function buildDrafts(source: PcapSource): PcapDraft[] {
  const baseTime = safeTimestamp(source.baseTime, 0);
  const drafts: PcapDraft[] = [];
  const seen = new Set<string>();
  let occurrences = new Map<string, number>();
  let order = 0;

  const push = (draft: PcapDraft) => {
    const signature = draftSignature(draft);
    const occurrence = occurrences.get(signature) ?? 0;
    occurrences.set(signature, occurrence + 1);
    const eventKey = `${signature}#${occurrence}`;
    if (seen.has(eventKey)) return;
    seen.add(eventKey);
    drafts.push(draft);
  };

  for (const log of source.logs ?? []) {
    push(logToDraft(log, order, baseTime));
    order += 1;
  }
  occurrences = new Map<string, number>();
  for (const packet of source.packets ?? []) {
    if (!packet.result) continue;
    push(resultToDraft(packet.result, packet.sourceId, packet.targetId, packet.label, order, safeTimestamp(packet.createdAt, baseTime), undefined, 'packet'));
    order += 1;
  }
  occurrences = new Map<string, number>();
  for (const burst of source.bursts ?? []) {
    burst.results.forEach((result, index) => {
      const time = baseTime + index * PING_BURST_INTERVAL_MS;
      push(resultToDraft(result, burst.sourceId, burst.targetId, 'ICMP Echo request', order + index, time, index + 1, 'burst'));
    });
    order += burst.results.length;
  }
  for (const packet of source.captured ?? []) {
    drafts.push({
      order,
      timeAbsoluteMs: safeTimestamp(packet.timeAbsoluteMs, baseTime),
      source: packet.source,
      destination: packet.destination,
      protocol: packet.protocol.toUpperCase(),
      sourcePort: packet.sourcePort,
      destinationPort: packet.destinationPort,
      info: packet.info,
      status: 'ok',
      ttl: packet.ttl ?? IP_TTL_DEFAULT,
      length: packet.length,
      origin: 'capture',
    });
    order += 1;
  }

  return drafts.sort((a, b) => a.timeAbsoluteMs - b.timeAbsoluteMs || a.order - b.order);
}

function makeStreamId(draft: PcapDraft): string {
  const protocol = draft.protocol.toUpperCase();
  const addresses = [draft.source, draft.destination].sort();
  const ports = Array.from(
    new Set([draft.sourcePort ?? 0, draft.destinationPort ?? 0]),
  ).sort((a, b) => a - b);
  return `${protocol}:${addresses[0]}:${addresses[1]}:${ports.join('-')}`;
}

function syntheticLength(draft: PcapDraft): number {
  const minimum =
    draft.protocol === 'TCP'
      ? ETHERNET_HEADER_BYTES + IPV4_HEADER_BYTES + TCP_TRANSPORT_HEADER_BYTES
      : draft.protocol === 'UDP'
        ? ETHERNET_HEADER_BYTES + IPV4_HEADER_BYTES + UDP_TRANSPORT_HEADER_BYTES
        : ETHERNET_HEADER_BYTES + IPV4_HEADER_BYTES + ICMP_TRANSPORT_HEADER_BYTES + 12;
  const spread = draft.protocol === 'ICMP' ? 64 : 128;
  const seed = `${draft.protocol}|${draft.source}|${draft.destination}|${draft.sourcePort ?? 0}|${draft.destinationPort ?? 0}|${draft.status}|${draft.sequence ?? 0}`;
  return minimum + (hashString(seed) % spread);
}

export function buildPcapRows(source: PcapSource): PcapRow[] {
  const drafts = buildDrafts(source);
  const firstTime = drafts.length > 0 ? drafts[0].timeAbsoluteMs : 0;
  return drafts.map((draft, index) => {
    const relative = Math.max(0, draft.timeAbsoluteMs - firstTime);
    return {
      no: index + 1,
      time: (relative / 1000).toFixed(6),
      timeAbsoluteMs: draft.timeAbsoluteMs,
      timeRelativeMs: relative,
      source: draft.source,
      destination: draft.destination,
      protocol: draft.protocol,
      length: draft.length ?? syntheticLength(draft),
      info: draft.info,
      streamId: makeStreamId(draft),
      status: draft.status,
      sourcePort: draft.sourcePort,
      destinationPort: draft.destinationPort,
      sequence: draft.sequence,
      ttl: draft.ttl,
      hopCount: draft.hopCount,
      latencyMs: draft.latencyMs,
      origin: draft.origin,
    };
  });
}

function ipFilterMatches(row: PcapRow, term: string): boolean {
  const value = term.trim().toLowerCase();
  if (!value) return true;
  const cidr = parseCidr(value);
  if (cidr) {
    return (
      ipInSubnet(row.source, cidr.ip, cidr.prefix) ||
      ipInSubnet(row.destination, cidr.ip, cidr.prefix) ||
      row.source.toLowerCase().includes(value) ||
      row.destination.toLowerCase().includes(value)
    );
  }
  return row.source.toLowerCase().includes(value) || row.destination.toLowerCase().includes(value);
}

function statusFilterMatches(status: string, term: string): boolean {
  const value = term.trim().toLowerCase();
  if (!value || value === 'all' || value === 'todos') return true;
  if (['ok', 'success', 'connected', 'conectado', 'conectados'].includes(value)) return status === 'ok';
  if (['fail', 'error', 'rejected', 'fallido', 'fallidos'].includes(value)) return status === 'fail';
  return status === value;
}

export function filterPcapRows(rows: PcapRow[], filter: PcapFilter): PcapRow[] {
  const text = filter.text?.trim().toLowerCase() ?? '';
  const protocol = filter.protocol?.trim().toLowerCase() ?? '';
  const streamId = filter.streamId?.trim() ?? '';
  return rows.filter((row) => {
    if (!ipFilterMatches(row, filter.ip ?? '')) return false;
    if (protocol && protocol !== 'all' && !row.protocol.toLowerCase().includes(protocol)) return false;
    if (!statusFilterMatches(row.status, filter.status ?? '')) return false;
    if (streamId && row.streamId !== streamId) return false;
    if (!text) return true;
    const searchable = [row.no, row.time, row.source, row.destination, row.protocol, row.length, row.info, row.streamId, row.status]
      .join(' ')
      .toLowerCase();
    return searchable.includes(text);
  });
}

export function groupPcapStreams(rows: PcapRow[]): PcapStreamSummary[] {
  const streams = new Map<string, PcapStreamSummary>();
  for (const row of rows) {
    let stream = streams.get(row.streamId);
    if (!stream) {
      const endpoints = row.streamId.split(':');
      stream = {
        streamId: row.streamId,
        protocol: row.protocol,
        endpointA: endpoints[1] ?? row.source,
        endpointB: endpoints[2] ?? row.destination,
        packets: 0,
        bytes: 0,
        firstTimeRelativeMs: row.timeRelativeMs,
        lastTimeRelativeMs: row.timeRelativeMs,
        successful: 0,
        failed: 0,
        status: 'ok',
      };
      streams.set(row.streamId, stream);
    }
    stream.packets += 1;
    stream.bytes += row.length;
    stream.firstTimeRelativeMs = Math.min(stream.firstTimeRelativeMs, row.timeRelativeMs);
    stream.lastTimeRelativeMs = Math.max(stream.lastTimeRelativeMs, row.timeRelativeMs);
    if (row.status === 'ok') stream.successful += 1;
    else stream.failed += 1;
  }
  return Array.from(streams.values())
    .map((stream) => ({
      ...stream,
      status: stream.failed > 0 && stream.successful > 0 ? ('mixed' as const) : stream.failed > 0 ? ('fail' as const) : ('ok' as const),
    }))
    .sort((a, b) => a.firstTimeRelativeMs - b.firstTimeRelativeMs || a.streamId.localeCompare(b.streamId));
}

export function followStream(rows: PcapRow[], streamId: string): PcapRow[] {
  return rows
    .filter((row) => row.streamId === streamId)
    .sort((a, b) => a.timeRelativeMs - b.timeRelativeMs || a.no - b.no);
}

function escapeCsv(value: string | number): string {
  const text = String(value);
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export function buildPcapCsv(rows: PcapRow[]): string {
  const lines = [
    PCAP_COLUMNS.join(','),
    ...rows.map((row) =>
      [row.no, row.time, row.source, row.destination, row.protocol, row.length, row.info]
        .map(escapeCsv)
        .join(','),
    ),
  ];
  return `\uFEFF${lines.join('\r\n')}\r\n`;
}

export function buildPcapJson(rows: PcapRow[]): string {
  const document: PcapDocument = {
    columns: [...PCAP_COLUMNS],
    streams: groupPcapStreams(rows),
    packets: rows.map((row) => ({
      no: row.no,
      time: row.time,
      source: row.source,
      destination: row.destination,
      protocol: row.protocol,
      length: row.length,
      info: row.info,
      streamId: row.streamId,
      status: row.status,
      timeRelativeMs: row.timeRelativeMs,
      sourcePort: row.sourcePort,
      destinationPort: row.destinationPort,
      sequence: row.sequence,
      latencyMs: row.latencyMs,
      origin: row.origin,
    })),
  };
  return JSON.stringify(document, null, 2);
}

function ipToBytes(ip: string): Uint8Array {
  const value = ipToInt(ip) ?? 0;
  return new Uint8Array([(value >>> 24) & 255, (value >>> 16) & 255, (value >>> 8) & 255, value & 255]);
}

function macFromIp(ip: string, locallyAdministered: boolean): Uint8Array {
  const value = ipToInt(ip) ?? 0;
  return new Uint8Array([
    locallyAdministered ? 0x02 : 0x02,
    (value >>> 24) & 255,
    (value >>> 16) & 255,
    (value >>> 8) & 255,
    value & 255,
    hashString(ip) & 255,
  ]);
}

function protocolNumber(protocol: string): number {
  const value = protocol.toUpperCase();
  if (value === 'ICMP') return IP_PROTOCOL_ICMP;
  if (value === 'TCP') return IP_PROTOCOL_TCP;
  return IP_PROTOCOL_UDP;
}

function transportHeaderBytes(protocol: string): number {
  const value = protocol.toUpperCase();
  if (value === 'ICMP') return ICMP_TRANSPORT_HEADER_BYTES;
  if (value === 'TCP') return TCP_TRANSPORT_HEADER_BYTES;
  return UDP_TRANSPORT_HEADER_BYTES;
}

function buildPayload(row: PcapRow, length: number): Uint8Array {
  const payload = new Uint8Array(length);
  let state = hashString(`${row.no}|${row.streamId}|${row.timeRelativeMs}`) || 1;
  for (let index = 0; index < length; index += 1) {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    payload[index] = state & 255;
  }
  return payload;
}

function buildTransportBytes(row: PcapRow): Uint8Array {
  const headerBytes = transportHeaderBytes(row.protocol);
  const minimumFrame = ETHERNET_HEADER_BYTES + IPV4_HEADER_BYTES + headerBytes;
  const payloadLength = Math.max(0, row.length - minimumFrame);
  const transport = new Uint8Array(headerBytes + payloadLength);
  const view = new DataView(transport.buffer);
  const protocol = row.protocol.toUpperCase();

  if (protocol === 'ICMP') {
    transport[0] = row.status === 'ok' ? ICMP_ECHO_REQUEST_TYPE : ICMP_DESTINATION_UNREACHABLE_TYPE;
    transport[1] = ICMP_CODE_ZERO;
    view.setUint16(2, ZERO_CHECKSUM, true);
    view.setUint16(4, hashString(row.source) & 0xffff, true);
    view.setUint16(6, (row.sequence ?? row.no) & 0xffff, true);
  } else if (protocol === 'TCP') {
    view.setUint16(0, row.sourcePort ?? 40000, true);
    view.setUint16(2, row.destinationPort ?? 0, true);
    view.setUint32(4, 1000 + row.no, true);
    view.setUint32(8, 1, true);
    transport[12] = TCP_DATA_OFFSET_FIVE_WORDS;
    transport[13] = TCP_FLAGS_PSH_ACK;
    view.setUint16(14, TCP_WINDOW_SIZE, true);
    view.setUint16(16, ZERO_CHECKSUM, true);
    view.setUint16(18, 0, true);
  } else {
    view.setUint16(0, row.sourcePort ?? 40000, true);
    view.setUint16(2, row.destinationPort ?? 0, true);
    view.setUint16(4, UDP_TRANSPORT_HEADER_BYTES + payloadLength, true);
    view.setUint16(6, ZERO_CHECKSUM, true);
  }

  transport.set(buildPayload(row, payloadLength), headerBytes);
  return transport;
}

function buildFrameBytes(row: PcapRow): Uint8Array {
  const transport = buildTransportBytes(row);
  const totalLength = IPV4_HEADER_BYTES + transport.length;
  const frame = new Uint8Array(ETHERNET_HEADER_BYTES + totalLength);
  const view = new DataView(frame.buffer);
  frame.set(macFromIp(row.destination, false), 0);
  frame.set(macFromIp(row.source, true), 6);
  view.setUint16(12, ETHERTYPE_IPV4, true);
  frame[14] = IP_VERSION_IHL;
  view.setUint16(16, totalLength, true);
  view.setUint16(18, row.no & 0xffff, true);
  view.setUint16(20, IP_FLAG_DONT_FRAGMENT, true);
  frame[22] = row.ttl;
  frame[23] = protocolNumber(row.protocol);
  view.setUint16(24, ZERO_CHECKSUM, true);
  frame.set(ipToBytes(row.source), 26);
  frame.set(ipToBytes(row.destination), 30);
  frame.set(transport, 34);
  return frame;
}

export function buildPcapBinary(rows: PcapRow[]): Uint8Array {
  const frames = rows.map(buildFrameBytes);
  const totalBytes = frames.reduce((sum, frame) => sum + 16 + frame.length, 24);
  const bytes = new Uint8Array(totalBytes);
  const view = new DataView(bytes.buffer);
  view.setUint32(0, PCAP_MAGIC_LITTLE_ENDIAN, true);
  view.setUint16(4, PCAP_VERSION_MAJOR, true);
  view.setUint16(6, PCAP_VERSION_MINOR, true);
  view.setUint32(8, 0, true);
  view.setUint32(12, 0, true);
  view.setUint32(16, PCAP_SNAPLEN, true);
  view.setUint32(20, PCAP_LINKTYPE_ETHERNET, true);

  let offset = 24;
  frames.forEach((frame, index) => {
    const absolute = Math.max(0, rows[index].timeAbsoluteMs || 0);
    view.setUint32(offset, Math.floor(absolute / 1000), true);
    view.setUint32(offset + 4, Math.floor(absolute % 1000) * 1000 + (rows[index].no % 1000), true);
    view.setUint32(offset + 8, frame.length, true);
    view.setUint32(offset + 12, frame.length, true);
    bytes.set(frame, offset + 16);
    offset += 16 + frame.length;
  });
  return bytes;
}
