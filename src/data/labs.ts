import { LESSON_LAB_SCENARIOS } from './lessonLabs';
import type {
  Device,
  DeviceType,
  InterfaceKind,
  LabScenario,
  Link,
  MediaType,
  SubnetZone,
  SwitchportMode,
  TemplateBundle,
} from '../types/network';
import { createDevice, createInterface } from '../engine/deviceFactory';
import { getSubnetInfo, prefixToMask } from '../engine/subnetting';
import {
  accessVlanForEndpoint,
  findDevice,
  hasDenyRule,
  hasGateway,
  hasInterfaceConfig,
  hasNatRule,
  hasOspfConfig,
  hasRipConfig,
  hasVlan,
  hasWanFailover,
  isTrunkBetween,
  linkIsUp,
  pingBlockedBy,
  pingHasTranslation,
  pingWithLinksDown,
  pingWorks,
  zoneExists,
  zonesCoverSubnets,
} from '../engine/labEngine';

interface LabInterfaceSpec {
  id: string;
  name: string;
  kind?: InterfaceKind;
  ip?: string;
  prefix?: number;
  gateway?: string;
  vlan?: number;
  mode?: SwitchportMode;
  description?: string;
  enabled?: boolean;
}

interface LinkOptions {
  lengthM?: number;
  latencyMs?: number;
  bandwidthMbps?: number;
  label?: string;
}

interface CidrRef {
  network: string;
  prefix: number;
}

interface LabTopologies {
  solution: TemplateBundle;
  initial: TemplateBundle;
}

function makeDevice(
  type: DeviceType,
  id: string,
  name: string,
  x: number,
  y: number,
  specs: LabInterfaceSpec[],
): Device {
  const device = createDevice(type, x, y, name, id);
  device.config.hostname = id;
  device.interfaces = specs.map((spec) =>
    createInterface(spec.name, spec.kind ?? 'ethernet', {
      id: spec.id,
      ip: spec.ip,
      mask: spec.ip ? prefixToMask(spec.prefix ?? 24) : undefined,
      gateway: spec.gateway,
      vlan: spec.vlan,
      mode: spec.mode,
      description: spec.description,
      enabled: spec.enabled ?? true,
      dhcp: false,
    }),
  );
  return device;
}

function makeLink(
  id: string,
  source: Device,
  sourceInterface: string,
  target: Device,
  targetInterface: string,
  media: MediaType = 'cat6',
  options: LinkOptions = {},
): Link {
  const sourceIface = source.interfaces.find((iface) => iface.id === sourceInterface);
  const targetIface = target.interfaces.find((iface) => iface.id === targetInterface);
  if (!sourceIface || !targetIface) {
    throw new Error(`Enlace ${id} con interfaces inexistentes`);
  }
  return {
    id,
    source: source.id,
    sourceInterface: sourceIface.id,
    target: target.id,
    targetInterface: targetIface.id,
    media,
    lengthM: options.lengthM ?? 10,
    status: 'up',
    latencyMs: options.latencyMs ?? (media === 'fiber' ? 2 : 1),
    packetLossPercent: 0,
    bandwidthMbps: options.bandwidthMbps ?? (media === 'fiber' ? 10000 : 1000),
    label: options.label,
  };
}

function makeZone(
  id: string,
  name: string,
  network: string,
  prefix: number,
  vlanId: number | undefined,
  color: string,
  x: number,
  y: number,
  width: number,
  height: number,
  gateway?: string,
): SubnetZone {
  return {
    id,
    name,
    network,
    prefix,
    vlanId,
    color,
    x,
    y,
    width,
    height,
    gateway,
    autoAssign: false,
  };
}

function makeBundle(
  id: string,
  name: string,
  description: string,
  devices: Device[],
  links: Link[],
  zones: SubnetZone[],
): TemplateBundle {
  return { id, name, description, devices, links, zones };
}

function incomplete(
  bundle: TemplateBundle,
  mutate: (copy: TemplateBundle) => void,
): TemplateBundle {
  const copy = JSON.parse(JSON.stringify(bundle)) as TemplateBundle;
  mutate(copy);
  return copy;
}

function deviceById(bundle: TemplateBundle, id: string): Device {
  const device = bundle.devices.find((item) => item.id === id);
  if (!device) throw new Error(`Dispositivo ${id} no encontrado`);
  return device;
}

function clearAddress(device: Device, interfaceId: string): void {
  device.interfaces = device.interfaces.map((iface) =>
    iface.id === interfaceId
      ? { ...iface, ip: undefined, mask: undefined, gateway: undefined }
      : iface,
  );
}

function firstHost(network: string, prefix: number): string {
  return getSubnetInfo(network, prefix)?.firstHost ?? '';
}

