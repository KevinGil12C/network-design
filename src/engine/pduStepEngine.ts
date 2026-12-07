import type {
  Device,
  Link,
  NatTranslationTrace,
  SimPacket,
  TraceLayer,
  TraceStep,
} from '../types/network';
import { isRouterLike } from './deviceFactory';

export interface PduOsiLayerInfo {
  layer: TraceLayer;
  name: string;
  summary: string;
  fields: Array<{ label: string; value: string }>;
  active: boolean;
}

export interface PduEvent {
  index: number;
  timeMs: number;
  deviceId?: string;
  deviceName: string;
  linkId?: string;
  layer: TraceLayer;
  title: string;
  detail: string;
  status: TraceStep['status'];
  ttl: number;
  sourceIp: string;
  targetIp: string;
  nat?: NatTranslationTrace;
  osiLayers: PduOsiLayerInfo[];
}

function syntheticMac(id: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < id.length; i += 1) {
    hash ^= id.charCodeAt(i);
    hash = Math.imul(hash, 16777619) >>> 0;
  }
  const bytes = [
    0x02,
    (hash >>> 24) & 0xff,
    (hash >>> 16) & 0xff,
    (hash >>> 8) & 0xff,
    hash & 0xff,
    (id.length * 17) & 0xff,
  ];
  return bytes.map((b) => b.toString(16).padStart(2, '0')).join(':');
}

function findNextDeviceId(path: string[], currentId?: string): string | undefined {
  if (!currentId || path.length === 0) return undefined;
  const idx = path.indexOf(currentId);
  if (idx >= 0 && idx + 1 < path.length) return path[idx + 1];
  return undefined;
}

function findLinkLabel(links: Link[], linkId?: string, devices?: Device[]): string {
  if (!linkId) return 'Interno';
  const link = links.find((entry) => entry.id === linkId);
  if (!link) return linkId;
  const src = devices?.find((d) => d.id === link.source)?.name ?? link.source;
  const dst = devices?.find((d) => d.id === link.target)?.name ?? link.target;
  return `${src} ↔ ${dst}`;
}

export function buildPduTimeline(
  packet: SimPacket,
  devices: Device[],
  links: Link[],
): PduEvent[] {
  const result = packet.result;
  if (!result) return [];

  const deviceMap = new Map(devices.map((d) => [d.id, d]));
  const baseSrcIp = result.sourceIp ?? packet.sourceId;
  const baseDstIp = result.targetIp ?? packet.targetId;
  let currentSrcIp = baseSrcIp;
  let currentDstIp = baseDstIp;
  let ttl = 64;
  const seenRouters = new Set<string>();

  return result.steps.map((step, index) => {
    const dev = step.deviceId ? deviceMap.get(step.deviceId) : undefined;
    const deviceName = dev?.name ?? step.deviceId ?? 'Red';

    if (dev && isRouterLike(dev) && !seenRouters.has(dev.id) && step.layer === 'L3') {
      seenRouters.add(dev.id);
      ttl = Math.max(1, ttl - 1);
    }

    const nat = result.natTranslations?.find((item) => item.deviceId === step.deviceId);
    if (nat) {
      if (nat.direction === 'snat') currentSrcIp = nat.translatedIp;
      if (nat.direction === 'dnat') currentDstIp = nat.translatedIp;
    }

    const nextDevId = findNextDeviceId(result.pathDeviceIds, step.deviceId);
    const srcMac = syntheticMac(step.deviceId ?? packet.sourceId);
    const dstMac = syntheticMac(nextDevId ?? packet.targetId);

    const l4Detail =
      result.protocol === 'ICMP'
        ? result.serviceLabel ?? 'ICMP Echo'
        : `${result.protocol}${result.port ? ` puerto ${result.port}` : ''}${result.serviceLabel ? ` (${result.serviceLabel})` : ''}`;

    const osiLayers: PduOsiLayerInfo[] = [
      {
        layer: 'L4',
        name: 'Capa 4 · Transporte',
        summary: l4Detail,
        active: step.layer === 'L4',
        fields: [
          { label: 'Protocolo', value: result.protocol },
          { label: 'Puerto / Servicio', value: result.port ? String(result.port) : (result.serviceLabel ?? 'ICMP') },
        ],
      },
      {
        layer: 'L3',
        name: 'Capa 3 · Red (IPv4)',
        summary: `${currentSrcIp} → ${currentDstIp} (TTL ${ttl})`,
        active: step.layer === 'L3',
        fields: [
          { label: 'IP Origen', value: currentSrcIp },
          { label: 'IP Destino', value: currentDstIp },
          { label: 'TTL', value: String(ttl) },
          ...(nat
            ? [
                {
                  label: `NAT (${nat.direction.toUpperCase()})`,
                  value: `${nat.originalIp} → ${nat.translatedIp}`,
                },
              ]
            : []),
        ],
      },
      {
        layer: 'L2',
        name: 'Capa 2 · Enlace (Ethernet)',
        summary: `${srcMac} → ${dstMac}`,
        active: step.layer === 'L2',
        fields: [
          { label: 'MAC Origen', value: srcMac },
          { label: 'MAC Destino', value: dstMac },
        ],
      },
      {
        layer: 'L1',
        name: 'Capa 1 · Física',
        summary: findLinkLabel(links, step.linkId, devices),
        active: step.layer === 'L1',
        fields: [
          { label: 'Medio / Enlace', value: findLinkLabel(links, step.linkId, devices) },
          { label: 'Estado', value: step.status.toUpperCase() },
        ],
      },
    ];

    return {
      index,
      timeMs: Number(((index + 1) * 0.45).toFixed(2)),
      deviceId: step.deviceId,
      deviceName,
      linkId: step.linkId,
      layer: step.layer,
      title: step.title,
      detail: step.detail,
      status: step.status,
      ttl,
      sourceIp: currentSrcIp,
      targetIp: currentDstIp,
      nat,
      osiLayers,
    };
  });
}
