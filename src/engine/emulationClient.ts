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

  start(devices: Device[], links: Link[]): Promise<EmulatorStatus> {
    return this.request<EmulatorStatus>('/api/topology/start', {
      method: 'POST',
      body: JSON.stringify({ devices, links }),
    });
  }

  stop(): Promise<{ removedContainers: number; removedNetworks: number }> {
    return this.request('/api/topology/stop', { method: 'POST' });
  }

  status(): Promise<EmulatorStatus> {
    return this.request<EmulatorStatus>('/api/status');
  }

  exec(deviceId: string, command: string): Promise<EmulatorCommandResult> {
    return this.request<EmulatorCommandResult>('/api/exec', {
      method: 'POST',
      body: JSON.stringify({ deviceId, command }),
    });
  }
}

export const emulationClient = new EmulationClient();
