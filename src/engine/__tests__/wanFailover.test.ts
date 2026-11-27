import { describe, expect, it } from 'vitest';
import { simulatePacket } from '../packetEngine';
import { connect, makePc, makeRouter, makeServer, setIface } from './fixtures';

describe('failover WAN', () => {
  it('usa la interfaz secundaria cuando el enlace primario está caído', () => {
    const pc = makePc('PC1', '192.168.1.10', '255.255.255.0', '192.168.1.1');
    const server = makeServer('SRV1', '203.0.113.10', '255.255.255.0', '203.0.113.1');

    const r1 = makeRouter('R1');
    setIface(r1, 0, { ip: '192.168.1.1', mask: '255.255.255.0' });
    setIface(r1, 1, { ip: '10.0.0.1', mask: '255.255.255.252', gateway: '10.0.0.2' });
    setIface(r1, 2, { ip: '10.0.1.1', mask: '255.255.255.252', gateway: '10.0.1.2' });

    const r2 = makeRouter('R2');
    setIface(r2, 0, { ip: '10.0.0.2', mask: '255.255.255.252' });
    setIface(r2, 1, { ip: '10.0.1.2', mask: '255.255.255.252' });
    setIface(r2, 2, { ip: '203.0.113.1', mask: '255.255.255.0' });

    r1.config.wanFailover = {
      enabled: true,
      primaryInterfaceId: r1.interfaces[1].id,
      backupInterfaceId: r1.interfaces[2].id,
    };

    const primaryLink = connect(pc, 0, r1, 0);
    const wanPrimary = connect(r1, 1, r2, 0, { status: 'down' });
    const wanBackup = connect(r1, 2, r2, 1);
    const lanServer = connect(r2, 2, server, 0);
    const devices = [pc, server, r1, r2];
    const links = [primaryLink, wanPrimary, wanBackup, lanServer];

    const result = simulatePacket(pc.id, server.id, devices, links);
    expect(result.success).toBe(true);
    expect(result.pathLinkIds).toContain(wanBackup.id);
    expect(result.pathLinkIds).not.toContain(wanPrimary.id);
    expect(
      result.steps.some(
        (item) => item.title.includes('R1 (L3)') && item.detail.includes('vía 10.0.1.2'),
      ),
    ).toBe(true);
  });

  it('falla sin ruta si failover está deshabilitado', () => {
    const pc = makePc('PC1', '192.168.1.10', '255.255.255.0', '192.168.1.1');
    const server = makeServer('SRV1', '203.0.113.10', '255.255.255.0', '203.0.113.1');
    const r1 = makeRouter('R1');
    setIface(r1, 0, { ip: '192.168.1.1', mask: '255.255.255.0' });
    setIface(r1, 1, { ip: '10.0.0.1', mask: '255.255.255.252', gateway: '10.0.0.2' });
    const r2 = makeRouter('R2');
    setIface(r2, 0, { ip: '10.0.0.2', mask: '255.255.255.252' });
    setIface(r2, 1, { ip: '203.0.113.1', mask: '255.255.255.0' });
    const links = [
      connect(pc, 0, r1, 0),
      connect(r1, 1, r2, 0),
      connect(r2, 1, server, 0),
    ];

    const result = simulatePacket(pc.id, server.id, [pc, server, r1, r2], links);
    expect(result.success).toBe(false);
    expect(result.failureCategory).toBe('no-route');
  });
});
