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
import { createDevice, createInterface } from '../engine/deviceFactory';
import { findDevice, pingWorks } from '../engine/labEngine';
import { prefixToMask, subnetsOverlap } from '../engine/subnetting';
import { computeSpanningTree } from '../engine/topologyEngine';

interface Spec {
  id: string;
  name: string;
  kind?: InterfaceKind;
  ip?: string;
  prefix?: number;
  gateway?: string;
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
  media: MediaType = 'fiber',
  lengthM = 120,
): Link {
  return {
    id,
    source: source.id,
    sourceInterface,
    target: target.id,
    targetInterface,
    media,
    lengthM,
    status: 'up',
    latencyMs: media === 'fiber' ? 3 : 1,
    packetLossPercent: 0,
    bandwidthMbps: 1000,
  };
}

function cloneBundle(bundle: TemplateBundle): TemplateBundle {
  return JSON.parse(JSON.stringify(bundle)) as TemplateBundle;
}

// ==========================================================================
// E1.1 — Modelos y topologías WAN: Hub-and-Spoke vs Malla completa
// ==========================================================================
function buildE11(): { solution: TemplateBundle; initial: TemplateBundle } {
  const hq = dev('router', 'e11-hq', 'R-HQ', 420, 120, [
    { id: 'e11-hq-1', name: 'Gi0/0', ip: '10.1.12.1', prefix: 30 },
    { id: 'e11-hq-2', name: 'Gi0/1', ip: '10.1.13.1', prefix: 30 },
    { id: 'e11-hq-3', name: 'Gi0/2', ip: '10.1.14.1', prefix: 30 },
  ]);
  const s1 = dev('router', 'e11-s1', 'R-SUC1', 160, 320, [
    { id: 'e11-s1-0', name: 'Gi0/0', ip: '10.1.12.2', prefix: 30 },
    { id: 'e11-s1-1', name: 'Gi0/1', ip: '10.1.23.1', prefix: 30 },
    { id: 'e11-s1-2', name: 'Gi0/2', ip: '10.1.24.1', prefix: 30 },
  ]);
  const s2 = dev('router', 'e11-s2', 'R-SUC2', 420, 360, [
    { id: 'e11-s2-0', name: 'Gi0/0', ip: '10.1.13.2', prefix: 30 },
    { id: 'e11-s2-1', name: 'Gi0/1', ip: '10.1.23.2', prefix: 30 },
    { id: 'e11-s2-2', name: 'Gi0/2', ip: '10.1.34.1', prefix: 30 },
  ]);
  const s3 = dev('router', 'e11-s3', 'R-SUC3', 680, 320, [
    { id: 'e11-s3-0', name: 'Gi0/0', ip: '10.1.14.2', prefix: 30 },
    { id: 'e11-s3-1', name: 'Gi0/1', ip: '10.1.24.2', prefix: 30 },
    { id: 'e11-s3-2', name: 'Gi0/2', ip: '10.1.34.2', prefix: 30 },
  ]);

  const links = [
    lnk('e11-l1', hq, 'e11-hq-1', s1, 'e11-s1-0'),
    lnk('e11-l2', hq, 'e11-hq-2', s2, 'e11-s2-0'),
    lnk('e11-l3', hq, 'e11-hq-3', s3, 'e11-s3-0'),
    lnk('e11-l4', s1, 'e11-s1-1', s2, 'e11-s2-1'),
    lnk('e11-l5', s1, 'e11-s1-2', s3, 'e11-s3-1'),
    lnk('e11-l6', s2, 'e11-s2-2', s3, 'e11-s3-2'),
  ];

  const solution: TemplateBundle = {
    id: 'lesson-e1-1',
    name: 'E1.1 — Malla completa WAN (4 nodos, 6 enlaces)',
    description: 'Interconecta 4 sedes en malla completa N*(N-1)/2 = 6 enlaces.',
    devices: [hq, s1, s2, s3],
    links,
    zones: [],
  };

  const initial = cloneBundle(solution);
  initial.links = initial.links.slice(0, 3);
  return { solution, initial };
}

