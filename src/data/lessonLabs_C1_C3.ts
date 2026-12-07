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
  hasTrunkInterface,
  hasVlan,
  linkIsUp,
  pingWorks,
  pingWithLinksDown,
} from '../engine/labEngine';
import { resolveDns } from '../engine/servicesEngine';
import { prefixToMask } from '../engine/subnetting';

interface Spec {
  id: string;
  name: string;
  kind?: InterfaceKind;
  ip?: string;
  prefix?: number;
  gateway?: string;
  vlan?: number;
  mode?: 'access' | 'trunk' | 'routed';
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
      vlan: s.vlan,
      mode: s.mode,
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
  wireless = false,
): Link {
  return {
    id,
    source: source.id,
    sourceInterface,
    target: target.id,
    targetInterface,
    media,
    wireless,
    lengthM: 10,
    status: 'up',
    latencyMs: media === 'fiber' ? 2 : 1,
    packetLossPercent: 0,
    bandwidthMbps: wireless ? 300 : 1000,
  };
}

function cloneBundle(bundle: TemplateBundle): TemplateBundle {
  return JSON.parse(JSON.stringify(bundle)) as TemplateBundle;
}

// ==========================================================================
// C1.1 — Protocolos al abrir una página (DNS + TCP + HTTP)
// ==========================================================================
function buildC11(): { solution: TemplateBundle; initial: TemplateBundle } {
  const pc = dev('pc', 'c11-pc', 'PC-ALUMNO', 140, 240, [
    { id: 'c11-pc-eth0', name: 'eth0', ip: '192.168.10.10', prefix: 24, gateway: '192.168.10.1' },
  ]);
  pc.config.notes = 'dns=192.168.10.20';
  const sw = dev('switch-l2', 'c11-sw', 'SW-ACCESO', 460, 240, [
    { id: 'c11-sw-1', name: 'Fa0/1', mode: 'access', vlan: 1 },
    { id: 'c11-sw-2', name: 'Fa0/2', mode: 'access', vlan: 1 },
  ]);
  const srv = dev('web-server', 'c11-srv', 'SRV-WEB-DNS', 780, 240, [
    { id: 'c11-srv-eth0', name: 'eth0', ip: '192.168.10.20', prefix: 24, gateway: '192.168.10.1' },
  ]);
  const services = ensureDeviceServices(srv.config.services);
  services.dns = {
    enabled: true,
    records: [{ id: 'c11-dns-1', name: 'portal.edu.local', type: 'A', value: '192.168.10.20', ttl: 300 }],
  };
  services.http = {
    ...services.http!,
    enabled: true,
    httpsEnabled: false,
    title: 'Portal Educativo',
    html: '<h1>Portal de Redes</h1><p>DNS + TCP + HTTP activos.</p>',
  };
  srv.config.services = services;

  const links = [
    lnk('c11-l1', pc, 'c11-pc-eth0', sw, 'c11-sw-1'),
    lnk('c11-l2', sw, 'c11-sw-2', srv, 'c11-srv-eth0'),
  ];
  const solution: TemplateBundle = {
    id: 'lesson-c1-1',
    name: 'C1.1 — DNS, TCP y HTTP',
    description: 'Resuelve portal.edu.local por DNS y alcanza el servidor web.',
    devices: [pc, sw, srv],
    links,
    zones: [],
  };
  const initial = cloneBundle(solution);
  const initSrv = initial.devices.find((d) => d.id === 'c11-srv');
  if (initSrv?.config.services.dns) {
    initSrv.config.services.dns.records = [];
  }
  const initPc = initial.devices.find((d) => d.id === 'c11-pc');
  if (initPc) initPc.config.notes = '';
  return { solution, initial };
}

