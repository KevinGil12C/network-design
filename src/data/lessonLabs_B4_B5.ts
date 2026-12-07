import type {
  Device,
  DeviceType,
  InterfaceKind,
  LabObjective,
  LabScenario,
  Link,
  MediaType,
  SubnetZone,
  TemplateBundle,
} from '../types/network';
import { createDevice, createInterface } from '../engine/deviceFactory';
import { findDevice, pingWorks } from '../engine/labEngine';
import { getSubnetInfo, prefixToMask } from '../engine/subnetting';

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
  lengthM = 25,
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
    latencyMs: media === 'fiber' ? 2 : 1,
    packetLossPercent: 0,
    bandwidthMbps: 1000,
  };
}

function cloneBundle(bundle: TemplateBundle): TemplateBundle {
  return JSON.parse(JSON.stringify(bundle)) as TemplateBundle;
}

// ==========================================================================
// B4.1 — Tecnologías LAN y presupuesto PoE
// ==========================================================================
function buildB41(): { solution: TemplateBundle; initial: TemplateBundle } {
  const sw = dev('switch-poe', 'b41-sw', 'SW-POE-370W', 460, 220, [
    { id: 'b41-sw-1', name: 'Fa0/1', mode: 'access', vlan: 1 },
    { id: 'b41-sw-2', name: 'Fa0/2', mode: 'access', vlan: 1 },
    { id: 'b41-sw-3', name: 'Fa0/3', mode: 'access', vlan: 1 },
  ]);
  sw.config.notes = 'poe-budget-w=370;ports=24';
  const cam1 = dev('ip-camera', 'b41-cam1', 'CAM-POE-1', 140, 120, [
    { id: 'b41-c1-0', name: 'eth0', ip: '10.41.0.11', prefix: 24 },
  ]);
  cam1.config.notes = 'poe-draw-w=15';
  const ap1 = dev('ap-wifi', 'b41-ap1', 'AP-POE-1', 140, 240, [
    { id: 'b41-ap1-0', name: 'eth0', ip: '10.41.0.12', prefix: 24 },
  ]);
  ap1.config.notes = 'poe-draw-w=25';
  const phone1 = dev('voip-phone', 'b41-tel1', 'TEL-POE-1', 140, 360, [
    { id: 'b41-t1-0', name: 'eth0', ip: '10.41.0.13', prefix: 24 },
  ]);
  phone1.config.notes = 'poe-draw-w=7';

  const links = [
    lnk('b41-l1', cam1, 'b41-c1-0', sw, 'b41-sw-1'),
    lnk('b41-l2', ap1, 'b41-ap1-0', sw, 'b41-sw-2'),
    lnk('b41-l3', phone1, 'b41-t1-0', sw, 'b41-sw-3'),
  ];
  const solution: TemplateBundle = {
    id: 'lesson-b4-1',
    name: 'B4.1 — Presupuesto PoE en Switch LAN',
    description: 'Dimensiona un switch PoE con presupuesto suficiente para cámaras, APs y teléfonos.',
    devices: [sw, cam1, ap1, phone1],
    links,
    zones: [],
  };
  const initial = cloneBundle(solution);
  const initSw = initial.devices.find((d) => d.id === 'b41-sw');
  if (initSw) initSw.config.notes = 'poe-budget-w=30;ports=24'; // Presupuesto insuficiente (30W < 47W)
  return { solution, initial };
}

