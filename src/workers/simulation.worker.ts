/* ==========================================================================
 * Web Worker de simulación L2-L4
 * Mantiene el hilo de UI libre en topologías grandes.
 * ========================================================================== */

import type { Device, Link, PacketResult, PingBurstResult } from '../types/network';
import { simulatePacket, simulatePingBurst } from '../engine/packetEngine';
import type { SimulatePacketOptions } from '../engine/packetEngine';

interface PacketRequest {
  id: string;
  kind: 'packet';
  sourceId: string;
  targetId: string;
  devices: Device[];
  links: Link[];
  options?: SimulatePacketOptions;
}

interface BurstRequest {
  id: string;
  kind: 'burst';
  sourceId: string;
  targetId: string;
  devices: Device[];
  links: Link[];
  count: number;
}

type WorkerRequest = PacketRequest | BurstRequest;

type WorkerResponse =
  | { id: string; ok: true; result: PacketResult | PingBurstResult }
  | { id: string; ok: false; error: string };

const scope = self as unknown as {
  onmessage: ((event: MessageEvent<WorkerRequest>) => void) | null;
  postMessage: (message: WorkerResponse) => void;
};

scope.onmessage = (event) => {
  const request = event.data;
  try {
    if (request.kind === 'packet') {
      const result = simulatePacket(
        request.sourceId,
        request.targetId,
        request.devices,
        request.links,
        request.options,
      );
      scope.postMessage({ id: request.id, ok: true, result });
      return;
    }
    const result = simulatePingBurst(
      request.sourceId,
      request.targetId,
      request.devices,
      request.links,
      request.count,
    );
    scope.postMessage({ id: request.id, ok: true, result });
  } catch (error) {
    scope.postMessage({ id: request.id, ok: false, error: String(error) });
  }
};