// ==========================================================================
// E1.2 — Segmentación WAN sin traslapes para 3 sucursales
// ==========================================================================
function buildE12(): { solution: TemplateBundle; initial: TemplateBundle } {
  const wan = dev('router', 'e12-wan', 'R-WAN', 440, 220, [
    { id: 'e12-w-1', name: 'Gi0/0', ip: '10.12.1.1', prefix: 24 },
    { id: 'e12-w-2', name: 'Gi0/1', ip: '10.12.2.1', prefix: 24 },
    { id: 'e12-w-3', name: 'Gi0/2', ip: '10.12.3.1', prefix: 24 },
  ]);
  const pc1 = dev('pc', 'e12-pc1', 'PC-SUC1', 160, 100, [
    { id: 'e12-p1-0', name: 'eth0', ip: '10.12.1.10', prefix: 24, gateway: '10.12.1.1' },
  ]);
  const pc2 = dev('pc', 'e12-pc2', 'PC-SUC2', 160, 220, [
    { id: 'e12-p2-0', name: 'eth0', ip: '10.12.2.10', prefix: 24, gateway: '10.12.2.1' },
  ]);
  const pc3 = dev('pc', 'e12-pc3', 'PC-SUC3', 160, 340, [
    { id: 'e12-p3-0', name: 'eth0', ip: '10.12.3.10', prefix: 24, gateway: '10.12.3.1' },
  ]);

  const links = [
    lnk('e12-l1', pc1, 'e12-p1-0', wan, 'e12-w-1', 'cat6', 30),
    lnk('e12-l2', pc2, 'e12-p2-0', wan, 'e12-w-2', 'cat6', 30),
    lnk('e12-l3', pc3, 'e12-p3-0', wan, 'e12-w-3', 'cat6', 30),
  ];

  const solution: TemplateBundle = {
    id: 'lesson-e1-2',
    name: 'E1.2 — Segmentación de 3 sucursales sin traslapes',
    description: 'Cada sucursal opera en una subred /24 disjunta con conectividad extremo a extremo.',
    devices: [wan, pc1, pc2, pc3],
    links,
    zones: [],
  };

  const initial = cloneBundle(solution);
  const initPc2 = initial.devices.find((d) => d.id === 'e12-pc2');
  if (initPc2) {
    initPc2.interfaces[0].ip = '10.12.1.20';
    initPc2.interfaces[0].gateway = '10.12.1.1';
  }
  return { solution, initial };
}

// ==========================================================================
// E1.3 — Conmutación L2: Resolución de bucle con STP
// ==========================================================================
function buildE13(): { solution: TemplateBundle; initial: TemplateBundle } {
  const sw1 = dev('switch-l2', 'e13-sw1', 'SW-1', 260, 140, [
    { id: 'e13-sw1-0', name: 'Gi0/1' },
    { id: 'e13-sw1-1', name: 'Gi0/2' },
    { id: 'e13-sw1-2', name: 'Fa0/1' },
  ]);
  sw1.config.stp = { enabled: true, priority: 4096 };

  const sw2 = dev('switch-l2', 'e13-sw2', 'SW-2', 560, 140, [
    { id: 'e13-sw2-0', name: 'Gi0/1' },
    { id: 'e13-sw2-1', name: 'Gi0/2' },
    { id: 'e13-sw2-2', name: 'Fa0/1' },
  ]);
  sw2.config.stp = { enabled: true, priority: 32768 };

  const sw3 = dev('switch-l2', 'e13-sw3', 'SW-3', 410, 320, [
    { id: 'e13-sw3-0', name: 'Gi0/1' },
    { id: 'e13-sw3-1', name: 'Gi0/2' },
  ]);
  sw3.config.stp = { enabled: true, priority: 32768 };

  const pc1 = dev('pc', 'e13-pc1', 'PC-1', 100, 140, [
    { id: 'e13-p1-0', name: 'eth0', ip: '10.13.0.10', prefix: 24 },
  ]);
  const pc2 = dev('pc', 'e13-pc2', 'PC-2', 720, 140, [
    { id: 'e13-p2-0', name: 'eth0', ip: '10.13.0.20', prefix: 24 },
  ]);

  const links = [
    lnk('e13-l1', sw1, 'e13-sw1-0', sw2, 'e13-sw2-0', 'cat6', 20),
    lnk('e13-l2', sw1, 'e13-sw1-1', sw3, 'e13-sw3-0', 'cat6', 20),
    lnk('e13-l3', sw2, 'e13-sw2-1', sw3, 'e13-sw3-1', 'cat6', 20),
    lnk('e13-l4', pc1, 'e13-p1-0', sw1, 'e13-sw1-2', 'cat6', 10),
    lnk('e13-l5', pc2, 'e13-p2-0', sw2, 'e13-sw2-2', 'cat6', 10),
  ];

  const solution: TemplateBundle = {
    id: 'lesson-e1-3',
    name: 'E1.3 — Bucle L2 resuelto mediante STP',
    description: 'Habilita Spanning Tree (STP) en los tres switches para evitar tormentas de broadcast.',
    devices: [sw1, sw2, sw3, pc1, pc2],
    links,
    zones: [],
  };

  const initial = cloneBundle(solution);
  for (const d of initial.devices) {
    if (d.type === 'switch-l2') d.config.stp = { enabled: false, priority: 32768 };
  }
  return { solution, initial };
}

