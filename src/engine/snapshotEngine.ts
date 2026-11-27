import type {
  CanvasNote,
  Device,
  Link,
  SnapshotDiffEntry,
  SubnetZone,
} from '../types/network';

export interface ParsedSnapshot {
  name: string;
  devices: Device[];
  links: Link[];
  zones: SubnetZone[];
  notes: CanvasNote[];
}

export function parseSnapshotJson(json: string): ParsedSnapshot | null {
  try {
    const parsed = JSON.parse(json) as {
      workspace?: {
        name?: string;
        devices?: Device[];
        links?: Link[];
        zones?: SubnetZone[];
        notes?: CanvasNote[];
      };
      devices?: Device[];
      links?: Link[];
      zones?: SubnetZone[];
      notes?: CanvasNote[];
    };
    const workspace = parsed.workspace;
    const devices = workspace?.devices ?? parsed.devices;
    const links = workspace?.links ?? parsed.links;
    const zones = workspace?.zones ?? parsed.zones;
    const notes = workspace?.notes ?? parsed.notes;
    if (!Array.isArray(devices) || !Array.isArray(links) || !Array.isArray(zones)) return null;
    return {
      name: workspace?.name ?? 'Sin nombre',
      devices,
      links,
      zones,
      notes: Array.isArray(notes) ? notes : [],
    };
  } catch {
    return null;
  }
}

function labelFor(entity: string, item: { name?: string; label?: string; id: string }): string {
  return item.name ?? item.label ?? item.id;
}

function compareById<T extends { id: string }>(
  entity: 'device' | 'link' | 'zone' | 'note',
  current: T[],
  previous: T[],
  describe: (item: T) => string,
): SnapshotDiffEntry[] {
  const entries: SnapshotDiffEntry[] = [];
  const currentMap = new Map(current.map((item) => [item.id, item]));
  const previousMap = new Map(previous.map((item) => [item.id, item]));

  for (const item of current) {
    const old = previousMap.get(item.id);
    if (!old) {
      entries.push({
        kind: 'added',
        entity,
        id: item.id,
        label: labelFor(entity, item),
      });
      continue;
    }
    const nowText = describe(item);
    const oldText = describe(old);
    if (nowText !== oldText) {
      entries.push({
        kind: 'changed',
        entity,
        id: item.id,
        label: labelFor(entity, item),
        detail: `${oldText} → ${nowText}`,
      });
    }
  }

  for (const item of previous) {
    if (!currentMap.has(item.id)) {
      entries.push({
        kind: 'removed',
        entity,
        id: item.id,
        label: labelFor(entity, item),
      });
    }
  }

  return entries;
}

function describeDevice(device: Device): string {
  const ips = device.interfaces
    .map((iface) => `${iface.name}:${iface.ip ?? 'sin IP'}${iface.gateway ? ` gw ${iface.gateway}` : ''}`)
    .join(', ');
  return `${device.type} ${ips}`;
}

function describeLink(link: Link): string {
  return `${link.source}/${link.sourceInterface} → ${link.target}/${link.targetInterface} ${link.status}`;
}

function describeZone(zone: SubnetZone): string {
  return `${zone.network}/${zone.prefix} vlan ${zone.vlanId ?? '—'}`;
}

function describeNote(note: CanvasNote): string {
  return `${note.title}: ${note.text}`;
}

export function compareSnapshotJson(
  json: string,
  current: {
    devices: Device[];
    links: Link[];
    zones: SubnetZone[];
    notes: CanvasNote[];
  },
): SnapshotDiffEntry[] {
  const snapshot = parseSnapshotJson(json);
  if (!snapshot) return [];
  return [
    ...compareById('device', current.devices, snapshot.devices, describeDevice),
    ...compareById('link', current.links, snapshot.links, describeLink),
    ...compareById('zone', current.zones, snapshot.zones, describeZone),
    ...compareById('note', current.notes, snapshot.notes, describeNote),
  ];
}