// ==========================================================================
// B4.3 — Diseño físico consistente con diseño lógico
// ==========================================================================
function buildB43(): { solution: TemplateBundle; initial: TemplateBundle } {
  const rtr = dev('router', 'b43-r1', 'R-FISICO', 240, 220, [
    { id: 'b43-r1-0', name: 'Gi0/0', ip: '10.43.0.1', prefix: 24 },
  ]);
  rtr.rack = { position: 1, units: 1 };
  const sw = dev('switch-l2', 'b43-sw', 'SW-FISICO', 520, 220, [
    { id: 'b43-sw-0', name: 'Gi0/1', mode: 'access', vlan: 1 },
    { id: 'b43-sw-1', name: 'Fa0/1', mode: 'access', vlan: 1 },
  ]);
  sw.rack = { position: 2, units: 1 };
  const pc = dev('pc', 'b43-pc', 'PC-FISICO', 800, 220, [
    { id: 'b43-pc-0', name: 'eth0', ip: '10.43.0.10', prefix: 24, gateway: '10.43.0.1' },
  ]);
  const links = [
    lnk('b43-l1', rtr, 'b43-r1-0', sw, 'b43-sw-0'),
    lnk('b43-l2', sw, 'b43-sw-1', pc, 'b43-pc-0'),
  ];
  const solution: TemplateBundle = {
    id: 'lesson-b4-3',
    name: 'B4.3 — Diseño físico y lógico alineado',
    description: 'Rack sin traslapes e inventario lógico conectado.',
    devices: [rtr, sw, pc],
    links,
    zones: [],
  };
  const initial = cloneBundle(solution);
  const initSw = initial.devices.find((d) => d.id === 'b43-sw');
  if (initSw) initSw.rack = { position: 1, units: 1 }; // Traslapa con R-FISICO en U1
  return { solution, initial };
}

// ==========================================================================
// B4.4 — Trayectorias ANSI/TIA (cobre ≤ 90 m enlace permanente)
// ==========================================================================
function buildB44(): { solution: TemplateBundle; initial: TemplateBundle } {
  const sw = dev('switch-l2', 'b44-sw', 'IDF-PISO2', 200, 220, [
    { id: 'b44-sw-0', name: 'Fa0/1', mode: 'access', vlan: 1 },
    { id: 'b44-sw-1', name: 'Gi0/1', mode: 'trunk' },
  ]);
  const pc = dev('pc', 'b44-pc', 'ROSETA-A1', 560, 140, [
    { id: 'b44-pc-0', name: 'eth0', ip: '10.44.0.10', prefix: 24 },
  ]);
  const core = dev('switch-l3', 'b44-core', 'MDF-SITE', 560, 320, [
    { id: 'b44-c-0', name: 'Gi0/1', mode: 'trunk' },
  ]);
  const lCobre = lnk('b44-l-cobre', sw, 'b44-sw-0', pc, 'b44-pc-0', 'cat6', 75);
  const lFibra = lnk('b44-l-fibra', sw, 'b44-sw-1', core, 'b44-c-0', 'fiber', 180);
  const solution: TemplateBundle = {
    id: 'lesson-b4-4',
    name: 'B4.4 — Trayectorias ANSI/TIA-568',
    description: 'Mantiene enlaces horizontales de cobre ≤ 90 m y usa fibra para distancias mayores.',
    devices: [sw, pc, core],
    links: [lCobre, lFibra],
    zones: [],
  };
  const initial = cloneBundle(solution);
  initial.links[0].lengthM = 125; // Excede el límite de 90 m para Cat6!
  return { solution, initial };
}

// ==========================================================================
// B5.1 — Propuesta técnica (cobertura de requisitos)
// ==========================================================================
function buildB51(): { solution: TemplateBundle; initial: TemplateBundle } {
  const rtr = dev('router', 'b51-r1', 'R-PROP', 200, 220, [
    { id: 'b51-r1-0', name: 'Gi0/0', ip: '10.51.0.1', prefix: 24 },
  ]);
  const sw = dev('switch-poe', 'b51-sw', 'SW-POE-PROP', 480, 220, [
    { id: 'b51-sw-0', name: 'Gi0/1', mode: 'access', vlan: 1 },
    { id: 'b51-sw-1', name: 'Fa0/1', mode: 'access', vlan: 1 },
    { id: 'b51-sw-2', name: 'Fa0/2', mode: 'access', vlan: 1 },
  ]);
  const ap = dev('ap-wifi', 'b51-ap', 'AP-PROP', 760, 140, [
    { id: 'b51-ap-0', name: 'eth0', ip: '10.51.0.20', prefix: 24, gateway: '10.51.0.1' },
  ]);
  const ups = dev('ups', 'b51-ups', 'UPS-PROP', 760, 320, []);
  const links = [
    lnk('b51-l1', rtr, 'b51-r1-0', sw, 'b51-sw-0'),
    lnk('b51-l2', sw, 'b51-sw-1', ap, 'b51-ap-0'),
  ];
  const solution: TemplateBundle = {
    id: 'lesson-b5-1',
    name: 'B5.1 — Propuesta técnica integral',
    description: 'Cubre enrutamiento, PoE, Wi-Fi y respaldo eléctrico UPS.',
    devices: [rtr, sw, ap, ups],
    links,
    zones: [],
  };
  const initial = cloneBundle(solution);
  initial.devices = [rtr, sw, ap]; // Falta el UPS requerido para respaldo eléctrico
  return { solution, initial };
}

