import type { CanvasNote, Device, Link, SubnetZone } from '../../types/network';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AUTOSAVE_KEY } from '../autosave';
import { setupTabSync, TAB_SYNC_CHANNEL } from '../tabSync';
import { useNetworkStore } from '../useNetworkStore';

type MessageHandler = (event: MessageEvent) => void;
type Workspace = {
  devices: Device[];
  links: Link[];
  zones: SubnetZone[];
  notes: CanvasNote[];
  workspaceName: string;
};

class FakeBroadcastChannel {
  static instances: FakeBroadcastChannel[] = [];
  readonly name: string;
  readonly posted: unknown[] = [];
  onmessage: MessageHandler | null = null;
  closed = false;

  constructor(name: string) {
    this.name = name;
    FakeBroadcastChannel.instances.push(this);
  }

  postMessage(data: unknown): void {
    this.posted.push(data);
    for (const channel of FakeBroadcastChannel.instances) {
      if (channel === this || channel.closed || channel.name !== this.name) continue;
      channel.onmessage?.({ data } as MessageEvent);
    }
  }

  close(): void {
    this.closed = true;
  }
}

function makeWorkspace(name: string): Workspace {
  const note: CanvasNote = {
    id: 'note-remoto',
    title: 'Remoto',
    text: 'Cambio remoto',
    color: '#ffffff',
    x: 10,
    y: 20,
    width: 120,
    height: 60,
  };
  return {
    devices: [],
    links: [],
    zones: [],
    notes: [note],
    workspaceName: name,
  };
}

function resetStore(): void {
  useNetworkStore.setState({
    devices: [],
    links: [],
    zones: [],
    notes: [],
    workspaceName: 'Nuevo diseño',
    history: [],
    future: [],
    selectedDeviceId: null,
    selectedLinkId: null,
    selectedZoneId: null,
    selectedNoteId: null,
    tool: 'select',
    view: 'logical',
    notifications: [],
    markSaved: undefined,
  } as never);
}

function deliverTo(channel: FakeBroadcastChannel, message: unknown): void {
  channel.onmessage?.({ data: message } as MessageEvent);
}

