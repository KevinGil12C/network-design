import type {
  Device,
  DeviceType,
  InterfaceKind,
  LabObjective,
  LabScenario,
  Link,
  MediaType,
  TemplateBundle,
} from '../types/network';
import { createDevice, createInterface, ensureDeviceServices } from '../engine/deviceFactory';
import {
  findDevice,
  hasInterfaceConfig,
  hasOspfConfig,
  pingWorks,
} from '../engine/labEngine';
import { simulatePingIpv6 } from '../engine/packetEngine';
import { isValidIpv6, prefixToMask } from '../engine/subnetting';

interface Spec {
  id: string;
  name: string;
  kind?: InterfaceKind;
  ip?: string;
  prefix?: number;
  gateway?: string;
  ipv6?: string;
  ipv6Prefix?: number;
  ipv6Gateway?: string;
}

function dev(
  type: DeviceType,
  id: string,
  name: string,
  x: number,
  y: number,
  specs: Spec[],
): Device {
  const device = createDevice(type, x, y, name, id);
  device.config.hostname = id;
  device.interfaces = specs.map((s) =>
    createInterface(s.name, s.kind ?? 'ethernet', {
      id: s.id,
      ip: s.ip,
      mask: s.ip ? prefixToMask(s.prefix ?? 24) : undefined,
      gateway: s.gateway,
      ipv6: s.ipv6,
      ipv6Prefix: s.ipv6Prefix,
      ipv6Gateway: s.ipv6Gateway,
      enabled: true,
      dhcp: false,
    }),
  );
  return device;
}

function lnk(
  id: string,
  source: Device,
  sourceInterface: string,
  target: Device,
  targetInterface: string,
  media: MediaType = 'cat6',
): Link {
  return {
    id,
    source: source.id,
    sourceInterface,
    target: target.id,
    targetInterface,
    media,
    lengthM: 10,
    status: 'up',
    latencyMs: media === 'fiber' ? 2 : 1,
    packetLossPercent: 0,
    bandwidthMbps: 1000,
  };
}

function cloneBundle(bundle: TemplateBundle): TemplateBundle {
  return JSON.parse(JSON.stringify(bundle)) as TemplateBundle;
}

// ==========================================================================
// C4.2a — ARP, DHCP e ICMP
// ==========================================================================
function buildC42a(): { solution: TemplateBundle; initial: TemplateBundle } {
  const pc = dev('pc', 'c42a-pc', 'PC-CLIENTE', 140, 220, [
    { id: 'c42a-pc-eth0', name: 'eth0', ip: '192.168.50.100', prefix: 24, gateway: '192.168.50.1' },
  ]);
  const sw = dev('switch-l2', 'c42a-sw', 'SW-LAN', 440, 220, [
    { id: 'c42a-sw-1', name: 'Fa0/1', mode: 'access', vlan: 1 } as Spec,
    { id: 'c42a-sw-2', name: 'Fa0/2', mode: 'access', vlan: 1 } as Spec,
  ]);
  const srv = dev('server', 'c42a-srv', 'SRV-DHCP', 760, 220, [
    { id: 'c42a-srv-eth0', name: 'eth0', ip: '192.168.50.10', prefix: 24, gateway: '192.168.50.1' },
  ]);
  const services = ensureDeviceServices(srv.config.services);
  services.dhcp = {
    enabled: true,
    leases: [],
    pools: [
      {
        id: 'c42a-pool',
        name: 'LAN-50',
        network: '192.168.50.0',
        mask: '255.255.255.0',
        startIp: '192.168.50.100',
        endIp: '192.168.50.200',
        gateway: '192.168.50.1',
        dnsServer: '192.168.50.10',
        enabled: true,
        reservations: [],
      },
    ],
  };
  srv.config.services = services;
  const links = [
    lnk('c42a-l1', pc, 'c42a-pc-eth0', sw, 'c42a-sw-1'),
    lnk('c42a-l2', sw, 'c42a-sw-2', srv, 'c42a-srv-eth0'),
  ];
  const solution: TemplateBundle = {
    id: 'lesson-c4-2a',
    name: 'C4.2a — ARP, DHCP e ICMP',
    description: 'Habilita DHCP en SRV-DHCP, asigna IP del pool y comprueba ICMP.',
    devices: [pc, sw, srv],
    links,
    zones: [],
  };
  const initial = cloneBundle(solution);
  const initSrv = initial.devices.find((d) => d.id === 'c42a-srv');
  if (initSrv?.config.services.dhcp) initSrv.config.services.dhcp.enabled = false;
  const initPc = initial.devices.find((d) => d.id === 'c42a-pc');
  if (initPc) {
    initPc.interfaces[0].ip = undefined;
    initPc.interfaces[0].mask = undefined;
  }
  return { solution, initial };
}