// ==========================================================================
// C1.3 — Topologías y resiliencia ante fallas
// ==========================================================================
function buildC13(): { solution: TemplateBundle; initial: TemplateBundle } {
  const sw1 = dev('switch-l2', 'c13-sw1', 'SW-1', 360, 120, [
    { id: 'c13-sw1-1', name: 'Gi0/1', mode: 'access', vlan: 1 },
    { id: 'c13-sw1-2', name: 'Gi0/2', mode: 'trunk' },
    { id: 'c13-sw1-3', name: 'Gi0/3', mode: 'trunk' },
  ]);
  const sw2 = dev('switch-l2', 'c13-sw2', 'SW-2', 640, 120, [
    { id: 'c13-sw2-1', name: 'Gi0/1', mode: 'trunk' },
    { id: 'c13-sw2-2', name: 'Gi0/2', mode: 'trunk' },
    { id: 'c13-sw2-3', name: 'Gi0/3', mode: 'access', vlan: 1 },
  ]);
  const sw3 = dev('switch-l2', 'c13-sw3', 'SW-3', 500, 320, [
    { id: 'c13-sw3-1', name: 'Gi0/1', mode: 'trunk' },
    { id: 'c13-sw3-2', name: 'Gi0/2', mode: 'trunk' },
  ]);
  for (const sw of [sw1, sw2, sw3]) {
    sw.config.stp = { enabled: true, priority: sw.id === 'c13-sw1' ? 4096 : 32768 };
  }
  const pc1 = dev('pc', 'c13-pc1', 'PC-A', 120, 120, [
    { id: 'c13-pc1-eth0', name: 'eth0', ip: '192.168.30.10', prefix: 24 },
  ]);
  const pc2 = dev('pc', 'c13-pc2', 'PC-B', 880, 120, [
    { id: 'c13-pc2-eth0', name: 'eth0', ip: '192.168.30.20', prefix: 24 },
  ]);
  const links = [
    lnk('c13-l-pc1', pc1, 'c13-pc1-eth0', sw1, 'c13-sw1-1'),
    lnk('c13-l-pc2', pc2, 'c13-pc2-eth0', sw2, 'c13-sw2-3'),
    lnk('c13-l-12', sw1, 'c13-sw1-2', sw2, 'c13-sw2-1'),
    lnk('c13-l-13', sw1, 'c13-sw1-3', sw3, 'c13-sw3-1'),
    lnk('c13-l-23', sw2, 'c13-sw2-2', sw3, 'c13-sw3-2'),
  ];
  const solution: TemplateBundle = {
    id: 'lesson-c1-3',
    name: 'C1.3 — Topología redundante en malla/anillo',
    description: 'Mantiene conectividad ante la caída de un enlace troncal.',
    devices: [sw1, sw2, sw3, pc1, pc2],
    links,
    zones: [],
  };
  const initial = cloneBundle(solution);
  const link13 = initial.links.find((l) => l.id === 'c13-l-13');
  if (link13) link13.status = 'down';
  const link23 = initial.links.find((l) => l.id === 'c13-l-23');
  if (link23) link23.status = 'down';
  return { solution, initial };
}

// ==========================================================================
// C2.1 — Ethernet y ARP
// ==========================================================================
function buildC21(): { solution: TemplateBundle; initial: TemplateBundle } {
  const pc1 = dev('pc', 'c21-pc1', 'HOST-1', 140, 220, [
    { id: 'c21-pc1-eth0', name: 'eth0', ip: '192.168.5.10', prefix: 24 },
  ]);
  const sw = dev('switch-l2', 'c21-sw', 'SW-LAN', 460, 220, [
    { id: 'c21-sw-1', name: 'Fa0/1', mode: 'access', vlan: 1 },
    { id: 'c21-sw-2', name: 'Fa0/2', mode: 'access', vlan: 1 },
  ]);
  const pc2 = dev('pc', 'c21-pc2', 'HOST-2', 780, 220, [
    { id: 'c21-pc2-eth0', name: 'eth0', ip: '192.168.5.20', prefix: 24 },
  ]);
  const links = [
    lnk('c21-l1', pc1, 'c21-pc1-eth0', sw, 'c21-sw-1'),
    lnk('c21-l2', sw, 'c21-sw-2', pc2, 'c21-pc2-eth0'),
  ];
  const solution: TemplateBundle = {
    id: 'lesson-c2-1',
    name: 'C2.1 — Ethernet y ARP',
    description: 'Resolución ARP y envío unidifusión en el mismo segmento Ethernet.',
    devices: [pc1, sw, pc2],
    links,
    zones: [],
  };
  const initial = cloneBundle(solution);
  const initPc2 = initial.devices.find((d) => d.id === 'c21-pc2');
  if (initPc2) initPc2.interfaces[0].mask = prefixToMask(26); // fuera de subred para probar error
  return { solution, initial };
}