function buildBasicIpv4(): LabTopologies {
  const router = makeDevice('router', 'lab1-r1', 'LAB1-R1', 920, 280, [
    {
      id: 'lab1-r1-g0-0',
      name: 'GigabitEthernet0/0',
      ip: '192.168.10.1',
      prefix: 24,
      description: 'LAN',
    },
    { id: 'lab1-r1-g0-1', name: 'GigabitEthernet0/1' },
  ]);
  const sw = makeDevice('switch-l2', 'lab1-sw1', 'LAB1-SW1', 620, 280, [
    { id: 'lab1-sw1-g0-1', name: 'GigabitEthernet0/1', mode: 'access', vlan: 1 },
    { id: 'lab1-sw1-f0-1', name: 'FastEthernet0/1', mode: 'access', vlan: 1 },
    { id: 'lab1-sw1-f0-2', name: 'FastEthernet0/2', mode: 'access', vlan: 1 },
  ]);
  sw.config.vlans = [{ id: 1, name: 'default' }];
  const pc = makeDevice('pc', 'lab1-pc1', 'LAB1-PC1', 180, 160, [
    {
      id: 'lab1-pc1-eth0',
      name: 'eth0',
      ip: '192.168.10.10',
      prefix: 24,
      gateway: '192.168.10.1',
    },
  ]);
  const server = makeDevice('server', 'lab1-srv1', 'LAB1-SRV1', 180, 400, [
    {
      id: 'lab1-srv1-eth0',
      name: 'eth0',
      ip: '192.168.10.20',
      prefix: 24,
      gateway: '192.168.10.1',
    },
  ]);

  const links = [
    makeLink('lab1-link-pc-sw', pc, 'lab1-pc1-eth0', sw, 'lab1-sw1-f0-1'),
    makeLink('lab1-link-srv-sw', server, 'lab1-srv1-eth0', sw, 'lab1-sw1-f0-2'),
    makeLink('lab1-link-sw-r1', sw, 'lab1-sw1-g0-1', router, 'lab1-r1-g0-0'),
  ];
  const zones = [
    makeZone(
      'lab1-zone-lan',
      'LAN Básica',
      '192.168.10.0',
      24,
      1,
      '#06b6d4',
      80,
      60,
      700,
      520,
      '192.168.10.1',
    ),
  ];

  const solution = makeBundle(
    'lab1-basic-ipv4',
    'IPv4 básico: IP, máscara y gateway',
    'Configura direccionamiento IPv4 en PC y servidor, verifica la máscara /24, el gateway por defecto y el ping PC → servidor.',
    [router, sw, pc, server],
    links,
    zones,
  );
  const initial = incomplete(solution, (copy) => {
    clearAddress(deviceById(copy, 'lab1-pc1'), 'lab1-pc1-eth0');
    clearAddress(deviceById(copy, 'lab1-srv1'), 'lab1-srv1-eth0');
    clearAddress(deviceById(copy, 'lab1-r1'), 'lab1-r1-g0-0');
  });
  return { solution, initial };
}

function buildVlsm(): LabTopologies {
  const blocks: CidrRef[] = [
    { network: '192.168.20.0', prefix: 26 },
    { network: '192.168.20.64', prefix: 26 },
    { network: '192.168.20.128', prefix: 26 },
    { network: '192.168.20.192', prefix: 26 },
  ];
  const suffixes = ['a', 'b', 'c', 'd'];
  const hostIps = ['192.168.20.10', '192.168.20.74', '192.168.20.138', '192.168.20.202'];
  const router = makeDevice(
    'router',
    'lab2-r1',
    'LAB2-R1',
    900,
    320,
    blocks.map((block, index) => ({
      id: `lab2-r1-g0-${index}`,
      name: `GigabitEthernet0/${index}`,
      ip: firstHost(block.network, block.prefix),
      prefix: block.prefix,
      description: `VLSM bloque ${suffixes[index]}`,
    })),
  );
  const hosts = suffixes.map((suffix, index) => {
    const block = blocks[index];
    return makeDevice(
      'pc',
      `lab2-pc-${suffix}`,
      `LAB2-PC-${suffix.toUpperCase()}`,
      140,
      100 + index * 150,
      [
        {
          id: `lab2-pc-${suffix}-eth0`,
          name: 'eth0',
          ip: hostIps[index],
          prefix: block.prefix,
          gateway: firstHost(block.network, block.prefix),
        },
      ],
    );
  });
  const links = hosts.map((host, index) =>
    makeLink(
      `lab2-link-pc-${suffixes[index]}-r1`,
      host,
      `lab2-pc-${suffixes[index]}-eth0`,
      router,
      `lab2-r1-g0-${index}`,
    ),
  );
  const zones = blocks.map((block, index) =>
    makeZone(
      `lab2-zone-${suffixes[index]}`,
      `Bloque ${suffixes[index].toUpperCase()} /26`,
      block.network,
      block.prefix,
      undefined,
      ['#06b6d4', '#10b981', '#f59e0b', '#8b5cf6'][index],
      40,
      60 + index * 150,
      620,
      130,
      firstHost(block.network, block.prefix),
    ),
  );

  const solution = makeBundle(
    'lab2-vlsm',
    'VLSM: dividir un /24 en cuatro bloques',
    'Divide 192.168.20.0/24 en cuatro bloques /26, asigna la primera IP usable como gateway y comprueba la conectividad entre extremos.',
    [router, ...hosts],
    links,
    zones,
  );
  const initial = incomplete(solution, (copy) => {
    copy.zones = copy.zones.slice(0, 2);
    for (const suffix of ['c', 'd']) {
      clearAddress(deviceById(copy, `lab2-pc-${suffix}`), `lab2-pc-${suffix}-eth0`);
      clearAddress(copy.devices[0], `lab2-r1-g0-${suffixes.indexOf(suffix)}`);
    }
    const pcB = deviceById(copy, 'lab2-pc-b');
    pcB.interfaces = pcB.interfaces.map((iface) => ({ ...iface, mask: prefixToMask(24) }));
  });
  return { solution, initial };
}