// ==========================================================================
// E1.4 — Enrutamiento WAN con OSPF entre tres sedes
// ==========================================================================
function buildE14(): { solution: TemplateBundle; initial: TemplateBundle } {
  const r1 = dev('router', 'e14-r1', 'R-SEDE1', 200, 220, [
    { id: 'e14-r1-0', name: 'Gi0/0', ip: '10.14.1.1', prefix: 24 },
    { id: 'e14-r1-1', name: 'Gi0/1', ip: '10.14.12.1', prefix: 30 },
  ]);
  r1.config.ospf = { enabled: true, area: 0, networks: ['10.14.1.0/24', '10.14.12.0/30'] };

  const r2 = dev('router', 'e14-r2', 'R-SEDE2', 460, 220, [
    { id: 'e14-r2-0', name: 'Gi0/0', ip: '10.14.12.2', prefix: 30 },
    { id: 'e14-r2-1', name: 'Gi0/1', ip: '10.14.23.1', prefix: 30 },
    { id: 'e14-r2-2', name: 'Gi0/2', ip: '10.14.2.1', prefix: 24 },
  ]);
  r2.config.ospf = { enabled: true, area: 0, networks: ['10.14.12.0/30', '10.14.23.0/30', '10.14.2.0/24'] };

  const r3 = dev('router', 'e14-r3', 'R-SEDE3', 720, 220, [
    { id: 'e14-r3-0', name: 'Gi0/0', ip: '10.14.23.2', prefix: 30 },
    { id: 'e14-r3-1', name: 'Gi0/1', ip: '10.14.3.1', prefix: 24 },
  ]);
  r3.config.ospf = { enabled: true, area: 0, networks: ['10.14.23.0/30', '10.14.3.0/24'] };

  const pc1 = dev('pc', 'e14-pc1', 'PC-SEDE1', 200, 380, [
    { id: 'e14-p1-0', name: 'eth0', ip: '10.14.1.10', prefix: 24, gateway: '10.14.1.1' },
  ]);
  const pc3 = dev('pc', 'e14-pc3', 'PC-SEDE3', 720, 380, [
    { id: 'e14-p3-0', name: 'eth0', ip: '10.14.3.10', prefix: 24, gateway: '10.14.3.1' },
  ]);

  const links = [
    lnk('e14-l1', r1, 'e14-r1-1', r2, 'e14-r2-0'),
    lnk('e14-l2', r2, 'e14-r2-1', r3, 'e14-r3-0'),
    lnk('e14-l3', pc1, 'e14-p1-0', r1, 'e14-r1-0', 'cat6', 20),
    lnk('e14-l4', pc3, 'e14-p3-0', r3, 'e14-r3-1', 'cat6', 20),
  ];

  const solution: TemplateBundle = {
    id: 'lesson-e1-4',
    name: 'E1.4 — Enrutamiento OSPF entre tres sucursales',
    description: 'Configura OSPF en área 0 para anunciar las subredes de cada sede y lograr conectividad total.',
    devices: [r1, r2, r3, pc1, pc3],
    links,
    zones: [],
  };

  const initial = cloneBundle(solution);
  const initR3 = initial.devices.find((d) => d.id === 'e14-r3');
  if (initR3) initR3.config.ospf = { enabled: false, area: 0, networks: [] };
  return { solution, initial };
}

