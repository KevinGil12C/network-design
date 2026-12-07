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
    latencyMs: media === 'fiber' ? 3 : 1,
    packetLossPercent: 0,
    bandwidthMbps: 1000,
  };
}

function cloneBundle(bundle: TemplateBundle): TemplateBundle {
  return JSON.parse(JSON.stringify(bundle)) as TemplateBundle;
}

function parseNotesChannel(notes?: string): number | null {
  const m = (notes ?? '').match(/wifi-channel=(\d+)/i);
  return m ? Number(m[1]) : null;
}

// ==========================================================================
// E4.2 — Planeación de canales Wi-Fi 2.4 GHz (1, 6 y 11)
// ==========================================================================
function buildE42(): { solution: TemplateBundle; initial: TemplateBundle } {
  const sw = dev('switch-poe', 'e42-sw', 'SW-WLAN', 440, 260, [
    { id: 'e42-sw-1', name: 'Fa0/1' },
    { id: 'e42-sw-2', name: 'Fa0/2' },
    { id: 'e42-sw-3', name: 'Fa0/3' },
  ]);
  const ap1 = dev('ap-wifi', 'e42-ap1', 'AP-ZONA-1', 180, 120, [
    { id: 'e42-ap1-0', name: 'eth0', ip: '10.42.0.11', prefix: 24 },
  ]);
  ap1.config.notes = 'wifi-channel=1;band=2.4GHz';

  const ap2 = dev('ap-wifi', 'e42-ap2', 'AP-ZONA-2', 440, 100, [
    { id: 'e42-ap2-0', name: 'eth0', ip: '10.42.0.12', prefix: 24 },
  ]);
  ap2.config.notes = 'wifi-channel=6;band=2.4GHz';

  const ap3 = dev('ap-wifi', 'e42-ap3', 'AP-ZONA-3', 700, 120, [
    { id: 'e42-ap3-0', name: 'eth0', ip: '10.42.0.13', prefix: 24 },
  ]);
  ap3.config.notes = 'wifi-channel=11;band=2.4GHz';

  const links = [
    lnk('e42-l1', ap1, 'e42-ap1-0', sw, 'e42-sw-1'),
    lnk('e42-l2', ap2, 'e42-ap2-0', sw, 'e42-sw-2'),
    lnk('e42-l3', ap3, 'e42-ap3-0', sw, 'e42-sw-3'),
  ];

  const solution: TemplateBundle = {
    id: 'lesson-e4-2',
    name: 'E4.2 — Planeación de canales Wi-Fi 2.4 GHz (1, 6, 11)',
    description: 'Asigna canales no solapados 1, 6 y 11 a tres APs contiguos.',
    devices: [sw, ap1, ap2, ap3],
    links,
    zones: [],
  };

  const initial = cloneBundle(solution);
  for (const d of initial.devices) {
    if (d.type === 'ap-wifi') d.config.notes = 'wifi-channel=1;band=2.4GHz'; // Todos en canal 1 -> interferencia cocanal
  }
  return { solution, initial };
}