function buildVlans(): LabTopologies {
  const router = makeDevice('router', 'lab3-r1', 'LAB3-R1', 940, 300, [
    {
      id: 'lab3-r1-g0-0',
      name: 'GigabitEthernet0/0',
      ip: '192.168.30.1',
      prefix: 24,
      vlan: 10,
      description: 'Gateway VLAN 10',
    },
    {
      id: 'lab3-r1-g0-1',
      name: 'GigabitEthernet0/1',
      ip: '192.168.40.1',
      prefix: 24,
      vlan: 20,
      description: 'Gateway VLAN 20',
    },
  ]);
  const sw1 = makeDevice('switch-l2', 'lab3-sw1', 'LAB3-SW1', 620, 200, [
    { id: 'lab3-sw1-f0-1', name: 'FastEthernet0/1', mode: 'access', vlan: 10 },
    { id: 'lab3-sw1-f0-9', name: 'FastEthernet0/9', mode: 'access', vlan: 10 },
    { id: 'lab3-sw1-f0-10', name: 'FastEthernet0/10', mode: 'access', vlan: 20 },
    { id: 'lab3-sw1-g0-1', name: 'GigabitEthernet0/1', mode: 'trunk', description: 'Trunk a SW2' },
  ]);
  sw1.config.vlans = [
    { id: 1, name: 'default' },
    { id: 10, name: 'VLAN10-VENTAS' },
    { id: 20, name: 'VLAN20-ADMIN' },
  ];
  const sw2 = makeDevice('switch-l2', 'lab3-sw2', 'LAB3-SW2', 620, 480, [
    { id: 'lab3-sw2-f0-1', name: 'FastEthernet0/1', mode: 'access', vlan: 20 },
    { id: 'lab3-sw2-g0-1', name: 'GigabitEthernet0/1', mode: 'trunk', description: 'Trunk a SW1' },
  ]);
  sw2.config.vlans = [
    { id: 1, name: 'default' },
    { id: 10, name: 'VLAN10-VENTAS' },
    { id: 20, name: 'VLAN20-ADMIN' },
  ];
  const pc10 = makeDevice('pc', 'lab3-pc10', 'LAB3-PC10', 180, 120, [
    {
      id: 'lab3-pc10-eth0',
      name: 'eth0',
      ip: '192.168.30.10',
      prefix: 24,
      gateway: '192.168.30.1',
    },
  ]);
  const pc20 = makeDevice('pc', 'lab3-pc20', 'LAB3-PC20', 180, 500, [
    {
      id: 'lab3-pc20-eth0',
      name: 'eth0',
      ip: '192.168.40.10',
      prefix: 24,
      gateway: '192.168.40.1',
    },
  ]);

  const links = [
    makeLink('lab3-link-pc10-sw1', pc10, 'lab3-pc10-eth0', sw1, 'lab3-sw1-f0-1'),
    makeLink('lab3-link-r1-vlan20', router, 'lab3-r1-g0-1', sw1, 'lab3-sw1-f0-10'),
    makeLink('lab3-link-r1-vlan10', router, 'lab3-r1-g0-0', sw1, 'lab3-sw1-f0-9'),
    makeLink('lab3-link-trunk', sw1, 'lab3-sw1-g0-1', sw2, 'lab3-sw2-g0-1', 'fiber', {
      bandwidthMbps: 10000,
    }),
    makeLink('lab3-link-pc20-sw2', pc20, 'lab3-pc20-eth0', sw2, 'lab3-sw2-f0-1'),
  ];
  const zones = [
    makeZone(
      'lab3-zone-vlan10',
      'VLAN 10 · Ventas',
      '192.168.30.0',
      24,
      10,
      '#06b6d4',
      40,
      60,
      500,
      220,
      '192.168.30.1',
    ),
    makeZone(
      'lab3-zone-vlan20',
      'VLAN 20 · Administración',
      '192.168.40.0',
      24,
      20,
      '#8b5cf6',
      40,
      420,
      500,
      220,
      '192.168.40.1',
    ),
  ];

  const solution = makeBundle(
    'lab3-vlans-trunk',
    'VLANs, trunk e inter-VLAN',
    'Crea VLAN 10 y 20, configura el trunk 802.1Q entre switches y habilita el enrutamiento inter-VLAN para que ambos PCs se vean.',
    [router, sw1, sw2, pc10, pc20],
    links,
    zones,
  );
  const initial = incomplete(solution, (copy) => {
    const first = deviceById(copy, 'lab3-sw1');
    const second = deviceById(copy, 'lab3-sw2');
    first.config.vlans = [{ id: 1, name: 'default' }, { id: 10, name: 'VLAN10-VENTAS' }];
    second.config.vlans = [{ id: 1, name: 'default' }, { id: 10, name: 'VLAN10-VENTAS' }];
    for (const [device, interfaceId] of [
      [first, 'lab3-sw1-f0-10'],
      [first, 'lab3-sw1-g0-1'],
      [second, 'lab3-sw2-g0-1'],
    ] as Array<[Device, string]>) {
      device.interfaces = device.interfaces.map((iface) =>
        iface.id === interfaceId ? { ...iface, mode: 'access', vlan: 1 } : iface,
      );
    }
    clearAddress(deviceById(copy, 'lab3-r1'), 'lab3-r1-g0-1');
    clearAddress(deviceById(copy, 'lab3-pc20'), 'lab3-pc20-eth0');
  });
  return { solution, initial };
}

