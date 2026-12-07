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
import { LESSON_LABS_C1_C3 } from './lessonLabs_C1_C3';
import { LESSON_LABS_C4_C5 } from './lessonLabs_C4_C5';
import { LESSON_LABS_C6_C7 } from './lessonLabs_C6_C7';
import { LESSON_LABS_B1 } from './lessonLabs_B1';
import { LESSON_LABS_B2_B3 } from './lessonLabs_B2_B3';
import { LESSON_LABS_B4_B5 } from './lessonLabs_B4_B5';
import { LESSON_LABS_E1 } from './lessonLabs_E1';
import { LESSON_LABS_E3 } from './lessonLabs_E3';
import { LESSON_LABS_A1 } from './lessonLabs_A1';
import { LESSON_LABS_A2 } from './lessonLabs_A2';
import { LESSON_LABS_A3 } from './lessonLabs_A3';
import { LESSON_LABS_D1 } from './lessonLabs_D1';
import { LESSON_LABS_D3 } from './lessonLabs_D3';
import { createDevice, createInterface } from '../engine/deviceFactory';
import {
  getSubnetInfo,
  ipInSubnet,
  maskToPrefix,
  prefixToMask,
  subnetsOverlap,
} from '../engine/subnetting';
import {
  findDevice,
  hasInterfaceConfig,
  pingWorks,
  zonesCoverSubnets,
} from '../engine/labEngine';

interface Spec {
  id: string;
  name: string;
  kind?: InterfaceKind;
  ip?: string;
  prefix?: number;
  gateway?: string;
}

