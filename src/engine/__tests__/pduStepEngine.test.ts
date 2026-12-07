import { describe, expect, it } from 'vitest';
import type { Device, Link, SimPacket } from '../../types/network';
import { createDevice } from '../deviceFactory';
import { buildPduTimeline } from '../pduStepEngine';

const DEVICES: Device[] = [
  createDevice('pc', 0, 0, 'PC1', 'pc1'),
  createDevice('router', 100, 0, 'R1', 'r1'),
  createDevice('server', 200, 0, 'SRV1', 'srv1'),
];

const LINKS: Link[] = [
  {
    id: 'l1',
    source: 'pc1',
    sourceInterface: 'e0',
    target: 'r1',
    targetInterface: 'g0',
    media: 'cat6',
    lengthM: 10,
    status: 'up',
  },
  {
    id: 'l2',
    source: 'r1',
    sourceInterface: 'g1',
    target: 'srv1',
    targetInterface: 'e0',
    media: 'cat6',
    lengthM: 10,
    status: 'up',
  },
];

describe('pduStepEngine', () => {
  it('genera eventos OSI paso a paso con decremento de TTL y NAT', () => {
    const packet: SimPacket = {
      id: 'pkt-1',
      sourceId: 'pc1',
      targetId: 'srv1',
      label: 'TCP:80 HTTP',
      createdAt: 1000,
      result: {
        success: true,
        protocol: 'TCP',
        port: 80,
        serviceLabel: 'HTTP',
        sourceId: 'pc1',
        targetId: 'srv1',
        sourceIp: '10.0.1.10',
        targetIp: '203.0.113.10',
        pathDeviceIds: ['pc1', 'r1', 'srv1'],
        pathLinkIds: ['l1', 'l2'],
        natTranslations: [
          {
            deviceId: 'r1',
            deviceName: 'R1',
            direction: 'snat',
            ruleType: 'pat',
            originalIp: '10.0.1.10',
            translatedIp: '198.51.100.1',
          },
        ],
        steps: [
          {
            id: 's1',
            layer: 'L2',
            title: 'Trama Ethernet saliente',
            detail: 'ARP resuelto hacia gateway',
            deviceId: 'pc1',
            linkId: 'l1',
            status: 'ok',
          },
          {
            id: 's2',
            layer: 'L3',
            title: 'Enrutamiento + NAT en R1',
            detail: 'PAT aplicado hacia salida WAN',
            deviceId: 'r1',
            linkId: 'l2',
            status: 'ok',
          },
          {
            id: 's3',
            layer: 'L4',
            title: 'TCP puerto 80 aceptado',
            detail: 'Servicio HTTP escuchando',
            deviceId: 'srv1',
            status: 'ok',
          },
        ],
      },
    };

    const events = buildPduTimeline(packet, DEVICES, LINKS);
    expect(events).toHaveLength(3);
    expect(events[0].ttl).toBe(64);
    expect(events[0].osiLayers.find((l) => l.layer === 'L2')?.active).toBe(true);
    expect(events[1].ttl).toBe(63);
    expect(events[1].sourceIp).toBe('198.51.100.1');
    expect(events[1].nat?.translatedIp).toBe('198.51.100.1');
    expect(events[2].osiLayers.find((l) => l.layer === 'L4')?.active).toBe(true);
  });

  it('devuelve lista vacía cuando no hay resultado', () => {
    const packet: SimPacket = {
      id: 'pkt-empty',
      sourceId: 'pc1',
      targetId: 'srv1',
      label: 'ICMP',
      createdAt: 1000,
    };
    expect(buildPduTimeline(packet, DEVICES, LINKS)).toEqual([]);
  });
});
