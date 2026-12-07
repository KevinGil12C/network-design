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
import { prefixToMask } from '../engine/subnetting';
import { computeSpanningTree } from '../engine/topologyEngine';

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
  lengthM = 20,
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
    latencyMs: 1,
    packetLossPercent: 0,
    bandwidthMbps: 1000,
  };
}

function cloneBundle(bundle: TemplateBundle): TemplateBundle {
  return JSON.parse(JSON.stringify(bundle)) as TemplateBundle;
}

// ==========================================================================
// A1.2 — Organización: Separar Voz (VLAN 10), Datos (VLAN 20) y Gestión (VLAN 99)
// ==========================================================================
function buildA12(): { solution: TemplateBundle; initial: TemplateBundle } {
  const sw = dev('switch-l2', 'a12-sw', 'SW-ORG', 440, 220, [
    { id: 'a12-sw-1', name: 'Fa0/1', mode: 'access', vlan: 10 },
    { id: 'a12-sw-2', name: 'Fa0/2', mode: 'access', vlan: 20 },
    { id: 'a12-sw-3', name: 'Fa0/3', mode: 'access', vlan: 99 },
  ]);
  sw.config.vlans = [
    { id: 10, name: 'VOZ' },
    { id: 20, name: 'DATOS' },
    { id: 99, name: 'ADMIN' },
  ];

  const tel = dev('voip-phone', 'a12-tel', 'TEL-1', 160, 100, [
    { id: 'a12-t-0', name: 'eth0', ip: '10.10.10.11', prefix: 24 },
  ]);
  const pc = dev('pc', 'a12-pc', 'PC-DATOS', 160, 220, [
    { id: 'a12-p-0', name: 'eth0', ip: '10.10.20.11', prefix: 24 },
  ]);
  const adm = dev('pc', 'a12-adm', 'PC-ADMIN', 160, 340, [
    { id: 'a12-a-0', name: 'eth0', ip: '10.10.99.11', prefix: 24 },
  ]);

  const links = [
    lnk('a12-l1', tel, 'a12-t-0', sw, 'a12-sw-1'),
    lnk('a12-l2', pc, 'a12-p-0', sw, 'a12-sw-2'),
    lnk('a12-l3', adm, 'a12-a-0', sw, 'a12-sw-3'),
  ];

  const solution: TemplateBundle = {
    id: 'lesson-a1-2',
    name: 'A1.2 — Segmentación en 3 VLANs (Voz, Datos, Administración)',
    description: 'Separa voz (10), datos (20) y administración (99) en puertos dedicados.',
    devices: [sw, tel, pc, adm],
    links,
    zones: [],
  };

  const initial = cloneBundle(solution);
  const initSw = initial.devices.find((d) => d.id === 'a12-sw');
  if (initSw) {
    initSw.config.vlans = [{ id: 1, name: 'default' }];
    for (const iface of initSw.interfaces) iface.vlan = 1;
  }
  return { solution, initial };
}

// ==========================================================================
// A1.4 — Control: Localizar enlace caído y restablecer ping
// ==========================================================================
function buildA14(): { solution: TemplateBundle; initial: TemplateBundle } {
  const r = dev('router', 'a14-r1', 'R-CTRL', 440, 220, [
    { id: 'a14-r-1', name: 'Gi0/0', ip: '10.14.1.1', prefix: 24 },
    { id: 'a14-r-2', name: 'Gi0/1', ip: '10.14.2.1', prefix: 24 },
  ]);
  const pc = dev('pc', 'a14-pc', 'PC-CTRL', 160, 220, [
    { id: 'a14-p-0', name: 'eth0', ip: '10.14.1.10', prefix: 24, gateway: '10.14.1.1' },
  ]);
  const srv = dev('server', 'a14-srv', 'SRV-CTRL', 720, 220, [
    { id: 'a14-s-0', name: 'eth0', ip: '10.14.2.10', prefix: 24, gateway: '10.14.2.1' },
  ]);

  const l1 = lnk('a14-l1', pc, 'a14-p-0', r, 'a14-r-1');
  const l2 = lnk('a14-l2', r, 'a14-r-2', srv, 'a14-s-0');

  const solution: TemplateBundle = {
    id: 'lesson-a1-4',
    name: 'A1.4 — Diagnóstico y restablecimiento de enlace caído',
    description: 'Localiza el enlace desconectado (a14-l2) y restablece el ping extremo a extremo.',
    devices: [r, pc, srv],
    links: [l1, l2],
    zones: [],
  };

  const initial = cloneBundle(solution);
  initial.links[1].status = 'down';
  return { solution, initial };
}