function firstHost(network: string, prefix: number): string {
  const info = getSubnetInfo(network, prefix);
  if (!info) throw new Error(`Subred inválida ${network}/${prefix}`);
  return info.firstHost;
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

function zone(
  id: string,
  name: string,
  network: string,
  prefix: number,
  color: string,
  x: number,
  y: number,
  gateway?: string,
): SubnetZone {
  const info = getSubnetInfo(network, prefix);
  if (!info) throw new Error(`Subred inválida ${network}/${prefix}`);
  return {
    id,
    name,
    network: info.network,
    prefix,
    gateway,
    color,
    x,
    y,
    width: 520,
    height: 120,
  };
}

function cloneBundle(bundle: TemplateBundle): TemplateBundle {
  return JSON.parse(JSON.stringify(bundle)) as TemplateBundle;
}

// ==========================================================================
// B1.1.3 — Plan VLSM de 192.168.10.0/24 para 100, 50, 25 y 2 hosts
// ==========================================================================
const B113_BLOCKS = [
  { network: '192.168.10.0', prefix: 25, label: '100 hosts (/25)' },
  { network: '192.168.10.128', prefix: 26, label: '50 hosts (/26)' },
  { network: '192.168.10.192', prefix: 27, label: '25 hosts (/27)' },
  { network: '192.168.10.224', prefix: 30, label: 'Enlace PtP (/30)' },
];

function buildB113(): { solution: TemplateBundle; initial: TemplateBundle } {
  const r1 = dev('router', 'b113-r1', 'R1-CORE', 820, 280, [
    { id: 'b113-r1-g0', name: 'GigabitEthernet0/0', ip: '192.168.10.1', prefix: 25 },
    { id: 'b113-r1-g1', name: 'GigabitEthernet0/1', ip: '192.168.10.129', prefix: 26 },
    { id: 'b113-r1-g2', name: 'GigabitEthernet0/2', ip: '192.168.10.193', prefix: 27 },
    { id: 'b113-r1-g3', name: 'GigabitEthernet0/3', ip: '192.168.10.225', prefix: 30 },
  ]);
  const pc100 = dev('pc', 'b113-pc-100', 'PC-100H', 160, 100, [
    { id: 'b113-pc100-eth0', name: 'eth0', ip: '192.168.10.10', prefix: 25, gateway: '192.168.10.1' },
  ]);
  const pc50 = dev('pc', 'b113-pc-50', 'PC-50H', 160, 240, [
    { id: 'b113-pc50-eth0', name: 'eth0', ip: '192.168.10.138', prefix: 26, gateway: '192.168.10.129' },
  ]);
  const pc25 = dev('pc', 'b113-pc-25', 'PC-25H', 160, 380, [
    { id: 'b113-pc25-eth0', name: 'eth0', ip: '192.168.10.202', prefix: 27, gateway: '192.168.10.193' },
  ]);
  const r2 = dev('router', 'b113-r2', 'R2-WAN', 160, 520, [
    { id: 'b113-r2-g0', name: 'GigabitEthernet0/0', ip: '192.168.10.226', prefix: 30, gateway: '192.168.10.225' },
  ]);

  const links: Link[] = [
    lnk('b113-l1', pc100, 'b113-pc100-eth0', r1, 'b113-r1-g0'),
    lnk('b113-l2', pc50, 'b113-pc50-eth0', r1, 'b113-r1-g1'),
    lnk('b113-l3', pc25, 'b113-pc25-eth0', r1, 'b113-r1-g2'),
    lnk('b113-l4', r2, 'b113-r2-g0', r1, 'b113-r1-g3', 'serial'),
  ];

  const zones: SubnetZone[] = [
    zone('b113-z1', 'LAN 100 hosts (/25)', '192.168.10.0', 25, '#06b6d4', 80, 60, '192.168.10.1'),
    zone('b113-z2', 'LAN 50 hosts (/26)', '192.168.10.128', 26, '#10b981', 80, 200, '192.168.10.129'),
    zone('b113-z3', 'LAN 25 hosts (/27)', '192.168.10.192', 27, '#f59e0b', 80, 340, '192.168.10.193'),
    zone('b113-z4', 'WAN PtP (/30)', '192.168.10.224', 30, '#8b5cf6', 80, 480, '192.168.10.225'),
  ];

  const solution: TemplateBundle = {
    id: 'lesson-b1-1-3',
    name: 'B1.1.3 — Plan VLSM (100, 50, 25 y 2 hosts)',
    description: 'División VLSM de 192.168.10.0/24 en bloques /25, /26, /27 y /30 sin traslapes.',
    devices: [r1, pc100, pc50, pc25, r2],
    links,
    zones,
  };

  const initial = cloneBundle(solution);
  initial.zones = initial.zones.slice(0, 1);
  const initPc50 = initial.devices.find((d) => d.id === 'b113-pc-50');
  if (initPc50) {
    initPc50.interfaces[0].mask = prefixToMask(24);
  }
  for (const id of ['b113-pc-25', 'b113-r2']) {
    const target = initial.devices.find((d) => d.id === id);
    if (target) {
      target.interfaces[0].ip = undefined;
      target.interfaces[0].mask = undefined;
      target.interfaces[0].gateway = undefined;
    }
  }
  const initR1 = initial.devices.find((d) => d.id === 'b113-r1');
  if (initR1) {
    initR1.interfaces[2].ip = undefined;
    initR1.interfaces[2].mask = undefined;
    initR1.interfaces[3].ip = undefined;
    initR1.interfaces[3].mask = undefined;
  }

  return { solution, initial };
}

// ==========================================================================
// C4.1 — Subredes y agregación: resumir 192.168.0.0/24 .. 192.168.3.0/24
// ==========================================================================
function buildC41(): { solution: TemplateBundle; initial: TemplateBundle } {
  const core = dev('router', 'c41-core', 'CORE-RTR', 220, 260, [
    { id: 'c41-core-g0', name: 'GigabitEthernet0/0', ip: '10.0.0.1', prefix: 30 },
    { id: 'c41-core-g1', name: 'GigabitEthernet0/1', ip: '172.16.10.1', prefix: 24 },
  ]);
  core.config.staticRoutes = [
    { id: 'c41-sr-sum', destination: '192.168.0.0', prefix: 22, nextHop: '10.0.0.2' },
  ];

  const srv = dev('server', 'c41-srv', 'SRV-CENTRAL', 80, 120, [
    { id: 'c41-srv-eth0', name: 'eth0', ip: '172.16.10.10', prefix: 24, gateway: '172.16.10.1' },
  ]);

  const branch = dev('router', 'c41-r1', 'SUCURSAL-R1', 620, 260, [
    { id: 'c41-r1-wan', name: 'GigabitEthernet0/0', ip: '10.0.0.2', prefix: 30 },
    { id: 'c41-r1-g1', name: 'GigabitEthernet0/1', ip: '192.168.0.1', prefix: 24 },
    { id: 'c41-r1-g2', name: 'GigabitEthernet0/2', ip: '192.168.1.1', prefix: 24 },
    { id: 'c41-r1-g3', name: 'GigabitEthernet0/3', ip: '192.168.2.1', prefix: 24 },
    { id: 'c41-r1-g4', name: 'GigabitEthernet0/4', ip: '192.168.3.1', prefix: 24 },
  ]);
  branch.config.staticRoutes = [
    { id: 'c41-sr-ret', destination: '172.16.10.0', prefix: 24, nextHop: '10.0.0.1' },
  ];

  const pc0 = dev('pc', 'c41-pc0', 'PC-RED0', 960, 140, [
    { id: 'c41-pc0-eth0', name: 'eth0', ip: '192.168.0.10', prefix: 24, gateway: '192.168.0.1' },
  ]);
  const pc3 = dev('pc', 'c41-pc3', 'PC-RED3', 960, 380, [
    { id: 'c41-pc3-eth0', name: 'eth0', ip: '192.168.3.10', prefix: 24, gateway: '192.168.3.1' },
  ]);

  const links: Link[] = [
    lnk('c41-l-srv', srv, 'c41-srv-eth0', core, 'c41-core-g1'),
    lnk('c41-l-wan', core, 'c41-core-g0', branch, 'c41-r1-wan', 'serial'),
    lnk('c41-l-pc0', pc0, 'c41-pc0-eth0', branch, 'c41-r1-g1'),
    lnk('c41-l-pc3', pc3, 'c41-pc3-eth0', branch, 'c41-r1-g4'),
  ];

  const zones: SubnetZone[] = [
    zone('c41-z-wan', 'WAN /30', '10.0.0.0', 30, '#8b5cf6', 200, 340, '10.0.0.1'),
    zone('c41-z-sum', 'Bloque resumido 192.168.0.0/22', '192.168.0.0', 22, '#06b6d4', 580, 60),
  ];

  const solution: TemplateBundle = {
    id: 'lesson-c4-1',
    name: 'C4.1 — Sumarización de rutas (/22)',
    description: 'Agrega 192.168.0.0/24 a 192.168.3.0/24 en una sola ruta 192.168.0.0/22.',
    devices: [core, srv, branch, pc0, pc3],
    links,
    zones,
  };

  const initial = cloneBundle(solution);
  const initCore = initial.devices.find((d) => d.id === 'c41-core');
  if (initCore) {
    initCore.config.staticRoutes = [
      { id: 'c41-sr-sum', destination: '192.168.0.0', prefix: 23, nextHop: '10.0.0.2' },
    ];
  }

  return { solution, initial };
}

const b113 = buildB113();
const c41 = buildC41();

const b113Objectives: LabObjective[] = [
  {
    id: 'b113-zones',
    title: 'Zonas VLSM sin traslapes',
    description: 'Define las 4 zonas (/25, /26, /27 y /30) que cubren 192.168.10.0/24.',
    validate: (ctx) => {
      if (!zonesCoverSubnets(ctx.zones, B113_BLOCKS)) return false;
      for (let i = 0; i < B113_BLOCKS.length; i += 1) {
        for (let j = i + 1; j < B113_BLOCKS.length; j += 1) {
          if (subnetsOverlap(B113_BLOCKS[i], B113_BLOCKS[j])) {
            return false;
          }
        }
      }
      return true;
    },
    diagnose: (ctx) => {
      if (ctx.zones.length < 4) {
        return `Solo hay ${ctx.zones.length} zona(s) IPAM creadas; necesitas las 4 subredes (/25, /26, /27 y /30) para documentar el plan VLSM.`;
      }
      return 'Verifica que las 4 zonas correspondan exactamente a 192.168.10.0/25, .128/26, .192/27 y .224/30.';
    },
  },
  {
    id: 'b113-masks',
    title: 'Máscaras VLSM en hosts y enlaces',
    description: 'Configura PC-100H (/25), PC-50H (/26), PC-25H (/27) y R2-WAN (/30) sin traslapes.',
    validate: (ctx) =>
      hasInterfaceConfig(findDevice(ctx, 'b113-pc-100'), '192.168.10.10', {
        prefix: 25,
        gateway: '192.168.10.1',
      }) &&
      hasInterfaceConfig(findDevice(ctx, 'b113-pc-50'), '192.168.10.138', {
        prefix: 26,
        gateway: '192.168.10.129',
      }) &&
      hasInterfaceConfig(findDevice(ctx, 'b113-pc-25'), '192.168.10.202', {
        prefix: 27,
        gateway: '192.168.10.193',
      }) &&
      hasInterfaceConfig(findDevice(ctx, 'b113-r2'), '192.168.10.226', {
        prefix: 30,
        gateway: '192.168.10.225',
      }),
    diagnose: (ctx) => {
      const pc50 = findDevice(ctx, 'b113-pc-50');
      const mask50 = pc50?.interfaces[0]?.mask;
      if (mask50 && maskToPrefix(mask50) !== 26) {
        return `PC-50H tiene máscara /${maskToPrefix(mask50)} (${mask50}). Para 50 hosts debes usar /26 (255.255.255.192), de lo contrario traslapa con las demás subredes.`;
      }
      const pc25 = findDevice(ctx, 'b113-pc-25');
      if (!pc25?.interfaces[0]?.ip) {
        return 'Falta configurar IP (192.168.10.202), máscara /27 (255.255.255.224) y gateway (192.168.10.193) en PC-25H.';
      }
      const r2 = findDevice(ctx, 'b113-r2');
      if (!r2?.interfaces[0]?.ip) {
        return 'Falta configurar R2-WAN con 192.168.10.226/30 y gateway 192.168.10.225.';
      }
      return 'Revisa IP, máscara y gateway de cada equipo según su bloque VLSM.';
    },
  },
  {
    id: 'b113-router',
    title: 'Interfaces del router R1-CORE',
    description: 'Asigna la primera IP usable de cada bloque en R1-CORE.',
    validate: (ctx) => {
      const r1 = findDevice(ctx, 'b113-r1');
      return B113_BLOCKS.every((block) =>
        hasInterfaceConfig(r1, firstHost(block.network, block.prefix), { prefix: block.prefix }),
      );
    },
    diagnose: () =>
      'R1-CORE necesita la primera IP usable de cada bloque: .1/25, .129/26, .193/27 y .225/30.',
  },
  {
    id: 'b113-ping',
    title: 'Conectividad entre bloques',
    description: 'PC-100H debe alcanzar por ping a PC-25H y a R2-WAN.',
    validate: (ctx) =>
      pingWorks(ctx, 'b113-pc-100', 'b113-pc-25') &&
      pingWorks(ctx, 'b113-pc-100', 'b113-r2'),
    diagnose: () =>
      'El ping falla entre subredes porque alguna interfaz del router o gateway de un host aún no coincide con su bloque VLSM.',
  },
];

const c41Objectives: LabObjective[] = [
  {
    id: 'c41-summary-route',
    title: 'Ruta resumida 192.168.0.0/22 en CORE-RTR',
    description: 'Configura una sola ruta estática 192.168.0.0 con máscara 255.255.252.0 (/22) hacia 10.0.0.2.',
    validate: (ctx) => {
      const core = findDevice(ctx, 'c41-core');
      const routes = core?.config.staticRoutes ?? [];
      return routes.some(
        (route) =>
          route.destination === '192.168.0.0' &&
          route.prefix === 22 &&
          route.nextHop === '10.0.0.2',
      );
    },
    diagnose: (ctx) => {
      const core = findDevice(ctx, 'c41-core');
      const routes = core?.config.staticRoutes ?? [];
      const wrong23 = routes.find((r) => r.destination === '192.168.0.0' && r.prefix === 23);
      if (wrong23) {
        return 'CORE-RTR tiene una ruta /23 (255.255.254.0), que solo cubre 192.168.0.0–192.168.1.255 y deja fuera 192.168.2.0/24 y 192.168.3.0/24. Usa /22 (255.255.252.0).';
      }
      if (routes.some((r) => r.destination === '192.168.0.0' && r.prefix < 22)) {
        return 'La máscara es demasiado amplia (menor a /22) y anunciaría redes que no pertenecen a la sucursal. Usa exactamente /22 (255.255.252.0).';
      }
      return 'Agrega en CORE-RTR la ruta estática 192.168.0.0 máscara 255.255.252.0 con siguiente salto 10.0.0.2.';
    },
  },
  {
    id: 'c41-no-extra-routes',
    title: 'Sin rutas específicas redundantes',
    description: 'Mantén una única ruta resumida para el bloque 192.168.0.0–192.168.3.0.',
    validate: (ctx) => {
      const core = findDevice(ctx, 'c41-core');
      const routes = (core?.config.staticRoutes ?? []).filter((r) =>
        ipInSubnet(r.destination, '192.168.0.0', 22),
      );
      return routes.length === 1;
    },
    diagnose: () =>
      'CORE-RTR tiene más de una ruta dentro de 192.168.0.0/22. Reemplázalas por una sola ruta resumida.',
  },
  {
    id: 'c41-ping-extremes',
    title: 'Conectividad a los extremos del bloque',
    description: 'SRV-CENTRAL debe alcanzar tanto a PC-RED0 (192.168.0.10) como a PC-RED3 (192.168.3.10).',
    validate: (ctx) =>
      pingWorks(ctx, 'c41-srv', 'c41-pc0') && pingWorks(ctx, 'c41-srv', 'c41-pc3'),
    diagnose: (ctx) => {
      const ok0 = pingWorks(ctx, 'c41-srv', 'c41-pc0');
      const ok3 = pingWorks(ctx, 'c41-srv', 'c41-pc3');
      if (ok0 && !ok3) {
        return 'SRV-CENTRAL llega a 192.168.0.10 pero NO a 192.168.3.10: la máscara de resumen en CORE-RTR es demasiado corta (probablemente /23).';
      }
      return 'Verifica la ruta resumida 192.168.0.0/22 → 10.0.0.2 en CORE-RTR.';
    },
  },
];

export const LESSON_LAB_SCENARIOS: LabScenario[] = [
  {
    id: 'lesson-b1-1-3',
    title: 'B1.1.3 — Plan VLSM (100, 50, 25 y 2 hosts)',
    subtitle: 'Divide 192.168.10.0/24 en /25, /26, /27 y /30 sin traslapes',
    difficulty: 'Intermedio',
    duration: '20 min',
    hints: [
      'Ordena siempre de mayor a menor necesidad: 100 → /25, 50 → /26, 25 → /27, 2 → /30.',
      'Calcula los saltos: /25 (+128), /26 (+64), /27 (+32), /30 (+4).',
      'Asigna la primera IP usable de cada subred al router R1-CORE (.1, .129, .193, .225).',
    ],
    initialTopology: b113.initial,
    solution: b113.solution,
    objectives: b113Objectives,
  },
  {
    id: 'lesson-c4-1',
    title: 'C4.1 — Sumarización de rutas CIDR (/22)',
    subtitle: 'Resume 192.168.0.0/24 .. 192.168.3.0/24 en 192.168.0.0/22',
    difficulty: 'Intermedio',
    duration: '15 min',
    hints: [
      'Los terceros octetos 0, 1, 2 y 3 comparten los primeros 6 bits (000000xx).',
      '16 bits de los dos primeros octetos + 6 bits compartidos del tercer octeto = /22 (255.255.252.0).',
      'Edita las rutas estáticas de CORE-RTR en el inspector y deja solo 192.168.0.0/22 → 10.0.0.2.',
    ],
    initialTopology: c41.initial,
    solution: c41.solution,
    objectives: c41Objectives,
  },
  ...LESSON_LABS_C1_C3,
  ...LESSON_LABS_C4_C5,
  ...LESSON_LABS_C6_C7,
  ...LESSON_LABS_B1,
  ...LESSON_LABS_B2_B3,
  ...LESSON_LABS_B4_B5,
  ...LESSON_LABS_E1,
  ...LESSON_LABS_E3,
  ...LESSON_LABS_A1,
  ...LESSON_LABS_A2,
  ...LESSON_LABS_A3,
  ...LESSON_LABS_D1,
  ...LESSON_LABS_D3,
];
