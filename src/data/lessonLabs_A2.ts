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
import { emitLinkDownTrap, pollSnmpDevices, snmpGet } from '../engine/snmpEngine';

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
    latencyMs: 2,
    packetLossPercent: 0,
    bandwidthMbps: 1000,
  };
}

function cloneBundle(bundle: TemplateBundle): TemplateBundle {
  return JSON.parse(JSON.stringify(bundle)) as TemplateBundle;
}

// ==========================================================================
// A3.1 — TMN Elemento de red (NE): IP de gestión y conectividad al gestor
// ==========================================================================
function buildA31(): { solution: TemplateBundle; initial: TemplateBundle } {
  const r = dev('router', 'a31-r1', 'NE-RTR-1', 360, 220, [
    { id: 'a31-r-0', name: 'Gi0/0', ip: '10.31.0.1', prefix: 24 },
  ]);
  r.config.notes = 'tmn-role=NE;mgmt-ip=10.31.0.1';

  const sw = dev('switch-l2', 'a31-sw1', 'NE-SW-1', 560, 220, [
    { id: 'a31-sw-0', name: 'Vlan99', ip: '10.31.0.2', prefix: 24, gateway: '10.31.0.1' },
    { id: 'a31-sw-1', name: 'Gi0/1' },
  ]);
  sw.config.notes = 'tmn-role=NE;mgmt-ip=10.31.0.2';

  const nms = dev('server', 'a31-nms', 'NMS-GESTOR', 160, 220, [
    { id: 'a31-n-0', name: 'eth0', ip: '10.31.0.50', prefix: 24, gateway: '10.31.0.1' },
  ]);

  const links = [
    lnk('a31-l1', nms, 'a31-n-0', r, 'a31-r-0'),
    lnk('a31-l2', r, 'a31-r-0', sw, 'a31-sw-1'),
  ];

  const solution: TemplateBundle = {
    id: 'lesson-a3-1',
    name: 'A3.1 — Elemento de red gestionable (TMN NE)',
    description: 'Asigna IP de gestión 10.31.0.2/24 y rol NE en NE-SW-1.',
    devices: [r, sw, nms],
    links,
    zones: [],
  };

  const initial = cloneBundle(solution);
  const initSw = initial.devices.find((d) => d.id === 'a31-sw1');
  if (initSw) {
    initSw.interfaces[0].ip = undefined;
    initSw.interfaces[0].mask = undefined;
    initSw.config.notes = '';
  }
  return { solution, initial };
}

// ==========================================================================
// A3.2 — TMN Gestión del elemento (EML): Hostname, IP y Syslog activos
// ==========================================================================
function buildA32(): { solution: TemplateBundle; initial: TemplateBundle } {
  const r = dev('router', 'a32-r1', 'EML-RTR-01', 260, 220, [
    { id: 'a32-r-0', name: 'Gi0/0', ip: '10.32.0.1', prefix: 24 },
  ]);
  r.config.hostname = 'EML-RTR-01';
  r.config.services.syslog = { enabled: true, entries: [{ id: 'e1', timestamp: 1, severity: 'info', source: 'EML-RTR-01', message: 'Interface Gi0/0 up' }] };

  const srv = dev('server', 'a32-sys', 'SRV-SYSLOG', 600, 220, [
    { id: 'a32-s-0', name: 'eth0', ip: '10.32.0.50', prefix: 24, gateway: '10.32.0.1' },
  ]);
  srv.config.services.syslog = { enabled: true, entries: [{ id: 'e2', timestamp: 2, severity: 'info', source: 'EML-RTR-01', message: 'Syslog active from 10.32.0.1' }] };

  const solution: TemplateBundle = {
    id: 'lesson-a3-2',
    name: 'A3.2 — Gestión del elemento (Hostname, IP y Syslog)',
    description: 'Configura hostname, IP y Syslog en EML-RTR-01 hacia SRV-SYSLOG.',
    devices: [r, srv],
    links: [lnk('a32-l1', r, 'a32-r-0', srv, 'a32-s-0')],
    zones: [],
  };

  const initial = cloneBundle(solution);
  const initR = initial.devices.find((d) => d.id === 'a32-r1');
  const initS = initial.devices.find((d) => d.id === 'a32-sys');
  if (initR) {
    initR.config.hostname = 'Router';
    initR.config.services.syslog = { enabled: false, entries: [] };
  }
  if (initS) initS.config.services.syslog = { enabled: false, entries: [] };
  return { solution, initial };
}