// ==========================================================================
// C2.2 — Wi-Fi (SSID, clave y enlace inalámbrico)
// ==========================================================================
function buildC22(): { solution: TemplateBundle; initial: TemplateBundle } {
  const ap = dev('ap-wifi', 'c22-ap', 'AP-AULA', 460, 220, [
    { id: 'c22-ap-eth0', name: 'LAN', ip: '192.168.40.1', prefix: 24 },
    { id: 'c22-ap-wifi', name: 'WLAN 2.4GHz', kind: 'wifi', ip: '192.168.40.2', prefix: 24 },
  ]);
  ap.config.notes = 'ssid=RED-CAMPUS;security=WPA2';
  const laptop = dev('laptop', 'c22-laptop', 'LAPTOP-EST', 780, 220, [
    { id: 'c22-lap-wifi', name: 'Wi-Fi', kind: 'wifi', ip: '192.168.40.25', prefix: 24, gateway: '192.168.40.1' },
  ]);
  laptop.config.notes = 'ssid=RED-CAMPUS';
  const srv = dev('server', 'c22-srv', 'SRV-AULA', 140, 220, [
    { id: 'c22-srv-eth0', name: 'eth0', ip: '192.168.40.10', prefix: 24, gateway: '192.168.40.1' },
  ]);
  const links = [
    lnk('c22-l1', srv, 'c22-srv-eth0', ap, 'c22-ap-eth0'),
    lnk('c22-l2', ap, 'c22-ap-wifi', laptop, 'c22-lap-wifi', 'auto', true),
  ];
  const solution: TemplateBundle = {
    id: 'lesson-c2-2',
    name: 'C2.2 — Asociación Wi-Fi',
    description: 'Conecta la laptop al AP inalámbrico y alcanza el servidor local.',
    devices: [ap, laptop, srv],
    links,
    zones: [],
  };
  const initial = cloneBundle(solution);
  const initLap = initial.devices.find((d) => d.id === 'c22-laptop');
  if (initLap) {
    initLap.interfaces[0].ip = undefined;
    initLap.interfaces[0].mask = undefined;
    initLap.config.notes = 'ssid=OTRA-RED';
  }
  return { solution, initial };
}

// ==========================================================================
// C2.4b — HDLC y PPP con CHAP
// ==========================================================================
function buildC24b(): { solution: TemplateBundle; initial: TemplateBundle } {
  const r1 = dev('router', 'c24b-r1', 'R1-SERIAL', 240, 220, [
    { id: 'c24b-r1-s0', name: 'Serial0/0/0', kind: 'serial', ip: '10.10.10.1', prefix: 30 },
  ]);
  r1.config.notes = 'encapsulation=ppp;auth=chap';
  const r2 = dev('router', 'c24b-r2', 'R2-SERIAL', 680, 220, [
    { id: 'c24b-r2-s0', name: 'Serial0/0/0', kind: 'serial', ip: '10.10.10.2', prefix: 30 },
  ]);
  r2.config.notes = 'encapsulation=ppp;auth=chap';
  const links = [lnk('c24b-l1', r1, 'c24b-r1-s0', r2, 'c24b-r2-s0', 'serial')];
  const solution: TemplateBundle = {
    id: 'lesson-c2-4b',
    name: 'C2.4b — Enlace serial PPP/CHAP',
    description: 'Configura un enlace serial /30 punto a punto entre dos routers.',
    devices: [r1, r2],
    links,
    zones: [],
  };
  const initial = cloneBundle(solution);
  const initR2 = initial.devices.find((d) => d.id === 'c24b-r2');
  if (initR2) {
    initR2.interfaces[0].ip = undefined;
    initR2.interfaces[0].mask = undefined;
  }
  return { solution, initial };
}