// ==========================================================================
// E5.1 — Túnel VPN sitio a sitio cifrado entre dos sedes
// ==========================================================================
function buildE51(): { solution: TemplateBundle; initial: TemplateBundle } {
  const rHq = dev('router', 'e51-hq', 'R-HQ-VPN', 280, 220, [
    { id: 'e51-hq-lan', name: 'Gi0/0', ip: '10.51.1.1', prefix: 24 },
    { id: 'e51-hq-wan', name: 'Gi0/1', ip: '198.51.100.1', prefix: 30 },
  ]);
  rHq.config.notes = 'vpn-ipsec=up;cipher=aes-256-gcm;peer=198.51.100.2';

  const rSuc = dev('router', 'e51-suc', 'R-SUC-VPN', 600, 220, [
    { id: 'e51-suc-wan', name: 'Gi0/0', ip: '198.51.100.2', prefix: 30 },
    { id: 'e51-suc-lan', name: 'Gi0/1', ip: '10.51.2.1', prefix: 24 },
  ]);
  rSuc.config.notes = 'vpn-ipsec=up;cipher=aes-256-gcm;peer=198.51.100.1';

  const pcHq = dev('pc', 'e51-pc1', 'PC-HQ', 100, 220, [
    { id: 'e51-p1-0', name: 'eth0', ip: '10.51.1.10', prefix: 24, gateway: '10.51.1.1' },
  ]);
  const pcSuc = dev('pc', 'e51-pc2', 'PC-SUC', 780, 220, [
    { id: 'e51-p2-0', name: 'eth0', ip: '10.51.2.10', prefix: 24, gateway: '10.51.2.1' },
  ]);

  rHq.config.staticRoutes = [
    { id: 'e51-sr1', destination: '10.51.2.0', prefix: 24, nextHop: '198.51.100.2', metric: 1 },
  ];
  rSuc.config.staticRoutes = [
    { id: 'e51-sr2', destination: '10.51.1.0', prefix: 24, nextHop: '198.51.100.1', metric: 1 },
  ];

  const links = [
    lnk('e51-l1', pcHq, 'e51-p1-0', rHq, 'e51-hq-lan'),
    lnk('e51-l2', rHq, 'e51-hq-wan', rSuc, 'e51-suc-wan', 'fiber', 500),
    lnk('e51-l3', rSuc, 'e51-suc-lan', pcSuc, 'e51-p2-0'),
  ];

  const solution: TemplateBundle = {
    id: 'lesson-e5-1',
    name: 'E5.1 — VPN IPsec sitio a sitio cifrada',
    description: 'Establece túnel VPN cifrado AES-256-GCM y rutas entre HQ y Sucursal.',
    devices: [rHq, rSuc, pcHq, pcSuc],
    links,
    zones: [],
  };

  const initial = cloneBundle(solution);
  const initHq = initial.devices.find((d) => d.id === 'e51-hq');
  const initSuc = initial.devices.find((d) => d.id === 'e51-suc');
  if (initHq) {
    initHq.config.notes = 'vpn-ipsec=down';
    initHq.config.staticRoutes = [];
  }
  if (initSuc) {
    initSuc.config.notes = 'vpn-ipsec=down';
    initSuc.config.staticRoutes = [];
  }
  return { solution, initial };
}

