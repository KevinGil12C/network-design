/* ==========================================================================
 * Cliente del Web Worker de simulación con fallback síncrono.
 * ========================================================================== */

import type { Device, Link, PacketResult, PingBurstResult } from '../types/network';
import {
  simulatePacket,
  simulatePingBurst,
  type SimulatePacketOptions,
} from './packetEngine';

interface PendingEntry {
  resolve: (value: PacketResult | PingBurstResult) => void;
  reject: (error: Error) => void;
}

let worker: Worker | null = null;
let workerUnavailable = false;
let counter = 0;
const pending = new Map<string, PendingEntry>();

function rejectAll(error: Error): void {
  for (const entry of pending.values()) entry.reject(error);
  pending.clear();
}

function getWorker(): Worker | null {
  if (workerUnavailable || typeof Worker === 'undefined') return null;
  if (worker) return worker;
  try {
    worker = new Worker(new URL('../workers/simulation.worker.ts', import.meta.url), {
      type: 'module',
    });
    worker.onmessage = (event: MessageEvent<{ id: string; ok: boolean; result?: PacketResult | PingBurstResult; error?: string }>) => {
      const entry = pending.get(event.data.id);
      if (!entry) return;
      pending.delete(event.data.id);
      if (event.data.ok && event.data.result) entry.resolve(event.data.result);
      else entry.reject(new Error(event.data.error ?? 'Error de simulación en el worker'));
    };
    worker.onerror = () => {
      workerUnavailable = true;
      worker = null;
      rejectAll(new Error('El worker de simulación falló; se usará el modo síncrono.'));
    };
    return worker;
  } catch {
    workerUnavailable = true;
    worker = null;
    return null;
  }
}

function postRequest<T extends PacketResult | PingBurstResult>(
  payload: Record<string, unknown>,
): Promise<T> {
  const active = getWorker();
  if (!active) return Promise.reject(new Error('worker-unavailable'));
  const id = `sim-${++counter}`;
  return new Promise<T>((resolve, reject) => {
    pending.set(id, {
      resolve: (value) => resolve(value as T),
      reject,
    });
    try {
      active.postMessage({ ...payload, id });
    } catch (error) {
      pending.delete(id);
      reject(error instanceof Error ? error : new Error(String(error)));
    }
  });
}

export function simulatePacketAsync(
  sourceId: string,
  targetId: string,
  devices: Device[],
  links: Link[],
  options?: SimulatePacketOptions,
): Promise<PacketResult> {
  return postRequest<PacketResult>({
    kind: 'packet',
    sourceId,
    targetId,
    devices,
    links,
    options,
  }).catch(() => simulatePacket(sourceId, targetId, devices, links, options));
}

export function simulatePingBurstAsync(
  sourceId: string,
  targetId: string,
  devices: Device[],
  links: Link[],
  count: number,
): Promise<PingBurstResult> {
  return postRequest<PingBurstResult>({
    kind: 'burst',
    sourceId,
    targetId,
    devices,
    links,
    count,
  }).catch(() => simulatePingBurst(sourceId, targetId, devices, links, count));
}