// ==========================================================================
// C2.4c — Dos VLAN sobre una troncal
// ==========================================================================
function buildC24c(): { solution: TemplateBundle; initial: TemplateBundle } {
  const sw1 = dev('switch-l2', 'c24c-sw1', 'SW-PISO1', 360, 240, [
    { id: 'c24c-sw1-1', name: 'Fa0/1', mode: 'access', vlan: 10 },
    { id: 'c24c-sw1-2', name: 'Fa0/2', mode: 'access', vlan: 20 },
    { id: 'c24c-sw1-t', name: 'Gi0/1', mode: 'trunk' },
  ]);
  const sw2 = dev('switch-l2', 'c24c-sw2', 'SW-PISO2', 640, 240, [
    { id: 'c24c-sw2-1', name: 'Fa0/1', mode: 'access', vlan: 10 },
    { id: 'c24c-sw2-t', name: 'Gi0/1', mode: 'trunk' },
  ]);
  for (const sw of [sw1, sw2]) {
    sw.config.vlans = [
      { id: 10, name: 'DOCENTES' },
      { id: 20, name: 'INVITADOS' },
    ];
  }
  const pc10a = dev('pc', 'c24c-pc10a', 'PC-DOC1', 120, 140, [
    { id: 'c24c-pc10a-eth0', name: 'eth0', ip: '192.168.10.10', prefix: 24 },
  ]);
  const pc20 = dev('pc', 'c24c-pc20', 'PC-INV', 120, 340, [
    { id: 'c24c-pc20-eth0', name: 'eth0', ip: '192.168.10.20', prefix: 24 },
  ]);
  const pc10b = dev('pc', 'c24c-pc10b', 'PC-DOC2', 880, 140, [
    { id: 'c24c-pc10b-eth0', name: 'eth0', ip: '192.168.10.30', prefix: 24 },
  ]);
  const links = [
    lnk('c24c-l1', pc10a, 'c24c-pc10a-eth0', sw1, 'c24c-sw1-1'),
    lnk('c24c-l2', pc20, 'c24c-pc20-eth0', sw1, 'c24c-sw1-2'),
    lnk('c24c-lt', sw1, 'c24c-sw1-t', sw2, 'c24c-sw2-t'),
    lnk('c24c-l3', pc10b, 'c24c-pc10b-eth0', sw2, 'c24c-sw2-1'),
  ];
  const solution: TemplateBundle = {
    id: 'lesson-c2-4c',
    name: 'C2.4c — VLAN 10 y 20 sobre troncal',
    description: 'Misma VLAN comunica a través del trunk; distinta VLAN queda aislada.',
    devices: [sw1, sw2, pc10a, pc20, pc10b],
    links,
    zones: [],
  };
  const initial = cloneBundle(solution);
  const initSw1 = initial.devices.find((d) => d.id === 'c24c-sw1');
  if (initSw1) {
    initSw1.interfaces[2].mode = 'access';
    initSw1.interfaces[2].vlan = 1;
  }
  return { solution, initial };
}

// ==========================================================================
// C3.3 — Conectar dos subredes con un router
// ==========================================================================
function buildC33(): { solution: TemplateBundle; initial: TemplateBundle } {
  const r1 = dev('router', 'c33-r1', 'R-BORDE', 480, 220, [
    { id: 'c33-r1-g0', name: 'Gi0/0', ip: '192.168.1.1', prefix: 24 },
    { id: 'c33-r1-g1', name: 'Gi0/1', ip: '192.168.2.1', prefix: 24 },
  ]);
  const pc1 = dev('pc', 'c33-pc1', 'PC-RED1', 160, 220, [
    { id: 'c33-pc1-eth0', name: 'eth0', ip: '192.168.1.10', prefix: 24, gateway: '192.168.1.1' },
  ]);
  const pc2 = dev('pc', 'c33-pc2', 'PC-RED2', 800, 220, [
    { id: 'c33-pc2-eth0', name: 'eth0', ip: '192.168.2.10', prefix: 24, gateway: '192.168.2.1' },
  ]);
  const links = [
    lnk('c33-l1', pc1, 'c33-pc1-eth0', r1, 'c33-r1-g0'),
    lnk('c33-l2', r1, 'c33-r1-g1', pc2, 'c33-pc2-eth0'),
  ];
  const solution: TemplateBundle = {
    id: 'lesson-c3-3',
    name: 'C3.3 — Enrutamiento entre dos subredes',
    description: 'Configura ambas interfaces del router y el gateway de los hosts.',
    devices: [r1, pc1, pc2],
    links,
    zones: [],
  };
  const initial = cloneBundle(solution);
  const initPc2 = initial.devices.find((d) => d.id === 'c33-pc2');
  if (initPc2) initPc2.interfaces[0].gateway = undefined;
  return { solution, initial };
}

