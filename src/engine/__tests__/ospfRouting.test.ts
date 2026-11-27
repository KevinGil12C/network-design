import { describe, expect, it } from 'vitest';
import type { Device, Link } from '../../types/network';
import { findRoute, simulatePacket } from '../packetEngine';
import { computeOspfTables, computeRipTables } from '../routingEngine';
import { connect, makePc, makeRouter, setIface } from './fixtures';

function ospfTopology(alsoRip: boolean): {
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

  const r1Networks = ['192.168.1.0/24', '10.0.0.0/30'];
  const r2Networks = ['10.0.0.0/30', '192.168.2.0/24'];
  for (const router of [r1, r2]) {
    router.config.ospf = {
      enabled: true,
      processId: 1,
      area: 0,
      networks: router.id === r1.id ? r1Networks : r2Networks,
    };
    if (alsoRip) {
      router.config.rip = {
        enabled: true,
        networks: router.id === r1.id ? r1Networks : r2Networks,
      };
    }
  }

  const links = [
    connect(pc1, 0, r1, 0),
    connect(r1, 1, r2, 0),
    connect(r2, 1, pc2, 0),
  ];
  return { devices: [pc1, pc2, r1, r2], links, pc1, pc2, r1, r2 };
}

describe('routingEngine — OSPF', () => {
  it('calcula rutas con Dijkstra y distancia administrativa menor que RIP', () => {
    const { devices, links, r1 } = ospfTopology(true);
    const ospfTables = computeOspfTables(devices, links);
    const route = ospfTables[r1.id].find((item) => item.destination === '192.168.2.0');
    expect(route).toMatchObject({ prefix: 24, nextHop: '10.0.0.2', cost: 1 });
    expect(route?.metric).toBe(2);

    const ripTables = computeRipTables(devices, links);
    expect(findRoute(r1, '192.168.2.20', ripTables[r1.id], ospfTables[r1.id]).type).toBe('ospf');
  });

  it('permite conectividad sin rutas estáticas ni RIP', () => {
    const { devices, links, pc1, pc2 } = ospfTopology(false);
    const result = simulatePacket(pc1.id, pc2.id, devices, links);
    expect(result.success).toBe(true);
    expect(result.steps.some((item) => item.title.includes('R1 (L3)') && item.detail.includes('OSPF'))).toBe(true);
  });

  it('ignora enlaces caídos al construir la topología', () => {
    const { devices, links, r1 } = ospfTopology(false);
    const wanLink = links[1];
    wanLink.status = 'down';
    expect(computeOspfTables(devices, links)[r1.id]).toEqual([]);
  });
});