// ==========================================================================
// A3.3 — TMN Gestión de red (NML): Correlación de alarmas y causa raíz
// ==========================================================================
function buildA33(): { solution: TemplateBundle; initial: TemplateBundle } {
  const core = dev('router', 'a33-core', 'R-CORE', 440, 140, [
    { id: 'a33-c-1', name: 'Gi0/0', ip: '10.33.0.1', prefix: 24 },
  ]);
  core.config.notes = 'root-cause=a33-l1-core-sw';

  const sw = dev('switch-l2', 'a33-sw', 'SW-DIST', 440, 280, [
    { id: 'a33-s-0', name: 'Gi0/1' },
    { id: 'a33-s-1', name: 'Fa0/1' },
    { id: 'a33-s-2', name: 'Fa0/2' },
  ]);
  const pc1 = dev('pc', 'a33-pc1', 'PC-1', 220, 380, [
    { id: 'a33-p1-0', name: 'eth0', ip: '10.33.0.11', prefix: 24, gateway: '10.33.0.1' },
  ]);
  const pc2 = dev('pc', 'a33-pc2', 'PC-2', 660, 380, [
    { id: 'a33-p2-0', name: 'eth0', ip: '10.33.0.12', prefix: 24, gateway: '10.33.0.1' },
  ]);

  const links = [
    lnk('a33-l1', core, 'a33-c-1', sw, 'a33-s-0'),
    lnk('a33-l2', sw, 'a33-s-1', pc1, 'a33-p1-0'),
    lnk('a33-l3', sw, 'a33-s-2', pc2, 'a33-p2-0'),
  ];

  const solution: TemplateBundle = {
    id: 'lesson-a3-3',
    name: 'A3.3 — Gestión de red: Correlación de causa raíz',
    description: 'Identifica el enlace troncal a33-l1 como causa raíz y restablécelo.',
    devices: [core, sw, pc1, pc2],
    links,
    zones: [],
  };

  const initial = cloneBundle(solution);
  initial.links[0].status = 'down'; // Cae troncal -> dispara síntomas en ambos PCs
  const initCore = initial.devices.find((d) => d.id === 'a33-core');
  if (initCore) initCore.config.notes = 'root-cause=unknown';
  return { solution, initial };
}

// ==========================================================================
// A3.4 — TMN Gestión del servicio (SML): Verificación SLA de servicio web
// ==========================================================================
function buildA34(): { solution: TemplateBundle; initial: TemplateBundle } {
  const r = dev('router', 'a34-r1', 'R-SML', 440, 220, [
    { id: 'a34-r-1', name: 'Gi0/0', ip: '10.34.1.1', prefix: 24 },
    { id: 'a34-r-2', name: 'Gi0/1', ip: '10.34.2.1', prefix: 24 },
  ]);
  const usr = dev('pc', 'a34-usr', 'PC-CLIENTE', 160, 220, [
    { id: 'a34-u-0', name: 'eth0', ip: '10.34.1.10', prefix: 24, gateway: '10.34.1.1' },
  ]);
  const web = dev('server', 'a34-web', 'SRV-WEB-SLA', 720, 220, [
    { id: 'a34-w-0', name: 'eth0', ip: '10.34.2.10', prefix: 24, gateway: '10.34.2.1' },
  ]);
  web.config.services.http = { enabled: true, port: 80, title: 'Portal Corporativo SLA', html: '<h1>OK 99.9%</h1>' };

  const l1 = lnk('a34-l1', usr, 'a34-u-0', r, 'a34-r-1');
  const l2 = lnk('a34-l2', r, 'a34-r-2', web, 'a34-w-0');
  l2.latencyMs = 10;
  l2.packetLossPercent = 0;

  const solution: TemplateBundle = {
    id: 'lesson-a3-4',
    name: 'A3.4 — Gestión del servicio (SLA HTTP y latencia)',
    description: 'Servicio HTTP activo con latencia ≤ 50 ms y 0 % pérdida.',
    devices: [r, usr, web],
    links: [l1, l2],
    zones: [],
  };

  const initial = cloneBundle(solution);
  const initWeb = initial.devices.find((d) => d.id === 'a34-web');
  if (initWeb) initWeb.config.services.http.enabled = false;
  initial.links[1].latencyMs = 320;
  initial.links[1].packetLossPercent = 10;
  return { solution, initial };
}