// ==========================================================================
// C3.4 — Filtrar con firewall en capas superiores
// ==========================================================================
function buildC34(): { solution: TemplateBundle; initial: TemplateBundle } {
  const pc = dev('pc', 'c34-pc', 'PC-LAN', 140, 220, [
    { id: 'c34-pc-eth0', name: 'eth0', ip: '192.168.10.10', prefix: 24, gateway: '192.168.10.1' },
  ]);
  const fw = dev('firewall', 'c34-fw', 'FW-PERIM', 460, 220, [
    { id: 'c34-fw-in', name: 'inside', ip: '192.168.10.1', prefix: 24 },
    { id: 'c34-fw-out', name: 'outside', ip: '172.16.20.1', prefix: 24 },
  ]);
  fw.config.firewallRules = [
    {
      id: 'c34-deny-srv',
      enabled: true,
      action: 'deny',
      protocol: 'icmp',
      source: '192.168.10.0/24',
      destination: '172.16.20.10',
    },
  ];
  const srv = dev('server', 'c34-srv', 'SRV-RESTRINGIDO', 780, 220, [
    { id: 'c34-srv-eth0', name: 'eth0', ip: '172.16.20.10', prefix: 24, gateway: '172.16.20.1' },
  ]);
  const links = [
    lnk('c34-l1', pc, 'c34-pc-eth0', fw, 'c34-fw-in'),
    lnk('c34-l2', fw, 'c34-fw-out', srv, 'c34-srv-eth0'),
  ];
  const solution: TemplateBundle = {
    id: 'lesson-c3-4',
    name: 'C3.4 — Filtrado de capas superiores',
    description: 'Aplica una regla de bloqueo en el firewall hacia el servidor restringido.',
    devices: [pc, fw, srv],
    links,
    zones: [],
  };
  const initial = cloneBundle(solution);
  const initFw = initial.devices.find((d) => d.id === 'c34-fw');
  if (initFw) initFw.config.firewallRules = [];
  return { solution, initial };
}

const c11 = buildC11();
const c13 = buildC13();
const c21 = buildC21();
const c22 = buildC22();
const c24b = buildC24b();
const c24c = buildC24c();
const c33 = buildC33();
const c34 = buildC34();

const c11Objectives: LabObjective[] = [
  {
    id: 'c11-dns-record',
    title: 'Registro DNS A para portal.edu.local',
    description: 'El servidor DNS debe resolver portal.edu.local a 192.168.10.20.',
    validate: (ctx) => {
      const srv = findDevice(ctx, 'c11-srv');
      return resolveDns('portal.edu.local', [srv!].filter(Boolean))?.ip === '192.168.10.20';
    },
    diagnose: () =>
      'Falta el registro DNS tipo A "portal.edu.local -> 192.168.10.20" en SRV-WEB-DNS.',
  },
  {
    id: 'c11-pc-dns',
    title: 'Servidor DNS configurado en PC-ALUMNO',
    description: 'Configura 192.168.10.20 como DNS en notas de PC-ALUMNO (dns=192.168.10.20).',
    validate: (ctx) => (findDevice(ctx, 'c11-pc')?.config.notes ?? '').includes('dns=192.168.10.20'),
    diagnose: () => 'PC-ALUMNO no tiene configurado dns=192.168.10.20 en sus notas.',
  },
  {
    id: 'c11-reach',
    title: 'Conectividad hacia el servidor web',
    description: 'PC-ALUMNO debe alcanzar por ping a SRV-WEB-DNS.',
    validate: (ctx) => pingWorks(ctx, 'c11-pc', 'c11-srv'),
  },
];

