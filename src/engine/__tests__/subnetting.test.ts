import { describe, expect, it } from 'vitest';
import {
  calculateVlsm,
  getSubnetInfo,
  ipInSubnet,
  maskToPrefix,
  prefixToMask,
} from '../subnetting';

describe('subnetting', () => {
  it('calcula red, broadcast y rango útil de un /24', () => {
    const info = getSubnetInfo('192.168.1.10', 24);
    expect(info).not.toBeNull();
    expect(info?.network).toBe('192.168.1.0');
    expect(info?.broadcast).toBe('192.168.1.255');
    expect(info?.firstHost).toBe('192.168.1.1');
    expect(info?.lastHost).toBe('192.168.1.254');
    expect(info?.mask).toBe('255.255.255.0');
    expect(info?.hostCount).toBe(254);
  });

  it('convierte máscara y prefijo en ambos sentidos', () => {
    expect(maskToPrefix('255.255.255.192')).toBe(26);
    expect(maskToPrefix('255.255.0.0')).toBe(16);
    expect(prefixToMask(30)).toBe('255.255.255.252');
    expect(maskToPrefix('255.0.255.0')).toBeNull();
  });

  it('valida pertenencia a subred', () => {
    expect(ipInSubnet('192.168.1.200', '192.168.1.0', 24)).toBe(true);
    expect(ipInSubnet('192.168.2.200', '192.168.1.0', 24)).toBe(false);
  });

  it('asigna VLSM de mayor a menor sin solapamientos', () => {
    const result = calculateVlsm('10.0.0.0', 24, [
      { name: 'Ventas', hosts: 100 },
      { name: 'TI', hosts: 50 },
      { name: 'WAN', hosts: 2 },
    ]);
    expect(result.failed).toHaveLength(0);
    expect(result.allocations).toHaveLength(3);
    expect(result.allocations[0].network).toBe('10.0.0.0');
    expect(result.allocations[0].prefix).toBe(25);
    expect(result.allocations[1].network).toBe('10.0.0.128');
    expect(result.allocations[1].prefix).toBe(26);
    expect(result.allocations[2].network).toBe('10.0.0.192');
    expect(result.allocations[2].prefix).toBe(31);
  });
});