function buildRip(): LabTopologies {
  const r1 = makeDevice('router', 'lab4-r1', 'LAB4-R1', 920, 140, [
    { id: 'lab4-r1-g0-0', name: 'GigabitEthernet0/0', ip: '172.16.10.1', prefix: 24 },
    { id: 'lab4-r1-g0-1', name: 'GigabitEthernet0/1', ip: '172.16.101.1', prefix: 30 },
  ]);
  const r2 = makeDevice('router', 'lab4-r2', 'LAB4-R2', 920, 360, [
    { id: 'lab4-r2-g0-0', name: 'GigabitEthernet0/0', ip: '172.16.101.2', prefix: 30 },
    { id: 'lab4-r2-g0-1', name: 'GigabitEthernet0/1', ip: '172.16.102.1', prefix: 30 },
    { id: 'lab4-r2-g0-2', name: 'GigabitEthernet0/2', ip: '172.16.20.1', prefix: 24 },
  ]);
  const r3 = makeDevice('router', 'lab4-r3', 'LAB4-R3', 920, 580, [
    { id: 'lab4-r3-g0-0', name: 'GigabitEthernet0/0', ip: '172.16.102.2', prefix: 30 },
    { id: 'lab4-r3-g0-1', name: 'GigabitEthernet0/1', ip: '172.16.30.1', prefix: 24 },
  ]);
  r1.config.rip = {
    enabled: true,
    networks: ['172.16.10.0/24', '172.16.101.0/30'],
  };
  r2.config.rip = {
    enabled: true,
    networks: ['172.16.101.0/30', '172.16.102.0/30', '172.16.20.0/24'],
  };
  r3.config.rip = {
    enabled: true,
    networks: ['172.16.102.0/30', '172.16.30.0/24'],
  };
  const pc1 = makeDevice('pc', 'lab4-pc1', 'LAB4-PC1', 180, 100, [
    { id: 'lab4-pc1-eth0', name: 'eth0', ip: '172.16.10.10', prefix: 24, gateway: '172.16.10.1' },
  ]);
  const pc2 = makeDevice('pc', 'lab4-pc2', 'LAB4-PC2', 180, 360, [
    { id: 'lab4-pc2-eth0', name: 'eth0', ip: '172.16.20.10', prefix: 24, gateway: '172.16.20.1' },
  ]);
  const pc3 = makeDevice('pc', 'lab4-pc3', 'LAB4-PC3', 180, 620, [
    { id: 'lab4-pc3-eth0', name: 'eth0', ip: '172.16.30.10', prefix: 24, gateway: '172.16.30.1' },
  ]);

  const links = [
    makeLink('lab4-link-r1-r2', r1, 'lab4-r1-g0-1', r2, 'lab4-r2-g0-0', 'fiber', {
      bandwidthMbps: 1000,
    }),
    makeLink('lab4-link-r2-r3', r2, 'lab4-r2-g0-1', r3, 'lab4-r3-g0-0', 'fiber', {
      bandwidthMbps: 1000,
    }),
    makeLink('lab4-link-pc1-r1', pc1, 'lab4-pc1-eth0', r1, 'lab4-r1-g0-0'),
    makeLink('lab4-link-pc2-r2', pc2, 'lab4-pc2-eth0', r2, 'lab4-r2-g0-2'),
    makeLink('lab4-link-pc3-r3', pc3, 'lab4-pc3-eth0', r3, 'lab4-r3-g0-1'),
  ];
  const zones = [
    makeZone('lab4-zone-a', 'LAN A', '172.16.10.0', 24, undefined, '#06b6d4', 40, 40, 480, 160, '172.16.10.1'),
    makeZone('lab4-zone-b', 'LAN B', '172.16.20.0', 24, undefined, '#10b981', 40, 300, 480, 160, '172.16.20.1'),
    makeZone('lab4-zone-c', 'LAN C', '172.16.30.0', 24, undefined, '#8b5cf6', 40, 560, 480, 160, '172.16.30.1'),
  ];

  const solution = makeBundle(
    'lab4-rip',
    'RIP entre tres routers',
    'Habilita RIP en los tres routers, anuncia las redes conectadas y consigue ping de extremo a extremo entre las LAN más alejadas.',
    [r1, r2, r3, pc1, pc2, pc3],
    links,
    zones,
  );
  const initial = incomplete(solution, (copy) => {
    for (const id of ['lab4-r1', 'lab4-r2', 'lab4-r3']) {
      deviceById(copy, id).config.rip.enabled = false;
    }
  });
  return { solution, initial };
}

function buildOspfFailover(): LabTopologies {
  const r1 = makeDevice('router', 'lab5-r1', 'LAB5-R1', 940, 320, [
    { id: 'lab5-r1-g0-0', name: 'GigabitEthernet0/0', ip: '192.168.60.1', prefix: 24 },
    { id: 'lab5-r1-g0-1', name: 'GigabitEthernet0/1', ip: '172.16.61.1', prefix: 30 },
    { id: 'lab5-r1-g0-2', name: 'GigabitEthernet0/2', ip: '172.16.63.1', prefix: 30 },
  ]);
  const r2 = makeDevice('router', 'lab5-r2', 'LAB5-R2', 1220, 220, [
    { id: 'lab5-r2-g0-0', name: 'GigabitEthernet0/0', ip: '172.16.61.2', prefix: 30 },
    { id: 'lab5-r2-g0-1', name: 'GigabitEthernet0/1', ip: '172.16.62.1', prefix: 30 },
  ]);
  const r3 = makeDevice('router', 'lab5-r3', 'LAB5-R3', 1220, 520, [
    { id: 'lab5-r3-g0-0', name: 'GigabitEthernet0/0', ip: '172.16.62.2', prefix: 30 },
    { id: 'lab5-r3-g0-1', name: 'GigabitEthernet0/1', ip: '172.16.63.2', prefix: 30 },
    { id: 'lab5-r3-g0-2', name: 'GigabitEthernet0/2', ip: '192.168.80.1', prefix: 24 },
  ]);
  const ospfNetworks: Record<string, string[]> = {
    'lab5-r1': ['192.168.60.0/24', '172.16.61.0/30', '172.16.63.0/30'],
    'lab5-r2': ['172.16.61.0/30', '172.16.62.0/30'],
    'lab5-r3': ['172.16.62.0/30', '172.16.63.0/30', '192.168.80.0/24'],
  };
  for (const router of [r1, r2, r3]) {
    router.config.ospf = {
      enabled: true,
      processId: 10,
      area: 10,
      networks: ospfNetworks[router.id],
    };
  }
  r1.config.wanFailover = {
    enabled: true,
    primaryInterfaceId: 'lab5-r1-g0-1',
    backupInterfaceId: 'lab5-r1-g0-2',
  };
  const pc = makeDevice('pc', 'lab5-pc', 'LAB5-PC', 180, 320, [
    { id: 'lab5-pc-eth0', name: 'eth0', ip: '192.168.60.10', prefix: 24, gateway: '192.168.60.1' },
  ]);
  const server = makeDevice('server', 'lab5-srv', 'LAB5-SRV', 1520, 520, [
    { id: 'lab5-srv-eth0', name: 'eth0', ip: '192.168.80.10', prefix: 24, gateway: '192.168.80.1' },
  ]);

  const links = [
    makeLink('lab5-link-pc-r1', pc, 'lab5-pc-eth0', r1, 'lab5-r1-g0-0'),
    makeLink('lab5-link-primary', r1, 'lab5-r1-g0-1', r2, 'lab5-r2-g0-0', 'fiber', {
      latencyMs: 10,
      bandwidthMbps: 1000,
      label: 'WAN primario',
    }),
    makeLink('lab5-link-r2-r3', r2, 'lab5-r2-g0-1', r3, 'lab5-r3-g0-0', 'fiber', {
      latencyMs: 10,
      bandwidthMbps: 1000,
    }),
    makeLink('lab5-link-backup', r1, 'lab5-r1-g0-2', r3, 'lab5-r3-g0-1', 'fiber', {
      latencyMs: 40,
      bandwidthMbps: 100,
      label: 'WAN backup',
    }),
    makeLink('lab5-link-r3-srv', r3, 'lab5-r3-g0-2', server, 'lab5-srv-eth0'),
  ];
  const zones = [
    makeZone('lab5-zone-lan', 'LAN Principal', '192.168.60.0', 24, undefined, '#06b6d4', 40, 180, 420, 240, '192.168.60.1'),
    makeZone('lab5-zone-server', 'LAN Servidor', '192.168.80.0', 24, undefined, '#10b981', 1420, 420, 420, 240, '192.168.80.1'),
    makeZone('lab5-zone-wan', 'WAN OSPF', '172.16.61.0', 30, undefined, '#64748b', 1080, 100, 420, 160),
  ];

  const solution = makeBundle(
    'lab5-ospf-failover',
    'OSPF con failover WAN',
    'Activa OSPF en los tres routers, anuncia todas las redes y configura el failover del router de borde para sobrevivir a la caída del enlace primario.',
    [r1, r2, r3, pc, server],
    links,
    zones,
  );
  const initial = incomplete(solution, (copy) => {
    for (const id of ['lab5-r1', 'lab5-r2', 'lab5-r3']) {
      deviceById(copy, id).config.ospf.enabled = false;
    }
    deviceById(copy, 'lab5-r1').config.wanFailover.enabled = false;
  });
  return { solution, initial };
}

