import { describe, expect, it } from 'vitest';
import type { DhcpPool } from '../../types/network';
import { requestDhcpForDevice, resolveDns } from '../servicesEngine';
import { makePc, makeServer } from './fixtures';

function pool(overrides: Partial<DhcpPool> = {}): DhcpPool {
  return {
    id: 'pool-1',
    name: 'LAN',
    network: '192.168.1.0',
    mask: '255.255.255.0',
    gateway: '192.168.1.1',
    dnsServer: '192.168.1.1',
    startIp: '192.168.1.100',
    endIp: '192.168.1.110',
    reservations: [],
    enabled: true,
    ...overrides,
  };
}

describe('servicesEngine — DHCP', () => {
  it('asigna una IP del pool disponible', () => {
    const server = makeServer('SRV-DHCP', '192.168.1.1');
    server.config.services.dhcp = { enabled: true, pools: [pool()], leases: [] };
    const pc = makePc('PC1');
    const result = requestDhcpForDevice(pc, [server, pc]);
    expect(result.success).toBe(true);
    expect(result.ip).toBe('192.168.1.100');
    expect(result.gateway).toBe('192.168.1.1');
    expect(result.steps.map((step) => step.phase)).toContain('ACK');
  });

  it('usa helper-address para relay DHCP entre subredes', () => {
    const server = makeServer('SRV-DHCP', '10.0.0.10');
    server.config.services.dhcp = {
      enabled: true,
      pools: [pool({ id: 'pool-remote', network: '192.168.1.0', gateway: '192.168.1.1' })],
      leases: [],
    };
    const pc = makePc('PC1');
    pc.interfaces[0].dhcpHelper = '10.0.0.10';
    const result = requestDhcpForDevice(pc, [server, pc]);
    expect(result.success).toBe(true);
    expect(result.steps.some((step) => step.detail.includes('DHCPRELAY'))).toBe(true);
    expect(result.ip).toBe('192.168.1.100');
  });
});

describe('servicesEngine — DNS', () => {
  it('resuelve registros A del servidor DNS habilitado', () => {
    const server = makeServer('SRV-DNS', '192.168.1.1');
    server.config.services.dns = {
      enabled: true,
      records: [
        { id: 'dns-1', name: 'intranet.local', type: 'A', value: '192.168.1.10', ttl: 3600 },
      ],
    };
    const result = resolveDns('intranet.local', [server]);
    expect(result.success).toBe(true);
    expect(result.ip).toBe('192.168.1.10');
  });

  it('devuelve NXDOMAIN cuando el nombre no existe', () => {
    const server = makeServer('SRV-DNS', '192.168.1.1');
    server.config.services.dns = { enabled: true, records: [] };
    const result = resolveDns('noexiste.local', [server]);
    expect(result.success).toBe(false);
    expect(result.message.toLowerCase()).toContain('err_name_not_resolved');
  });
});