// ==========================================================================
// E5.2 — SD-WAN: Conmutación de voz ante degradación del enlace primario
// ==========================================================================
function buildE52(): { solution: TemplateBundle; initial: TemplateBundle } {
  const edge = dev('router', 'e52-edge', 'SDWAN-EDGE', 260, 220, [
    { id: 'e52-e-lan', name: 'Gi0/0', ip: '10.52.1.1', prefix: 24 },
    { id: 'e52-e-wan1', name: 'Gi0/1', ip: '172.16.1.1', prefix: 30 },
    { id: 'e52-e-wan2', name: 'Gi0/2', ip: '172.16.2.1', prefix: 30 },
  ]);
  edge.config.wanFailover = {
    enabled: true,
    primaryInterfaceId: 'e52-e-wan1',
    backupInterfaceId: 'e52-e-wan2',
  };
  edge.config.notes = 'sdwan-policy=voice-sla:loss<2%,latency<50ms';

  const core = dev('router', 'e52-core', 'SDWAN-HUB', 600, 220, [
    { id: 'e52-c-wan1', name: 'Gi0/0', ip: '172.16.1.2', prefix: 30 },
    { id: 'e52-c-wan2', name: 'Gi0/1', ip: '172.16.2.2', prefix: 30 },
    { id: 'e52-c-lan', name: 'Gi0/2', ip: '10.52.2.1', prefix: 24 },
  ]);

  const phone = dev('voip-phone', 'e52-tel', 'TEL-VOIP', 100, 220, [
    { id: 'e52-t-0', name: 'eth0', ip: '10.52.1.10', prefix: 24, gateway: '10.52.1.1' },
  ]);
  const pbx = dev('server', 'e52-pbx', 'SRV-SIP', 780, 220, [
    { id: 'e52-s-0', name: 'eth0', ip: '10.52.2.10', prefix: 24, gateway: '10.52.2.1' },
  ]);

  edge.config.staticRoutes = [
    { id: 'e52-sr1', destination: '10.52.2.0', prefix: 24, nextHop: '172.16.2.2', metric: 1 },
  ];
  core.config.staticRoutes = [
    { id: 'e52-sr2', destination: '10.52.1.0', prefix: 24, nextHop: '172.16.2.1', metric: 1 },
  ];

  const wan1 = lnk('e52-wan1', edge, 'e52-e-wan1', core, 'e52-c-wan1', 'fiber', 200);
  wan1.latencyMs = 260;
  wan1.packetLossPercent = 0; // Alta latencia (degradado frente a SLA < 50 ms, determinista en test)

  const wan2 = lnk('e52-wan2', edge, 'e52-e-wan2', core, 'e52-c-wan2', 'fiber', 200);
  wan2.latencyMs = 12;
  wan2.packetLossPercent = 0;
  wan2.qos = { enabled: true, voice: true, criticalPorts: [5060] };

  const links = [
    lnk('e52-l-tel', phone, 'e52-t-0', edge, 'e52-e-lan'),
    wan1,
    wan2,
    lnk('e52-l-pbx', core, 'e52-c-lan', pbx, 'e52-s-0'),
  ];

  const solution: TemplateBundle = {
    id: 'lesson-e5-2',
    name: 'E5.2 — Política SD-WAN sensible a degradación',
    description: 'Desvía el tráfico de voz por el enlace sano con failover y QoS habilitados.',
    devices: [edge, core, phone, pbx],
    links,
    zones: [],
  };

  const initial = cloneBundle(solution);
  const initEdge = initial.devices.find((d) => d.id === 'e52-edge');
  if (initEdge) {
    initEdge.config.wanFailover.enabled = false;
    initEdge.config.staticRoutes = [
      { id: 'e52-sr1', destination: '10.52.2.0', prefix: 24, nextHop: '172.16.1.2', metric: 1 },
    ];
  }
  return { solution, initial };
}

// ==========================================================================
// E5.4 — QoS y QoE: Eliminación de pérdida/jitter y priorización de voz
// ==========================================================================
function buildE54(): { solution: TemplateBundle; initial: TemplateBundle } {
  const r1 = dev('router', 'e54-r1', 'R-QOS-1', 300, 220, [
    { id: 'e54-r1-lan', name: 'Gi0/0', ip: '10.54.1.1', prefix: 24 },
    { id: 'e54-r1-wan', name: 'Gi0/1', ip: '10.54.0.1', prefix: 30 },
  ]);
  const r2 = dev('router', 'e54-r2', 'R-QOS-2', 560, 220, [
    { id: 'e54-r2-wan', name: 'Gi0/0', ip: '10.54.0.2', prefix: 30 },
    { id: 'e54-r2-lan', name: 'Gi0/1', ip: '10.54.2.1', prefix: 24 },
  ]);
  r1.config.staticRoutes = [
    { id: 'e54-sr1', destination: '10.54.2.0', prefix: 24, nextHop: '10.54.0.2', metric: 1 },
  ];
  r2.config.staticRoutes = [
    { id: 'e54-sr2', destination: '10.54.1.0', prefix: 24, nextHop: '10.54.0.1', metric: 1 },
  ];

  const tel = dev('voip-phone', 'e54-tel', 'TEL-QOE', 120, 220, [
    { id: 'e54-t-0', name: 'eth0', ip: '10.54.1.10', prefix: 24, gateway: '10.54.1.1' },
  ]);
  const srv = dev('server', 'e54-srv', 'SRV-MEDIA', 740, 220, [
    { id: 'e54-s-0', name: 'eth0', ip: '10.54.2.10', prefix: 24, gateway: '10.54.2.1' },
  ]);

  const wan = lnk('e54-wan', r1, 'e54-r1-wan', r2, 'e54-r2-wan', 'fiber', 150);
  wan.latencyMs = 15;
  wan.packetLossPercent = 0;
  wan.qos = { enabled: true, voice: true, criticalPorts: [5060, 16384] };

  const links = [
    lnk('e54-l1', tel, 'e54-t-0', r1, 'e54-r1-lan'),
    wan,
    lnk('e54-l2', r2, 'e54-r2-lan', srv, 'e54-s-0'),
  ];

  const solution: TemplateBundle = {
    id: 'lesson-e5-4',
    name: 'E5.4 — Calidad de Servicio (QoS) y QoE',
    description: 'Activa QoS de voz sobre el enlace WAN y corrige pérdida/latencia excesiva.',
    devices: [r1, r2, tel, srv],
    links,
    zones: [],
  };

  const initial = cloneBundle(solution);
  const initWan = initial.links.find((l) => l.id === 'e54-wan');
  if (initWan) {
    initWan.latencyMs = 240;
    initWan.packetLossPercent = 12;
    initWan.qos = { enabled: false, voice: false, criticalPorts: [] };
  }
  return { solution, initial };
}

