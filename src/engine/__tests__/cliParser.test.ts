import { describe, expect, it } from 'vitest';
import type { Device } from '../../types/network';
import {
  createCiscoSession,
  generateCiscoPreview,
  getCompletions,
  runCiscoCommand,
  runWindowsCommand,
  type CliRuntime,
} from '../cliParser';
import { makePc, makeRouter, makeSwitch, setIface } from './fixtures';

function makeRuntime(devicesRef: { current: Device[] }): CliRuntime {
  return {
    getDevices: () => devicesRef.current,
    getLinks: () => [],
    setDevices: (updater) => {
      devicesRef.current = updater(devicesRef.current);
    },
  };
}

function routerFixture(): { router: Device; devicesRef: { current: Device[] }; runtime: CliRuntime } {
  const router = makeRouter('R1', '192.168.1.1');
  setIface(router, 1, { ip: '10.0.0.1', mask: '255.255.255.0' });
  const devicesRef = { current: [router] };
  return { router, devicesRef, runtime: makeRuntime(devicesRef) };
}

describe('cliParser — Cisco IOS', () => {
  it('muestra interfaces con show ip interface brief', () => {
    const { router, runtime } = routerFixture();
    const enabled = runCiscoCommand('enable', createCiscoSession(), router.id, runtime);
    expect(enabled.session.mode).toBe('privileged');
    const result = runCiscoCommand('show ip interface brief', enabled.session, router.id, runtime);
    expect(result.output.join('\n')).toContain('Interface');
    expect(result.output.join('\n')).toContain('192.168.1.1');
  });

  it('instala ACL extendida desde la CLI', () => {
    const { router, devicesRef, runtime } = routerFixture();
    const enabled = runCiscoCommand('enable', createCiscoSession(), router.id, runtime);
    const config = runCiscoCommand('configure terminal', enabled.session, router.id, runtime);
    const result = runCiscoCommand(
      'access-list 100 deny tcp any host 192.168.1.10 eq 80',
      config.session,
      router.id,
      runtime,
    );
    expect(result.output.join(' ')).toContain('ACL 100');
    const saved = devicesRef.current.find((device) => device.id === router.id);
    expect(saved?.config.firewallRules).toHaveLength(1);
    expect(saved?.config.firewallRules[0]).toMatchObject({
      action: 'deny',
      protocol: 'tcp',
      destination: '192.168.1.10',
      port: '80',
    });
  });

  it('configura ip helper-address en una interfaz', () => {
    const { router, devicesRef, runtime } = routerFixture();
    const enabled = runCiscoCommand('enable', createCiscoSession(), router.id, runtime);
    const config = runCiscoCommand('configure terminal', enabled.session, router.id, runtime);
    const iface = runCiscoCommand('interface GigabitEthernet0/0', config.session, router.id, runtime);
    expect(iface.session.mode).toBe('config-if');
    const helper = runCiscoCommand('ip helper-address 10.0.0.10', iface.session, router.id, runtime);
    expect(helper.output.join(' ')).toContain('10.0.0.10');
    const saved = devicesRef.current.find((device) => device.id === router.id);
    expect(saved?.interfaces[0].dhcpHelper).toBe('10.0.0.10');
  });

  it('configura RIP desde el modo config-router', () => {
    const { router, devicesRef, runtime } = routerFixture();
    const enabled = runCiscoCommand('enable', createCiscoSession(), router.id, runtime);
    const config = runCiscoCommand('configure terminal', enabled.session, router.id, runtime);
    const rip = runCiscoCommand('router rip', config.session, router.id, runtime);
    expect(rip.session.mode).toBe('config-router');
    const network = runCiscoCommand('network 192.168.1.0 0.0.0.255', rip.session, router.id, runtime);
    expect(network.output.join(' ')).toContain('192.168.1.0/24');

    const saved = devicesRef.current.find((device) => device.id === router.id);
    expect(saved?.config.rip).toEqual({ enabled: true, networks: ['192.168.1.0/24'] });
    expect(getCompletions('router ', config.session, router)).toEqual(['rip', 'ospf', 'bgp']);
  });

  it('configura OSPF y failover WAN desde la CLI', () => {
    const { router, devicesRef, runtime } = routerFixture();
    const enabled = runCiscoCommand('enable', createCiscoSession(), router.id, runtime);
    const config = runCiscoCommand('configure terminal', enabled.session, router.id, runtime);
    const ospf = runCiscoCommand('router ospf 10', config.session, router.id, runtime);
    expect(ospf.session.protocol).toBe('ospf');
    const network = runCiscoCommand(
      'network 192.168.1.0 0.0.0.255 area 0',
      ospf.session,
      router.id,
      runtime,
    );
    expect(network.output.join(' ')).toContain('OSPF area 0');
    const wan = runCiscoCommand('wan failover primary GigabitEthernet0/0', config.session, router.id, runtime);
    expect(wan.output.join(' ')).toContain('Failover WAN primary');

    const saved = devicesRef.current.find((device) => device.id === router.id);
    expect(saved?.config.ospf).toMatchObject({
      enabled: true,
      processId: 10,
      area: 0,
      networks: ['192.168.1.0/24'],
    });
    expect(saved?.config.wanFailover?.enabled).toBe(true);
    expect(saved?.config.wanFailover?.primaryInterfaceId).toBe(router.interfaces[0].id);
    expect(generateCiscoPreview(saved!)).toContain('router ospf 10');
  });

  it('configura BGP, vecinos y redistribución desde la CLI', () => {
    const { router, devicesRef, runtime } = routerFixture();
    const enabled = runCiscoCommand('enable', createCiscoSession(), router.id, runtime);
    const config = runCiscoCommand('configure terminal', enabled.session, router.id, runtime);
    const bgp = runCiscoCommand('router bgp 65010', config.session, router.id, runtime);
    expect(bgp.session.protocol).toBe('bgp');
    const neighbor = runCiscoCommand(
      'neighbor 10.0.0.2 remote-as 65011',
      bgp.session,
      router.id,
      runtime,
    );
    expect(neighbor.output.join(' ')).toContain('AS 65011');
    const network = runCiscoCommand(
      'network 192.168.1.0 mask 255.255.255.0',
      bgp.session,
      router.id,
      runtime,
    );
    expect(network.output.join(' ')).toContain('192.168.1.0/24');
    const redistribute = runCiscoCommand('redistribute ospf', bgp.session, router.id, runtime);
    expect(redistribute.output.join(' ')).toContain('OSPF');

    const saved = devicesRef.current.find((device) => device.id === router.id);
    expect(saved?.config.bgp).toMatchObject({
      enabled: true,
      asn: 65010,
      neighbors: [{ ip: '10.0.0.2', remoteAs: 65011 }],
      networks: ['192.168.1.0/24'],
      redistribute: { ospf: true, rip: false },
    });
    expect(generateCiscoPreview(saved!)).toContain('router bgp 65010');
    expect(getCompletions('router ', config.session, router)).toEqual(['rip', 'ospf', 'bgp']);
  });

  it('muestra y configura Spanning Tree', () => {
    const sw = makeSwitch('SW1');
    const devicesRef = { current: [sw] };
    const runtime = makeRuntime(devicesRef);
    const enabled = runCiscoCommand('enable', createCiscoSession(), sw.id, runtime);
    const config = runCiscoCommand('configure terminal', enabled.session, sw.id, runtime);
    const stp = runCiscoCommand('spanning-tree priority 4096', config.session, sw.id, runtime);
    expect(stp.output.join(' ')).toContain('4096');
    const shown = runCiscoCommand('show spanning-tree', enabled.session, sw.id, runtime);
    expect(shown.output.join('\n')).toContain('Root ID');
    expect(devicesRef.current[0].config.stp.priority).toBe(4096);
  });

  it('ofrece ayuda contextual y autocompletado', () => {
    const { router, runtime } = routerFixture();
    const enabled = runCiscoCommand('enable', createCiscoSession(), router.id, runtime);
    const help = runCiscoCommand('?', enabled.session, router.id, runtime);
    expect(help.output.join(' ')).toContain('configure terminal');
    expect(getCompletions('sh', enabled.session, router)).toContain('show');
    expect(getCompletions('show ', enabled.session, router)).toContain('ip');
    expect(getCompletions('int', createCiscoSession(), router)).toEqual([]);
  });
});