function buildDmz(): LabTopologies {
  const cloud = makeDevice('cloud', 'lab6-cloud', 'LAB6-INTERNET', 100, 300, [
    {
      id: 'lab6-cloud-g0-0',
      name: 'GigabitEthernet0/0',
      ip: '198.51.100.2',
      prefix: 30,
      gateway: '198.51.100.1',
      description: 'ISP',
    },
  ]);
  const isp = makeDevice('router', 'lab6-isp', 'LAB6-ISP', 420, 300, [
    { id: 'lab6-isp-g0-0', name: 'GigabitEthernet0/0', ip: '203.0.113.1', prefix: 30 },
    { id: 'lab6-isp-g0-1', name: 'GigabitEthernet0/1', ip: '198.51.100.1', prefix: 30 },
  ]);
  isp.config.staticRoutes = [
    {
      id: 'lab6-route-lan',
      destination: '192.168.10.0',
      prefix: 24,
      nextHop: '203.0.113.2',
      metric: 1,
    },
    {
      id: 'lab6-route-dmz',
      destination: '192.168.50.0',
      prefix: 24,
      nextHop: '203.0.113.2',
      metric: 1,
    },
  ];
  const firewall = makeDevice('firewall', 'lab6-fw', 'LAB6-FW', 720, 300, [
    { id: 'lab6-fw-g0-0', name: 'GigabitEthernet0/0', ip: '192.168.10.1', prefix: 24, description: 'inside' },
    { id: 'lab6-fw-g0-1', name: 'GigabitEthernet0/1', ip: '203.0.113.2', prefix: 30, description: 'outside' },
    { id: 'lab6-fw-g0-2', name: 'GigabitEthernet0/2', ip: '192.168.50.1', prefix: 24, description: 'dmz' },
  ]);
  firewall.config.services.firewallEnabled = true;
  firewall.config.staticRoutes = [
    {
      id: 'lab6-fw-default',
      destination: '0.0.0.0',
      prefix: 0,
      nextHop: '203.0.113.1',
      metric: 1,
    },
  ];
  firewall.config.services.nat = {
    enabled: true,
    rules: [
      {
        id: 'lab6-nat-static-web',
        type: 'static',
        insideLocal: '192.168.50.10',
        insideGlobal: '203.0.113.2',
        enabled: true,
      },
      {
        id: 'lab6-nat-pat-lan',
        type: 'pat',
        insideLocal: '192.168.10.0/24',
        insideGlobal: '203.0.113.2',
        enabled: true,
      },
    ],
  };
  firewall.config.firewallRules = [
    {
      id: 'lab6-acl-dmz-lan',
      action: 'deny',
      protocol: 'any',
      source: '192.168.50.0/24',
      destination: '192.168.10.0/24',
      enabled: true,
      description: 'La DMZ no inicia tráfico hacia la LAN',
    },
    {
      id: 'lab6-acl-internet-lan',
      action: 'deny',
      protocol: 'icmp',
      source: '0.0.0.0/0',
      destination: '192.168.10.0/24',
      enabled: true,
      description: 'Bloquear ICMP desde Internet hacia la LAN',
    },
  ];
  const pc = makeDevice('pc', 'lab6-pc', 'LAB6-PC', 1020, 420, [
    { id: 'lab6-pc-eth0', name: 'eth0', ip: '192.168.10.10', prefix: 24, gateway: '192.168.10.1' },
  ]);
  const web = makeDevice('server-web', 'lab6-web', 'LAB6-WEB', 1020, 180, [
    { id: 'lab6-web-eth0', name: 'eth0', ip: '192.168.50.10', prefix: 24, gateway: '192.168.50.1' },
  ]);

  const links = [
    makeLink('lab6-link-cloud-isp', cloud, 'lab6-cloud-g0-0', isp, 'lab6-isp-g0-1', 'fiber', {
      latencyMs: 35,
      bandwidthMbps: 100,
    }),
    makeLink('lab6-link-isp-fw', isp, 'lab6-isp-g0-0', firewall, 'lab6-fw-g0-1'),
    makeLink('lab6-link-fw-pc', firewall, 'lab6-fw-g0-0', pc, 'lab6-pc-eth0'),
    makeLink('lab6-link-fw-web', firewall, 'lab6-fw-g0-2', web, 'lab6-web-eth0'),
  ];
  const zones = [
    makeZone('lab6-zone-lan', 'LAN Interna', '192.168.10.0', 24, 1, '#06b6d4', 640, 360, 520, 240, '192.168.10.1'),
    makeZone('lab6-zone-dmz', 'DMZ', '192.168.50.0', 24, 1, '#f59e0b', 640, 60, 520, 240, '192.168.50.1'),
    makeZone('lab6-zone-wan', 'WAN', '203.0.113.0', 30, undefined, '#64748b', 220, 200, 360, 200, '203.0.113.1'),
  ];

  const solution = makeBundle(
    'lab6-dmz-nat-acl',
    'DMZ con NAT y ACL',
    'Publica el servidor web de la DMZ con NAT estático, aplica PAT a la LAN, bloquea DMZ → LAN y valida el ping interno y el bloqueo desde Internet.',
    [cloud, isp, firewall, pc, web],
    links,
    zones,
  );
  const initial = incomplete(solution, (copy) => {
    const fw = deviceById(copy, 'lab6-fw');
    fw.config.services.nat.enabled = false;
    fw.config.firewallRules = [];
    clearAddress(deviceById(copy, 'lab6-web'), 'lab6-web-eth0');
  });
  return { solution, initial };
}