const e11 = buildE11();
const e12 = buildE12();
const e13 = buildE13();
const e14 = buildE14();

const e11Objectives: LabObjective[] = [
  {
    id: 'e11-mesh',
    title: 'Malla completa de 6 enlaces',
    description: 'Topología en malla completa con 6 enlaces activos entre los 4 routers',
    validate: (ctx) => ctx.links.filter((l) => l.status === 'up').length >= 6,
    diagnose: (ctx) =>
      `Actualmente hay ${ctx.links.filter((l) => l.status === 'up').length} enlaces activos; una malla completa de 4 nodos requiere N*(N-1)/2 = 6 enlaces.`,
  },
  {
    id: 'e11-ping',
    title: 'Conectividad directa R-SUC1 ↔ R-SUC3',
    description: 'Conectividad directa verificada entre R-SUC1 y R-SUC3',
    validate: (ctx) => pingWorks(ctx, 'e11-s1', 'e11-s3'),
    diagnose: () => 'R-SUC1 no alcanza directamente a R-SUC3.',
  },
];

const e12Objectives: LabObjective[] = [
  {
    id: 'e12-disjoint',
    title: 'Subredes disjuntas',
    description: 'Las tres subredes de sucursal no se traslapan',
    validate: (ctx) => {
      const p1 = findDevice(ctx, 'e12-pc1')?.interfaces[0]?.ip;
      const p2 = findDevice(ctx, 'e12-pc2')?.interfaces[0]?.ip;
      const p3 = findDevice(ctx, 'e12-pc3')?.interfaces[0]?.ip;
      if (!p1 || !p2 || !p3) return false;
      const n1 = { network: `${p1.split('.').slice(0, 3).join('.')}.0`, prefix: 24 };
      const n2 = { network: `${p2.split('.').slice(0, 3).join('.')}.0`, prefix: 24 };
      const n3 = { network: `${p3.split('.').slice(0, 3).join('.')}.0`, prefix: 24 };
      return !subnetsOverlap(n1, n2) && !subnetsOverlap(n1, n3) && !subnetsOverlap(n2, n3);
    },
    diagnose: () => 'Existe traslape entre las subredes de PC-SUC1, PC-SUC2 y PC-SUC3 (cada sucursal debe usar una /24 distinta).',
  },
  {
    id: 'e12-ping',
    title: 'Conectividad entre sucursales',
    description: 'PC-SUC1 alcanza a PC-SUC2 y PC-SUC3',
    validate: (ctx) => pingWorks(ctx, 'e12-pc1', 'e12-pc2') && pingWorks(ctx, 'e12-pc1', 'e12-pc3'),
    diagnose: () => 'Falla el ping desde PC-SUC1 hacia PC-SUC2 o PC-SUC3; revisa IP y gateway de cada sucursal.',
  },
];

const e13Objectives: LabObjective[] = [
  {
    id: 'e13-stp',
    title: 'STP habilitado y convergente',
    description: 'STP habilitado en SW-1, SW-2 y SW-3 bloqueando el enlace redundante',
    validate: (ctx) => {
      const switches = ctx.devices.filter((d) => d.type === 'switch-l2');
      if (switches.length !== 3 || !switches.every((s) => s.config.stp?.enabled === true)) {
        return false;
      }
      const stp = computeSpanningTree(ctx.devices, ctx.links);
      return stp.blockedLinkIds.length >= 1;
    },
    diagnose: () => 'Al menos un switch L2 tiene STP deshabilitado o no hay convergencia sin bucle.',
  },
  {
    id: 'e13-ping',
    title: 'Conectividad PC-1 ↔ PC-2',
    description: 'Conectividad L2/IP entre PC-1 y PC-2',
    validate: (ctx) => pingWorks(ctx, 'e13-pc1', 'e13-pc2'),
    diagnose: () => 'PC-1 no alcanza a PC-2 en 10.13.0.20.',
  },
];

