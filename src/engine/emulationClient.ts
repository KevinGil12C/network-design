import type { Device, Link } from '../types/network';

export interface EmulatorHealth {
  ok: boolean;
  backend: string;
  authRequired?: boolean;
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

export interface EmulatorCapturedPacket {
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

export interface EmulatorCaptureResult {
  deviceId: string;
  interface: string;
  durationSec: number;
  packets: EmulatorCapturedPacket[];
}

export interface EmulatorImpairmentResult {
  linkId: string;
  applied: boolean;
  deviceId?: string;
  interface?: string;
  args: string[];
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
const DEFAULT_TOKEN = meta.env?.VITE_EMULATOR_TOKEN?.trim() || undefined;

export class EmulationClient {
  private token?: string;

  constructor(
    readonly baseUrl: string = DEFAULT_URL,
    token: string | undefined = DEFAULT_TOKEN,
  ) {
    this.token = token?.trim() || undefined;
  }

  setToken(token?: string): void {
    this.token = token?.trim() || undefined;
  }

  private async request<T>(path: string, init?: RequestInit): Promise<T> {
    const authHeaders: Record<string, string> = this.token
      ? {
          Authorization: `Bearer ${this.token}`,
          'X-ND-Token': this.token,
        }
      : {};
    const response = await fetch(`${this.baseUrl}${path}`, {
      ...init,
      headers: {
        'Content-Type': 'application/json',
        ...authHeaders,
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

  updateLinkImpairment(
    linkId: string,
    impairment: {
      latencyMs?: number;
      bandwidthMbps?: number;
      packetLossPercent?: number;
    },
  ): Promise<EmulatorImpairmentResult> {
    return this.request<EmulatorImpairmentResult>('/api/link/impairment', {
      method: 'POST',
      body: JSON.stringify({ linkId, ...impairment }),
    });
  }

  capture(
    deviceId: string,
    options: { interfaceId?: string; durationSec?: number; maxPackets?: number } = {},
  ): Promise<EmulatorCaptureResult> {
    return this.request<EmulatorCaptureResult>('/api/capture', {
      method: 'POST',
      body: JSON.stringify({ deviceId, ...options }),
    });
  }

  terminalUrl(deviceId: string): string {
    const wsBase = this.baseUrl.replace(/^http/i, 'ws').replace(/\/$/, '');
    const params = new URLSearchParams({ deviceId });
    if (this.token) {
      params.set('token', this.token);
    }
    return `${wsBase}/ws/terminal?${params.toString()}`;
  }

  openTerminal(deviceId: string): WebSocket {
    return new WebSocket(this.terminalUrl(deviceId));
  }
}

export const emulationClient = new EmulationClient();
