import { describe, expect, it } from 'vitest';
import type { Device, Link } from '../../types/network';
import { simulatePacket } from '../packetEngine';
import { computeSpanningTree } from '../topologyEngine';
import { connect, makePc, makeSwitch, setIface } from './fixtures';

function triangle(): { devices: Device[]; links: Link[]; pc1: Device; pc2: Device; sw1: Device } {
  const pc1 = makePc('PC1', '192.168.1.10');
  const pc2 = makePc('PC2', '192.168.1.20');
  const sw1 = makeSwitch('SW1');
  const sw2 = makeSwitch('SW2');
  const sw3 = makeSwitch('SW3');

  sw1.config.stp.priority = 4096;
  setIface(sw1, 0, { mac: '00:00:00:00:00:01' });
  setIface(sw2, 0, { mac: '00:00:00:00:00:02' });
  setIface(sw3, 0, { mac: '00:00:00:00:00:03' });

  const links = [
    connect(sw1, 0, sw2, 0),
    connect(sw2, 1, sw3, 0),
    connect(sw3, 1, sw1, 1),
    connect(pc1, 0, sw1, 2),
    connect(pc2, 0, sw2, 2),
  ];
  return { devices: [pc1, pc2, sw1, sw2, sw3], links, pc1, pc2, sw1 };
}

describe('topologyEngine — Spanning Tree', () => {
  it('elige el root por prioridad y bloquea el enlace redundante', () => {
    const { devices, links, pc1, pc2, sw1 } = triangle();
    const tree = computeSpanningTree(devices, links);
    expect(tree.rootBridgeId).toBe(sw1.id);
    expect(tree.blockedLinkIds).toHaveLength(1);

    const result = simulatePacket(pc1.id, pc2.id, devices, links);
    expect(result.success).toBe(true);
    expect(result.pathLinkIds).not.toContain(tree.blockedLinkIds[0]);
    expect(result.steps.some((item) => item.title.includes('Spanning Tree'))).toBe(true);
  });

  it('no bloquea enlaces cuando STP está deshabilitado', () => {
    const { devices, links } = triangle();
    for (const device of devices) {
      if (device.config.stp) device.config.stp.enabled = false;
    }
    expect(computeSpanningTree(devices, links).blockedLinkIds).toHaveLength(0);
  });
});