// ==========================================================================
// B5.3 — Documentación final (expediente completo)
// ==========================================================================
function buildB53(): { solution: TemplateBundle; initial: TemplateBundle } {
  const rtr = dev('router', 'b53-r1', 'R-EXP', 200, 220, [
    { id: 'b53-r1-0', name: 'Gi0/0', ip: '10.53.0.1', prefix: 24 },
  ]);
  rtr.rack = { position: 1, units: 1 };
  const srv = dev('server', 'b53-srv', 'SRV-EXP', 640, 220, [
    { id: 'b53-srv-0', name: 'eth0', ip: '10.53.0.10', prefix: 24, gateway: '10.53.0.1' },
  ]);
  srv.rack = { position: 2, units: 2 };
  const info = getSubnetInfo('10.53.0.0', 24)!;
  const zones: SubnetZone[] = [
    {
      id: 'b53-z1',
      name: 'LAN Principal',
      network: info.network,
      prefix: 24,
      gateway: '10.53.0.1',
      color: '#06b6d4',
      x: 120,
      y: 120,
      width: 600,
      height: 180,
    },
  ];
  const solution: TemplateBundle = {
    id: 'lesson-b5-3',
    name: 'B5.3 — Expediente técnico final',
    description: 'Integra plano lógico, zona IPAM, montaje en rack y pruebas de ping.',
    devices: [rtr, srv],
    links: [lnk('b53-l1', rtr, 'b53-r1-0', srv, 'b53-srv-0')],
    zones,
  };
  const initial = cloneBundle(solution);
  initial.zones = []; // Falta documentar la zona IPAM
  return { solution, initial };
}

const b41 = buildB41();
const b43 = buildB43();
const b44 = buildB44();
const b51 = buildB51();
const b53 = buildB53();

function parseNoteNumber(notes: string | undefined, key: string): number {
  const match = (notes ?? '').match(new RegExp(`${key}=(\\d+(?:\\.\\d+)?)`));
  return match ? Number(match[1]) : 0;
}