// ==========================================================================
// C4.3a — Enrutamiento entre tres sitios (OSPF)
// ==========================================================================
function buildC43a(): { solution: TemplateBundle; initial: TemplateBundle } {
  const r1 = dev('router', 'c43a-r1', 'SITIO-A', 180, 140, [
    { id: 'c43a-r1-lan', name: 'Gi0/0', ip: '10.1.0.1', prefix: 24 },
    { id: 'c43a-r1-w1', name: 'Gi0/1', ip: '172.16.1.1', prefix: 30 },
  ]);
  const r2 = dev('router', 'c43a-r2', 'SITIO-B', 500, 140, [
    { id: 'c43a-r2-w1', name: 'Gi0/0', ip: '172.16.1.2', prefix: 30 },
    { id: 'c43a-r2-w2', name: 'Gi0/1', ip: '172.16.2.1', prefix: 30 },
  ]);
  const r3 = dev('router', 'c43a-r3', 'SITIO-C', 820, 140, [
    { id: 'c43a-r3-w2', name: 'Gi0/0', ip: '172.16.2.2', prefix: 30 },
    { id: 'c43a-r3-lan', name: 'Gi0/1', ip: '10.3.0.1', prefix: 24 },
  ]);
  r1.config.ospf = { enabled: true, processId: 1, area: 0, networks: ['10.1.0.0/24', '172.16.1.0/30'] };
  r2.config.ospf = { enabled: true, processId: 1, area: 0, networks: ['172.16.1.0/30', '172.16.2.0/30'] };
  r3.config.ospf = { enabled: true, processId: 1, area: 0, networks: ['172.16.2.0/30', '10.3.0.0/24'] };

  const pcA = dev('pc', 'c43a-pca', 'PC-SITIO-A', 180, 340, [
    { id: 'c43a-pca-eth0', name: 'eth0', ip: '10.1.0.10', prefix: 24, gateway: '10.1.0.1' },
  ]);
  const pcC = dev('pc', 'c43a-pcc', 'PC-SITIO-C', 820, 340, [
    { id: 'c43a-pcc-eth0', name: 'eth0', ip: '10.3.0.10', prefix: 24, gateway: '10.3.0.1' },
  ]);

  const links = [
    lnk('c43a-la', pcA, 'c43a-pca-eth0', r1, 'c43a-r1-lan'),
    lnk('c43a-l12', r1, 'c43a-r1-w1', r2, 'c43a-r2-w1', 'serial'),
    lnk('c43a-l23', r2, 'c43a-r2-w2', r3, 'c43a-r3-w2', 'serial'),
    lnk('c43a-lc', r3, 'c43a-r3-lan', pcC, 'c43a-pcc-eth0'),
  ];
  const solution: TemplateBundle = {
    id: 'lesson-c4-3a',
    name: 'C4.3a — Enrutamiento dinámico entre 3 sitios',
    description: 'Converge OSPF entre SITIO-A, SITIO-B y SITIO-C.',
    devices: [r1, r2, r3, pcA, pcC],
    links,
    zones: [],
  };
  const initial = cloneBundle(solution);
  const initR3 = initial.devices.find((d) => d.id === 'c43a-r3');
  if (initR3) initR3.config.ospf = { enabled: false, area: 0, networks: [] };
  return { solution, initial };
}