const e42 = buildE42();
const e51 = buildE51();
const e52 = buildE52();
const e54 = buildE54();

export const LESSON_LABS_E3: LabScenario[] = [
  {
    id: 'lesson-e4-2',
    title: 'E4.2 — Planeación de canales Wi-Fi 2.4 GHz (1, 6, 11)',
    subtitle: 'Asigna los tres canales no solapados a AP-ZONA-1, AP-ZONA-2 y AP-ZONA-3',
    difficulty: 'Básico',
    duration: '10 min',
    hints: [
      'En 2.4 GHz los únicos tres canales ortogonales sin traslape son 1, 6 y 11.',
      'Configura wifi-channel=1, wifi-channel=6 y wifi-channel=11 en las notas de los tres APs.',
    ],
    initialTopology: e42.initial,
    solution: e42.solution,
    objectives: [
      {
        id: 'e42-channels',
        title: 'Canales ortogonales 1, 6 y 11',
        description: 'Los tres APs de 2.4 GHz utilizan canales distintos del conjunto {1, 6, 11}.',
        validate: (ctx) => {
          const aps = ctx.devices.filter((d) => d.type === 'ap-wifi');
          if (aps.length !== 3) return false;
          const channels = aps.map((a) => parseNotesChannel(a.config.notes));
          const set = new Set(channels);
          return set.has(1) && set.has(6) && set.has(11);
        },
        diagnose: () => 'Los tres APs en 2.4 GHz deben cubrir los canales no solapados 1, 6 y 11 para evitar interferencia cocanal.',
      },
    ],
  },
  {
    id: 'lesson-e5-1',
    title: 'E5.1 — VPN sitio a sitio cifrada',
    subtitle: 'Activa el túnel cifrado entre R-HQ-VPN y R-SUC-VPN con rutas válidas',
    difficulty: 'Intermedio',
    duration: '15 min',
    hints: [
      'Activa vpn-ipsec=up en ambos routers con cifrado AES-256-GCM.',
      'Agrega rutas estáticas entre 10.51.1.0/24 y 10.51.2.0/24 y verifica ping.',
    ],
    initialTopology: e51.initial,
    solution: e51.solution,
    objectives: [
      {
        id: 'e51-vpn-up',
        title: 'Túnel cifrado activo en ambos extremos',
        description: 'R-HQ-VPN y R-SUC-VPN tienen política VPN cifrada activa.',
        validate: (ctx) => {
          const hq = findDevice(ctx, 'e51-hq')?.config.notes ?? '';
          const suc = findDevice(ctx, 'e51-suc')?.config.notes ?? '';
          return hq.includes('vpn-ipsec=up') && suc.includes('vpn-ipsec=up');
        },
        diagnose: () => 'El túnel VPN cifrado sigue inactivo (vpn-ipsec=down) en al menos una sede.',
      },
      {
        id: 'e51-ping',
        title: 'Conectividad cifrada PC-HQ ↔ PC-SUC',
        description: 'PC-HQ alcanza a PC-SUC a través del túnel entre sedes.',
        validate: (ctx) => pingWorks(ctx, 'e51-pc1', 'e51-pc2'),
        diagnose: () => 'Falta conectividad IP entre PC-HQ y PC-SUC; verifica rutas estáticas por el túnel.',
      },
    ],
  },
  {
    id: 'lesson-e5-2',
    title: 'E5.2 — Política SD-WAN ante degradación de enlace',
    subtitle: 'Activa failover WAN y dirige voz hacia el enlace sano (e52-wan2)',
    difficulty: 'Intermedio',
    duration: '15 min',
    hints: [
      'En SDWAN-EDGE activa wanFailover y apunta la ruta hacia 172.16.2.2 (enlace sano).',
      'Verifica conectividad entre TEL-VOIP y SRV-SIP.',
    ],
    initialTopology: e52.initial,
    solution: e52.solution,
    objectives: [
      {
        id: 'e52-failover',
        title: 'Failover SD-WAN activo hacia enlace sano',
        description: 'SDWAN-EDGE usa wanFailover y enruta hacia 172.16.2.2 (pérdida 0 %).',
        validate: (ctx) => {
          const edge = findDevice(ctx, 'e52-edge');
          const usesHealthyNextHop = edge?.config.staticRoutes.some((r) => r.nextHop === '172.16.2.2') ?? false;
          return Boolean(edge?.config.wanFailover?.enabled && usesHealthyNextHop);
        },
        diagnose: () => 'SDWAN-EDGE sigue enviando el tráfico de voz por el enlace degradado (172.16.1.2) o no tiene failover habilitado.',
      },
      {
        id: 'e52-ping',
        title: 'Conectividad TEL-VOIP ↔ SRV-SIP',
        description: 'TEL-VOIP alcanza a SRV-SIP sin pérdida crítica.',
        validate: (ctx) => pingWorks(ctx, 'e52-tel', 'e52-pbx'),
        diagnose: () => 'TEL-VOIP no logra conectividad con SRV-SIP.',
      },
    ],
  },
  {
    id: 'lesson-e5-4',
    title: 'E5.4 — QoS para voz y mejora de QoE',
    subtitle: 'Habilita QoS de voz y asegura pérdida ≤ 1 % y latencia ≤ 40 ms en el enlace WAN',
    difficulty: 'Intermedio',
    duration: '10 min',
    hints: [
      'Activa QoS con prioridad de voz en el enlace WAN e54-wan.',
      'Asegura que la latencia sea <= 40 ms y la pérdida <= 1 %.',
    ],
    initialTopology: e54.initial,
    solution: e54.solution,
    objectives: [
      {
        id: 'e54-qos',
        title: 'QoS de voz y métricas QoE saludables',
        description: 'Enlace WAN con qos.enabled/voice activos, pérdida ≤ 1 % y latencia ≤ 40 ms.',
        validate: (ctx) => {
          const wan = ctx.links.find((l) => l.id === 'e54-wan');
          if (!wan) return false;
          return Boolean(
            wan.qos?.enabled &&
            wan.qos?.voice &&
            (wan.packetLossPercent ?? 100) <= 1 &&
            (wan.latencyMs ?? 999) <= 40,
          );
        },
        diagnose: () => 'El enlace WAN presenta pérdida/latencia excesiva para QoE aceptable o no tiene QoS de voz habilitado.',
      },
      {
        id: 'e54-ping',
        title: 'Conectividad TEL-QOE ↔ SRV-MEDIA',
        description: 'TEL-QOE alcanza a SRV-MEDIA.',
        validate: (ctx) => pingWorks(ctx, 'e54-tel', 'e54-srv'),
        diagnose: () => 'TEL-QOE no alcanza a SRV-MEDIA.',
      },
    ],
  },
];