export const LESSON_LABS_B4_B5: LabScenario[] = [
  {
    id: 'lesson-b4-1',
    title: 'B4.1 — Presupuesto PoE en Switch LAN',
    subtitle: 'Asegura que el switch PoE soporte el consumo total de los dispositivos',
    difficulty: 'Intermedio',
    duration: '15 min',
    hints: ['Suma los consumos: 15W + 25W + 7W = 47W. Cambia poe-budget-w=370 en notas de SW-POE-370W.'],
    initialTopology: b41.initial,
    solution: b41.solution,
    objectives: [
      {
        id: 'b41-poe-budget',
        title: 'Presupuesto PoE suficiente (≥ 47 W)',
        description: 'El presupuesto PoE del switch supera la demanda total conectada.',
        validate: (ctx) => {
          const sw = findDevice(ctx, 'b41-sw');
          const budget = parseNoteNumber(sw?.config.notes, 'poe-budget-w');
          const draw = ctx.devices
            .filter((d) => d.id !== 'b41-sw')
            .reduce((acc, d) => acc + parseNoteNumber(d.config.notes, 'poe-draw-w'), 0);
          return budget >= draw && draw > 0;
        },
        diagnose: () => 'El presupuesto PoE del switch (30 W) es menor que la suma conectada (47 W).',
      },
    ],
  },
  {
    id: 'lesson-b4-3',
    title: 'B4.3 — Diseño físico y lógico alineado',
    subtitle: 'Corrige el traslape en rack manteniendo la conectividad lógica',
    difficulty: 'Básico',
    duration: '10 min',
    hints: ['Mueve SW-FISICO a U2 en el rack para que no choque con R-FISICO en U1.'],
    initialTopology: b43.initial,
    solution: b43.solution,
    objectives: [
      {
        id: 'b43-rack-sync',
        title: 'Rack sin traslapes y red conectada',
        description: 'R-FISICO y SW-FISICO en unidades distintas y ping hacia PC-FISICO.',
        validate: (ctx) => {
          const r = findDevice(ctx, 'b43-r1')?.rack?.position ?? 1;
          const s = findDevice(ctx, 'b43-sw')?.rack?.position ?? 1;
          return r !== s && pingWorks(ctx, 'b43-r1', 'b43-pc');
        },
        diagnose: () => 'R-FISICO y SW-FISICO comparten la unidad U1 en el rack.',
      },
    ],
  },
  {
    id: 'lesson-b4-4',
    title: 'B4.4 — Trayectorias ANSI/TIA-568',
    subtitle: 'Mantén los enlaces permanentes de cobre ≤ 90 m',
    difficulty: 'Intermedio',
    duration: '10 min',
    hints: ['Reduce la longitud del enlace Cat6 hacia ROSETA-A1 a ≤ 90 m (ej. 75 m).'],
    initialTopology: b44.initial,
    solution: b44.solution,
    objectives: [
      {
        id: 'b44-tia-length',
        title: 'Enlaces Cat6 ≤ 90 m (enlace permanente)',
        description: 'Ningún enlace de cobre Cat6 excede los 90 metros de norma.',
        validate: (ctx) =>
          ctx.links
            .filter((l) => l.media === 'cat6')
            .every((l) => (l.lengthM ?? 0) <= 90),
        diagnose: (ctx) => {
          const bad = ctx.links.find((l) => l.media === 'cat6' && (l.lengthM ?? 0) > 90);
          return `El enlace Cat6 ${bad?.id ?? ''} mide ${bad?.lengthM} m y excede el máximo de 90 m de ANSI/TIA-568.`;
        },
      },
    ],
  },
  {
    id: 'lesson-b5-1',
    title: 'B5.1 — Propuesta técnica completa',
    subtitle: 'Asegura que los componentes cubran enrutamiento, PoE, Wi-Fi y UPS',
    difficulty: 'Básico',
    duration: '10 min',
    hints: ['Agrega un equipo UPS en la topología para cubrir el requisito de respaldo eléctrico.'],
    initialTopology: b51.initial,
    solution: b51.solution,
    objectives: [
      {
        id: 'b51-components',
        title: 'Todos los requisitos cubiertos en la propuesta',
        description: 'Incluye router, switch PoE, Access Point y UPS de respaldo.',
        validate: (ctx) => {
          const types = new Set(ctx.devices.map((d) => d.type));
          return types.has('router') && types.has('switch-poe') && types.has('ap-wifi') && types.has('ups');
        },
        diagnose: () => 'Falta incluir el equipo UPS en la propuesta técnica para cubrir el respaldo eléctrico.',
      },
    ],
  },
  {
    id: 'lesson-b5-3',
    title: 'B5.3 — Documentación final integrada',
    subtitle: 'Integra zona IPAM, rack y pruebas de conectividad',
    difficulty: 'Básico',
    duration: '10 min',
    hints: ['Agrega la zona IPAM 10.53.0.0/24 con gateway 10.53.0.1.'],
    initialTopology: b53.initial,
    solution: b53.solution,
    objectives: [
      {
        id: 'b53-dossier',
        title: 'Expediente completo (IPAM + Rack + Conectividad)',
        description: 'Zona IPAM documentada, rack sin traslapes y ping R-EXP → SRV-EXP exitoso.',
        validate: (ctx) =>
          ctx.zones.some((z) => z.network === '10.53.0.0' && z.prefix === 24) &&
          pingWorks(ctx, 'b53-r1', 'b53-srv'),
        diagnose: () => 'Falta documentar la zona IPAM 10.53.0.0/24 en el lienzo.',
      },
    ],
  },
];