const e14Objectives: LabObjective[] = [
  {
    id: 'e14-ospf',
    title: 'OSPF activo en 3 sedes',
    description: 'OSPF habilitado en los 3 routers (R-SEDE1, R-SEDE2, R-SEDE3)',
    validate: (ctx) => {
      const routers = ctx.devices.filter((d) => d.type === 'router');
      return routers.length === 3 && routers.every((r) => r.config.ospf?.enabled === true);
    },
    diagnose: () => 'Falta habilitar OSPF y anunciar las redes en al menos uno de los tres routers.',
  },
  {
    id: 'e14-ping',
    title: 'Ping PC-SEDE1 ↔ PC-SEDE3',
    description: 'Conectividad extremo a extremo de PC-SEDE1 a PC-SEDE3',
    validate: (ctx) => pingWorks(ctx, 'e14-pc1', 'e14-pc3'),
    diagnose: () => 'PC-SEDE1 no puede hacer ping a PC-SEDE3 (10.14.3.10); revisa rutas OSPF.',
  },
];

export const LESSON_LABS_E1: LabScenario[] = [
  {
    id: 'lesson-e1-1',
    title: 'E1.1 — Topologías WAN: Hub-and-Spoke vs Malla',
    subtitle: 'Completa la malla entre 4 routers WAN (6 enlaces) y valida rutas directas',
    difficulty: 'Intermedio',
    duration: '15 min',
    hints: [
      'En una malla completa de 4 nodos se necesitan 4*(4-1)/2 = 6 enlaces.',
      'Conecta los enlaces faltantes entre R-SUC1, R-SUC2 y R-SUC3.',
    ],
    initialTopology: e11.initial,
    solution: e11.solution,
    objectives: e11Objectives,
  },
  {
    id: 'lesson-e1-2',
    title: 'E1.2 — Segmentación de 3 sucursales',
    subtitle: 'Elimina el traslape IP de PC-SUC2 asignando 10.12.2.10/24',
    difficulty: 'Básico',
    duration: '10 min',
    hints: [
      'PC-SUC2 tiene asignada 10.12.1.20/24 que traslapa con PC-SUC1.',
      'Cámbiala a 10.12.2.10/24 con puerta de enlace 10.12.2.1.',
    ],
    initialTopology: e12.initial,
    solution: e12.solution,
    objectives: e12Objectives,
  },
  {
    id: 'lesson-e1-3',
    title: 'E1.3 — Resolución de bucle L2 con STP',
    subtitle: 'Habilita Spanning Tree Protocol en los 3 switches interconectados en anillo',
    difficulty: 'Intermedio',
    duration: '10 min',
    hints: [
      'Activa STP (stp.enabled) en SW-1, SW-2 y SW-3.',
      'Comprueba conectividad entre PC-1 y PC-2.',
    ],
    initialTopology: e13.initial,
    solution: e13.solution,
    objectives: e13Objectives,
  },
  {
    id: 'lesson-e1-4',
    title: 'E1.4 — Enrutamiento OSPF entre sucursales',
    subtitle: 'Activa OSPF en R-SEDE3 anunciando 10.14.23.0/30 y 10.14.3.0/24',
    difficulty: 'Intermedio',
    duration: '15 min',
    hints: [
      'En R-SEDE3 activa OSPF en área 0.',
      'Incluye las redes 10.14.23.0/30 y 10.14.3.0/24 y prueba ping de PC-SEDE1 a PC-SEDE3.',
    ],
    initialTopology: e14.initial,
    solution: e14.solution,
    objectives: e14Objectives,
  },
];