// ==========================================================================
// C4.4 — IPv6 Dual-Stack
// ==========================================================================
function buildC44(): { solution: TemplateBundle; initial: TemplateBundle } {
  const r1 = dev('router', 'c44-r1', 'R-DUALSTACK', 480, 220, [
    {
      id: 'c44-r1-g0',
      name: 'Gi0/0',
      ip: '192.168.1.1',
      prefix: 24,
      ipv6: '2001:db8:1::1',
      ipv6Prefix: 64,
    },
    {
      id: 'c44-r1-g1',
      name: 'Gi0/1',
      ip: '192.168.2.1',
      prefix: 24,
      ipv6: '2001:db8:2::1',
      ipv6Prefix: 64,
    },
  ]);
  const pc1 = dev('pc', 'c44-pc1', 'PC-DS-1', 160, 220, [
    {
      id: 'c44-pc1-eth0',
      name: 'eth0',
      ip: '192.168.1.10',
      prefix: 24,
      gateway: '192.168.1.1',
      ipv6: '2001:db8:1::10',
      ipv6Prefix: 64,
      ipv6Gateway: '2001:db8:1::1',
    },
  ]);
  const pc2 = dev('pc', 'c44-pc2', 'PC-DS-2', 800, 220, [
    {
      id: 'c44-pc2-eth0',
      name: 'eth0',
      ip: '192.168.2.10',
      prefix: 24,
      gateway: '192.168.2.1',
      ipv6: '2001:db8:2::10',
      ipv6Prefix: 64,
      ipv6Gateway: '2001:db8:2::1',
    },
  ]);
  const links = [
    lnk('c44-l1', pc1, 'c44-pc1-eth0', r1, 'c44-r1-g0'),
    lnk('c44-l2', r1, 'c44-r1-g1', pc2, 'c44-pc2-eth0'),
  ];
  const solution: TemplateBundle = {
    id: 'lesson-c4-4',
    name: 'C4.4 — Red Dual-Stack IPv4 + IPv6',
    description: 'Configura IPv4 e IPv6 en paralelo con conectividad en ambas pilas.',
    devices: [r1, pc1, pc2],
    links,
    zones: [],
  };
  const initial = cloneBundle(solution);
  const initPc2 = initial.devices.find((d) => d.id === 'c44-pc2');
  if (initPc2) {
    initPc2.interfaces[0].ipv6 = undefined;
    initPc2.interfaces[0].ipv6Gateway = undefined;
  }
  return { solution, initial };
}

// ==========================================================================
// C4.5 — QoS: priorizar voz sobre descargas
// ==========================================================================
function buildC45(): { solution: TemplateBundle; initial: TemplateBundle } {
  const phone = dev('voip-phone', 'c45-phone', 'VOIP-101', 160, 220, [
    { id: 'c45-phone-eth0', name: 'eth0', ip: '192.168.80.10', prefix: 24, gateway: '192.168.80.1' },
  ]);
  const r1 = dev('router', 'c45-r1', 'R-QOS', 480, 220, [
    { id: 'c45-r1-g0', name: 'Gi0/0', ip: '192.168.80.1', prefix: 24 },
    { id: 'c45-r1-g1', name: 'Gi0/1', ip: '10.80.0.1', prefix: 30 },
  ]);
  const pbx = dev('server', 'c45-pbx', 'PBX-CENTRAL', 800, 220, [
    { id: 'c45-pbx-eth0', name: 'eth0', ip: '10.80.0.2', prefix: 30, gateway: '10.80.0.1' },
  ]);
  pbx.config.services = {
    ...ensureDeviceServices(pbx.config.services),
    pbx: { ...ensureDeviceServices(pbx.config.services).pbx, enabled: true },
  };
  const wanLink = lnk('c45-l2', r1, 'c45-r1-g1', pbx, 'c45-pbx-eth0', 'cat6');
  wanLink.qos = { enabled: true, voice: true, criticalPorts: [5060] };
  const links = [lnk('c45-l1', phone, 'c45-phone-eth0', r1, 'c45-r1-g0'), wanLink];
  const solution: TemplateBundle = {
    id: 'lesson-c4-5',
    name: 'C4.5 — QoS prioridad de voz',
    description: 'Activa cola prioritaria EF para voz en el enlace WAN.',
    devices: [phone, r1, pbx],
    links,
    zones: [],
  };
  const initial = cloneBundle(solution);
  const initWan = initial.links.find((l) => l.id === 'c45-l2');
  if (initWan) initWan.qos = { enabled: false, voice: false, criticalPorts: [] };
  return { solution, initial };
}