// ==========================================================================
// A4.1 — SNMP: Habilitar agente y validar comunidad
// ==========================================================================
function buildA41(): { solution: TemplateBundle; initial: TemplateBundle } {
  const r = dev('router', 'a41-r1', 'R-SNMP', 280, 220, [
    { id: 'a41-r-0', name: 'Gi0/0', ip: '10.41.0.1', prefix: 24 },
  ]);
  r.config.snmp = { enabled: true, community: 'lab-ro' };

  const nms = dev('server', 'a41-nms', 'NMS-SNMP', 580, 220, [
    { id: 'a41-n-0', name: 'eth0', ip: '10.41.0.50', prefix: 24, gateway: '10.41.0.1' },
  ]);

  const solution: TemplateBundle = {
    id: 'lesson-a4-1',
    name: 'A4.1 — Agente y gestor SNMP con comunidad',
    description: 'Habilita SNMP en R-SNMP con comunidad lab-ro y consulta desde NMS.',
    devices: [r, nms],
    links: [lnk('a41-l1', r, 'a41-r-0', nms, 'a41-n-0')],
    zones: [],
  };

  const initial = cloneBundle(solution);
  const initR = initial.devices.find((d) => d.id === 'a41-r1');
  if (initR) initR.config.snmp = { enabled: false, community: '' };
  return { solution, initial };
}

// ==========================================================================
// A4.2 — MIB: Consultar sysName e ifOperStatus por OID
// ==========================================================================
function buildA42(): { solution: TemplateBundle; initial: TemplateBundle } {
  const r = dev('router', 'a42-r1', 'R-MIB-01', 280, 220, [
    { id: 'a42-r-0', name: 'Gi0/0', ip: '10.42.0.1', prefix: 24 },
  ]);
  r.config.hostname = 'R-MIB-01';
  r.config.snmp = { enabled: true, community: 'mib-ro' };

  const nms = dev('server', 'a42-nms', 'NMS-MIB', 580, 220, [
    { id: 'a42-n-0', name: 'eth0', ip: '10.42.0.50', prefix: 24, gateway: '10.42.0.1' },
  ]);

  const solution: TemplateBundle = {
    id: 'lesson-a4-2',
    name: 'A4.2 — Consultas MIB-II (sysName e ifOperStatus)',
    description: 'Responde OIDs 1.3.6.1.2.1.1.5.0 y 1.3.6.1.2.1.2.2.1.8.1.',
    devices: [r, nms],
    links: [lnk('a42-l1', r, 'a42-r-0', nms, 'a42-n-0')],
    zones: [],
  };

  const initial = cloneBundle(solution);
  const initR = initial.devices.find((d) => d.id === 'a42-r1');
  if (initR) initR.config.snmp = { enabled: false, community: 'wrong' };
  return { solution, initial };
}

// ==========================================================================
// A4.3 — Polling SNMP cada 60 s detectando caída
// ==========================================================================
function buildA43(): { solution: TemplateBundle; initial: TemplateBundle } {
  const r = dev('router', 'a43-r1', 'R-POLL', 280, 220, [
    { id: 'a43-r-0', name: 'Gi0/0', ip: '10.43.0.1', prefix: 24 },
    { id: 'a43-r-1', name: 'Gi0/1', ip: '10.43.1.1', prefix: 24 },
  ]);
  r.config.snmp = { enabled: true, community: 'poll-ro', pollIntervalSeconds: 60 };

  const nms = dev('server', 'a43-nms', 'NMS-POLL', 580, 220, [
    { id: 'a43-n-0', name: 'eth0', ip: '10.43.0.50', prefix: 24, gateway: '10.43.0.1' },
  ]);
  const sw = dev('switch-l2', 'a43-sw', 'SW-REMOTO', 280, 380, [
    { id: 'a43-s-0', name: 'Gi0/1' },
  ]);

  const lNms = lnk('a43-l1', r, 'a43-r-0', nms, 'a43-n-0');
  const lDown = lnk('a43-l2', r, 'a43-r-1', sw, 'a43-s-0');
  lDown.status = 'down'; // Caída que el polling de 60 s debe detectar!

  const solution: TemplateBundle = {
    id: 'lesson-a4-3',
    name: 'A4.3 — Polling SNMP cada 60 s',
    description: 'Configura intervalo de 60 s en R-POLL para detectar la caída de Gi0/1.',
    devices: [r, nms, sw],
    links: [lNms, lDown],
    zones: [],
  };

  const initial = cloneBundle(solution);
  const initR = initial.devices.find((d) => d.id === 'a43-r1');
  if (initR) initR.config.snmp = { enabled: false, community: 'poll-ro', pollIntervalSeconds: 0 };
  return { solution, initial };
}