// ==========================================================================
// A1.6 — Políticas: Permitir SSH (TCP 22) solo desde VLAN Admin
// ==========================================================================
function buildA16(): { solution: TemplateBundle; initial: TemplateBundle } {
  const r = dev('router', 'a16-r1', 'R-POL', 440, 220, [
    { id: 'a16-r-adm', name: 'Gi0/0', ip: '10.99.0.1', prefix: 24 },
    { id: 'a16-r-usr', name: 'Gi0/1', ip: '10.20.0.1', prefix: 24 },
    { id: 'a16-r-srv', name: 'Gi0/2', ip: '10.10.0.1', prefix: 24 },
  ]);
  r.config.services.firewallEnabled = true;
  r.config.firewallRules = [
    { id: 'a16-fw1', action: 'allow', protocol: 'tcp', source: '10.99.0.0/24', destination: '10.10.0.10', port: '22', enabled: true },
    { id: 'a16-fw2', action: 'deny', protocol: 'tcp', source: '10.20.0.0/24', destination: '10.10.0.10', port: '22', enabled: true },
  ];

  const adm = dev('pc', 'a16-adm', 'PC-ADMIN', 160, 120, [
    { id: 'a16-a-0', name: 'eth0', ip: '10.99.0.10', prefix: 24, gateway: '10.99.0.1' },
  ]);
  const usr = dev('pc', 'a16-usr', 'PC-USER', 160, 320, [
    { id: 'a16-u-0', name: 'eth0', ip: '10.20.0.10', prefix: 24, gateway: '10.20.0.1' },
  ]);
  const srv = dev('server', 'a16-srv', 'SRV-SSH', 720, 220, [
    { id: 'a16-s-0', name: 'eth0', ip: '10.10.0.10', prefix: 24, gateway: '10.10.0.1' },
  ]);
  srv.config.sshEnabled = true;

  const links = [
    lnk('a16-l1', adm, 'a16-a-0', r, 'a16-r-adm'),
    lnk('a16-l2', usr, 'a16-u-0', r, 'a16-r-usr'),
    lnk('a16-l3', r, 'a16-r-srv', srv, 'a16-s-0'),
  ];

  const solution: TemplateBundle = {
    id: 'lesson-a1-6',
    name: 'A1.6 — Política SSH solo desde Administración',
    description: 'Permite TCP 22 desde 10.99.0.0/24 y deniega TCP 22 desde 10.20.0.0/24.',
    devices: [r, adm, usr, srv],
    links,
    zones: [],
  };

  const initial = cloneBundle(solution);
  const initR = initial.devices.find((d) => d.id === 'a16-r1');
  if (initR) {
    initR.config.services.firewallEnabled = false;
    initR.config.firewallRules = [];
  }
  return { solution, initial };
}