const c42a = buildC42a();
const c43a = buildC43a();
const c44 = buildC44();
const c45 = buildC45();

const c42aObjectives: LabObjective[] = [
  {
    id: 'c42a-dhcp-srv',
    title: 'Servidor DHCP habilitado',
    description: 'Activa el servicio DHCP en SRV-DHCP con pool 192.168.50.0/24.',
    validate: (ctx) => Boolean(findDevice(ctx, 'c42a-srv')?.config.services.dhcp?.enabled),
    diagnose: () => 'El servicio DHCP en SRV-DHCP está desactivado.',
  },
  {
    id: 'c42a-pc-ip',
    title: 'IP asignada al cliente y ping ICMP',
    description: 'PC-CLIENTE tiene IP 192.168.50.100/24 y alcanza a SRV-DHCP.',
    validate: (ctx) =>
      hasInterfaceConfig(findDevice(ctx, 'c42a-pc'), '192.168.50.100', { prefix: 24 }) &&
      pingWorks(ctx, 'c42a-pc', 'c42a-srv'),
    diagnose: () => 'PC-CLIENTE aún no tiene IP del pool (192.168.50.100/24).',
  },
];

const c43aObjectives: LabObjective[] = [
  {
    id: 'c43a-ospf-all',
    title: 'OSPF activo en los tres sitios',
    description: 'SITIO-A, SITIO-B y SITIO-C participan en OSPF área 0.',
    validate: (ctx) =>
      hasOspfConfig(findDevice(ctx, 'c43a-r1'), 0, ['10.1.0.0/24', '172.16.1.0/30']) &&
      hasOspfConfig(findDevice(ctx, 'c43a-r2'), 0, ['172.16.1.0/30', '172.16.2.0/30']) &&
      hasOspfConfig(findDevice(ctx, 'c43a-r3'), 0, ['172.16.2.0/30', '10.3.0.0/24']),
    diagnose: () => 'SITIO-C no tiene OSPF habilitado en área 0 con sus redes.',
  },
  {
    id: 'c43a-ping',
    title: 'Conectividad entre extremos',
    description: 'PC-SITIO-A alcanza a PC-SITIO-C tras converger OSPF.',
    validate: (ctx) => pingWorks(ctx, 'c43a-pca', 'c43a-pcc'),
  },
];

