import { describe, expect, it } from 'vitest';
import type { PacketLogEntry } from '../../types/network';
import { createAlertId, detectNetworkAlerts } from '../alertEngine';
import { connect, makePc, makeRouter, makeSwitch, setIface } from './fixtures';

const NOW = 1_700_000_000_000;

function makeLog(overrides: Partial<PacketLogEntry> = {}): PacketLogEntry {
  return {
    id: 'log-1',
    timestamp: NOW - 1_000,
    sourceName: 'PC1',
    sourceIp: '192.168.1.10',
    sourceSubnet: '192.168.1.0/24',
    targetName: 'SRV1',
    targetIp: '192.168.1.20',
    targetSubnet: '192.168.1.0/24',
    protocolLabel: 'ICMP',
    hops: 1,
    success: false,
    statusLabel: 'Timeout',
    detail: 'packet loss 25%',
    ...overrides,
  };
}

describe('createAlertId', () => {
  it('genera identificadores con el prefijo indicado', () => {
    expect(createAlertId('alerta')).toMatch(/^alerta-/);
    expect(createAlertId('alerta', NOW, 0.5)).toBe(createAlertId('alerta', NOW, 0.5));
  });
});

describe('detectNetworkAlerts', () => {
  it('detecta un enlace caído como error', () => {
    const sw1 = makeSwitch('SW1');
    const sw2 = makeSwitch('SW2');
    const link = connect(sw1, 0, sw2, 0, { status: 'down' });

    const alerts = detectNetworkAlerts([sw1, sw2], [link], [], NOW);

    expect(alerts).toHaveLength(1);
    expect(alerts[0]).toMatchObject({ severity: 'error', source: `link:${link.id}`, timestamp: NOW });
    expect(alerts[0].id).toMatch(/^link-/);
    expect(alerts[0].message).toContain('Enlace caído');
  });

  it('detecta APIPA como advertencia', () => {
    const pc = makePc('PC1');
    setIface(pc, 0, { ip: '169.254.10.5', mask: '255.255.0.0' });

    const alerts = detectNetworkAlerts([pc], [], [], NOW);

    expect(alerts).toHaveLength(1);
    expect(alerts[0].severity).toBe('warning');
    expect(alerts[0].source).toBe('PC1/eth0');
    expect(alerts[0].message).toContain('169.254.10.5');
    expect(alerts[0].id).toMatch(/^apipa-/);
  });

  it('detecta IP duplicada como error', () => {
    const pc1 = makePc('PC1', '192.168.1.10');
    const pc2 = makePc('PC2', '192.168.1.10');

    const alerts = detectNetworkAlerts([pc1, pc2], [], [], NOW);

    expect(alerts).toHaveLength(1);
    expect(alerts[0].severity).toBe('error');
    expect(alerts[0].source).toBe('ip:192.168.1.10');
    expect(alerts[0].message).toContain('IP duplicada 192.168.1.10');
    expect(alerts[0].message).toContain('PC1');
    expect(alerts[0].message).toContain('PC2');
  });

  it('detecta pérdida de paquetes en logs recientes', () => {
    const alerts = detectNetworkAlerts([], [], [makeLog()], NOW);

    expect(alerts).toHaveLength(1);
    expect(alerts[0].severity).toBe('warning');
    expect(alerts[0].message).toContain('25%');
    expect(alerts[0].message).toContain('PC1');
    expect(alerts[0].id).toMatch(/^packet-loss-/);
  });

  it('ignora logs con pérdida menor al umbral o antiguos', () => {
    const alerts = detectNetworkAlerts(
      [],
      [],
      [
        makeLog({ id: 'log-low', detail: 'packet loss 19%', statusLabel: 'Lento' }),
        makeLog({ id: 'log-old', timestamp: NOW - 10 * 60 * 1000 }),
        makeLog({ id: 'log-ok', success: true }),
        makeLog({ id: 'log-unrelated', detail: 'timeout', statusLabel: 'Sin respuesta' }),
      ],
      NOW,
    );

    expect(alerts).toEqual([]);
  });

  it('devuelve [] cuando no hay problemas', () => {
    const pc = makePc('PC1');
    const router = makeRouter('R1', '192.168.1.1');
    const link = connect(pc, 0, router, 0);

    expect(detectNetworkAlerts([pc, router], [link], [], NOW)).toEqual([]);
  });

  it('ordena errores antes que advertencias y evita duplicados', () => {
    const apipaPc = makePc('PC1');
    setIface(apipaPc, 0, { ip: '169.254.1.2', mask: '255.255.0.0' });
    const pc1 = makePc('PC2', '10.0.0.5');
    const pc2 = makePc('PC3', '10.0.0.5');
    const link = connect(pc1, 0, pc2, 0, { id: 'link-duplicado', status: 'down' });

    const alerts = detectNetworkAlerts([apipaPc, pc1, pc2], [link, { ...link }], [], NOW);

    expect(alerts.map((alert) => alert.severity)).toEqual(['error', 'error', 'warning']);
    expect(alerts.filter((alert) => alert.source === 'link:link-duplicado')).toHaveLength(1);
  });

  it('detecta gateway sin vecino y lo omite cuando el vecino existe', () => {
    const pc = makePc('PC1', '192.168.1.10', '255.255.255.0', '192.168.1.1');

    const withoutNeighbor = detectNetworkAlerts([pc], [], [], NOW);
    expect(withoutNeighbor).toHaveLength(1);
    expect(withoutNeighbor[0].severity).toBe('warning');
    expect(withoutNeighbor[0].message).toContain('Gateway 192.168.1.1');

    const router = makeRouter('R1', '192.168.1.1');
    const link = connect(pc, 0, router, 0);
    expect(detectNetworkAlerts([pc, router], [link], [], NOW)).toEqual([]);
  });

  it('detecta dispositivo en error y DHCP sin gateway', () => {
    const pc = makePc('PC1');
    setIface(pc, 0, { dhcp: true, gateway: undefined });
    pc.status = 'error';

    const alerts = detectNetworkAlerts([pc], [], [], NOW);

    expect(alerts.map((alert) => alert.severity)).toEqual(['error', 'warning']);
    expect(alerts[0].message).toContain('estado error');
    expect(alerts[1].message).toContain('DHCP activo sin gateway');
  });
});