describe('cliParser — Windows CMD', () => {
  it('trata una IP pública como destino y no como nombre DNS', () => {
    const pc = makePc('PC-Estudio', '192.168.1.10', '255.255.255.0', '192.168.1.1');
    const devicesRef = { current: [pc] };
    const runtime = makeRuntime(devicesRef);
    const result = runWindowsCommand('ping 8.8.8.8', pc.id, runtime);
    const output = result.output.join('\n');
    expect(output).toContain('Haciendo ping a 8.8.8.8 [8.8.8.8]');
    expect(output).not.toContain('No se puede resolver el nombre');
    expect(output).toContain('Tiempo de espera agotado');
    expect(output).toContain('Perdidos = 4 (100% perdidos)');
  });

  it('siempre imprime salida aunque el equipo no tenga gateway', () => {
    const pc = makePc('laptop-sala');
    const devicesRef = { current: [pc] };
    const runtime = makeRuntime(devicesRef);
    const result = runWindowsCommand('ping 8.8.8.8', pc.id, runtime);
    expect(result.output.length).toBeGreaterThan(0);
    expect(result.output.join(' ')).toContain('No se puede obtener acceso al host de destino');
  });

  it('hace ping a una IP interna conocida aunque no haya enlaces', () => {
    const pc = makePc('laptop-sala', '192.168.0.20', '255.255.255.0', '192.168.0.1');
    const server = makePc('Servidor', '192.168.0.10', '255.255.255.0');
    const devicesRef = { current: [pc, server] };
    const runtime = makeRuntime(devicesRef);
    const result = runWindowsCommand('ping 192.168.0.10', pc.id, runtime);
    const output = result.output.join('\n');
    expect(output).toContain('Haciendo ping a 192.168.0.10');
    expect(output).toContain('Estadísticas de ping para 192.168.0.10');
  });
});