const c44Objectives: LabObjective[] = [
  {
    id: 'c44-ipv4',
    title: 'Conectividad IPv4 operativa',
    description: 'PC-DS-1 alcanza por ping IPv4 a PC-DS-2.',
    validate: (ctx) => pingWorks(ctx, 'c44-pc1', 'c44-pc2'),
  },
  {
    id: 'c44-ipv6-config',
    title: 'Configuración IPv6 en PC-DS-2',
    description: 'PC-DS-2 tiene IPv6 2001:db8:2::10/64 y gateway 2001:db8:2::1.',
    validate: (ctx) => {
      const iface = findDevice(ctx, 'c44-pc2')?.interfaces[0];
      return Boolean(
        iface?.ipv6 &&
          isValidIpv6(iface.ipv6) &&
          iface.ipv6Prefix === 64 &&
          iface.ipv6Gateway === '2001:db8:2::1',
      );
    },
    diagnose: () => 'Falta configurar IPv6 2001:db8:2::10/64 y gateway IPv6 2001:db8:2::1 en PC-DS-2.',
  },
  {
    id: 'c44-ipv6-ping',
    title: 'Conectividad IPv6 operativa',
    description: 'PC-DS-1 alcanza por ICMPv6 a PC-DS-2.',
    validate: (ctx) => simulatePingIpv6('c44-pc1', 'c44-pc2', ctx.devices, ctx.links).success,
    diagnose: (ctx) => simulatePingIpv6('c44-pc1', 'c44-pc2', ctx.devices, ctx.links).diagnosis,
  },
];

const c45Objectives: LabObjective[] = [
  {
    id: 'c45-qos-enabled',
    title: 'QoS prioritario para voz en enlace WAN',
    description: 'Activa QoS con prioridad de voz en el enlace R-QOS ↔ PBX-CENTRAL.',
    validate: (ctx) => {
      const wan = ctx.links.find((l) => l.id === 'c45-l2');
      return Boolean(wan?.qos?.enabled && wan.qos.voice);
    },
    diagnose: () => 'El enlace WAN R-QOS ↔ PBX-CENTRAL no tiene habilitado QoS con prioridad de voz.',
  },
  {
    id: 'c45-ping',
    title: 'Conectividad VOIP-101 → PBX-CENTRAL',
    description: 'El teléfono VoIP alcanza a la central PBX.',
    validate: (ctx) => pingWorks(ctx, 'c45-phone', 'c45-pbx'),
  },
];

export const LESSON_LABS_C4_C5: LabScenario[] = [
  {
    id: 'lesson-c4-2a',
    title: 'C4.2a — ARP, DHCP e ICMP',
    subtitle: 'Activa DHCP y comprueba la conectividad del cliente',
    difficulty: 'Básico',
    duration: '10 min',
    hints: ['Activa DHCP en SRV-DHCP y asigna 192.168.50.100/24 a PC-CLIENTE (o usa Renovar DHCP).'],
    initialTopology: c42a.initial,
    solution: c42a.solution,
    objectives: c42aObjectives,
  },
  {
    id: 'lesson-c4-3a',
    title: 'C4.3a — Enrutamiento OSPF entre tres sitios',
    subtitle: 'Habilita OSPF en SITIO-C para converger las rutas',
    difficulty: 'Intermedio',
    duration: '15 min',
    hints: ['En SITIO-C habilita OSPF área 0 con las redes 172.16.2.0/30 y 10.3.0.0/24.'],
    initialTopology: c43a.initial,
    solution: c43a.solution,
    objectives: c43aObjectives,
  },
  {
    id: 'lesson-c4-4',
    title: 'C4.4 — Red Dual-Stack IPv4 + IPv6',
    subtitle: 'Completa la pila IPv6 de PC-DS-2 y valida ambas conectividades',
    difficulty: 'Intermedio',
    duration: '15 min',
    hints: ['Configura IPv6 2001:db8:2::10 (/64) y gateway 2001:db8:2::1 en PC-DS-2.'],
    initialTopology: c44.initial,
    solution: c44.solution,
    objectives: c44Objectives,
  },
  {
    id: 'lesson-c4-5',
    title: 'C4.5 — QoS prioridad de voz',
    subtitle: 'Habilita QoS EF en el enlace WAN hacia la PBX',
    difficulty: 'Intermedio',
    duration: '10 min',
    hints: ['Selecciona el enlace R-QOS ↔ PBX-CENTRAL y activa QoS + Prioridad de voz.'],
    initialTopology: c45.initial,
    solution: c45.solution,
    objectives: c45Objectives,
  },
];
