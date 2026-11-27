import type { Device, Link } from '../types/network';

export interface EmulatorHealth {
  ok: boolean;
  backend: string;
  message: string;
}

export interface EmulatorDeviceStatus {
  status: string;
  containerId: string;
  running: boolean;
}

export interface EmulatorStatus {
  backend: string;
  devices: Record<string, EmulatorDeviceStatus>;
}

export interface EmulatorCommandResult {
  deviceId: string;
  output: string;
}

export interface ExecOptions {
  signal?: AbortSignal;
  timeoutMs?: number;
}

export interface StartOptions {
  ovs?: boolean;
}

const meta = import.meta as ImportMeta & { env?: Record<string, string | undefined> };
const DEFAULT_URL = meta.env?.VITE_EMULATOR_URL ?? 'http://localhost:8765';

export class EmulationClient {
  constructor(readonly baseUrl: string = DEFAULT_URL) {}

  private async request<T>(path: string, init?: RequestInit): Promise<T> {
    const response = await fetch(`${this.baseUrl}${path}`, {
      ...init,
      headers: {
        'Content-Type': 'application/json',
        ...(init?.headers ?? {}),
      },
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error((payload as { error?: string }).error ?? `HTTP ${response.status}`);
    }
    return payload as T;
  }

  health(): Promise<EmulatorHealth> {
    return this.request<EmulatorHealth>('/health');
  }

  start(devices: Device[], links: Link[], options?: StartOptions): Promise<EmulatorStatus> {
    return this.request<EmulatorStatus>('/api/topology/start', {
      method: 'POST',
      body: JSON.stringify(options ? { devices, links, options } : { devices, links }),
    });
  }

  stop(): Promise<{ removedContainers: number; removedNetworks: number }> {
    return this.request('/api/topology/stop', { method: 'POST' });
  }

  status(): Promise<EmulatorStatus> {
    return this.request<EmulatorStatus>('/api/status');
  }

  async exec(
    deviceId: string,
    command: string,
    options: ExecOptions = {},
  ): Promise<EmulatorCommandResult> {
    const controller = new AbortController();
    const timeoutMs = options.timeoutMs ?? 12000;
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    const forwardAbort = () => controller.abort();
    options.signal?.addEventListener('abort', forwardAbort, { once: true });

    try {
      return await this.request<EmulatorCommandResult>('/api/exec', {
        method: 'POST',
        body: JSON.stringify({ deviceId, command }),
        signal: controller.signal,
      });
    } catch (error) {
      if (options.signal?.aborted) {
        throw new Error('Comando cancelado por el usuario.');
      }
      if (controller.signal.aborted) {
        throw new Error(`El comando tardó más de ${timeoutMs / 1000} s y se canceló.`);
      }
      throw error;
    } finally {
      clearTimeout(timer);
      options.signal?.removeEventListener('abort', forwardAbort);
    }
  }
}

export const emulationClient = new EmulationClient();
