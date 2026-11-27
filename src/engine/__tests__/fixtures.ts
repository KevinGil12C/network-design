import type { Device, DeviceType, Link } from '../../types/network';
import { createDevice } from '../deviceFactory';

let linkCounter = 0;

export function makeDevice(
  type: DeviceType,
  name: string,
  x = 0,
  y = 0,
): Device {
  return createDevice(type, x, y, name);
}

export function setIface(
  device: Device,
  index: number,
  patch: Partial<Device['interfaces'][number]>,
): void {
  const iface = device.interfaces[index];
  if (!iface) throw new Error(`La interfaz ${index} no existe en ${device.name}`);
  Object.assign(iface, patch);
}

export function makePc(
  name: string,
  ip?: string,
  mask = '255.255.255.0',
  gateway?: string,
): Device {
  const pc = makeDevice('pc', name);
  if (ip) setIface(pc, 0, { ip, mask, gateway });
  return pc;
}

export function makeServer(
  name: string,
  ip?: string,
  mask = '255.255.255.0',
  gateway?: string,
): Device {
  const server = makeDevice('server', name);
  if (ip) setIface(server, 0, { ip, mask, gateway });
  return server;
}

export function makeRouter(
  name: string,
  ip?: string,
  mask = '255.255.255.0',
): Device {
  const router = makeDevice('router', name);
  if (ip) setIface(router, 0, { ip, mask });
  return router;
}

export function makeSwitch(name: string): Device {
  return makeDevice('switch-l2', name);
}

export function connect(
  source: Device,
  sourceIndex: number,
  target: Device,
  targetIndex: number,
  overrides: Partial<Link> = {},
): Link {
  linkCounter += 1;
  const sourceIface = source.interfaces[sourceIndex];
  const targetIface = target.interfaces[targetIndex];
  if (!sourceIface || !targetIface) {
    throw new Error(`Enlace inválido entre ${source.name} y ${target.name}`);
  }
  return {
    id: `test-link-${linkCounter}`,
    source: source.id,
    sourceInterface: sourceIface.id,
    target: target.id,
    targetInterface: targetIface.id,
    media: 'cat6',
    lengthM: 10,
    status: 'up',
    latencyMs: 1,
    bandwidthMbps: 1000,
    packetLossPercent: 0,
    ...overrides,
  };
}
