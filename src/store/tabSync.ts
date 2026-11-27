import type { CanvasNote, Device, Link, SubnetZone } from '../types/network';
import { AUTOSAVE_KEY } from './autosave';
import { useNetworkStore } from './useNetworkStore';

export const TAB_SYNC_CHANNEL = AUTOSAVE_KEY;

const DEBOUNCE_MS = 150;
const MAX_SEEN_MESSAGES = 512;

interface WorkspacePatch {
  devices: Device[];
  links: Link[];
  zones: SubnetZone[];
  notes: CanvasNote[];
  workspaceName: string;
}

type TabSyncMessage =
  | { type: 'hello'; clientId: string; msgId: string; rev: number }
  | { type: 'state'; clientId: string; msgId: string; rev: number; workspace: WorkspacePatch };

type StoreWithOptionalMarkSaved = ReturnType<typeof useNetworkStore.getState> & {
  markSaved?: () => void;
};

function createId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function isWorkspacePatch(value: unknown): value is WorkspacePatch {
  if (!isRecord(value)) return false;
  return (
    Array.isArray(value.devices) &&
    Array.isArray(value.links) &&
    Array.isArray(value.zones) &&
    Array.isArray(value.notes) &&
    typeof value.workspaceName === 'string'
  );
}

function parseMessage(data: unknown): TabSyncMessage | null {
  if (!isRecord(data)) return null;
  if (
    typeof data.clientId !== 'string' ||
    typeof data.msgId !== 'string' ||
    typeof data.rev !== 'number' ||
    !Number.isFinite(data.rev)
  ) {
    return null;
  }
  if (data.type === 'hello') {
    return { type: 'hello', clientId: data.clientId, msgId: data.msgId, rev: data.rev };
  }
  if (data.type === 'state' && isWorkspacePatch(data.workspace)) {
    return {
      type: 'state',
      clientId: data.clientId,
      msgId: data.msgId,
      rev: data.rev,
      workspace: data.workspace,
    };
  }
  return null;
}

function readWorkspace(): WorkspacePatch {
  const state = useNetworkStore.getState();
  return {
    devices: state.devices,
    links: state.links,
    zones: state.zones,
    notes: state.notes,
    workspaceName: state.workspaceName,
  };
}

function persistSavedWorkspace(workspace: WorkspacePatch): void {
  const state = useNetworkStore.getState() as StoreWithOptionalMarkSaved;
  if (typeof state.markSaved === 'function') state.markSaved();
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(
      AUTOSAVE_KEY,
      JSON.stringify({
        app: 'Network Design',
        version: '1.0.0',
        exportedAt: new Date().toISOString(),
        workspace: {
          name: workspace.workspaceName,
          devices: workspace.devices,
          links: workspace.links,
          zones: workspace.zones,
          notes: workspace.notes,
        },
      }),
    );
  } catch {
    return;
  }
}

export function setupTabSync(): () => void {
  if (typeof BroadcastChannel === 'undefined') return () => {};

  let channel: BroadcastChannel;
  try {
    channel = new BroadcastChannel(TAB_SYNC_CHANNEL);
  } catch {
    return () => {};
  }

  const clientId = createId();
  let localRev = 0;
  let seenRev = 0;
  let applyingRemote = false;
  let disposed = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const seenMessages = new Set<string>();

  const knownRev = () => Math.max(localRev, seenRev);

  const sendHello = () => {
    const message: TabSyncMessage = {
      type: 'hello',
      clientId,
      msgId: createId(),
      rev: knownRev(),
    };
    channel.postMessage(message);
  };

  const sendState = () => {
    const rev = knownRev() + 1;
    localRev = rev;
    const message: TabSyncMessage = {
      type: 'state',
      clientId,
      msgId: createId(),
      rev,
      workspace: readWorkspace(),
    };
    channel.postMessage(message);
  };

  const rememberMessage = (messageClientId: string, msgId: string): boolean => {
    const key = `${messageClientId}:${msgId}`;
    if (seenMessages.has(key)) return false;
    seenMessages.add(key);
    if (seenMessages.size > MAX_SEEN_MESSAGES) {
      const oldest = seenMessages.values().next().value;
      if (oldest !== undefined) seenMessages.delete(oldest);
    }
    return true;
  };

  const handleMessage = (event: MessageEvent) => {
    if (disposed) return;
    const message = parseMessage(event?.data);
    if (!message || message.clientId === clientId) return;
    if (!rememberMessage(message.clientId, message.msgId)) return;

    if (message.type === 'hello') {
      seenRev = Math.max(seenRev, message.rev);
      sendState();
      return;
    }

    if (message.rev <= knownRev()) return;
    seenRev = message.rev;

    applyingRemote = true;
    try {
      useNetworkStore.setState({
        ...message.workspace,
        history: [],
        future: [],
      });
      const state = useNetworkStore.getState() as StoreWithOptionalMarkSaved;
      if (typeof state.refreshTutorials === 'function') state.refreshTutorials();
      if (typeof state.refreshLabs === 'function') state.refreshLabs();
      persistSavedWorkspace(message.workspace);
    } finally {
      applyingRemote = false;
    }
  };

  const unsubscribe = useNetworkStore.subscribe((state, previous) => {
    if (disposed || applyingRemote) return;
    if (
      state.devices === previous.devices &&
      state.links === previous.links &&
      state.zones === previous.zones &&
      state.notes === previous.notes &&
      state.workspaceName === previous.workspaceName
    ) {
      return;
    }
    if (timer !== undefined) clearTimeout(timer);
    timer = setTimeout(() => {
      timer = undefined;
      if (!disposed) sendState();
    }, DEBOUNCE_MS);
  });

  channel.onmessage = handleMessage;
  sendHello();

  return () => {
    disposed = true;
    if (timer !== undefined) clearTimeout(timer);
    unsubscribe();
    channel.onmessage = null;
    channel.close();
  };
}
