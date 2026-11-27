import { describe, expect, it } from 'vitest';
import type { Device, Link } from '../../types/network';
import { computeBgpTables } from '../bgpEngine';
import { findRoute, simulatePacket } from '../packetEngine';
import { computeOspfTables } from '../routingEngine';
import { connect, makePc, makeRouter, setIface } from './fixtures';

function ebgpTopology(): {
  devices: Device[];
  links: Link[];
  pc1: Device;
  pc2: Device;
  r1: Device;
  r2: Device;
} {
  const pc1 = makePc('PC1', '192.168.1.10', '255.255.255.0', '192.168.1.1');
  const pc2 = makePc('PC2', '172.16.1.20', '255.255.255.0', '172.16.1.1');
  const r1 = makeRouter('R1');
  setIface(r1, 0, { ip: '192.168.1.1', mask: '255.255.255.0' });
  setIface(r1, 1, { ip: '10.0.0.1', mask: '255.255.255.252' });
  const r2 = makeRouter('R2');
  setIface(r2, 0, { ip: '10.0.0.2', mask: '255.255.255.252' });
  setIface(r2, 1, { ip: '172.16.1.1', mask: '255.255.255.0' });

  r1.config.bgp = {
    enabled: true,
    asn: 65000,
    localPref: 100,
    neighbors: [{ ip: '10.0.0.2', remoteAs: 65001 }],
    networks: ['192.168.1.0/24'],
    redistribute: { ospf: false, rip: false },
  };
  r2.config.bgp = {
    enabled: true,
    asn: 65001,
    localPref: 100,
    neighbors: [{ ip: '10.0.0.1', remoteAs: 65000 }],
    networks: ['172.16.1.0/24'],
    redistribute: { ospf: false, rip: false },
  };

  const links = [
    connect(pc1, 0, r1, 0),
    connect(r1, 1, r2, 0),
    connect(r2, 1, pc2, 0),
  ];
  return { devices: [pc1, pc2, r1, r2], links, pc1, pc2, r1, r2 };
}

describe('bgpEngine — eBGP', () => {
  it('aprende rutas del vecino y permite conectividad entre AS', () => {
    const { devices, links, pc1, pc2, r1 } = ebgpTopology();
    const tables = computeBgpTables(devices, links);
    const route = tables[r1.id].find((item) => item.destination === '172.16.1.0');
    expect(route).toMatchObject({ prefix: 24, nextHop: '10.0.0.2', asPath: [65001] });
    expect(findRoute(r1, '172.16.1.20', [], [], links, tables[r1.id]).type).toBe('bgp');

    const result = simulatePacket(pc1.id, pc2.id, devices, links);
    expect(result.success).toBe(true);
    expect(result.steps.some((item) => item.title.includes('R1 (L3)') && item.detail.includes('AS-PATH 65001'))).toBe(true);
  });

  it('no instala rutas cuyo AS-PATH contiene el AS local', () => {
    const { devices, links, r1, r2 } = ebgpTopology();
    const tables = computeBgpTables(devices, links);
    expect(
      tables[r1.id]
        .filter((route) => route.viaDeviceId)
        .every((route) => !route.asPath.includes(65000)),
    ).toBe(true);
    expect(
      tables[r2.id]
        .filter((route) => route.viaDeviceId)
        .every((route) => !route.asPath.includes(65001)),
    ).toBe(true);
  });

  it('prefiere el AS-PATH más corto', () => {
    const r1 = makeRouter('R1');
    setIface(r1, 0, { ip: '10.0.0.1', mask: '255.255.255.252' });
    setIface(r1, 1, { ip: '10.0.1.1', mask: '255.255.255.252' });
    const r2 = makeRouter('R2');
    setIface(r2, 0, { ip: '10.0.0.2', mask: '255.255.255.252' });
    setIface(r2, 1, { ip: '10.0.12.1', mask: '255.255.255.252' });
    const r3 = makeRouter('R3');
    setIface(r3, 0, { ip: '10.0.1.2', mask: '255.255.255.252' });
    setIface(r3, 1, { ip: '203.0.113.1', mask: '255.255.255.0' });
    const r5 = makeRouter('R5');
    setIface(r5, 0, { ip: '10.0.12.2', mask: '255.255.255.252' });
    setIface(r5, 1, { ip: '198.51.100.1', mask: '255.255.255.0' });

    const config = (device: Device, asn: number, neighbors: Array<{ ip: string; remoteAs: number }>, networks: string[]) => {
      device.config.bgp = {
        enabled: true,
        asn,
        localPref: 100,
        neighbors,
        networks,
        redistribute: { ospf: false, rip: false },
      };
    };
    config(r1, 65000, [
      { ip: '10.0.0.2', remoteAs: 65001 },
      { ip: '10.0.1.2', remoteAs: 65002 },
    ], []);
    config(r2, 65001, [
      { ip: '10.0.0.1', remoteAs: 65000 },
      { ip: '10.0.12.2', remoteAs: 65003 },
    ], []);
    config(r3, 65002, [{ ip: '10.0.1.1', remoteAs: 65000 }], ['203.0.113.0/24']);
    config(r5, 65003, [{ ip: '10.0.12.1', remoteAs: 65001 }], ['203.0.113.0/24']);

    const links = [
      connect(r1, 0, r2, 0),
      connect(r1, 1, r3, 0),
      connect(r2, 1, r5, 0),
    ];
    const tables = computeBgpTables([r1, r2, r3, r5], links);
    const best = tables[r1.id].find((route) => route.destination === '203.0.113.0');
    expect(best).toMatchObject({ nextHop: '10.0.1.2', asPath: [65002] });
  });

  it('redistribuye rutas OSPF aprendidas hacia BGP', () => {
    const r1 = makeRouter('R1');
    setIface(r1, 0, { ip: '10.1.1.1', mask: '255.255.255.252' });
    setIface(r1, 1, { ip: '10.0.0.1', mask: '255.255.255.252' });
    const rint = makeRouter('RINT');
    setIface(rint, 0, { ip: '10.1.1.2', mask: '255.255.255.252' });
    setIface(rint, 1, { ip: '192.168.2.1', mask: '255.255.255.0' });
    const rext = makeRouter('REXT');
    setIface(rext, 0, { ip: '10.0.0.2', mask: '255.255.255.252' });
    setIface(rext, 1, { ip: '203.0.113.1', mask: '255.255.255.0' });

    for (const router of [r1, rint]) {
      router.config.ospf = {
        enabled: true,
        processId: 1,
        area: 0,
        networks: ['10.1.1.0/30', ...(router.id === rint.id ? ['192.168.2.0/24'] : [])],
      };
    }
    r1.config.bgp = {
      enabled: true,
      asn: 65000,
      localPref: 100,
      neighbors: [{ ip: '10.0.0.2', remoteAs: 65001 }],
      networks: [],
      redistribute: { ospf: true, rip: false },
    };
    rext.config.bgp = {
      enabled: true,
      asn: 65001,
      localPref: 100,
      neighbors: [{ ip: '10.0.0.1', remoteAs: 65000 }],
      networks: ['203.0.113.0/24'],
      redistribute: { ospf: false, rip: false },
    };

    const links = [connect(r1, 0, rint, 0), connect(r1, 1, rext, 0)];
    const ospfTables = computeOspfTables([r1, rint, rext], links);
    const tables = computeBgpTables([r1, rint, rext], links, ospfTables);
    const route = tables[rext.id].find((item) => item.destination === '192.168.2.0');
    expect(route).toMatchObject({ nextHop: '10.0.0.1', asPath: [65000], origin: 'igp' });
  });
});