// ==========================================================================
// A4.4 — Interrupciones (Traps SNMP linkDown)
// ==========================================================================
function buildA44(): { solution: TemplateBundle; initial: TemplateBundle } {
  const r = dev('router', 'a44-r1', 'R-TRAP', 280, 220, [
    { id: 'a44-r-0', name: 'Gi0/0', ip: '10.44.0.1', prefix: 24 },
    { id: 'a44-r-1', name: 'Gi0/1', ip: '10.44.1.1', prefix: 24 },
  ]);
  r.config.hostname = 'R-TRAP';
  r.config.snmp = { enabled: true, community: 'trap-ro', trapsEnabled: true, trapTarget: '10.44.0.50' };

  const nms = dev('server', 'a44-nms', 'NMS-TRAPS', 580, 220, [
    { id: 'a44-n-0', name: 'eth0', ip: '10.44.0.50', prefix: 24, gateway: '10.44.0.1' },
  ]);

  const solution: TemplateBundle = {
    id: 'lesson-a4-4',
    name: 'A4.4 — Traps SNMP (linkDown)',
    description: 'Habilita traps SNMP hacia 10.44.0.50 para registrar eventos linkDown.',
    devices: [r, nms],
    links: [lnk('a44-l1', r, 'a44-r-0', nms, 'a44-n-0')],
    zones: [],
  };

  const initial = cloneBundle(solution);
  const initR = initial.devices.find((d) => d.id === 'a44-r1');
  if (initR) initR.config.snmp = { enabled: true, community: 'trap-ro', trapsEnabled: false, trapTarget: '' };
  return { solution, initial };
}

const a31 = buildA31();
const a32 = buildA32();
const a33 = buildA33();
const a34 = buildA34();
const a41 = buildA41();
const a42 = buildA42();
const a43 = buildA43();
const a44 = buildA44();