function buildScenario(
  id: string,
  title: string,
  subtitle: string,
  difficulty: LabScenario['difficulty'],
  duration: string,
  hints: string[],
  bundle: LabTopologies,
  objectives: LabScenario['objectives'],
): LabScenario {
  return {
    id,
    title,
    subtitle,
    difficulty,
    duration,
    hints,
    initialTopology: bundle.initial,
    solution: bundle.solution,
    objectives,
  };
}

const basicIpv4 = buildBasicIpv4();
const vlsm = buildVlsm();
const vlans = buildVlans();
const rip = buildRip();
const ospfFailover = buildOspfFailover();
const dmz = buildDmz();

const vlsmBlocks: CidrRef[] = [
  { network: '192.168.20.0', prefix: 26 },
  { network: '192.168.20.64', prefix: 26 },
  { network: '192.168.20.128', prefix: 26 },
  { network: '192.168.20.192', prefix: 26 },
];
const vlsmHosts = [
  { id: 'lab2-pc-a', ip: '192.168.20.10' },
  { id: 'lab2-pc-b', ip: '192.168.20.74' },
  { id: 'lab2-pc-c', ip: '192.168.20.138' },
  { id: 'lab2-pc-d', ip: '192.168.20.202' },
];

export const LAB_SCENARIOS: LabScenario[] = [
  buildScenario(
    'lab-basic-ipv4',
    'IPv4 básico',
    'IP, máscara, gateway y ping PC → servidor',
    'Básico',
    '10 min',
    [
      'La PC y el servidor deben estar en 192.168.10.0/24.',
      'El gateway por defecto es la interfaz LAN del router.',
      'Comprueba el ping desde la PC hacia el servidor.',
    ],
    basicIpv4,
    [
      {
        id: 'lab1-pc-address',
        title: 'Dirección de la PC',
        description: 'Configura 192.168.10.10 con máscara /24 en la PC.',
        hint: 'Revisa la interfaz eth0 de la PC.',
        validate: (ctx) =>
          hasInterfaceConfig(findDevice(ctx, 'lab1-pc1'), '192.168.10.10', { prefix: 24 }),
      },
      {
        id: 'lab1-server-address',
        title: 'Dirección del servidor',
        description: 'Configura 192.168.10.20 con máscara /24 en el servidor.',
        validate: (ctx) =>
          hasInterfaceConfig(findDevice(ctx, 'lab1-srv1'), '192.168.10.20', { prefix: 24 }),
      },
      {
        id: 'lab1-gateways',
        title: 'Gateway por defecto',
        description: 'La PC y el servidor deben usar 192.168.10.1 como gateway.',
        validate: (ctx) =>
          hasGateway(findDevice(ctx, 'lab1-pc1'), '192.168.10.10', '192.168.10.1', 24) &&
          hasGateway(findDevice(ctx, 'lab1-srv1'), '192.168.10.20', '192.168.10.1', 24),
      },
      {
        id: 'lab1-router-lan',
        title: 'Interfaz LAN del router',
        description: 'Activa 192.168.10.1/24 en la interfaz LAN del router.',
        validate: (ctx) =>
          hasInterfaceConfig(findDevice(ctx, 'lab1-r1'), '192.168.10.1', { prefix: 24 }),
      },
      {
        id: 'lab1-zone',
        title: 'Zona IPAM',
        description: 'Define la zona 192.168.10.0/24 con su gateway.',
        validate: (ctx) => zoneExists(ctx, '192.168.10.0', 24, 1),
      },
      {
        id: 'lab1-ping',
        title: 'Ping PC → servidor',
        description: 'El ping de la PC al servidor debe responder correctamente.',
        validate: (ctx) => pingWorks(ctx, 'lab1-pc1', 'lab1-srv1'),
      },
    ],
  ),
  buildScenario(
    'lab-vlsm',
    'VLSM /24',
    'Cuatro bloques iguales con gateway y conectividad',
    'Intermedio',
    '20 min',
    [
      'Un /24 dividido en cuatro partes requiere máscara /26.',
      'Usa la primera IP usable de cada bloque como gateway.',
      'Cada PC debe caer en un bloque distinto.',
    ],
    vlsm,
    [
      {
        id: 'lab2-zones',
        title: 'Cuatro bloques /26',
        description: 'Crea cuatro zonas que cubran 192.168.20.0/24 sin solapamientos.',
        validate: (ctx) => zonesCoverSubnets(ctx.zones, vlsmBlocks),
      },
      {
        id: 'lab2-hosts',
        title: 'Direccionamiento de hosts',
        description: 'Asigna una IP válida y su gateway a cada PC del bloque.',
        validate: (ctx) =>
          vlsmHosts.every((host, index) =>
            hasInterfaceConfig(findDevice(ctx, host.id), host.ip, {
              prefix: 26,
              gateway: firstHost(vlsmBlocks[index].network, vlsmBlocks[index].prefix),
            }),
          ),
      },
      {
        id: 'lab2-gateways',
        title: 'Gateways en el router',
        description: 'Cada interfaz del router debe usar la primera IP usable de su bloque.',
        validate: (ctx) => {
          const router = findDevice(ctx, 'lab2-r1');
          return vlsmBlocks.every((block, index) =>
            hasInterfaceConfig(router, firstHost(block.network, block.prefix), { prefix: 26 }),
          );
        },
      },
      {
        id: 'lab2-ping',
        title: 'Ping entre bloques',
        description: 'La PC del primer bloque debe hacer ping a la del último.',
        validate: (ctx) => pingWorks(ctx, 'lab2-pc-a', 'lab2-pc-d'),
      },
    ],
  ),
  buildScenario(
    'lab-vlans-trunk',
    'VLAN + trunk + inter-VLAN',
    'Segmentación 802.1Q con enrutamiento entre VLANs',
    'Intermedio',
    '25 min',
    [
      'Crea VLAN 10 y VLAN 20 en ambos switches.',
      'El enlace entre switches debe estar en modo trunk.',
      'El router debe tener un gateway en cada VLAN.',
    ],
    vlans,
    [
      {
        id: 'lab3-vlan-database',
        title: 'Base de datos VLAN',
        description: 'Ambos switches deben tener creadas las VLAN 10 y 20.',
        validate: (ctx) =>
          [findDevice(ctx, 'lab3-sw1'), findDevice(ctx, 'lab3-sw2')].every(
            (sw) => hasVlan(sw, 10) && hasVlan(sw, 20),
          ),
      },
      {
        id: 'lab3-access-ports',
        title: 'Puertos de acceso',
        description: 'La PC de ventas debe estar en VLAN 10 y la de administración en VLAN 20.',
        validate: (ctx) =>
          accessVlanForEndpoint(ctx, 'lab3-pc10') === 10 &&
          accessVlanForEndpoint(ctx, 'lab3-pc20') === 20,
      },
      {
        id: 'lab3-trunk',
        title: 'Enlace trunk',
        description: 'El enlace entre switches debe operar en modo trunk.',
        validate: (ctx) => isTrunkBetween(ctx, 'lab3-sw1', 'lab3-sw2'),
      },
      {
        id: 'lab3-router-gateways',
        title: 'Enrutamiento inter-VLAN',
        description: 'El router debe tener 192.168.30.1/24 y 192.168.40.1/24 activos.',
        validate: (ctx) => {
          const router = findDevice(ctx, 'lab3-r1');
          return (
            hasInterfaceConfig(router, '192.168.30.1', { prefix: 24 }) &&
            hasInterfaceConfig(router, '192.168.40.1', { prefix: 24 })
          );
        },
      },
      {
        id: 'lab3-ping',
        title: 'Ping entre VLANs',
        description: 'Las PCs de VLAN 10 y VLAN 20 deben comunicarse.',
        validate: (ctx) => pingWorks(ctx, 'lab3-pc10', 'lab3-pc20'),
      },
    ],
  ),
  buildScenario(
    'lab-rip',
    'RIP entre tres routers',
    'Enrutamiento dinámico por vector de distancia',
    'Intermedio',
    '25 min',
    [
      'Habilita RIP en los tres routers.',
      'Anuncia cada red conectada con su prefijo correcto.',
      'Verifica el ping entre las LAN de los extremos.',
    ],
    rip,
    [
      {
        id: 'lab4-rip-enabled',
        title: 'Proceso RIP activo',
        description: 'Los tres routers deben tener RIP habilitado.',
        validate: (ctx) =>
          ['lab4-r1', 'lab4-r2', 'lab4-r3'].every(
            (id) => findDevice(ctx, id)?.config.rip.enabled === true,
          ),
      },
      {
        id: 'lab4-advertised',
        title: 'Redes anunciadas',
        description: 'Cada router debe anunciar sus redes conectadas, incluidos los enlaces /30.',
        validate: (ctx) =>
          hasRipConfig(findDevice(ctx, 'lab4-r1'), ['172.16.10.0/24', '172.16.101.0/30']) &&
          hasRipConfig(findDevice(ctx, 'lab4-r2'), [
            '172.16.101.0/30',
            '172.16.102.0/30',
            '172.16.20.0/24',
          ]) &&
          hasRipConfig(findDevice(ctx, 'lab4-r3'), ['172.16.102.0/30', '172.16.30.0/24']),
      },
      {
        id: 'lab4-hosts',
        title: 'Gateways de las LAN',
        description: 'Las PCs de cada LAN deben tener IP y gateway correctos.',
        validate: (ctx) =>
          hasGateway(findDevice(ctx, 'lab4-pc1'), '172.16.10.10', '172.16.10.1', 24) &&
          hasGateway(findDevice(ctx, 'lab4-pc2'), '172.16.20.10', '172.16.20.1', 24) &&
          hasGateway(findDevice(ctx, 'lab4-pc3'), '172.16.30.10', '172.16.30.1', 24),
      },
      {
        id: 'lab4-ping',
        title: 'Ping de extremo a extremo',
        description: 'La PC de la LAN A debe llegar a la PC de la LAN C.',
        validate: (ctx) => pingWorks(ctx, 'lab4-pc1', 'lab4-pc3'),
      },
    ],
  ),
  buildScenario(
    'lab-ospf-failover',
    'OSPF + failover WAN',
    'Convergencia dinámica y enlace de respaldo',
    'Avanzado',
    '35 min',
    [
      'Activa OSPF con el área 10 en los tres routers.',
      'Configura el failover del borde con el enlace primario y el de respaldo.',
      'Prueba el ping simulando la caída del enlace primario.',
    ],
    ospfFailover,
    [
      {
        id: 'lab5-ospf',
        title: 'OSPF activo',
        description: 'Los tres routers deben anunciar sus redes en el área 10.',
        validate: (ctx) =>
          hasOspfConfig(findDevice(ctx, 'lab5-r1'), 10, [
            '192.168.60.0/24',
            '172.16.61.0/30',
            '172.16.63.0/30',
          ]) &&
          hasOspfConfig(findDevice(ctx, 'lab5-r2'), 10, [
            '172.16.61.0/30',
            '172.16.62.0/30',
          ]) &&
          hasOspfConfig(findDevice(ctx, 'lab5-r3'), 10, [
            '172.16.62.0/30',
            '172.16.63.0/30',
            '192.168.80.0/24',
          ]),
      },
      {
        id: 'lab5-failover-config',
        title: 'Failover WAN',
        description: 'El router de borde debe definir interfaz primaria y de respaldo.',
        validate: (ctx) =>
          hasWanFailover(findDevice(ctx, 'lab5-r1'), 'lab5-r1-g0-1', 'lab5-r1-g0-2'),
      },
      {
        id: 'lab5-links',
        title: 'Enlaces operativos',
        description: 'Los enlaces primario y de respaldo deben estar levantados.',
        validate: (ctx) =>
          linkIsUp(ctx, 'lab5-link-primary') && linkIsUp(ctx, 'lab5-link-backup'),
      },
      {
        id: 'lab5-ping',
        title: 'Ping antes del failover',
        description: 'La PC debe llegar al servidor con la topología completa.',
        validate: (ctx) => pingWorks(ctx, 'lab5-pc', 'lab5-srv'),
      },
      {
        id: 'lab5-failover-ping',
        title: 'Ping tras caer el primario',
        description: 'El tráfico debe conmutar al enlace de respaldo sin perder conectividad.',
        validate: (ctx) =>
          pingWithLinksDown(ctx, 'lab5-pc', 'lab5-srv', ['lab5-link-primary'])?.success === true,
      },
    ],
  ),
  buildScenario(
    'lab-dmz-nat-acl',
    'DMZ con NAT y ACL',
    'Publicación segura de servicios perimetrales',
    'Avanzado',
    '40 min',
    [
      'Publica la web de la DMZ con NAT estático a la IP del firewall.',
      'Aplica PAT a la LAN para que salga por la IP pública.',
      'Bloquea ICMP desde Internet a la LAN y tráfico iniciado desde la DMZ.',
    ],
    dmz,
    [
      {
        id: 'lab6-zones',
        title: 'Tres interfaces del firewall',
        description: 'Configura inside, outside y DMZ en el firewall.',
        validate: (ctx) => {
          const fw = findDevice(ctx, 'lab6-fw');
          return (
            hasInterfaceConfig(fw, '192.168.10.1', { prefix: 24 }) &&
            hasInterfaceConfig(fw, '203.0.113.2', { prefix: 30 }) &&
            hasInterfaceConfig(fw, '192.168.50.1', { prefix: 24 })
          );
        },
      },
      {
        id: 'lab6-nat-config',
        title: 'NAT estático y PAT',
        description: 'Activa NAT con una regla estática para la web y PAT para la LAN.',
        validate: (ctx) => {
          const fw = findDevice(ctx, 'lab6-fw');
          return (
            hasNatRule(fw, 'static', '192.168.50.10', '203.0.113.2') &&
            hasNatRule(fw, 'pat', '192.168.10.0/24', '203.0.113.2')
          );
        },
      },
      {
        id: 'lab6-pat',
        title: 'PAT en funcionamiento',
        description: 'El ping de la LAN a la DMZ debe traducir la dirección de origen.',
        validate: (ctx) => pingHasTranslation(ctx, 'lab6-pc', 'lab6-web', 'pat', 'snat'),
      },
      {
        id: 'lab6-acl-config',
        title: 'ACL DMZ → LAN',
        description: 'El firewall debe denegar el tráfico iniciado desde la DMZ hacia la LAN.',
        validate: (ctx) =>
          hasDenyRule(findDevice(ctx, 'lab6-fw'), '192.168.50.0/24', '192.168.10.0/24'),
      },
      {
        id: 'lab6-acl-enforced',
        title: 'Bloqueo desde Internet',
        description: 'El ping desde Internet hacia la LAN debe ser descartado por el firewall.',
        validate: (ctx) => pingBlockedBy(ctx, 'lab6-cloud', 'lab6-pc', 'lab6-fw'),
      },
      {
        id: 'lab6-ping-dmz',
        title: 'Ping LAN → DMZ',
        description: 'La PC de la LAN debe alcanzar el servidor publicado en la DMZ.',
        validate: (ctx) => pingWorks(ctx, 'lab6-pc', 'lab6-web'),
      },
    ],
  ),
];

export const ALL_LAB_SCENARIOS: LabScenario[] = [
  ...LAB_SCENARIOS,
  ...LESSON_LAB_SCENARIOS,
];

export function getLabScenario(id: string): LabScenario | undefined {
  return ALL_LAB_SCENARIOS.find((scenario) => scenario.id === id);
}
