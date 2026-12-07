/* ==========================================================================
 * Store global Zustand — Network Design
 * Autor: Kevin Jesus Coyote Gil (KevinGil12C) — MIT License 2026
 * ========================================================================== */

import { create } from 'zustand';
import type {
  CanvasNote,
  Device,
  DeviceInterface,
  DeviceType,
  Link,
  MediaType,
  NamedSnapshot,
  Notification,
  PacketLogEntry,
  PacketResult,
  PingBurstResult,
  SimMode,
  SimPacket,
  SnapshotDiffEntry,
  SubnetZone,
  SyslogEntry,
  ToolMode,
  ViewMode,
  VlsmAllocation,
} from '../types/network';
import type { DhcpResult as DhcpFlowResult } from '../engine/servicesEngine';
import { detectNetworkAlerts } from '../engine/alertEngine';
import { evaluateLab } from '../engine/labEngine';
import { compareSnapshotJson } from '../engine/snapshotEngine';
import {
  createDevice,
  createInterface,
  ensureDeviceServices,
  nextDeviceName,
  randomMac,
} from '../engine/deviceFactory';
import {
  detectIpConflicts,
  getSubnetInfo,
  intToIp,
  isApipa,
} from '../engine/subnetting';
import {
  defaultLinkBandwidthMbps,
  defaultLinkLatencyMs,
  packetResultToLogEntry,
} from '../engine/packetEngine';
import { simulatePacketAsync, simulatePingBurstAsync } from '../engine/simulationClient';
import {
  applyDhcpRelease,
  applyDhcpResult,
  requestDhcpForDevice,
} from '../engine/servicesEngine';
import { TUTORIALS } from '../data/tutorials';
import { ALL_LAB_SCENARIOS, getLabScenario } from '../data/labs';
import { getTemplate, emptyWorkspace } from '../data/templates';

const STORAGE_KEY = 'network-design:workspace:v1';
const SNAPSHOTS_KEY = 'network-design:snapshots:v1';
const LAB_KEY = 'network-design:labs:v1';
const SYSLOG_KEY = 'network-design:syslog:v1';

export interface Snapshot {
  devices: Device[];
  links: Link[];
  zones: SubnetZone[];
  notes?: CanvasNote[];
}

export interface NetworkState {
  devices: Device[];
  links: Link[];
  zones: SubnetZone[];
  notes: CanvasNote[];
  workspaceName: string;
  selectedDeviceId: string | null;
  selectedLinkId: string | null;
  selectedZoneId: string | null;
  selectedNoteId: string | null;
  view: ViewMode;
  simMode: SimMode;
  emulatorRunning: boolean;
  tool: ToolMode;
  connectionMedia: MediaType;
  notifications: Notification[];
  history: Snapshot[];
  future: Snapshot[];
  lastPacket: PacketResult | null;
  lastBurst: PingBurstResult | null;
  simPackets: SimPacket[];
  packetLogs: PacketLogEntry[];
  monitorOpen: boolean;
  pingBurstCount: number;
  tutorialProgress: Record<string, string[]>;
  activeTutorialId: string | null;
  labProgress: Record<string, string[]>;
  activeLabId: string | null;
  namedSnapshots: NamedSnapshot[];
  syslogEvents: SyslogEntry[];
  desktopDeviceId: string | null;
}

export interface NetworkActions {
  setView: (view: ViewMode) => void;
  setSimMode: (mode: SimMode) => void;
  setEmulatorRunning: (running: boolean) => void;
  setTool: (tool: ToolMode) => void;
  setConnectionMedia: (media: MediaType) => void;
  setMonitorOpen: (open: boolean) => void;
  setPingBurstCount: (count: number) => void;
  selectDevice: (id: string | null) => void;
  selectLink: (id: string | null) => void;
  selectZone: (id: string | null) => void;
  selectNote: (id: string | null) => void;
  clearSelection: () => void;
  openDesktop: (id: string) => void;
  closeDesktop: () => void;
  addDevice: (type: DeviceType, x?: number, y?: number) => string;
  deleteDevice: (id: string) => void;
  duplicateDevice: (id: string) => void;
  updateDevice: (id: string, updater: (device: Device) => Device) => void;
  moveDevice: (id: string, x: number, y: number) => void;
  updateInterface: (deviceId: string, ifaceId: string, patch: Partial<DeviceInterface>) => void;
  addInterface: (deviceId: string) => void;
  removeInterface: (deviceId: string, ifaceId: string) => void;
  setDevices: (updater: (devices: Device[]) => Device[]) => void;
  addLink: (input: {
    source: string;
    sourceInterface: string;
    target: string;
    targetInterface: string;
    media: MediaType;
    lengthM: number;
    wireless?: boolean;
  }) => boolean;
  deleteLink: (id: string) => void;
  updateLink: (id: string, patch: Partial<Link>) => void;
  addZone: (zone: Omit<SubnetZone, 'id'>) => string;
  updateZone: (id: string, patch: Partial<SubnetZone>) => void;
  moveZone: (id: string, x: number, y: number, width?: number, height?: number) => void;
  deleteZone: (id: string) => void;
  addNote: (note: Omit<CanvasNote, 'id'>) => string;
  updateNote: (id: string, patch: Partial<CanvasNote>) => void;
  moveNote: (id: string, x: number, y: number, width?: number, height?: number) => void;
  deleteNote: (id: string) => void;
  applyVlsm: (
    allocations: VlsmAllocation[],
    baseLabel?: string,
    options?: { withTopology?: boolean },
  ) => void;
  assignIpsToZone: (zoneId: string) => number;
  sendPing: (sourceId: string, targetId: string) => Promise<PacketResult>;
  sendPingBurst: (sourceId: string, targetId: string, count?: number) => Promise<PingBurstResult>;
  recordPacketResult: (result: PacketResult, overrideStatus?: string, overrideProtocol?: string) => void;
  clearPacketLogs: () => void;
  clearPackets: () => void;
  runDhcp: (deviceId: string) => DhcpFlowResult;
  releaseDhcp: (deviceId: string) => void;
  addNotification: (notification: Omit<Notification, 'id'>) => void;
  dismissNotification: (id: string) => void;
  undo: () => void;
  redo: () => void;
  loadTemplate: (id: string) => void;
  loadBlank: () => void;
  exportJson: () => string;
  importJson: (json: string, silent?: boolean) => boolean;
  saveLocal: () => boolean;
  loadLocal: () => boolean;
  refreshTutorials: () => void;
  setActiveTutorial: (id: string | null) => void;
  resetTutorial: (id: string) => void;
  refreshLabs: () => void;
  setActiveLab: (id: string | null) => void;
  resetLab: (id: string) => void;
  loadLab: (id: string) => boolean;
  loadLabSolution: () => boolean;
  addSyslogEntry: (entry: Omit<SyslogEntry, 'id'>) => void;
  refreshAlerts: () => void;
  clearSyslogEvents: () => void;
  saveNamedSnapshot: (name?: string) => boolean;
  deleteNamedSnapshot: (id: string) => void;
  restoreNamedSnapshot: (id: string) => boolean;
  compareNamedSnapshot: (id: string) => SnapshotDiffEntry[];
}