export const LESSON_LABS_A2: LabScenario[] = [
  {
    id: 'lesson-a3-1',
    title: 'A3.1 — Elemento de red gestionable (TMN NE)',
    subtitle: 'Configura IP de gestión 10.31.0.2/24 y etiqueta tmn-role=NE en NE-SW-1',
    difficulty: 'Básico',
    duration: '10 min',
    hints: [
      'Asigna 10.31.0.2/24 (gateway 10.31.0.1) a la interfaz de gestión de NE-SW-1.',
      'Agrega tmn-role=NE en las notas de NE-SW-1.',
    ],
    initialTopology: a31.initial,
    solution: a31.solution,
    objectives: [
      {
        id: 'a31-ne',
        title: 'Inventario de gestión y conectividad',
        description: 'NE-SW-1 tiene IP 10.31.0.2 y tmn-role=NE alcanzable desde NMS-GESTOR.',
        validate: (ctx) => {
          const sw = findDevice(ctx, 'a31-sw1');
          return Boolean(
            sw?.interfaces[0]?.ip === '10.31.0.2' &&
            (sw?.config.notes ?? '').includes('tmn-role=NE') &&
            pingWorks(ctx, 'a31-nms', 'a31-sw1'),
          );
        },
        diagnose: () => 'NE-SW-1 no tiene configurada su IP de gestión (10.31.0.2) o rol tmn-role=NE.',
      },
    ],
  },
  {
    id: 'lesson-a3-2',
    title: 'A3.2 — Gestión del elemento (Hostname y Syslog)',
    subtitle: 'Configura hostname EML-RTR-01 y activa Syslog hacia SRV-SYSLOG',
    difficulty: 'Básico',
    duration: '10 min',
    hints: [
      'Cambia el hostname de EML-RTR-01 y activa syslog en ambos equipos.',
    ],
    initialTopology: a32.initial,
    solution: a32.solution,
    objectives: [
      {
        id: 'a32-syslog',
        title: 'Syslog activo con eventos del elemento',
        description: 'EML-RTR-01 y SRV-SYSLOG tienen Syslog habilitado y eventos registrados.',
        validate: (ctx) => {
          const r = findDevice(ctx, 'a32-r1');
          const s = findDevice(ctx, 'a32-sys');
          return Boolean(
            r?.config.hostname === 'EML-RTR-01' &&
            r?.config.services.syslog.enabled &&
            s?.config.services.syslog.enabled &&
            s.config.services.syslog.entries.length >= 1,
          );
        },
        diagnose: () => 'Falta configurar hostname EML-RTR-01 o habilitar Syslog con eventos registrados.',
      },
    ],
  },
  {
    id: 'lesson-a3-3',
    title: 'A3.3 — Gestión de red: Correlación de causa raíz',
    subtitle: 'Identifica a33-l1 como causa raíz y restaura el enlace troncal',
    difficulty: 'Intermedio',
    duration: '10 min',
    hints: [
      'Ambos PCs fallan porque cayó el enlace troncal a33-l1 entre R-CORE y SW-DIST.',
      'Marca root-cause=a33-l1-core-sw en R-CORE y levanta a33-l1 a up.',
    ],
    initialTopology: a33.initial,
    solution: a33.solution,
    objectives: [
      {
        id: 'a33-root',
        title: 'Causa raíz identificada y enlace restaurado',
        description: 'R-CORE registra causa raíz a33-l1 y ambos PCs recuperan ping.',
        validate: (ctx) => {
          const core = findDevice(ctx, 'a33-core');
          return Boolean(
            (core?.config.notes ?? '').includes('root-cause=a33-l1-core-sw') &&
            pingWorks(ctx, 'a33-pc1', 'a33-core') &&
            pingWorks(ctx, 'a33-pc2', 'a33-core'),
          );
        },
        diagnose: () => 'No se ha señalado la causa raíz (a33-l1) o el enlace troncal sigue caído.',
      },
    ],
  },
  {
    id: 'lesson-a3-4',
    title: 'A3.4 — Gestión del servicio (SLA HTTP)',
    subtitle: 'Activa HTTP en SRV-WEB-SLA y cumple latencia ≤ 50 ms / pérdida 0 %',
    difficulty: 'Intermedio',
    duration: '10 min',
    hints: [
      'Habilita HTTP en SRV-WEB-SLA y ajusta el enlace a34-l2 a latencia <= 50 ms y pérdida 0 %.',
    ],
    initialTopology: a34.initial,
    solution: a34.solution,
    objectives: [
      {
        id: 'a34-sla',
        title: 'Servicio web operativo dentro de SLA',
        description: 'HTTP habilitado, latencia ≤ 50 ms, pérdida 0 % y ping exitoso.',
        validate: (ctx) => {
          const web = findDevice(ctx, 'a34-web');
          const l2 = ctx.links.find((l) => l.id === 'a34-l2');
          return Boolean(
            web?.config.services.http.enabled &&
            (l2?.latencyMs ?? 999) <= 50 &&
            (l2?.packetLossPercent ?? 100) === 0 &&
            pingWorks(ctx, 'a34-usr', 'a34-web'),
          );
        },
        diagnose: () => 'El servicio HTTP está apagado o la latencia/pérdida del enlace viola el SLA.',
      },
    ],
  },
  {
    id: 'lesson-a4-1',
    title: 'A4.1 — Agente y comunidad SNMP',
    subtitle: 'Habilita el agente SNMP en R-SNMP con comunidad lab-ro',
    difficulty: 'Básico',
    duration: '10 min',
    hints: [
      'Configura snmp.enabled = true y community = "lab-ro" en R-SNMP.',
    ],
    initialTopology: a41.initial,
    solution: a41.solution,
    objectives: [
      {
        id: 'a41-snmp-get',
        title: 'Consulta SNMP válida con comunidad lab-ro',
        description: 'R-SNMP responde correctamente a snmpGet con comunidad lab-ro.',
        validate: (ctx) => {
          const r = findDevice(ctx, 'a41-r1');
          if (!r) return false;
          const res = snmpGet(r, 'lab-ro', '1.3.6.1.2.1.1.5.0', ctx.links);
          return res.ok;
        },
        diagnose: () => 'R-SNMP no responde a la comunidad "lab-ro" porque el agente está deshabilitado o mal configurado.',
      },
    ],
  },
  {
    id: 'lesson-a4-2',
    title: 'A4.2 — MIB-II: Consultar sysName e ifOperStatus',
    subtitle: 'Habilita SNMP con comunidad mib-ro para leer sysName.0 e ifOperStatus.1',
    difficulty: 'Intermedio',
    duration: '10 min',
    hints: [
      'Activa SNMP en R-MIB-01 con comunidad "mib-ro".',
    ],
    initialTopology: a42.initial,
    solution: a42.solution,
    objectives: [
      {
        id: 'a42-mib',
        title: 'Lectura OID sysName.0 e ifOperStatus.1',
        description: 'OIDs 1.3.6.1.2.1.1.5.0 y 1.3.6.1.2.1.2.2.1.8.1 devuelven valores válidos.',
        validate: (ctx) => {
          const r = findDevice(ctx, 'a42-r1');
          if (!r) return false;
          const sysName = snmpGet(r, 'mib-ro', '1.3.6.1.2.1.1.5.0', ctx.links);
          const ifOper = snmpGet(r, 'mib-ro', '1.3.6.1.2.1.2.2.1.8.1', ctx.links);
          return sysName.ok && sysName.value === 'R-MIB-01' && ifOper.ok && ifOper.value === 1;
        },
        diagnose: () => 'No se pudieron leer los OIDs sysName.0 o ifOperStatus.1 con la comunidad "mib-ro".',
      },
    ],
  },
  {
    id: 'lesson-a4-3',
    title: 'A4.3 — Polling periódico cada 60 s',
    subtitle: 'Habilita polling de 60 s en R-POLL para detectar la interfaz caída Gi0/1',
    difficulty: 'Intermedio',
    duration: '10 min',
    hints: [
      'Activa SNMP con comunidad "poll-ro" y pollIntervalSeconds = 60 en R-POLL.',
    ],
    initialTopology: a43.initial,
    solution: a43.solution,
    objectives: [
      {
        id: 'a43-poll',
        title: 'Sondeo detecta Gi0/1 caída en ciclo de 60 s',
        description: 'pollSnmpDevices detecta a43-r-1 (Gi0/1) caída al cumplirse el intervalo de 60 s.',
        validate: (ctx) => {
          const r = findDevice(ctx, 'a43-r1');
          if (!r || r.config.snmp?.pollIntervalSeconds !== 60) return false;
          const samples = pollSnmpDevices(ctx.devices, ctx.links, 'poll-ro', 60, 60);
          return samples.some((s) => s.deviceId === 'a43-r1' && s.downInterfaces.some((d) => d.name === 'Gi0/1'));
        },
        diagnose: () => 'El agente SNMP o intervalo de 60 s no está habilitado para detectar Gi0/1 caída.',
      },
    ],
  },
  {
    id: 'lesson-a4-4',
    title: 'A4.4 — Traps SNMP (Interrupción linkDown)',
    subtitle: 'Habilita traps SNMP hacia 10.44.0.50 para emitir linkDown al caer interfaz',
    difficulty: 'Intermedio',
    duration: '10 min',
    hints: [
      'Activa trapsEnabled = true y trapTarget = "10.44.0.50" en R-TRAP.',
    ],
    initialTopology: a44.initial,
    solution: a44.solution,
    objectives: [
      {
        id: 'a44-trap',
        title: 'Trap linkDown emitido hacia NMS-TRAPS',
        description: 'emitLinkDownTrap genera notificación con origen R-TRAP, interfaz Gi0/1 y destino 10.44.0.50.',
        validate: (ctx) => {
          const r = findDevice(ctx, 'a44-r1');
          if (!r) return false;
          const trap = emitLinkDownTrap(r, 2, 1000);
          return Boolean(
            trap &&
            trap.trapType === 'linkDown' &&
            trap.targetIp === '10.44.0.50' &&
            trap.interfaceName === 'Gi0/1',
          );
        },
        diagnose: () => 'R-TRAP no tiene trapsEnabled ni trapTarget=10.44.0.50 configurados para emitir linkDown.',
      },
    ],
  },
];