const c13Objectives: LabObjective[] = [
  {
    id: 'c13-redundant-links',
    title: 'Enlaces redundantes activos',
    description: 'Los tres enlaces entre switches (anillo/malla) deben estar activos.',
    validate: (ctx) =>
      linkIsUp(ctx, 'c13-l-12') && linkIsUp(ctx, 'c13-l-13') && linkIsUp(ctx, 'c13-l-23'),
    diagnose: () => 'Enciende los enlaces troncales hacia SW-3 para formar el respaldo redundante.',
  },
  {
    id: 'c13-failover-ping',
    title: 'Conectividad ante caída del enlace principal',
    description: 'PC-A debe alcanzar a PC-B incluso si cae el enlace directo SW-1 ↔ SW-2.',
    validate: (ctx) =>
      pingWithLinksDown(ctx, 'c13-pc1', 'c13-pc2', ['c13-l-12'])?.success === true,
    diagnose: () =>
      'Al caer el enlace directo SW-1 ↔ SW-2 se pierde la conectividad porque no hay camino alterno activo por SW-3.',
  },
];

const c21Objectives: LabObjective[] = [
  {
    id: 'c21-same-subnet',
    title: 'Mismo segmento Ethernet /24',
    description: 'HOST-1 y HOST-2 deben compartir la red 192.168.5.0/24.',
    validate: (ctx) =>
      hasInterfaceConfig(findDevice(ctx, 'c21-pc1'), '192.168.5.10', { prefix: 24 }) &&
      hasInterfaceConfig(findDevice(ctx, 'c21-pc2'), '192.168.5.20', { prefix: 24 }),
    diagnose: () => 'HOST-2 tiene una máscara distinta a /24 (255.255.255.0) y queda en otro segmento.',
  },
  {
    id: 'c21-ping',
    title: 'Tráfico unidifusión L2 exitoso',
    description: 'HOST-1 debe hacer ping a HOST-2 tras resolver ARP.',
    validate: (ctx) => pingWorks(ctx, 'c21-pc1', 'c21-pc2'),
  },
];

const c22Objectives: LabObjective[] = [
  {
    id: 'c22-ssid',
    title: 'SSID coincidente en LAPTOP-EST',
    description: 'Asocia la laptop al SSID RED-CAMPUS del AP.',
    validate: (ctx) => (findDevice(ctx, 'c22-laptop')?.config.notes ?? '').includes('ssid=RED-CAMPUS'),
    diagnose: () => 'La laptop está intentando asociarse a otro SSID; cámbialo a ssid=RED-CAMPUS.',
  },
  {
    id: 'c22-ip-ping',
    title: 'IP inalámbrica y conectividad al servidor',
    description: 'Asigna 192.168.40.25/24 en la interfaz Wi-Fi y haz ping a SRV-AULA.',
    validate: (ctx) =>
      hasInterfaceConfig(findDevice(ctx, 'c22-laptop'), '192.168.40.25', { prefix: 24 }) &&
      pingWorks(ctx, 'c22-laptop', 'c22-srv'),
    diagnose: () => 'Configura 192.168.40.25/24 (gw 192.168.40.1) en la interfaz Wi-Fi de LAPTOP-EST.',
  },
];

const c24bObjectives: LabObjective[] = [
  {
    id: 'c24b-serial-ips',
    title: 'Direccionamiento serial /30',
    description: 'Configura 10.10.10.1/30 en R1-SERIAL y 10.10.10.2/30 en R2-SERIAL.',
    validate: (ctx) =>
      hasInterfaceConfig(findDevice(ctx, 'c24b-r1'), '10.10.10.1', { prefix: 30 }) &&
      hasInterfaceConfig(findDevice(ctx, 'c24b-r2'), '10.10.10.2', { prefix: 30 }),
    diagnose: () => 'Falta configurar 10.10.10.2/30 en la interfaz Serial0/0/0 de R2-SERIAL.',
  },
  {
    id: 'c24b-ping',
    title: 'Enlace PPP operativo',
    description: 'El ping punto a punto entre R1-SERIAL y R2-SERIAL debe responder.',
    validate: (ctx) => pingWorks(ctx, 'c24b-r1', 'c24b-r2'),
  },
];