export type NetworkStore = NetworkState & NetworkActions;

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function snapshot(state: Snapshot): Snapshot {
  return {
    devices: clone(state.devices),
    links: clone(state.links),
    zones: clone(state.zones),
    notes: clone(state.notes ?? []),
  };
}

function historyWith(state: Snapshot & { history: Snapshot[] }): Snapshot[] {
  return [...state.history, snapshot(state)].slice(-60);
}

function readStored<T>(key: string, fallback: T): T {
  try {
    if (typeof localStorage === 'undefined') return fallback;
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function writeStored(key: string, value: unknown): void {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    return;
  }
}

function mergeSyslog(current: SyslogEntry[], incoming: SyslogEntry[]): SyslogEntry[] {
  const map = new Map<string, SyslogEntry>();
  for (const entry of [...incoming, ...current]) {
    const key = `${entry.source}\u0000${entry.message}`;
    if (!map.has(key)) map.set(key, entry);
  }
  return Array.from(map.values())
    .sort((a, b) => b.timestamp - a.timestamp)
    .slice(0, 500);
}

function evaluateLabs(ctx: Snapshot): Record<string, string[]> {
  const progress: Record<string, string[]> = {};
  for (const lab of ALL_LAB_SCENARIOS) {
    const result = evaluateLab(lab, ctx.devices, ctx.links, ctx.zones);
    progress[lab.id] = result.completed;
  }
  return progress;
}

function loadLabState(): { activeLabId: string | null; labProgress: Record<string, string[]> } {
  const stored = readStored<{ activeLabId?: string | null; labProgress?: Record<string, string[]> }>(
    LAB_KEY,
    {},
  );
  return {
    activeLabId: stored.activeLabId ?? null,
    labProgress: stored.labProgress ?? {},
  };
}

function persistLabState(state: { activeLabId: string | null; labProgress: Record<string, string[]> }): void {
  writeStored(LAB_KEY, state);
}

const TUTORIAL_KEY = 'network-design:tutorials:v1';
const UI_PREFS_KEY = 'network-design:ui:v1';

function loadTutorialState(): {
  activeTutorialId: string | null;
  tutorialProgress: Record<string, string[]>;
} {
  const stored = readStored<{
    activeTutorialId?: string | null;
    tutorialProgress?: Record<string, string[]>;
  }>(TUTORIAL_KEY, {});
  return {
    activeTutorialId: stored.activeTutorialId ?? 'lan-basica',
    tutorialProgress: stored.tutorialProgress ?? {},
  };
}

function persistTutorialState(state: {
  activeTutorialId: string | null;
  tutorialProgress: Record<string, string[]>;
}): void {
  writeStored(TUTORIAL_KEY, state);
}

function mergeProgress(
  previous: Record<string, string[]>,
  evaluated: Record<string, string[]>,
): Record<string, string[]> {
  const merged: Record<string, string[]> = { ...previous };
  for (const [key, steps] of Object.entries(evaluated)) {
    const existing = previous[key] ?? [];
    merged[key] = Array.from(new Set([...existing, ...steps]));
  }
  return merged;
}

function loadUiPrefs(): { view: ViewMode; simMode: SimMode; monitorOpen: boolean } {
  const stored = readStored<{ view?: ViewMode; simMode?: SimMode; monitorOpen?: boolean }>(
    UI_PREFS_KEY,
    {},
  );
  return {
    view: stored.view ?? 'logical',
    simMode: stored.simMode ?? 'realtime',
    monitorOpen: Boolean(stored.monitorOpen),
  };
}

function persistUiPrefs(prefs: { view: ViewMode; simMode: SimMode; monitorOpen: boolean }): void {
  writeStored(UI_PREFS_KEY, prefs);
}

function normalizeDevices(devices: Device[]): Device[] {
  const conflicts = detectIpConflicts(devices);
  const endTypes = new Set<DeviceType>(['pc', 'laptop', 'server', 'printer', 'voip-phone']);
  return devices.map((device) => {
    const hasConflict = conflicts.some((c) => c.deviceIds.includes(device.id));
    const hasApipa = device.interfaces.some((i) => isApipa(i.ip));
    const needsIp =
      endTypes.has(device.type) &&
      !device.interfaces.some((i) => i.enabled && i.ip) &&
      !device.interfaces.some((i) => i.dhcp);
    let status: Device['status'] = 'ok';
    if (hasConflict) status = 'error';
    else if (hasApipa || needsIp) status = 'warning';
    return {
      ...device,
      status,
      config: {
        ...device.config,
        rip: device.config?.rip ?? { enabled: false, networks: [] },
        ospf: device.config?.ospf ?? { enabled: false, area: 0, networks: [] },
        bgp: device.config?.bgp ?? {
          enabled: false,
          asn: 65000,
          localPref: 100,
          neighbors: [],
          networks: [],
          redistribute: { ospf: false, rip: false },
        },
        wanFailover: device.config?.wanFailover ?? { enabled: false },
        stp: device.config?.stp ?? {
          enabled: device.type.startsWith('switch'),
          priority: 32768,
        },
        services: ensureDeviceServices(device.config?.services),
      },
    };
  });
}

function evaluateTutorials(ctx: Snapshot): Record<string, string[]> {
  const progress: Record<string, string[]> = {};
  for (const tutorial of TUTORIALS) {
    const completed: string[] = [];
    for (const step of tutorial.steps) {
      try {
        if (step.validate(ctx)) completed.push(step.id);
      } catch {
        // Un validador nunca debe romper el store.
      }
    }
    progress[tutorial.id] = completed;
  }
  return progress;
}

function withDerived(
  state: NetworkStore,
  partial: Partial<NetworkState>,
  recordHistory = true,
): Partial<NetworkStore> {
  const devices = partial.devices ?? state.devices;
  const links = partial.links ?? state.links;
  const zones = partial.zones ?? state.zones;
  const ctx: Snapshot = { devices, links, zones };
  const alerts = detectNetworkAlerts(devices, links, state.packetLogs ?? []);
  const syslogEvents = mergeSyslog(state.syslogEvents ?? [], alerts);
  const labProgress = mergeProgress(state.labProgress, evaluateLabs(ctx));
  const tutorialProgress = mergeProgress(state.tutorialProgress, evaluateTutorials(ctx));
  writeStored(SYSLOG_KEY, syslogEvents);
  persistLabState({ activeLabId: state.activeLabId, labProgress });
  persistTutorialState({ activeTutorialId: state.activeTutorialId, tutorialProgress });
  return {
    ...partial,
    history: recordHistory ? historyWith(state) : state.history,
    future: recordHistory ? [] : state.future,
    tutorialProgress,
    labProgress,
    syslogEvents,
  };
}

function makeZoneId(): string {
  return `zone-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

const initial = emptyWorkspace();
const storedLabState = loadLabState();
const storedTutorialState = loadTutorialState();
const storedUiPrefs = loadUiPrefs();

export const useNetworkStore = create<NetworkStore>((set, get) => ({
  devices: initial.devices,
  links: initial.links,
  zones: initial.zones,
  notes: initial.notes ?? [],
  workspaceName: 'Nuevo diseño',
  selectedDeviceId: null,
  selectedLinkId: null,
  selectedZoneId: null,
  selectedNoteId: null,
  view: storedUiPrefs.view,
  simMode: storedUiPrefs.simMode,
  emulatorRunning: false,
  tool: 'select',
  connectionMedia: 'auto',
  notifications: [],
  history: [],
  future: [],
  lastPacket: null,
  lastBurst: null,
  simPackets: [],
  packetLogs: [],
  monitorOpen: storedUiPrefs.monitorOpen,
  pingBurstCount: 1,
  tutorialProgress: mergeProgress(
    storedTutorialState.tutorialProgress,
    evaluateTutorials({ devices: initial.devices, links: initial.links, zones: initial.zones }),
  ),
  activeTutorialId: storedTutorialState.activeTutorialId,
  labProgress: storedLabState.labProgress,
  activeLabId: storedLabState.activeLabId,
  namedSnapshots: readStored<NamedSnapshot[]>(SNAPSHOTS_KEY, []),
  syslogEvents: readStored<SyslogEntry[]>(SYSLOG_KEY, []),
  desktopDeviceId: null,

  setView: (view) => {
    const state = get();
    persistUiPrefs({ view, simMode: state.simMode, monitorOpen: state.monitorOpen });
    set({ view });
  },
  setSimMode: (simMode) => {
    const state = get();
    persistUiPrefs({ view: state.view, simMode, monitorOpen: state.monitorOpen });
    set({ simMode });
  },
  setEmulatorRunning: (emulatorRunning) => set({ emulatorRunning }),
  setTool: (tool) => set({ tool }),
  setConnectionMedia: (connectionMedia) => set({ connectionMedia }),
  setMonitorOpen: (monitorOpen) => set({ monitorOpen }),
  setPingBurstCount: (pingBurstCount) => set({ pingBurstCount: Math.max(1, Math.min(20, pingBurstCount)) }),
  selectDevice: (id) =>
    set({ selectedDeviceId: id, selectedLinkId: null, selectedZoneId: null, selectedNoteId: null }),
  selectLink: (id) =>
    set({ selectedLinkId: id, selectedDeviceId: null, selectedZoneId: null, selectedNoteId: null }),
  selectZone: (id) =>
    set({ selectedZoneId: id, selectedDeviceId: null, selectedLinkId: null, selectedNoteId: null }),
  selectNote: (id) =>
    set({ selectedNoteId: id, selectedDeviceId: null, selectedLinkId: null, selectedZoneId: null }),
  clearSelection: () =>
    set({ selectedDeviceId: null, selectedLinkId: null, selectedZoneId: null, selectedNoteId: null }),
  openDesktop: (id) => set({ desktopDeviceId: id }),
  closeDesktop: () => set({ desktopDeviceId: null }),

  addDevice: (type, x, y) => {
    const state = get();
    const device = createDevice(
      type,
      x ?? 180 + (state.devices.length % 5) * 220,
      y ?? 140 + Math.floor(state.devices.length / 5) * 180,
      nextDeviceName(type, state.devices),
    );
    const devices = normalizeDevices([...state.devices, device]);
    set((s) => withDerived(s, { devices, selectedDeviceId: device.id }));
    get().addNotification({
      type: 'success',
      title: `${device.name} agregado`,
      message: 'Doble clic para abrir su escritorio o configúralo en el inspector.',
    });
    return device.id;
  },

  deleteDevice: (id) => {
    const state = get();
    const device = state.devices.find((d) => d.id === id);
    const devices = state.devices.filter((d) => d.id !== id);
    const links = state.links.filter((l) => l.source !== id && l.target !== id);
    set((s) =>
      withDerived(s, {
        devices,
        links,
        selectedDeviceId: s.selectedDeviceId === id ? null : s.selectedDeviceId,
        desktopDeviceId: s.desktopDeviceId === id ? null : s.desktopDeviceId,
      }),
    );
    if (device) {
      get().addNotification({ type: 'info', title: `${device.name} eliminado` });
    }
  },

  duplicateDevice: (id) => {
    const state = get();
    const original = state.devices.find((d) => d.id === id);
    if (!original) return;
    const copy: Device = {
      ...clone(original),
      id: `dev-${original.type}-${Math.random().toString(36).slice(2, 9)}`,
      name: `${original.name}-copy`,
      x: original.x + 50,
      y: original.y + 50,
      interfaces: original.interfaces.map((i) => ({
        ...i,
        id: `if-${Math.random().toString(36).slice(2, 9)}`,
        mac: randomMac(),
      })),
    };
    const devices = normalizeDevices([...state.devices, copy]);
    set((s) => withDerived(s, { devices, selectedDeviceId: copy.id }));
    get().addNotification({ type: 'success', title: `${copy.name} duplicado` });
  },

  updateDevice: (id, updater) => {
    set((state) => {
      const devices = normalizeDevices(state.devices.map((d) => (d.id === id ? updater(d) : d)));
      return withDerived(state, { devices });
    });
  },

  moveDevice: (id, x, y) => {
    set((state) => ({
      devices: state.devices.map((d) => (d.id === id ? { ...d, x, y } : d)),
    }));
  },

  updateInterface: (deviceId, ifaceId, patch) => {
    set((state) => {
      const devices = normalizeDevices(
        state.devices.map((d) =>
          d.id === deviceId
            ? {
                ...d,
                interfaces: d.interfaces.map((i) => (i.id === ifaceId ? { ...i, ...patch } : i)),
              }
            : d,
        ),
      );
      return withDerived(state, { devices });
    });
  },

  addInterface: (deviceId) => {
    set((state) => {
      const devices = state.devices.map((device) => {
        if (device.id !== deviceId) return device;
        const isRouter = device.type === 'router' || device.type === 'firewall';
        const ethCount = device.interfaces.filter((i) => i.name.startsWith('eth')).length;
        const name = isRouter
          ? `GigabitEthernet0/${device.interfaces.length}`
          : `eth${ethCount}`;
        return {
          ...device,
          interfaces: [...device.interfaces, createInterface(name)],
        };
      });
      return withDerived(state, { devices: normalizeDevices(devices) });
    });
  },

  removeInterface: (deviceId, ifaceId) => {
    set((state) => {
      const devices = state.devices.map((device) =>
        device.id === deviceId && device.interfaces.length > 1
          ? { ...device, interfaces: device.interfaces.filter((i) => i.id !== ifaceId) }
          : device,
      );
      const links = state.links.filter(
        (l) => l.sourceInterface !== ifaceId && l.targetInterface !== ifaceId,
      );
      return withDerived(state, { devices: normalizeDevices(devices), links });
    });
  },

  setDevices: (updater) => {
    set((state) => withDerived(state, { devices: normalizeDevices(updater(state.devices)) }));
  },

  addLink: (input) => {
    const state = get();
    const source = state.devices.find((d) => d.id === input.source);
    const target = state.devices.find((d) => d.id === input.target);
    if (!source || !target) return false;
    if (input.source === input.target) {
      get().addNotification({
        type: 'error',
        title: 'Conexión inválida',
        message: 'No puedes conectar un equipo consigo mismo.',
      });
      return false;
    }
    const used = new Set<string>();
    for (const link of state.links) {
      used.add(link.sourceInterface);
      used.add(link.targetInterface);
    }
    if (used.has(input.sourceInterface) || used.has(input.targetInterface)) {
      get().addNotification({
        type: 'warning',
        title: 'Puerto ocupado',
        message: 'Una de las interfaces ya tiene un enlace conectado. Elige otro puerto.',
      });
      return false;
    }
    const draftLink: Link = {
      id: `link-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      source: input.source,
      sourceInterface: input.sourceInterface,
      target: input.target,
      targetInterface: input.targetInterface,
      media: input.media,
      lengthM: input.lengthM,
      wireless:
        input.wireless ??
        (source.interfaces.find((iface) => iface.id === input.sourceInterface)?.kind === 'wifi' &&
          target.interfaces.find((iface) => iface.id === input.targetInterface)?.kind === 'wifi'),
      status: 'up',
      packetLossPercent: 0,
    };
    const link: Link = {
      ...draftLink,
      latencyMs: defaultLinkLatencyMs(draftLink, state.devices),
      bandwidthMbps: defaultLinkBandwidthMbps(draftLink),
    };
    set((s) => withDerived(s, { links: [...s.links, link] }));
    if (input.media === 'cat6' && input.lengthM > 100) {
      get().addNotification({
        type: 'warning',
        title: 'Cable fuera de norma',
        message: `Cat6 de ${input.lengthM} m excede los 100 m. El enlace no será operativo en la simulación.`,
      });
    }
    return true;
  },

  deleteLink: (id) => {
    set((state) => withDerived(state, { links: state.links.filter((l) => l.id !== id) }));
  },

  updateLink: (id, patch) => {
    set((state) =>
      withDerived(state, {
        links: state.links.map((l) => (l.id === id ? { ...l, ...patch } : l)),
      }),
    );
  },

  addZone: (zone) => {
    const id = makeZoneId();
    set((state) => withDerived(state, { zones: [...state.zones, { ...zone, id }] }));
    return id;
  },

  updateZone: (id, patch) => {
    set((state) =>
      withDerived(state, {
        zones: state.zones.map((z) => (z.id === id ? { ...z, ...patch } : z)),
      }),
    );
  },

  moveZone: (id, x, y, width, height) => {
    set((state) => ({
      zones: state.zones.map((z) =>
        z.id === id ? { ...z, x, y, width: width ?? z.width, height: height ?? z.height } : z,
      ),
    }));
  },

  deleteZone: (id) => {
    set((state) =>
      withDerived(state, {
        zones: state.zones.filter((z) => z.id !== id),
        selectedZoneId: state.selectedZoneId === id ? null : state.selectedZoneId,
      }),
    );
  },

  addNote: (note) => {
    const id = `note-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
    set((state) =>
      withDerived(state, {
        notes: [...state.notes, { ...note, id }],
        selectedNoteId: id,
        selectedDeviceId: null,
        selectedLinkId: null,
        selectedZoneId: null,
      }),
    );
    return id;
  },

  updateNote: (id, patch) => {
    set((state) =>
      withDerived(state, {
        notes: state.notes.map((n) => (n.id === id ? { ...n, ...patch } : n)),
      }),
    );
  },

  moveNote: (id, x, y, width, height) => {
    set((state) => ({
      notes: state.notes.map((n) =>
        n.id === id ? { ...n, x, y, width: width ?? n.width, height: height ?? n.height } : n,
      ),
    }));
  },

  deleteNote: (id) => {
    set((state) =>
      withDerived(state, {
        notes: state.notes.filter((n) => n.id !== id),
        selectedNoteId: state.selectedNoteId === id ? null : state.selectedNoteId,
      }),
    );
  },

  applyVlsm: (allocations, baseLabel, options) => {
    const withTopology = options?.withTopology ?? true;
    const colors = ['#3b82f6', '#22c55e', '#8b5cf6', '#eab308', '#ef4444', '#06b6d4', '#f97316', '#ec4899'];
    const zoneWidth = 400;
    const zoneHeight = 230;
    const colGap = 440;
    const rowGap = 270;
    const startX = 60;
    const startY = withTopology ? 210 : 60;

    const zones: SubnetZone[] = allocations.map((allocation, index) => {
      const col = index % 2;
      const row = Math.floor(index / 2);
      const info = getSubnetInfo(allocation.network, allocation.prefix);
      return {
        id: makeZoneId(),
        name: `${allocation.name} · ${allocation.network}/${allocation.prefix}`,
        network: allocation.network,
        prefix: allocation.prefix,
        vlanId: 10 + index,
        color: colors[index % colors.length],
        x: startX + col * colGap,
        y: startY + row * rowGap,
        width: zoneWidth,
        height: zoneHeight,
        gateway: info?.firstHost,
        autoAssign: false,
      };
    });

    if (!withTopology) {
      set((state) =>
        withDerived(state, {
          zones: [...state.zones, ...zones],
          workspaceName: baseLabel ? `${baseLabel} · VLSM` : state.workspaceName,
        }),
      );
      get().addNotification({
        type: 'success',
        title: 'Zonas VLSM creadas',
        message: `${zones.length} zonas de subred creadas en el lienzo.`,
      });
      return;
    }

    // Generar topología completa operativa: Router Core + Switches + Equipos con IPs y Gateways VLSM
    const newDevices: Device[] = [];
    const newLinks: Link[] = [];

    const coreX = allocations.length > 1 ? startX + colGap / 2 + 120 : startX + 120;
    const coreRouter = createDevice('router', coreX, 40, 'R-Core');
    coreRouter.interfaces = allocations.map((_, idx) => createInterface(`GigabitEthernet0/${idx}`));
    newDevices.push(coreRouter);

    const makeLink = (
      src: Device,
      srcIf: DeviceInterface,
      dst: Device,
      dstIf: DeviceInterface,
      media: MediaType = 'cat6',
      lengthM = 15,
    ): Link => ({
      id: `link-${src.id}-${dst.id}-${Math.random().toString(36).slice(2, 6)}`,
      source: src.id,
      sourceInterface: srcIf.id,
      target: dst.id,
      targetInterface: dstIf.id,
      media,
      lengthM,
      wireless: srcIf.kind === 'wifi' && dstIf.kind === 'wifi',
      status: 'up',
      latencyMs: media === 'fiber' ? 2 : 1,
      packetLossPercent: 0,
      bandwidthMbps: media === 'fiber' ? 10000 : 1000,
    });

    allocations.forEach((allocation, index) => {
      const zone = zones[index];
      const info = getSubnetInfo(allocation.network, allocation.prefix);
      if (!info) return;

      const shortTag = allocation.name
        .replace(/[^a-zA-Z0-9áéíóúÁÉÍÓÚñÑ]/g, '')
        .slice(0, 8) || `S${index + 1}`;
      const routerIface = coreRouter.interfaces[index];
      routerIface.ip = info.firstHost;
      routerIface.mask = info.mask;
      routerIface.description = allocation.name;
      routerIface.enabled = true;

      const isWanLink =
        allocation.prefix >= 30 || (/wan|enlace|isp/i.test(allocation.name) && allocation.usableHosts <= 2);

      if (isWanLink) {
        const remoteRouter = createDevice('router', zone.x + 120, zone.y + 95, `R-${shortTag}`);
        const remoteIf = remoteRouter.interfaces[0];
        remoteIf.ip = info.lastHost;
        remoteIf.mask = info.mask;
        remoteIf.enabled = true;
        remoteRouter.config.staticRoutes.push({
          id: `route-vlsm-${index}`,
          destination: '0.0.0.0',
          prefix: 0,
          nextHop: info.firstHost,
          metric: 1,
        });
        newDevices.push(remoteRouter);
        newLinks.push(makeLink(coreRouter, routerIface, remoteRouter, remoteIf, 'fiber', 500));
        return;
      }

      const vlanId = zone.vlanId ?? 10 + index;
      const sw = createDevice('switch-l2', zone.x + 125, zone.y + 52, `SW-${shortTag}`);
      sw.config.vlans = [
        { id: 1, name: 'default' },
        { id: vlanId, name: `VLAN${vlanId}-${shortTag.toUpperCase()}` },
      ];
      sw.interfaces = sw.interfaces.map((iface) => ({
        ...iface,
        mode: 'access',
        vlan: vlanId,
      }));
      const swUplink = sw.interfaces.find((i) => i.name === 'GigabitEthernet0/1') ?? sw.interfaces[0];
      const swPort1 = sw.interfaces.find((i) => i.name === 'FastEthernet0/1') ?? sw.interfaces[1];
      const swPort2 = sw.interfaces.find((i) => i.name === 'FastEthernet0/2') ?? sw.interfaces[2];
      newDevices.push(sw);
      newLinks.push(makeLink(coreRouter, routerIface, sw, swUplink, 'cat6', 15));

      const isServerZone = /serv|data|dmz|bd|db/i.test(allocation.name);
      const isWifiZone = /wi-?fi|invit|guest|inal/i.test(allocation.name);

      const host1Ip = intToIp((info.networkInt + 2) >>> 0);
      const host2Ip = intToIp((info.networkInt + 3) >>> 0);

      const dev1Type: DeviceType = isServerZone ? 'server' : isWifiZone ? 'access-point' : 'pc';
      const dev1Name = isServerZone
        ? `SRV-${shortTag}`
        : isWifiZone
          ? `AP-${shortTag}`
          : `PC-${shortTag}1`;
      const dev1 = createDevice(dev1Type, zone.x + 28, zone.y + 148, dev1Name);
      dev1.interfaces[0].ip = host1Ip;
      dev1.interfaces[0].mask = info.mask;
      dev1.interfaces[0].gateway = info.firstHost;
      if (isServerZone) {
        dev1.config.services.http.enabled = true;
        dev1.config.services.http.title = `Servidor ${allocation.name}`;
        dev1.config.services.database.enabled = true;
        dev1.config.services.dns.enabled = true;
        dev1.config.services.dns.records = [
          {
            id: `dns-vlsm-${index}`,
            name: `${shortTag.toLowerCase()}.local`,
            type: 'A',
            value: host1Ip,
            ttl: 3600,
          },
        ];
      }
      newDevices.push(dev1);
      newLinks.push(makeLink(sw, swPort1, dev1, dev1.interfaces[0], 'cat6', 10));

      if (info.networkInt + 3 < info.broadcastInt) {
        const dev2Type: DeviceType = isServerZone ? 'pc' : 'laptop';
        const dev2Name = isServerZone ? `PC-Admin` : `Laptop-${shortTag}`;
        const dev2 = createDevice(dev2Type, zone.x + 215, zone.y + 148, dev2Name);
        dev2.interfaces[0].ip = host2Ip;
        dev2.interfaces[0].mask = info.mask;
        dev2.interfaces[0].gateway = info.firstHost;
        newDevices.push(dev2);
        newLinks.push(makeLink(sw, swPort2, dev2, dev2.interfaces[0], 'cat6', 10));
      }
    });

    const normalized = normalizeDevices(newDevices);
    set((state) =>
      withDerived(state, {
        devices: normalized,
        links: newLinks,
        zones,
        workspaceName: baseLabel ? `${baseLabel} · VLSM` : state.workspaceName,
        selectedDeviceId: null,
        selectedLinkId: null,
        selectedZoneId: null,
        lastPacket: null,
      }),
    );
    get().addNotification({
      type: 'success',
      title: 'Topología VLSM generada',
      message: `${zones.length} subredes, ${normalized.length} equipos y ${newLinks.length} enlaces listos para hacer Ping.`,
    });
  },

  assignIpsToZone: (zoneId) => {
    const state = get();
    const zone = state.zones.find((z) => z.id === zoneId);
    if (!zone) return 0;
    const info = getSubnetInfo(zone.network, zone.prefix);
    if (!info) {
      get().addNotification({ type: 'error', title: 'Subred inválida', message: 'Revisa la red y el prefijo de la zona.' });
      return 0;
    }
    const eligible = state.devices.filter((d) => {
      const inside =
        d.x >= zone.x && d.x <= zone.x + zone.width && d.y >= zone.y && d.y <= zone.y + zone.height;
      const assignable =
        ['pc', 'laptop', 'server', 'printer', 'voip-phone', 'router', 'firewall'].includes(d.type);
      return inside && assignable && d.interfaces.some((i) => i.enabled && i.kind === 'ethernet');
    });
    if (eligible.length === 0) {
      get().addNotification({
        type: 'warning',
        title: 'Sin dispositivos en la zona',
        message: 'Mueve equipos dentro del rectángulo de la zona y vuelve a intentar.',
      });
      return 0;
    }
    const used = new Set<string>();
    for (const d of state.devices) {
      for (const i of d.interfaces) if (i.ip) used.add(i.ip);
    }
    const gateway = zone.gateway ?? info.firstHost;
    let cursor = info.networkInt + 1;
    const updates = new Map<string, { ifaceId: string; ip: string }>();
    for (const device of eligible) {
      const iface =
        device.interfaces.find((i) => i.name === 'eth0' && i.enabled) ??
        device.interfaces.find((i) => i.enabled && i.kind === 'ethernet');
      if (!iface) continue;
      while (
        cursor <= info.broadcastInt - 1 &&
        (used.has(intToIp(cursor)) || intToIp(cursor) === gateway || intToIp(cursor) === info.network)
      ) {
        cursor += 1;
      }
      if (cursor > info.broadcastInt - 1) break;
      const ip = intToIp(cursor);
      used.add(ip);
      updates.set(device.id, { ifaceId: iface.id, ip });
      cursor += 1;
    }
    if (updates.size === 0) {
      get().addNotification({ type: 'warning', title: 'Sin direcciones libres', message: 'La subred no tiene IPs disponibles.' });
      return 0;
    }

    const updatedDevices = state.devices.map((device) => {
      const update = updates.get(device.id);
      if (!update) return device;
      return {
        ...device,
        interfaces: device.interfaces.map((i) =>
          i.id === update.ifaceId
            ? { ...i, ip: update.ip, mask: info.mask, gateway, dhcp: false }
            : i,
        ),
      };
    });

    let finalDevices = updatedDevices;
    if (zone.vlanId) {
      const vlanId = zone.vlanId;
      const switchPorts = new Map<string, string[]>();
      for (const device of updatedDevices) {
        if (!updates.has(device.id)) continue;
        const link = state.links.find((l) => l.source === device.id || l.target === device.id);
        if (!link) continue;
        const switchId = link.source === device.id ? link.target : link.source;
        const switchDevice = updatedDevices.find((d) => d.id === switchId);
        if (!switchDevice || !['switch-l2', 'switch-l3', 'switch-poe'].includes(switchDevice.type)) {
          continue;
        }
        const switchPortId =
          link.source === switchId ? link.sourceInterface : link.targetInterface;
        const ports = switchPorts.get(switchId) ?? [];
        ports.push(switchPortId);
        switchPorts.set(switchId, ports);
      }
      finalDevices = updatedDevices.map((device) => {
        const ports = switchPorts.get(device.id);
        if (!ports || ports.length === 0) return device;
        return {
          ...device,
          interfaces: device.interfaces.map((i) =>
            ports.includes(i.id) ? { ...i, mode: 'access', vlan: vlanId } : i,
          ),
          config: {
            ...device.config,
            vlans: device.config.vlans.some((v) => v.id === vlanId)
              ? device.config.vlans
              : [...device.config.vlans, { id: vlanId, name: `VLAN${String(vlanId).padStart(4, '0')}` }],
          },
        };
      });
    }

    set((s) => withDerived(s, { devices: normalizeDevices(finalDevices) }));
    get().addNotification({
      type: 'success',
      title: 'IPs asignadas',
      message: `${updates.size} dispositivos recibieron IP dentro de ${zone.network}/${zone.prefix}.`,
    });
    return updates.size;
  },

  recordPacketResult: (result, overrideStatus, overrideProtocol) => {
    const state = get();
    const source = state.devices.find((d) => d.id === result.sourceId);
    const target = state.devices.find((d) => d.id === result.targetId);
    const protoLabel =
      overrideProtocol ??
      (result.protocol === 'ICMP'
        ? result.serviceLabel || 'ICMP'
        : `${result.protocol}${result.port ? `:${result.port}` : ''}${result.serviceLabel ? ` ${result.serviceLabel}` : ''}`);
    const packet: SimPacket = {
      id: `pkt-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
      sourceId: result.sourceId,
      targetId: result.targetId,
      label: `${protoLabel} ${source?.name ?? '?'} → ${target?.name ?? '?'}`,
      createdAt: Date.now(),
      result,
    };
    const logEntry = packetResultToLogEntry(result, state.devices, overrideStatus, overrideProtocol);
    set((s) => ({
      lastPacket: result,
      simPackets: [packet, ...s.simPackets].slice(0, 32),
      packetLogs: [logEntry, ...s.packetLogs].slice(0, 150),
    }));
    get().refreshAlerts();
  },

  sendPing: async (sourceId, targetId) => {
    const state = get();
    const result = await simulatePacketAsync(sourceId, targetId, state.devices, state.links);
    const source = state.devices.find((d) => d.id === sourceId);
    const target = state.devices.find((d) => d.id === targetId);
    get().recordPacketResult(result);
    if (result.success) {
      get().addNotification({
        type: 'success',
        title: 'Ping exitoso',
        message: `${source?.name} → ${target?.name} · RTT ${result.rttMs ?? 1} ms`,
      });
    } else {
      get().addNotification({
        type: 'error',
        title: result.statusLabel ?? 'Ping fallido',
        message: result.diagnosis ?? 'El paquete fue descartado.',
      });
    }
    return result;
  },

  sendPingBurst: async (sourceId, targetId, count) => {
    const state = get();
    const n = count ?? state.pingBurstCount ?? 4;
    const burst = await simulatePingBurstAsync(sourceId, targetId, state.devices, state.links, n);
    const source = state.devices.find((d) => d.id === sourceId);
    const target = state.devices.find((d) => d.id === targetId);

    const newLogs = burst.results
      .map((r) => packetResultToLogEntry(r, state.devices))
      .reverse();
    const representative =
      burst.results.find((r) => !r.success) ?? burst.results[burst.results.length - 1] ?? null;

    set((s) => ({
      lastPacket: representative,
      lastBurst: burst,
      packetLogs: [...newLogs, ...s.packetLogs].slice(0, 150),
    }));

    get().addNotification({
      type: burst.lost === 0 ? 'success' : burst.received > 0 ? 'warning' : 'error',
      title: `Ráfaga Ping (${burst.sent}x) · ${source?.name ?? '?'} → ${target?.name ?? '?'}`,
      message: burst.summary,
    });
    return burst;
  },

  clearPacketLogs: () => set({ packetLogs: [] }),

  clearPackets: () => set({ lastPacket: null, lastBurst: null, simPackets: [] }),

  runDhcp: (deviceId) => {
    const state = get();
    const client = state.devices.find((d) => d.id === deviceId);
    if (!client) {
      return {
        success: false,
        reserved: false,
        steps: [],
        message: 'Dispositivo no encontrado',
      };
    }
    const result = requestDhcpForDevice(client, state.devices);
    const devices = applyDhcpResult(state.devices, deviceId, result);
    set((s) => withDerived(s, { devices: normalizeDevices(devices) }));
    get().addNotification({
      type: result.success ? 'success' : 'warning',
      title: result.success ? 'DHCP completado' : 'DHCP sin respuesta',
      message: result.message,
    });
    return result;
  },

  releaseDhcp: (deviceId) => {
    const state = get();
    const devices = applyDhcpRelease(state.devices, deviceId);
    set((s) => withDerived(s, { devices: normalizeDevices(devices) }));
    get().addNotification({ type: 'info', title: 'IP liberada', message: 'Se liberó la concesión DHCP del cliente.' });
  },

  addNotification: (notification) => {
    const id = `notif-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`;
    set((state) => ({ notifications: [...state.notifications, { ...notification, id }].slice(-6) }));
    setTimeout(() => {
      get().dismissNotification(id);
    }, 6500);
  },

  dismissNotification: (id) => {
    set((state) => ({ notifications: state.notifications.filter((n) => n.id !== id) }));
  },

  undo: () => {
    const state = get();
    const previous = state.history[state.history.length - 1];
    if (!previous) return;
    const current: Snapshot = {
      devices: clone(state.devices),
      links: clone(state.links),
      zones: clone(state.zones),
      notes: clone(state.notes),
    };
    set({
      devices: previous.devices,
      links: previous.links,
      zones: previous.zones,
      notes: previous.notes ?? [],
      history: state.history.slice(0, -1),
      future: [current, ...state.future].slice(0, 60),
      tutorialProgress: evaluateTutorials(previous),
      labProgress: evaluateLabs(previous),
      selectedDeviceId: null,
      selectedLinkId: null,
      selectedZoneId: null,
      desktopDeviceId: null,
    });
  },

  redo: () => {
    const state = get();
    const next = state.future[0];
    if (!next) return;
    const current: Snapshot = {
      devices: clone(state.devices),
      links: clone(state.links),
      zones: clone(state.zones),
      notes: clone(state.notes),
    };
    set({
      devices: next.devices,
      links: next.links,
      zones: next.zones,
      notes: next.notes ?? [],
      history: [...state.history, current].slice(-60),
      future: state.future.slice(1),
      tutorialProgress: evaluateTutorials(next),
      labProgress: evaluateLabs(next),
      selectedDeviceId: null,
      selectedLinkId: null,
      selectedZoneId: null,
      desktopDeviceId: null,
    });
  },

  loadTemplate: (id) => {
    const template = getTemplate(id);
    if (!template) {
      get().loadBlank();
      return;
    }
    const devices = normalizeDevices(template.devices);
    const ctx: Snapshot = { devices, links: template.links, zones: template.zones };
    set({
      devices,
      links: template.links,
      zones: template.zones,
      notes: template.notes ?? [],
      workspaceName: template.name,
      selectedDeviceId: null,
      selectedLinkId: null,
      selectedZoneId: null,
      selectedNoteId: null,
      desktopDeviceId: null,
      history: [],
      future: [],
      lastPacket: null,
      simPackets: [],
      tutorialProgress: evaluateTutorials(ctx),
      labProgress: evaluateLabs(ctx),
      activeLabId: null,
    });
    persistLabState({ activeLabId: null, labProgress: evaluateLabs(ctx) });
    get().addNotification({
      type: 'success',
      title: `Plantilla "${template.name}" cargada`,
      message: template.description,
    });
  },

  loadBlank: () => {
    set({
      devices: [],
      links: [],
      zones: [],
      notes: [],
      workspaceName: 'Nuevo diseño',
      selectedDeviceId: null,
      selectedLinkId: null,
      selectedZoneId: null,
      selectedNoteId: null,
      desktopDeviceId: null,
      history: [],
      future: [],
      lastPacket: null,
      simPackets: [],
      tutorialProgress: evaluateTutorials({ devices: [], links: [], zones: [] }),
      labProgress: evaluateLabs({ devices: [], links: [], zones: [] }),
      activeLabId: null,
    });
    persistLabState({ activeLabId: null, labProgress: evaluateLabs({ devices: [], links: [], zones: [] }) });
  },

  exportJson: () => {
    const state = get();
    return JSON.stringify(
      {
        app: 'Network Design',
        version: '1.0.0',
        author: 'Kevin Jesus Coyote Gil (KevinGil12C)',
        homepage: 'https://kevscl.com',
        repository: 'https://github.com/KevinGil12C/network-design',
        license: 'MIT',
        exportedAt: new Date().toISOString(),
        workspace: {
          name: state.workspaceName,
          devices: state.devices,
          links: state.links,
          zones: state.zones,
          notes: state.notes,
        },
      },
      null,
      2,
    );
  },

  importJson: (json, silent = false) => {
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
      const devicesRaw = workspace?.devices ?? parsed.devices;
      const linksRaw = workspace?.links ?? parsed.links;
      const zonesRaw = workspace?.zones ?? parsed.zones;
      const notesRaw = workspace?.notes ?? parsed.notes;
      if (!Array.isArray(devicesRaw) || !Array.isArray(linksRaw) || !Array.isArray(zonesRaw)) {
        return false;
      }
      const devices = normalizeDevices(devicesRaw);
      const ctx: Snapshot = { devices, links: linksRaw, zones: zonesRaw };
      set({
        devices,
        links: linksRaw,
        zones: zonesRaw,
        notes: Array.isArray(notesRaw) ? notesRaw : [],
        workspaceName: workspace?.name ?? 'Importado',
        selectedDeviceId: null,
        selectedLinkId: null,
        selectedZoneId: null,
        desktopDeviceId: null,
        history: [],
        future: [],
        lastPacket: null,
        simPackets: [],
        tutorialProgress: evaluateTutorials(ctx),
        labProgress: evaluateLabs(ctx),
        activeLabId: null,
      });
      persistLabState({ activeLabId: null, labProgress: evaluateLabs(ctx) });
      if (!silent) {
        get().addNotification({ type: 'success', title: 'Proyecto importado', message: 'La topología se cargó correctamente.' });
      }
      return true;
    } catch {
      if (!silent) {
        get().addNotification({ type: 'error', title: 'JSON inválido', message: 'No se pudo interpretar el archivo.' });
      }
      return false;
    }
  },

  saveLocal: () => {
    try {
      localStorage.setItem(STORAGE_KEY, get().exportJson());
      get().addNotification({ type: 'success', title: 'Guardado local', message: 'Proyecto guardado en este navegador.' });
      return true;
    } catch {
      get().addNotification({ type: 'error', title: 'No se pudo guardar', message: 'Almacenamiento local no disponible.' });
      return false;
    }
  },

  loadLocal: () => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        get().addNotification({ type: 'warning', title: 'Sin guardado local', message: 'Aún no hay proyectos guardados en este navegador.' });
        return false;
      }
      return get().importJson(raw);
    } catch {
      return false;
    }
  },

  refreshTutorials: () => {
    const state = get();
    const tutorialProgress = mergeProgress(
      state.tutorialProgress,
      evaluateTutorials({
        devices: state.devices,
        links: state.links,
        zones: state.zones,
      }),
    );
    persistTutorialState({ activeTutorialId: state.activeTutorialId, tutorialProgress });
    set({ tutorialProgress });
  },

  setActiveTutorial: (id) => {
    persistTutorialState({ activeTutorialId: id, tutorialProgress: get().tutorialProgress });
    set({ activeTutorialId: id });
  },

  resetTutorial: (id) => {
    set((state) => {
      const nextProgress = { ...state.tutorialProgress, [id]: [] };
      persistTutorialState({ activeTutorialId: state.activeTutorialId, tutorialProgress: nextProgress });
      return { tutorialProgress: nextProgress };
    });
    get().refreshTutorials();
  },

  refreshLabs: () => {
    const state = get();
    const ctx: Snapshot = { devices: state.devices, links: state.links, zones: state.zones };
    const labProgress = evaluateLabs(ctx);
    set({ labProgress });
    persistLabState({ activeLabId: state.activeLabId, labProgress });
  },

  setActiveLab: (activeLabId) => {
    set({ activeLabId });
    persistLabState({ activeLabId, labProgress: get().labProgress });
  },

  resetLab: (id) => {
    set((state) => ({ labProgress: { ...state.labProgress, [id]: [] } }));
    get().refreshLabs();
  },

  loadLab: (id) => {
    const lab = getLabScenario(id);
    if (!lab) return false;
    const topology = clone(lab.initialTopology);
    const devices = normalizeDevices(topology.devices);
    const ctx: Snapshot = { devices, links: topology.links, zones: topology.zones };
    const labProgress = evaluateLabs(ctx);
    set((state) => ({
      devices,
      links: topology.links,
      zones: topology.zones,
      notes: topology.notes ?? [],
      workspaceName: lab.title,
      selectedDeviceId: null,
      selectedLinkId: null,
      selectedZoneId: null,
      selectedNoteId: null,
      desktopDeviceId: null,
      view: 'logical',
      history: [],
      future: [],
      lastPacket: null,
      lastBurst: null,
      simPackets: [],
      packetLogs: [],
      tutorialProgress: evaluateTutorials(ctx),
      labProgress,
      activeLabId: lab.id,
      syslogEvents: mergeSyslog(
        state.syslogEvents,
        detectNetworkAlerts(devices, topology.links, []),
      ),
    }));
    persistLabState({ activeLabId: lab.id, labProgress });
    get().addNotification({
      type: 'success',
      title: `Laboratorio "${lab.title}" cargado`,
      message: 'Completa los objetivos del panel para avanzar.',
    });
    return true;
  },

  loadLabSolution: () => {
    const lab = getLabScenario(get().activeLabId ?? '');
    if (!lab) return false;
    const topology = clone(lab.solution);
    const devices = normalizeDevices(topology.devices);
    const ctx: Snapshot = { devices, links: topology.links, zones: topology.zones };
    const labProgress = evaluateLabs(ctx);
    set((state) => ({
      devices,
      links: topology.links,
      zones: topology.zones,
      notes: topology.notes ?? [],
      workspaceName: `${lab.title} · Solución`,
      selectedDeviceId: null,
      selectedLinkId: null,
      selectedZoneId: null,
      selectedNoteId: null,
      desktopDeviceId: null,
      history: [],
      future: [],
      lastPacket: null,
      lastBurst: null,
      simPackets: [],
      packetLogs: [],
      tutorialProgress: evaluateTutorials(ctx),
      labProgress,
      syslogEvents: mergeSyslog(
        state.syslogEvents,
        detectNetworkAlerts(devices, topology.links, []),
      ),
    }));
    persistLabState({ activeLabId: lab.id, labProgress });
    get().addNotification({
      type: 'info',
      title: 'Solución cargada',
      message: 'Puedes compararla con tu diseño antes de continuar.',
    });
    return true;
  },

  addSyslogEntry: (entry) => {
    const complete: SyslogEntry = {
      ...entry,
      id: `syslog-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    };
    set((state) => ({ syslogEvents: mergeSyslog([complete], state.syslogEvents) }));
    writeStored(SYSLOG_KEY, get().syslogEvents);
  },

  refreshAlerts: () => {
    const state = get();
    const alerts = detectNetworkAlerts(state.devices, state.links, state.packetLogs);
    const syslogEvents = mergeSyslog(alerts, state.syslogEvents);
    set({ syslogEvents });
    writeStored(SYSLOG_KEY, syslogEvents);
  },

  clearSyslogEvents: () => {
    set({ syslogEvents: [] });
    writeStored(SYSLOG_KEY, []);
  },

  saveNamedSnapshot: (name) => {
    const trimmed = name?.trim();
    const fallback = `Versión ${new Date().toLocaleString('es-ES')}`;
    const entry: NamedSnapshot = {
      id: `snap-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      name: trimmed || fallback,
      createdAt: new Date().toISOString(),
      json: get().exportJson(),
    };
    const namedSnapshots = [entry, ...get().namedSnapshots].slice(0, 20);
    set({ namedSnapshots });
    writeStored(SNAPSHOTS_KEY, namedSnapshots);
    get().addNotification({
      type: 'success',
      title: 'Versión guardada',
      message: `${entry.name} · ${get().devices.length} equipos`,
    });
    return true;
  },

  deleteNamedSnapshot: (id) => {
    const namedSnapshots = get().namedSnapshots.filter((item) => item.id !== id);
    set({ namedSnapshots });
    writeStored(SNAPSHOTS_KEY, namedSnapshots);
  },

  restoreNamedSnapshot: (id) => {
    const snapshotEntry = get().namedSnapshots.find((item) => item.id === id);
    if (!snapshotEntry) return false;
    const ok = get().importJson(snapshotEntry.json);
    if (ok) {
      get().addNotification({
        type: 'success',
        title: 'Versión restaurada',
        message: snapshotEntry.name,
      });
    }
    return ok;
  },

  compareNamedSnapshot: (id) => {
    const snapshotEntry = get().namedSnapshots.find((item) => item.id === id);
    if (!snapshotEntry) return [];
    const state = get();
    return compareSnapshotJson(snapshotEntry.json, {
      devices: state.devices,
      links: state.links,
      zones: state.zones,
      notes: state.notes,
    });
  },
}));

export function useSelectedDevice(): Device | null {
  return useNetworkStore((state) =>
    state.selectedDeviceId ? state.devices.find((d) => d.id === state.selectedDeviceId) ?? null : null,
  );
}

export function useSelectedZone(): SubnetZone | null {
  return useNetworkStore((state) =>
    state.selectedZoneId ? state.zones.find((z) => z.id === state.selectedZoneId) ?? null : null,
  );
}

export function useDesktopDevice(): Device | null {
  return useNetworkStore((state) =>
    state.desktopDeviceId ? state.devices.find((d) => d.id === state.desktopDeviceId) ?? null : null,
  );
}

export function useSelectedNote(): CanvasNote | null {
  return useNetworkStore((state) =>
    state.selectedNoteId ? state.notes.find((n) => n.id === state.selectedNoteId) ?? null : null,
  );
}


