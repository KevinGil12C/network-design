import { describe, expect, it } from 'vitest';
import type { Device, Link } from '../../types/network';
import { simulatePacket } from '../packetEngine';
import {
  connect,
  makePc,
  makeRouter,
  makeServer,
  makeSwitch,
  setIface,
} from './fixtures';

function sameSubnetViaSwitch(): { devices: Device[]; links: Link[]; pc1: Device; pc2: Device } {
  const pc1 = makePc('PC1', '192.168.1.10');
  const pc2 = makePc('PC2', '192.168.1.20');
  const sw = makeSwitch('SW1');
  const links = [connect(pc1, 0, sw, 0), connect(pc2, 0, sw, 1)];
  return { devices: [pc1, pc2, sw], links, pc1, pc2 };
}

describe('packetEngine — conectividad básica', () => {
  it('permite ping entre dos PCs en la misma VLAN', () => {
    const { devices, links, pc1, pc2 } = sameSubnetViaSwitch();
    const result = simulatePacket(pc1.id, pc2.id, devices, links);
    expect(result.success).toBe(true);
    expect(result.statusLabel).toBe('CONECTADO');
    expect(result.pathDeviceIds).toHaveLength(3);
  });

  it('rechaza tráfico fuera de segmento sin gateway', () => {
    const pc1 = makePc('PC1', '192.168.1.10');
    const pc2 = makePc('PC2', '192.168.2.20');
    const sw = makeSwitch('SW1');
    const links = [connect(pc1, 0, sw, 0), connect(pc2, 0, sw, 1)];
    const result = simulatePacket(pc1.id, pc2.id, [pc1, pc2, sw], links);
    expect(result.success).toBe(false);
    expect(result.failureCategory).toBe('segment-no-gateway');
  });

  it('enruta entre subredes con router y gateways válidos', () => {
    const pc1 = makePc('PC1', '192.168.1.10', '255.255.255.0', '192.168.1.1');
    const pc2 = makePc('PC2', '192.168.2.20', '255.255.255.0', '192.168.2.1');
    const router = makeRouter('R1');
    setIface(router, 0, { ip: '192.168.1.1', mask: '255.255.255.0' });
    setIface(router, 1, { ip: '192.168.2.1', mask: '255.255.255.0' });
    const links = [connect(pc1, 0, router, 0), connect(router, 1, pc2, 0)];
    const result = simulatePacket(pc1.id, pc2.id, [pc1, pc2, router], links);
    expect(result.success).toBe(true);
    expect(result.pathDeviceIds).toEqual([pc1.id, router.id, pc2.id]);
  });

  it('detecta VLANs aisladas entre puertos access distintos', () => {
    const pc1 = makePc('PC1', '192.168.1.10');
    const pc2 = makePc('PC2', '192.168.1.20');
    const sw = makeSwitch('SW1');
    sw.config.vlans = [
      { id: 1, name: 'default' },
      { id: 10, name: 'Ventas' },
      { id: 20, name: 'TI' },
    ];
    setIface(sw, 0, { mode: 'access', vlan: 10 });
    setIface(sw, 1, { mode: 'access', vlan: 20 });
    const links = [connect(pc1, 0, sw, 0), connect(pc2, 0, sw, 1)];
    const result = simulatePacket(pc1.id, pc2.id, [pc1, pc2, sw], links);
    expect(result.success).toBe(false);
    expect(result.failureCategory).toBe('vlan-isolated');
  });
});

describe('packetEngine — NAT', () => {
  function natTopology(ruleType: 'static' | 'pat'): {
    devices: Device[];
    links: Link[];
    pc: Device;
    server: Device;
    router: Device;
  } {
    const pc = makePc('PC1', '192.168.1.10', '255.255.255.0', '192.168.1.1');
    const server = makeServer('SRV', '203.0.113.10', '255.255.255.0', '203.0.113.1');
    const router = makeRouter('R-EDGE');
    setIface(router, 0, { ip: '192.168.1.1', mask: '255.255.255.0' });
    setIface(router, 1, { ip: '203.0.113.1', mask: '255.255.255.0' });
    router.config.services.nat = {
      enabled: true,
      rules: [
        {
          id: 'nat-1',
          type: ruleType,
          insideLocal: ruleType === 'pat' ? '192.168.1.0/24' : '192.168.1.10',
          insideGlobal: '203.0.113.50',
          enabled: true,
        },
      ],
    };
    const links = [connect(pc, 0, router, 0), connect(router, 1, server, 0)];
    return { devices: [pc, server, router], links, pc, server, router };
  }

  it('aplica NAT estático de origen y lo refleja en el trace', () => {
    const { devices, links, pc, server } = natTopology('static');
    const result = simulatePacket(pc.id, server.id, devices, links);
    expect(result.success).toBe(true);
    expect(result.natTranslations).toHaveLength(1);
    expect(result.natTranslations?.[0]).toMatchObject({
      direction: 'snat',
      ruleType: 'static',
      originalIp: '192.168.1.10',
      translatedIp: '203.0.113.50',
    });
    expect(result.steps.some((step) => step.title.includes('NAT'))).toBe(true);
  });

  it('aplica PAT con puerto traducido para TCP', () => {
    const { devices, links, pc, server } = natTopology('pat');
    server.config.services.http.enabled = true;
    server.config.services.http.port = 80;
    const result = simulatePacket(pc.id, server.id, devices, links, {
      protocol: 'TCP',
      port: 80,
    });
    expect(result.success).toBe(true);
    expect(result.natTranslations?.[0]).toMatchObject({ ruleType: 'pat', translatedIp: '203.0.113.50' });
    expect(result.natTranslations?.[0]?.translatedPort).toBeGreaterThan(0);
  });
});

describe('packetEngine — servicios y calidad de enlace', () => {
  it('rechaza TCP a un puerto sin servicio activo', () => {
    const pc = makePc('PC1', '192.168.1.10');
    const server = makeServer('SRV', '192.168.1.20');
    const links = [connect(pc, 0, server, 0)];
    const closed = simulatePacket(pc.id, server.id, [pc, server], links, {
      protocol: 'TCP',
      port: 80,
    });
    expect(closed.success).toBe(false);
    expect(closed.failureCategory).toBe('port-closed');

    server.config.services.http.enabled = true;
    const open = simulatePacket(pc.id, server.id, [pc, server], links, {
      protocol: 'TCP',
      port: 80,
    });
    expect(open.success).toBe(true);
  });

  it('penaliza la latencia según el ancho de banda del enlace', () => {
    const pc1 = makePc('PC1', '192.168.1.10');
    const pc2 = makePc('PC2', '192.168.1.20');
    const fast = connect(pc1, 0, pc2, 0, { bandwidthMbps: 1000 });
    const slow = connect(pc1, 0, pc2, 0, { bandwidthMbps: 1 });
    const fastResult = simulatePacket(pc1.id, pc2.id, [pc1, pc2], [fast], {
      respectPacketLoss: false,
    });
    const slowResult = simulatePacket(pc1.id, pc2.id, [pc1, pc2], [slow], {
      respectPacketLoss: false,
    });
    expect(fastResult.success).toBe(true);
    expect(slowResult.success).toBe(true);
    expect(slowResult.rttMs ?? 0).toBeGreaterThan(fastResult.rttMs ?? 0);
  });
});