// ==========================================================================
// A1.7 — Estrategias: Redundancia entre 3 switches con STP
// ==========================================================================
function buildA17(): { solution: TemplateBundle; initial: TemplateBundle } {
  const sw1 = dev('switch-l2', 'a17-sw1', 'SW-CORE', 260, 140, [
    { id: 'a17-sw1-0', name: 'Gi0/1' },
    { id: 'a17-sw1-1', name: 'Gi0/2' },
    { id: 'a17-sw1-2', name: 'Fa0/1' },
  ]);
  sw1.config.stp = { enabled: true, priority: 4096 };

  const sw2 = dev('switch-l2', 'a17-sw2', 'SW-DIST', 560, 140, [
    { id: 'a17-sw2-0', name: 'Gi0/1' },
    { id: 'a17-sw2-1', name: 'Gi0/2' },
    { id: 'a17-sw2-2', name: 'Fa0/1' },
  ]);
  sw2.config.stp = { enabled: true, priority: 32768 };

  const sw3 = dev('switch-l2', 'a17-sw3', 'SW-RESP', 410, 320, [
    { id: 'a17-sw3-0', name: 'Gi0/1' },
    { id: 'a17-sw3-1', name: 'Gi0/2' },
  ]);
  sw3.config.stp = { enabled: true, priority: 32768 };

  const pc1 = dev('pc', 'a17-pc1', 'PC-A', 100, 140, [
    { id: 'a17-p1-0', name: 'eth0', ip: '10.17.0.10', prefix: 24 },
  ]);
  const pc2 = dev('pc', 'a17-pc2', 'PC-B', 720, 140, [
    { id: 'a17-p2-0', name: 'eth0', ip: '10.17.0.20', prefix: 24 },
  ]);

  const links = [
    lnk('a17-l1', sw1, 'a17-sw1-0', sw2, 'a17-sw2-0'),
    lnk('a17-l2', sw1, 'a17-sw1-1', sw3, 'a17-sw3-0'),
    lnk('a17-l3', sw2, 'a17-sw2-1', sw3, 'a17-sw3-1'),
    lnk('a17-l4', pc1, 'a17-p1-0', sw1, 'a17-sw1-2'),
    lnk('a17-l5', pc2, 'a17-p2-0', sw2, 'a17-sw2-2'),
  ];

  const solution: TemplateBundle = {
    id: 'lesson-a1-7',
    name: 'A1.7 — Redundancia de 3 switches con STP',
    description: 'STP evita bucles y mantiene conectividad ante corte de enlace.',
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
// A2.1 — Fallas: Reparar gateway y máscara erróneos
// ==========================================================================
function buildA21(): { solution: TemplateBundle; initial: TemplateBundle } {
  const r = dev('router', 'a21-r1', 'R-GW', 440, 220, [
    { id: 'a21-r-1', name: 'Gi0/0', ip: '10.21.1.1', prefix: 24 },
    { id: 'a21-r-2', name: 'Gi0/1', ip: '10.21.2.1', prefix: 24 },
  ]);
  const pc1 = dev('pc', 'a21-pc1', 'PC-1', 160, 220, [
    { id: 'a21-p1-0', name: 'eth0', ip: '10.21.1.10', prefix: 24, gateway: '10.21.1.1' },
  ]);
  const pc2 = dev('pc', 'a21-pc2', 'PC-2', 720, 220, [
    { id: 'a21-p2-0', name: 'eth0', ip: '10.21.2.10', prefix: 24, gateway: '10.21.2.1' },
  ]);

  const links = [
    lnk('a21-l1', pc1, 'a21-p1-0', r, 'a21-r-1'),
    lnk('a21-l2', r, 'a21-r-2', pc2, 'a21-p2-0'),
  ];

  const solution: TemplateBundle = {
    id: 'lesson-a2-1',
    name: 'A2.1 — Reparación de máscara y puerta de enlace',
    description: 'Corrige máscara y gateway erróneos en PC-1 y PC-2.',
    devices: [r, pc1, pc2],
    links,
    zones: [],
  };

  const initial = cloneBundle(solution);
  const p1 = initial.devices.find((d) => d.id === 'a21-pc1');
  if (p1) {
    p1.interfaces[0].mask = '255.255.255.252'; // Máscara errónea (/30 deja fuera a .1)
    p1.interfaces[0].gateway = '10.21.1.99'; // Gateway inexistente
  }
  return { solution, initial };
}

// ==========================================================================
// A2.3 — Configuración: Línea base → cambio → reversión limpia
// ==========================================================================
function buildA23(): { solution: TemplateBundle; initial: TemplateBundle } {
  const r = dev('router', 'a23-r1', 'R-BASE', 280, 220, [
    { id: 'a23-r-0', name: 'Gi0/0', ip: '10.23.0.1', prefix: 24 },
  ]);
  r.config.notes = 'baseline-id=BASE-V1;config-hash=verified';
  const pc = dev('pc', 'a23-pc', 'PC-BASE', 580, 220, [
    { id: 'a23-p-0', name: 'eth0', ip: '10.23.0.10', prefix: 24, gateway: '10.23.0.1' },
  ]);

  const solution: TemplateBundle = {
    id: 'lesson-a2-3',
    name: 'A2.3 — Gestión de configuración (Línea base y reversión)',
    description: 'Revierte la interfaz y notas de R-BASE al estado de línea base 10.23.0.1/24.',
    devices: [r, pc],
    links: [lnk('a23-l1', r, 'a23-r-0', pc, 'a23-p-0')],
    zones: [],
  };

  const initial = cloneBundle(solution);
  const initR = initial.devices.find((d) => d.id === 'a23-r1');
  if (initR) {
    initR.interfaces[0].ip = '10.99.99.1'; // Cambio fallido no revertido
    initR.config.notes = 'baseline-id=DIRTY-CHANGE';
  }
  return { solution, initial };
}

// ==========================================================================
// A2.5 — Seguridad FCAPS: Aislar invitados de servidores permitiendo Internet
// ==========================================================================
function buildA25(): { solution: TemplateBundle; initial: TemplateBundle } {
  const r = dev('router', 'a25-r1', 'R-SEC', 440, 220, [
    { id: 'a25-r-inv', name: 'Gi0/0', ip: '10.25.50.1', prefix: 24 },
    { id: 'a25-r-srv', name: 'Gi0/1', ip: '10.25.10.1', prefix: 24 },
    { id: 'a25-r-wan', name: 'Gi0/2', ip: '203.0.113.1', prefix: 30 },
  ]);
  r.config.services.firewallEnabled = true;
  r.config.firewallRules = [
    { id: 'a25-fw1', action: 'deny', protocol: 'any', source: '10.25.50.0/24', destination: '10.25.10.0/24', port: 'any', enabled: true },
    { id: 'a25-fw2', action: 'allow', protocol: 'any', source: '10.25.50.0/24', destination: '203.0.113.2', port: 'any', enabled: true },
  ];

  const inv = dev('pc', 'a25-inv', 'PC-INVITADO', 160, 120, [
    { id: 'a25-i-0', name: 'eth0', ip: '10.25.50.10', prefix: 24, gateway: '10.25.50.1' },
  ]);
  const srv = dev('server', 'a25-srv', 'SRV-INTERNO', 160, 320, [
    { id: 'a25-s-0', name: 'eth0', ip: '10.25.10.10', prefix: 24, gateway: '10.25.10.1' },
  ]);
  const inet = dev('cloud', 'a25-inet', 'INTERNET', 720, 220, [
    { id: 'a25-c-0', name: 'eth0', ip: '203.0.113.2', prefix: 30, gateway: '203.0.113.1' },
  ]);

  const links = [
    lnk('a25-l1', inv, 'a25-i-0', r, 'a25-r-inv'),
    lnk('a25-l2', srv, 'a25-s-0', r, 'a25-r-srv'),
    lnk('a25-l3', r, 'a25-r-wan', inet, 'a25-c-0', 'fiber', 100),
  ];

  const solution: TemplateBundle = {
    id: 'lesson-a2-5',
    name: 'A2.5 — Aislamiento de invitados con salida a Internet',
    description: 'Bloquea acceso de invitados (10.25.50.0/24) a servidores (10.25.10.0/24) permitiendo Internet.',
    devices: [r, inv, srv, inet],
    links,
    zones: [],
  };

  const initial = cloneBundle(solution);
  const initR = initial.devices.find((d) => d.id === 'a25-r1');
  if (initR) {
    initR.config.services.firewallEnabled = false;
    initR.config.firewallRules = [];
  }
  return { solution, initial };
}

const a12 = buildA12();
const a14 = buildA14();
const a16 = buildA16();
const a17 = buildA17();
const a21 = buildA21();
const a23 = buildA23();
const a25 = buildA25();

export const LESSON_LABS_A1: LabScenario[] = [
  {
    id: 'lesson-a1-2',
    title: 'A1.2 — Organización en VLANs (Voz, Datos, Administración)',
    subtitle: 'Crea VLAN 10, 20 y 99 en SW-ORG y asigna cada puerto a su VLAN',
    difficulty: 'Básico',
    duration: '10 min',
    hints: [
      'Crea las VLAN 10 (VOZ), 20 (DATOS) y 99 (ADMIN) en SW-ORG.',
      'Asigna Fa0/1 -> VLAN 10, Fa0/2 -> VLAN 20 y Fa0/3 -> VLAN 99.',
    ],
    initialTopology: a12.initial,
    solution: a12.solution,
    objectives: [
      {
        id: 'a12-vlans',
        title: 'Tres VLANs creadas y asignadas',
        description: 'SW-ORG separa VLAN 10, 20 y 99 en puertos distintos.',
        validate: (ctx) => {
          const sw = findDevice(ctx, 'a12-sw');
          if (!sw) return false;
          const vlanIds = new Set(sw.config.vlans.map((v) => v.id));
          const p1 = sw.interfaces.find((i) => i.id === 'a12-sw-1')?.vlan === 10;
          const p2 = sw.interfaces.find((i) => i.id === 'a12-sw-2')?.vlan === 20;
          const p3 = sw.interfaces.find((i) => i.id === 'a12-sw-3')?.vlan === 99;
          return vlanIds.has(10) && vlanIds.has(20) && vlanIds.has(99) && p1 && p2 && p3;
        },
        diagnose: () => 'Falta crear alguna de las VLAN 10, 20 o 99 o asignarla al puerto correspondiente en SW-ORG.',
      },
    ],
  },
  {
    id: 'lesson-a1-4',
    title: 'A1.4 — Control: Localizar y restablecer enlace caído',
    subtitle: 'Levanta el enlace a14-l2 entre R-CTRL y SRV-CTRL para recuperar el ping',
    difficulty: 'Básico',
    duration: '10 min',
    hints: [
      'Revisa el estado de los enlaces conectados a R-CTRL.',
      'Cambia el enlace a14-l2 a estado up y prueba ping desde PC-CTRL a SRV-CTRL.',
    ],
    initialTopology: a14.initial,
    solution: a14.solution,
    objectives: [
      {
        id: 'a14-link-up',
        title: 'Enlace restaurado y ping exitoso',
        description: 'Todos los enlaces activos y PC-CTRL alcanza a SRV-CTRL.',
        validate: (ctx) =>
          ctx.links.every((l) => l.status === 'up') && pingWorks(ctx, 'a14-pc', 'a14-srv'),
        diagnose: () => 'El enlace entre R-CTRL y SRV-CTRL sigue caído (down), impidiendo el ping.',
      },
    ],
  },
  {
    id: 'lesson-a1-6',
    title: 'A1.6 — Políticas de acceso SSH solo desde Administración',
    subtitle: 'Activa firewall en R-POL permitiendo TCP 22 desde 10.99.0.0/24 y denegando desde 10.20.0.0/24',
    difficulty: 'Intermedio',
    duration: '15 min',
    hints: [
      'Habilita firewallEnabled en R-POL.',
      'Crea regla allow tcp 22 desde 10.99.0.0/24 y deny tcp 22 desde 10.20.0.0/24.',
    ],
    initialTopology: a16.initial,
    solution: a16.solution,
    objectives: [
      {
        id: 'a16-ssh-policy',
        title: 'Política SSH diferenciada por VLAN',
        description: 'Firewall activo permitiendo TCP 22 desde 10.99.0.0/24 y bloqueando 10.20.0.0/24.',
        validate: (ctx) => {
          const r = findDevice(ctx, 'a16-r1');
          if (!r?.config.services.firewallEnabled) return false;
          const allowAdm = r.config.firewallRules.some(
            (ru) => ru.enabled && ru.action === 'allow' && ru.port === '22' && ru.source.includes('10.99.0.'),
          );
          const denyUsr = r.config.firewallRules.some(
            (ru) => ru.enabled && ru.action === 'deny' && ru.port === '22' && ru.source.includes('10.20.0.'),
          );
          return allowAdm && denyUsr && pingWorks(ctx, 'a16-adm', 'a16-srv');
        },
        diagnose: () => 'R-POL no tiene el firewall habilitado con las reglas de allow para Admin (10.99.0.0/24) y deny para Usuarios (10.20.0.0/24).',
      },
    ],
  },
  {
    id: 'lesson-a1-7',
    title: 'A1.7 — Estrategia de redundancia con STP en 3 switches',
    subtitle: 'Habilita STP en SW-CORE, SW-DIST y SW-RESP manteniendo conectividad sin bucle',
    difficulty: 'Intermedio',
    duration: '10 min',
    hints: [
      'Activa STP (stp.enabled = true) en los tres switches L2.',
      'Verifica conectividad entre PC-A y PC-B.',
    ],
    initialTopology: a17.initial,
    solution: a17.solution,
    objectives: [
      {
        id: 'a17-stp-ok',
        title: 'STP convergente sin bucle y ping PC-A ↔ PC-B',
        description: 'Los tres switches ejecutan STP bloqueando el enlace redundante.',
        validate: (ctx) => {
          const switches = ctx.devices.filter((d) => d.type === 'switch-l2');
          if (switches.length !== 3 || !switches.every((s) => s.config.stp?.enabled === true)) {
            return false;
          }
          const stp = computeSpanningTree(ctx.devices, ctx.links);
          return stp.blockedLinkIds.length >= 1 && pingWorks(ctx, 'a17-pc1', 'a17-pc2');
        },
        diagnose: () => 'Al menos un switch tiene STP deshabilitado, dejando activo el bucle L2.',
      },
    ],
  },
  {
    id: 'lesson-a2-1',
    title: 'A2.1 — Gestión de fallas: Reparar máscara y gateway',
    subtitle: 'Corrige la máscara /24 y puerta de enlace 10.21.1.1 en PC-1',
    difficulty: 'Básico',
    duration: '10 min',
    hints: [
      'PC-1 tiene máscara 255.255.255.252 y gateway 10.21.1.99.',
      'Cámbialos a 255.255.255.0 y 10.21.1.1.',
    ],
    initialTopology: a21.initial,
    solution: a21.solution,
    objectives: [
      {
        id: 'a21-fixed',
        title: 'Máscara, gateway y conectividad restaurados',
        description: 'PC-1 y PC-2 se comunican a través de R-GW.',
        validate: (ctx) => {
          const p1 = findDevice(ctx, 'a21-pc1')?.interfaces[0];
          return (
            p1?.mask === '255.255.255.0' &&
            p1?.gateway === '10.21.1.1' &&
            pingWorks(ctx, 'a21-pc1', 'a21-pc2')
          );
        },
        diagnose: () => 'PC-1 mantiene máscara o gateway incorrectos, impidiendo alcanzar a PC-2.',
      },
    ],
  },
  {
    id: 'lesson-a2-3',
    title: 'A2.3 — Gestión de configuración: Reversión a línea base',
    subtitle: 'Revierte la interfaz Gi0/0 de R-BASE a 10.23.0.1/24 (BASE-V1)',
    difficulty: 'Básico',
    duration: '10 min',
    hints: [
      'Un cambio erróneo dejó Gi0/0 de R-BASE en 10.99.99.1.',
      'Revierte la IP a 10.23.0.1 y actualiza la nota a baseline-id=BASE-V1.',
    ],
    initialTopology: a23.initial,
    solution: a23.solution,
    objectives: [
      {
        id: 'a23-revert',
        title: 'Configuración revertida a línea base',
        description: 'R-BASE recupera IP 10.23.0.1 y conectividad con PC-BASE.',
        validate: (ctx) => {
          const r = findDevice(ctx, 'a23-r1');
          return (
            r?.interfaces[0]?.ip === '10.23.0.1' &&
            (r?.config.notes ?? '').includes('baseline-id=BASE-V1') &&
            pingWorks(ctx, 'a23-r1', 'a23-pc')
          );
        },
        diagnose: () => 'R-BASE aún conserva el cambio erróneo (10.99.99.1) sin revertir a BASE-V1.',
      },
    ],
  },
  {
    id: 'lesson-a2-5',
    title: 'A2.5 — Seguridad FCAPS: Aislar invitados de servidores',
    subtitle: 'Bloquea 10.25.50.0/24 → 10.25.10.0/24 y permite Internet en R-SEC',
    difficulty: 'Intermedio',
    duration: '15 min',
    hints: [
      'Activa firewallEnabled en R-SEC.',
      'Agrega regla deny de 10.25.50.0/24 hacia 10.25.10.0/24 y allow hacia Internet (203.0.113.2).',
    ],
    initialTopology: a25.initial,
    solution: a25.solution,
    objectives: [
      {
        id: 'a25-isolate',
        title: 'Invitados aislados de servidores y con Internet',
        description: 'Firewall activo bloqueando 10.25.10.0/24 y permitiendo salida a Internet.',
        validate: (ctx) => {
          const r = findDevice(ctx, 'a25-r1');
          if (!r?.config.services.firewallEnabled) return false;
          const blocksSrv = r.config.firewallRules.some(
            (ru) => ru.enabled && ru.action === 'deny' && ru.source.includes('10.25.50.') && ru.destination.includes('10.25.10.'),
          );
          return blocksSrv && pingWorks(ctx, 'a25-inv', 'a25-inet');
        },
        diagnose: () => 'Falta habilitar el firewall de R-SEC con la regla de bloqueo hacia 10.25.10.0/24 o la salida a Internet.',
      },
    ],
  },
];