const c24cObjectives: LabObjective[] = [
  {
    id: 'c24c-vlans',
    title: 'VLAN 10 y 20 registradas en switches',
    description: 'Ambos switches deben tener creadas las VLAN 10 y 20.',
    validate: (ctx) =>
      hasVlan(findDevice(ctx, 'c24c-sw1'), 10) &&
      hasVlan(findDevice(ctx, 'c24c-sw2'), 10),
  },
  {
    id: 'c24c-trunk',
    title: 'Troncal 802.1Q entre SW-PISO1 y SW-PISO2',
    description: 'Configura Gi0/1 en modo trunk en ambos switches.',
    validate: (ctx) =>
      hasTrunkInterface(findDevice(ctx, 'c24c-sw1'), 'c24c-sw1-t') &&
      hasTrunkInterface(findDevice(ctx, 'c24c-sw2'), 'c24c-sw2-t'),
    diagnose: () => 'El puerto Gi0/1 de SW-PISO1 está en modo access; cámbialo a trunk para transportar VLAN 10 y 20.',
  },
  {
    id: 'c24c-isolation',
    title: 'Misma VLAN comunica; distinta no sin router',
    description: 'PC-DOC1 alcanza a PC-DOC2 (VLAN 10), pero NO a PC-INV (VLAN 20).',
    validate: (ctx) =>
      pingWorks(ctx, 'c24c-pc10a', 'c24c-pc10b') &&
      !pingWorks(ctx, 'c24c-pc10a', 'c24c-pc20'),
    diagnose: () => 'PC-DOC1 no logra alcanzar a PC-DOC2 a través de los switches; revisa el modo trunk.',
  },
];

const c33Objectives: LabObjective[] = [
  {
    id: 'c33-gw',
    title: 'Gateways configurados en ambas subredes',
    description: 'PC-RED1 usa 192.168.1.1 y PC-RED2 usa 192.168.2.1 como gateway.',
    validate: (ctx) =>
      hasInterfaceConfig(findDevice(ctx, 'c33-pc1'), '192.168.1.10', {
        prefix: 24,
        gateway: '192.168.1.1',
      }) &&
      hasInterfaceConfig(findDevice(ctx, 'c33-pc2'), '192.168.2.10', {
        prefix: 24,
        gateway: '192.168.2.1',
      }),
    diagnose: () => 'PC-RED2 no tiene configurado su gateway por defecto (192.168.2.1).',
  },
  {
    id: 'c33-ping',
    title: 'Conectividad entre subredes',
    description: 'PC-RED1 debe hacer ping exitoso a PC-RED2 a través de R-BORDE.',
    validate: (ctx) => pingWorks(ctx, 'c33-pc1', 'c33-pc2'),
  },
];

const c34Objectives: LabObjective[] = [
  {
    id: 'c34-rule',
    title: 'Regla de bloqueo en FW-PERIM',
    description: 'Configura una regla deny desde 192.168.10.0/24 hacia 172.16.20.10.',
    validate: (ctx) => {
      const fw = findDevice(ctx, 'c34-fw');
      return Boolean(
        fw?.config.firewallRules.some(
          (r) =>
            r.action === 'deny' &&
            r.source === '192.168.10.0/24' &&
            r.destination === '172.16.20.10',
        ),
      );
    },
    diagnose: () => 'FW-PERIM no tiene ninguna regla deny para bloquear el tráfico de 192.168.10.0/24 hacia 172.16.20.10.',
  },
  {
    id: 'c34-blocked',
    title: 'Tráfico bloqueado por el firewall',
    description: 'El ping de PC-LAN a SRV-RESTRINGIDO debe ser descartado.',
    validate: (ctx) => !pingWorks(ctx, 'c34-pc', 'c34-srv'),
  },
];