describe('setupTabSync', () => {
  let cleanups: Array<() => void>;

  beforeEach(() => {
    FakeBroadcastChannel.instances = [];
    cleanups = [];
    vi.stubGlobal('BroadcastChannel', FakeBroadcastChannel);
    resetStore();
  });

  afterEach(() => {
    for (const cleanup of cleanups) cleanup();
    cleanups = [];
    vi.useRealTimers();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  const start = () => {
    const stop = setupTabSync();
    cleanups.push(stop);
    return stop;
  };

  it('devuelve un cleanup inerte si BroadcastChannel no existe', () => {
    vi.stubGlobal('BroadcastChannel', undefined);
    const stop = setupTabSync();
    expect(() => {
      useNetworkStore.setState({ workspaceName: 'Sin canal' });
      stop();
    }).not.toThrow();
  });

  it('emite solo el workspace con debounce tras un cambio local', () => {
    vi.useFakeTimers();
    start();
    const channel = FakeBroadcastChannel.instances[0];
    expect(channel.name).toBe(TAB_SYNC_CHANNEL);
    channel.posted.length = 0;

    const local = makeWorkspace('Local');
    useNetworkStore.setState(local);
    expect(channel.posted).toHaveLength(0);

    vi.advanceTimersByTime(149);
    expect(channel.posted).toHaveLength(0);

    useNetworkStore.setState({ ...local, workspaceName: 'Local coalescido' });
    vi.advanceTimersByTime(150);
    expect(channel.posted).toHaveLength(1);

    const message = channel.posted[0] as Record<string, unknown>;
    expect(message.type).toBe('state');
    expect(message.rev).toBe(1);
    expect(typeof message.clientId).toBe('string');
    expect(typeof message.msgId).toBe('string');
    expect(Object.keys(message).sort()).toEqual(['clientId', 'msgId', 'rev', 'type', 'workspace']);
    expect(Object.keys(message.workspace as object).sort()).toEqual([
      'devices',
      'links',
      'notes',
      'workspaceName',
      'zones',
    ]);
    expect(message.workspace).toEqual({ ...local, workspaceName: 'Local coalescido' });

    useNetworkStore.setState({ selectedDeviceId: 'seleccion', view: 'rack' });
    vi.advanceTimersByTime(400);
    expect(channel.posted).toHaveLength(1);
  });

  it('responde a hello con el estado local sin reenviar otro hello', () => {
    vi.useFakeTimers();
    start();
    const channel = FakeBroadcastChannel.instances[0];
    channel.posted.length = 0;

    deliverTo(channel, { type: 'hello', clientId: 'otra-pestana', msgId: 'hello-1', rev: 0 });
    expect(channel.posted).toHaveLength(1);
    const response = channel.posted[0] as Record<string, unknown>;
    expect(response.type).toBe('state');
    expect(response.rev).toBe(1);

    deliverTo(channel, { type: 'hello', clientId: 'otra-pestana', msgId: 'hello-1', rev: 0 });
    expect(channel.posted).toHaveLength(1);

    channel.posted.length = 0;
    useNetworkStore.setState({ workspaceName: 'Tras hello' });
    vi.advanceTimersByTime(150);
    const localChange = channel.posted[0] as Record<string, unknown>;
    expect(localChange.rev).toBe(2);
  });

  it('ignora mensajes propios y revisa dedupe por rev', () => {
    vi.useFakeTimers();
    start();
    const channel = FakeBroadcastChannel.instances[0];
    const hello = channel.posted[0] as Record<string, unknown>;

    useNetworkStore.setState({ history: [{} as never], future: [{} as never] });
    deliverTo(channel, {
      type: 'state',
      clientId: 'otra-pestana',
      msgId: 'state-1',
      rev: 1,
      workspace: makeWorkspace('Remoto A'),
    });
    expect(useNetworkStore.getState().workspaceName).toBe('Remoto A');
    expect(useNetworkStore.getState().history).toEqual([]);
    expect(useNetworkStore.getState().future).toEqual([]);

    deliverTo(channel, {
      type: 'state',
      clientId: 'otra-pestana',
      msgId: 'state-2',
      rev: 1,
      workspace: makeWorkspace('Tardio'),
    });
    expect(useNetworkStore.getState().workspaceName).toBe('Remoto A');

    deliverTo(channel, {
      type: 'state',
      clientId: hello.clientId,
      msgId: 'state-propio',
      rev: 9,
      workspace: makeWorkspace('Propio'),
    });
    expect(useNetworkStore.getState().workspaceName).toBe('Remoto A');

    useNetworkStore.setState({ workspaceName: 'Tras remoto' });
    vi.advanceTimersByTime(150);
    const emitted = channel.posted[channel.posted.length - 1] as Record<string, unknown>;
    expect(emitted.rev).toBe(2);
  });

  it('aplica el parche remoto sin eco, sin guardado explicito y con derivados', () => {
    vi.useFakeTimers();
    start();
    const channel = FakeBroadcastChannel.instances[0];
    channel.posted.length = 0;

    const refreshTutorials = vi.spyOn(useNetworkStore.getState(), 'refreshTutorials');
    const refreshLabs = vi.spyOn(useNetworkStore.getState(), 'refreshLabs');
    const saveLocal = vi.spyOn(useNetworkStore.getState(), 'saveLocal');
    const addNotification = vi.spyOn(useNetworkStore.getState(), 'addNotification');
    const markSaved = vi.fn();
    useNetworkStore.setState({ markSaved } as never);

    const remote = makeWorkspace('Remoto B');
    deliverTo(channel, {
      type: 'state',
      clientId: 'otra-pestana',
      msgId: 'state-remoto',
      rev: 1,
      workspace: remote,
    });

    expect(refreshTutorials).toHaveBeenCalledTimes(1);
    expect(refreshLabs).toHaveBeenCalledTimes(1);
    expect(markSaved).toHaveBeenCalledTimes(1);
    expect(saveLocal).not.toHaveBeenCalled();
    expect(addNotification).not.toHaveBeenCalled();
    expect(useNetworkStore.getState().workspaceName).toBe('Remoto B');
    expect(useNetworkStore.getState().devices).toBe(remote.devices);
    expect(useNetworkStore.getState().links).toBe(remote.links);
    expect(useNetworkStore.getState().zones).toBe(remote.zones);
    expect(useNetworkStore.getState().notes).toBe(remote.notes);

    channel.posted.length = 0;
    vi.advanceTimersByTime(400);
    expect(channel.posted).toHaveLength(0);
  });

  it('persiste la clave del workspace al aplicar un estado remoto', () => {
    const values = new Map<string, string>();
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => {
        values.set(key, value);
      },
    });
    start();
    const channel = FakeBroadcastChannel.instances[0];

    deliverTo(channel, {
      type: 'state',
      clientId: 'otra-pestana',
      msgId: 'state-guardado',
      rev: 1,
      workspace: makeWorkspace('Remoto guardado'),
    });

    const saved = values.get(AUTOSAVE_KEY);
    expect(saved).toBeTruthy();
    expect(JSON.parse(saved as string)).toMatchObject({
      workspace: { name: 'Remoto guardado' },
    });
  });
});
