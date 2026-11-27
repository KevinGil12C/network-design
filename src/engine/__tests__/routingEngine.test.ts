import { describe, expect, it } from 'vitest';
import type { Device, Link } from '../../types/network';
import { findRoute, simulatePacket } from '../packetEngine';
import { computeRipTables } from '../routingEngine';
import { connect, makePc, makeRouter, setIface } from './fixtures';

function ripTopology(enabled: boolean): {
  devices: Device[];
  links: Link[];
  pc1: Device;
  pc2: Device;
  r1: Device;
  r2: Device;
} {
  const pc1 = makePc('PC1', '192.168.1.10', '255.255.255.0', '192.168.1.1');
  const pc2 = makePc('PC2', '192.168.2.20', '255.255.255.0', '192.168.2.1');
  const r1 = makeRouter('R1');
  setIface(r1, 0, { ip: '192.168.1.1', mask: '255.255.255.0' });
  setIface(r1, 1, { ip: '10.0.0.1', mask: '255.255.255.252' });
  const r2 = makeRouter('R2');
  setIface(r2, 0, { ip: '10.0.0.2', mask: '255.255.255.252' });
  setIface(r2, 1, { ip: '192.168.2.1', mask: '255.255.255.0' });

  for (const router of [r1, r2]) {
    router.config.rip = {
      enabled,
      networks: router.id === r1.id
        ? ['192.168.1.0/24', '10.0.0.0/30']
        : ['10.0.0.0/30', '192.168.2.0/24'],
    };
  }

  const links = [
    connect(pc1, 0, r1, 0),
    connect(r1, 1, r2, 0),
    connect(r2, 1, pc2, 0),
  ];
  return { devices: [pc1, pc2, r1, r2], links, pc1, pc2, r1, r2 };
}

describe('routingEngine — RIP', () => {
  it('instala rutas RIP aprendidas del vecino', () => {
    const { devices, links, r1 } = ripTopology(true);
    const tables = computeRipTables(devices, links);
    const route = tables[r1.id].find((item) => item.destination === '192.168.2.0');
    expect(route).toMatchObject({ prefix: 24, nextHop: '10.0.0.2', metric: 1 });
    expect(findRoute(r1, '192.168.2.20', tables[r1.id]).type).toBe('rip');
  });

  it('permite conectividad entre LANs sin rutas estáticas', () => {
    const { devices, links, pc1, pc2, r1 } = ripTopology(true);
    const result = simulatePacket(pc1.id, pc2.id, devices, links);
    expect(result.success).toBe(true);
    expect(result.steps.some((item) => item.title.includes('R1 (L3)') && item.detail.includes('RIP'))).toBe(true);
  });

  it('falla con ICMP unreachable si RIP está deshabilitado', () => {
    const { devices, links, pc1, pc2 } = ripTopology(false);
    const result = simulatePacket(pc1.id, pc2.id, devices, links);
    expect(result.success).toBe(false);
    expect(result.failureCategory).toBe('no-route');
    expect(computeRipTables(devices, links)).toEqual({});
  });
});