export const LESSON_LABS_C1_C3: LabScenario[] = [
  {
    id: 'lesson-c1-1',
    title: 'C1.1 — Protocolos DNS, TCP y HTTP',
    subtitle: 'Configura DNS y verifica la resolución y conectividad web',
    difficulty: 'Básico',
    duration: '10 min',
    hints: [
      'En SRV-WEB-DNS agrega un registro A: portal.edu.local → 192.168.10.20.',
      'En PC-ALUMNO establece 192.168.10.20 como servidor DNS.',
    ],
    initialTopology: c11.initial,
    solution: c11.solution,
    objectives: c11Objectives,
  },
  {
    id: 'lesson-c1-3',
    title: 'C1.3 — Topologías y tolerancia a fallos',
    subtitle: 'Compara resiliencia activando enlaces redundantes con STP',
    difficulty: 'Básico',
    duration: '15 min',
    hints: [
      'Enciende los enlaces hacia SW-3 para cerrar el triángulo redundante.',
      'STP evitará bucles y mantendrá ruta alterna si cae el enlace directo.',
    ],
    initialTopology: c13.initial,
    solution: c13.solution,
    objectives: c13Objectives,
  },
  {
    id: 'lesson-c2-1',
    title: 'C2.1 — Ethernet y ARP',
    subtitle: 'Corrige la máscara de segmento para habilitar ARP y unidifusión',
    difficulty: 'Básico',
    duration: '10 min',
    hints: [
      'HOST-1 tiene /24 y HOST-2 tiene /26 por error.',
      'Cambia la máscara de HOST-2 a /24 (255.255.255.0).',
    ],
    initialTopology: c21.initial,
    solution: c21.solution,
    objectives: c21Objectives,
  },
  {
    id: 'lesson-c2-2',
    title: 'C2.2 — Red inalámbrica Wi-Fi',
    subtitle: 'Asocia la laptop al SSID RED-CAMPUS y configura su IP',
    difficulty: 'Básico',
    duration: '15 min',
    hints: [
      'Cambia las notas de LAPTOP-EST a ssid=RED-CAMPUS.',
      'Asigna 192.168.40.25/24 con gateway 192.168.40.1 en su interfaz Wi-Fi.',
    ],
    initialTopology: c22.initial,
    solution: c22.solution,
    objectives: c22Objectives,
  },
  {
    id: 'lesson-c2-4b',
    title: 'C2.4b — Enlace serial PPP/CHAP',
    subtitle: 'Levanta un enlace serial /30 punto a punto',
    difficulty: 'Intermedio',
    duration: '15 min',
    hints: [
      'R1-SERIAL ya tiene 10.10.10.1/30 en Serial0/0/0.',
      'Configura 10.10.10.2/30 en Serial0/0/0 de R2-SERIAL.',
    ],
    initialTopology: c24b.initial,
    solution: c24b.solution,
    objectives: c24bObjectives,
  },
  {
    id: 'lesson-c2-4c',
    title: 'C2.4c — Segmentación VLAN sobre troncal',
    subtitle: 'Misma VLAN comunica; distinta queda aislada',
    difficulty: 'Intermedio',
    duration: '15 min',
    hints: [
      'El puerto Gi0/1 de SW-PISO1 debe estar en modo trunk.',
      'PC-DOC1 y PC-DOC2 están en VLAN 10; PC-INV en VLAN 20.',
    ],
    initialTopology: c24c.initial,
    solution: c24c.solution,
    objectives: c24cObjectives,
  },
  {
    id: 'lesson-c3-3',
    title: 'C3.3 — Capa de red y gateway',
    subtitle: 'Conecta 192.168.1.0/24 y 192.168.2.0/24 con un router',
    difficulty: 'Básico',
    duration: '10 min',
    hints: [
      'PC-RED2 necesita 192.168.2.1 como gateway por defecto.',
    ],
    initialTopology: c33.initial,
    solution: c33.solution,
    objectives: c33Objectives,
  },
  {
    id: 'lesson-c3-4',
    title: 'C3.4 — Filtrado en firewall',
    subtitle: 'Bloquea tráfico hacia el servidor restringido',
    difficulty: 'Intermedio',
    duration: '15 min',
    hints: [
      'Agrega una regla deny (icmp) en FW-PERIM de 192.168.10.0/24 a 172.16.20.10.',
    ],
    initialTopology: c34.initial,
    solution: c34.solution,
    objectives: c34Objectives,
  },
];
