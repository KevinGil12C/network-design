import { describe, expect, it } from 'vitest';
import type { Device, TemplateBundle } from '../../types/network';
import { getTemplate } from '../../data/templates';
import { findIspPublicTarget } from '../packetEngine';
import { resolveDns } from '../servicesEngine';
import { simulatePing } from '../packetEngine';

function loadMatrizIsp(): TemplateBundle {
  const template = getTemplate('matriz-isp');
  if (!template) throw new Error('La plantilla matriz-isp no existe');
  return template;
}

function deviceByName(bundle: TemplateBundle, name: string): Device {
  const device = bundle.devices.find((item) => item.name === name);
  if (!device) throw new Error(`No existe el dispositivo ${name}`);
  return device;
}

describe('ISP/DNS público simulado', () => {
  it('resuelve www.ejemplo.com desde el perfil ISP de un cloud', () => {
    const bundle = loadMatrizIsp();
    const result = resolveDns('www.ejemplo.com', bundle.devices);
    expect(result.success).toBe(true);
    expect(result.ip).toBe('203.0.113.10');
    expect(result.serverName).toBe('ISP-Cloud');
  });

  it('resuelve registros MX y CNAME públicos del perfil ISP', () => {
    const bundle = loadMatrizIsp();
    expect(resolveDns('ejemplo.com', bundle.devices, 'MX').ip).toBe('203.0.113.11');
    expect(resolveDns('portal.ejemplo.com', bundle.devices).ip).toBe('203.0.113.10');
  });

  it('hace ping simulado desde PC-LAN a 8.8.8.8 con NAT y ruta hacia el ISP', () => {
    const bundle = loadMatrizIsp();
    const pc = deviceByName(bundle, 'PC-LAN');
    const fw = deviceByName(bundle, 'FW-Matriz');
    const result = simulatePing(pc.id, '8.8.8.8', bundle.devices, bundle.links);
    expect(result.success).toBe(true);
    expect(result.targetIp).toBe('8.8.8.8');
    expect(result.pathDeviceIds).toContain(fw.id);
    expect(result.natTranslations?.[0]).toMatchObject({
      ruleType: 'pat',
      translatedIp: '203.0.113.1',
    });
  });

  it('reconoce el pool NAT y los hosts A como destinos públicos simulados', () => {
    const bundle = loadMatrizIsp();
    const pc = deviceByName(bundle, 'PC-LAN');
    expect(findIspPublicTarget('203.0.113.1', bundle.devices)?.kind).toBe('natPool');
    expect(findIspPublicTarget('203.0.113.10', bundle.devices)?.kind).toBe('host');
    expect(findIspPublicTarget('192.168.10.10', bundle.devices)).toBeNull();
    expect(simulatePing(pc.id, '203.0.113.1', bundle.devices, bundle.links).success).toBe(true);
    expect(simulatePing(pc.id, '203.0.113.10', bundle.devices, bundle.links).success).toBe(true);
  });

  it('falla el ping público cuando no hay NAT habilitado', () => {
    const bundle = loadMatrizIsp();
    const pc = deviceByName(bundle, 'PC-LAN');
    const fw = deviceByName(bundle, 'FW-Matriz');
    fw.config.services.nat.enabled = false;
    const result = simulatePing(pc.id, '8.8.8.8', bundle.devices, bundle.links);
    expect(result.success).toBe(false);
    expect(result.statusLabel).toContain('Sin NAT');
  });

  it('falla el ping público cuando no hay ruta hacia el cloud ISP', () => {
    const bundle = loadMatrizIsp();
    const pc = deviceByName(bundle, 'PC-LAN');
    const fw = deviceByName(bundle, 'FW-Matriz');
    fw.config.staticRoutes = [];
    fw.interfaces[1].ip = undefined;
    fw.interfaces[1].gateway = undefined;
    const result = simulatePing(pc.id, '8.8.8.8', bundle.devices, bundle.links);
    expect(result.success).toBe(false);
    expect(result.failureCategory).toBe('no-route');
  });

  it('registra la plantilla matriz-isp con su perfil ISP', () => {
    const bundle = getTemplate('matriz-isp');
    expect(bundle?.name).toBe('Matriz + ISP simulado');
    const cloud = bundle?.devices.find(
      (device) => device.type === 'cloud' && Boolean(device.config.services.isp),
    );
    expect(cloud?.config.services.isp).toMatchObject({
      publicDns: '8.8.8.8',
      mailRelay: 'mail.ejemplo.com',
      natPool: '203.0.113.1',
    });
    expect(cloud?.config.services.isp?.publicWebHosts.map((record) => record.name)).toEqual(
      expect.arrayContaining(['www.ejemplo.com', 'mail.ejemplo.com']),
    );
  });
});
