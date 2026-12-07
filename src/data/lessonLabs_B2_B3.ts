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
  accessVlanForEndpoint,
  findDevice,
  hasDenyRule,
  pingBlockedBy,
  pingWorks,
} from '../engine/labEngine';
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
    latencyMs: 2,
    packetLossPercent: 0,
    bandwidthMbps: wireless ? 300 : 1000,
  };
}

function cloneBundle(bundle: TemplateBundle): TemplateBundle {
  return JSON.parse(JSON.stringify(bundle)) as TemplateBundle;
}

// ==========================================================================
// B2.3 — Métricas (latencia, pérdida, jitter y throughput)
// ==========================================================================
function buildB23(): { solution: TemplateBundle; initial: TemplateBundle } {
  const pc = dev('pc', 'b23-pc', 'PC-SONDA', 160, 220, [
    { id: 'b23-pc-0', name: 'eth0', ip: '10.23.0.10', prefix: 24 },
  ]);
  const srv = dev('server', 'b23-srv', 'SRV-DEST', 640, 220, [
    { id: 'b23-srv-0', name: 'eth0', ip: '10.23.0.20', prefix: 24 },
  ]);
  const link = lnk('b23-l1', pc, 'b23-pc-0', srv, 'b23-srv-0');
  link.latencyMs = 8;
  link.packetLossPercent = 0;
  link.bandwidthMbps = 1000;
  const solution: TemplateBundle = {
    id: 'lesson-b2-3',
    name: 'B2.3 — Cumplimiento de métricas SLA',
    description: 'Corrige latencia, pérdida y ancho de banda dentro de umbrales.',
    devices: [pc, srv],
    links: [link],
    zones: [],
  };
  const initial = cloneBundle(solution);
  initial.links[0].latencyMs = 280;
  initial.links[0].packetLossPercent = 18;
  initial.links[0].bandwidthMbps = 10;
  return { solution, initial };
}

// ==========================================================================
// B3.1.1 — Firewall perimetral (LAN, DMZ e Internet)
// ==========================================================================
function buildB311(): { solution: TemplateBundle; initial: TemplateBundle } {
  const fw = dev('firewall', 'b311-fw', 'FW-PERIM', 480, 220, [
    { id: 'b311-fw-in', name: 'inside', ip: '192.168.10.1', prefix: 24 },
    { id: 'b311-fw-dmz', name: 'dmz', ip: '192.168.50.1', prefix: 24 },
    { id: 'b311-fw-out', name: 'outside', ip: '203.0.113.2', prefix: 30 },
  ]);
  fw.config.firewallRules = [
    {
      id: 'b311-deny-wan-lan',
      enabled: true,
      action: 'deny',
      protocol: 'any',
      source: '203.0.113.0/30',
      destination: '192.168.10.0/24',
    },
    {
      id: 'b311-deny-dmz-lan',
      enabled: true,
      action: 'deny',
      protocol: 'any',
      source: '192.168.50.0/24',
      destination: '192.168.10.0/24',
    },
  ];
  const lan = dev('pc', 'b311-lan', 'PC-LAN', 140, 120, [
    { id: 'b311-lan-0', name: 'eth0', ip: '192.168.10.10', prefix: 24, gateway: '192.168.10.1' },
  ]);
  const dmz = dev('web-server', 'b311-dmz', 'WEB-DMZ', 480, 420, [
    { id: 'b311-dmz-0', name: 'eth0', ip: '192.168.50.10', prefix: 24, gateway: '192.168.50.1' },
  ]);
  const wan = dev('cloud', 'b311-wan', 'INTERNET', 820, 120, [
    { id: 'b311-wan-0', name: 'wan0', ip: '203.0.113.1', prefix: 30, gateway: '203.0.113.2' },
  ]);
  const links = [
    lnk('b311-l1', lan, 'b311-lan-0', fw, 'b311-fw-in'),
    lnk('b311-l2', dmz, 'b311-dmz-0', fw, 'b311-fw-dmz'),
    lnk('b311-l3', wan, 'b311-wan-0', fw, 'b311-fw-out'),
  ];
  const solution: TemplateBundle = {
    id: 'lesson-b3-1-1',
    name: 'B3.1.1 — Firewall perimetral LAN/DMZ/WAN',
    description: 'Permite LAN → DMZ y bloquea Internet/DMZ hacia LAN.',
    devices: [fw, lan, dmz, wan],
    links,
    zones: [],
  };
  const initial = cloneBundle(solution);
  const initFw = initial.devices.find((d) => d.id === 'b311-fw');
  if (initFw) initFw.config.firewallRules = [];
  return { solution, initial };
}

// ==========================================================================
// B3.1.2 — Analizador de contenidos
// ==========================================================================
function buildB312(): { solution: TemplateBundle; initial: TemplateBundle } {
  const fw = dev('firewall', 'b312-fw', 'UTM-FILTRO', 460, 220, [
    { id: 'b312-fw-in', name: 'lan', ip: '192.168.12.1', prefix: 24 },
    { id: 'b312-fw-out', name: 'wan', ip: '198.51.100.1', prefix: 24 },
  ]);
  fw.config.notes = 'content-filter=enabled;blocked-categories=streaming,gaming;syslog=on';
  fw.config.firewallRules = [
    {
      id: 'b312-block-cat',
      enabled: true,
      action: 'deny',
      protocol: 'tcp',
      port: '443',
      source: '192.168.12.0/24',
      destination: '198.51.100.50',
    },
  ];
  const pc = dev('pc', 'b312-pc', 'PC-OFICINA', 140, 220, [
    { id: 'b312-pc-0', name: 'eth0', ip: '192.168.12.10', prefix: 24, gateway: '192.168.12.1' },
  ]);
  const site = dev('web-server', 'b312-site', 'SITIO-STREAMING', 780, 220, [
    { id: 'b312-site-0', name: 'eth0', ip: '198.51.100.50', prefix: 24, gateway: '198.51.100.1' },
  ]);
  const links = [
    lnk('b312-l1', pc, 'b312-pc-0', fw, 'b312-fw-in'),
    lnk('b312-l2', fw, 'b312-fw-out', site, 'b312-site-0'),
  ];
  const solution: TemplateBundle = {
    id: 'lesson-b3-1-2',
    name: 'B3.1.2 — Analizador de contenidos web',
    description: 'Bloquea la categoría streaming hacia 198.51.100.50.',
    devices: [fw, pc, site],
    links,
    zones: [],
  };
  const initial = cloneBundle(solution);
  const initFw = initial.devices.find((d) => d.id === 'b312-fw');
  if (initFw) {
    initFw.config.firewallRules = [];
    initFw.config.notes = 'content-filter=disabled';
  }
  return { solution, initial };
}

// ==========================================================================
// B3.1.3 — Políticas de servicios (matriz quién usa qué)
// ==========================================================================
function buildB313(): { solution: TemplateBundle; initial: TemplateBundle } {
  const fw = dev('firewall', 'b313-fw', 'FW-MATRIZ', 460, 220, [
    { id: 'b313-fw-0', name: 'lan', ip: '10.31.1.1', prefix: 24 },
    { id: 'b313-fw-1', name: 'srv', ip: '10.31.2.1', prefix: 24 },
  ]);
  fw.config.firewallRules = [
    {
      id: 'b313-deny-ssh',
      enabled: true,
      action: 'deny',
      protocol: 'tcp',
      port: '22',
      source: '10.31.1.0/24',
      destination: '10.31.2.20',
    },
  ];
  const pc = dev('pc', 'b313-pc', 'PC-VENTAS', 140, 220, [
    { id: 'b313-pc-0', name: 'eth0', ip: '10.31.1.10', prefix: 24, gateway: '10.31.1.1' },
  ]);
  const srv = dev('web-server', 'b313-srv', 'SRV-PORTAL', 780, 220, [
    { id: 'b313-srv-0', name: 'eth0', ip: '10.31.2.20', prefix: 24, gateway: '10.31.2.1' },
  ]);
  const svc = ensureDeviceServices(srv.config.services);
  svc.http = { ...svc.http, enabled: true };
  srv.config.services = svc;
  srv.config.sshEnabled = true;

  const links = [
    lnk('b313-l1', pc, 'b313-pc-0', fw, 'b313-fw-0'),
    lnk('b313-l2', fw, 'b313-fw-1', srv, 'b313-srv-0'),
  ];
  const solution: TemplateBundle = {
    id: 'lesson-b3-1-3',
    name: 'B3.1.3 — Matriz de políticas de servicios',
    description: 'Ventas usa HTTP/ICMP al portal, pero tiene SSH (22) bloqueado.',
    devices: [fw, pc, srv],
    links,
    zones: [],
  };
  const initial = cloneBundle(solution);
  const initFw = initial.devices.find((d) => d.id === 'b313-fw');
  if (initFw) initFw.config.firewallRules = [];
  return { solution, initial };
}

// ==========================================================================
// B3.1.4 — Correlacionador de eventos
// ==========================================================================
function buildB314(): { solution: TemplateBundle; initial: TemplateBundle } {
  const fw = dev('firewall', 'b314-fw', 'FW-BORDE', 240, 220, [
    { id: 'b314-fw-0', name: 'eth0', ip: '10.34.0.1', prefix: 24 },
  ]);
  const srv = dev('server', 'b314-srv', 'SRV-AUTH', 500, 220, [
    { id: 'b314-srv-0', name: 'eth0', ip: '10.34.0.10', prefix: 24 },
  ]);
  const siem = dev('server', 'b314-siem', 'CORRELACIONADOR', 760, 220, [
    { id: 'b314-siem-0', name: 'eth0', ip: '10.34.0.50', prefix: 24 },
  ]);
  const svc = ensureDeviceServices(siem.config.services);
  svc.syslog = { enabled: true, entries: [] };
  siem.config.services = svc;
  siem.config.notes = 'correlated-incident=brute-force-ssh;timeline=fw-allow->srv-fail-x5->fw-block';

  const links = [
    lnk('b314-l1', fw, 'b314-fw-0', srv, 'b314-srv-0'),
    lnk('b314-l2', srv, 'b314-srv-0', siem, 'b314-siem-0'),
  ];
  const solution: TemplateBundle = {
    id: 'lesson-b3-1-4',
    name: 'B3.1.4 — Correlación firewall + servidor',
    description: 'Habilita syslog en el correlacionador y verifica conectividad de eventos.',
    devices: [fw, srv, siem],
    links,
    zones: [],
  };
  const initial = cloneBundle(solution);
  const initSiem = initial.devices.find((d) => d.id === 'b314-siem');
  if (initSiem?.config.services.syslog) initSiem.config.services.syslog.enabled = false;
  return { solution, initial };
}

// ==========================================================================
// B3.2 — Red alambrada voz/datos (VLAN voz, DHCP y QoS)
// ==========================================================================
function buildB32(): { solution: TemplateBundle; initial: TemplateBundle } {
  const sw = dev('switch-poe', 'b32-sw', 'SW-SEDE', 440, 220, [
    { id: 'b32-sw-1', name: 'Fa0/1', mode: 'access', vlan: 10 },
    { id: 'b32-sw-2', name: 'Fa0/2', mode: 'access', vlan: 20 },
    { id: 'b32-sw-u', name: 'Gi0/1', mode: 'trunk' },
  ]);
  sw.config.vlans = [
    { id: 10, name: 'DATOS' },
    { id: 20, name: 'VOZ' },
  ];
  const pc = dev('pc', 'b32-pc', 'PC-SEDE', 140, 140, [
    { id: 'b32-pc-0', name: 'eth0', ip: '192.168.10.10', prefix: 24, gateway: '192.168.10.1' },
  ]);
  const phone = dev('voip-phone', 'b32-phone', 'VOIP-SEDE', 140, 300, [
    { id: 'b32-phone-0', name: 'eth0', ip: '192.168.20.10', prefix: 24, gateway: '192.168.20.1' },
  ]);
  const rtr = dev('router', 'b32-r1', 'R-SEDE', 760, 220, [
    { id: 'b32-r1-0', name: 'Gi0/0', ip: '192.168.20.1', prefix: 24 },
  ]);
  const svc = ensureDeviceServices(rtr.config.services);
  svc.dhcp = {
    enabled: true,
    leases: [],
    pools: [
      {
        id: 'b32-pool-voz',
        name: 'VOZ-20',
        network: '192.168.20.0',
        mask: '255.255.255.0',
        startIp: '192.168.20.10',
        endIp: '192.168.20.100',
        gateway: '192.168.20.1',
        dnsServer: '192.168.20.1',
        enabled: true,
        reservations: [],
      },
    ],
  };
  rtr.config.services = svc;

  const uplink = lnk('b32-lu', sw, 'b32-sw-u', rtr, 'b32-r1-0');
  uplink.qos = { enabled: true, voice: true, criticalPorts: [5060] };
  const links = [
    lnk('b32-l1', pc, 'b32-pc-0', sw, 'b32-sw-1'),
    lnk('b32-l2', phone, 'b32-phone-0', sw, 'b32-sw-2'),
    uplink,
  ];
  const solution: TemplateBundle = {
    id: 'lesson-b3-2',
    name: 'B3.2 — Red alambrada voz y datos',
    description: 'VLAN 20 de voz, DHCP activo y QoS prioritario en el uplink.',
    devices: [sw, pc, phone, rtr],
    links,
    zones: [],
  };
  const initial = cloneBundle(solution);
  const initUplink = initial.links.find((l) => l.id === 'b32-lu');
  if (initUplink) initUplink.qos = { enabled: false, voice: false, criticalPorts: [] };
  const initRtr = initial.devices.find((d) => d.id === 'b32-r1');
  if (initRtr?.config.services.dhcp) initRtr.config.services.dhcp.enabled = false;
  return { solution, initial };
}

// ==========================================================================
// B3.3 — Red inalámbrica voz/datos (SSID corporativo e invitados aislados)
// ==========================================================================
function buildB33(): { solution: TemplateBundle; initial: TemplateBundle } {
  const ap = dev('ap-wifi', 'b33-ap', 'AP-CORP', 460, 220, [
    { id: 'b33-ap-lan', name: 'LAN', ip: '192.168.33.1', prefix: 24 },
    { id: 'b33-ap-w1', name: 'WLAN-CORP', kind: 'wifi', ip: '192.168.33.2', prefix: 24 },
    { id: 'b33-ap-w2', name: 'WLAN-GUEST', kind: 'wifi', ip: '192.168.99.2', prefix: 24 },
  ]);
  ap.config.notes = 'ssid-corp=CORP-VOZ;ssid-guest=INVITADOS;guest-isolation=true';
  const fw = dev('firewall', 'b33-fw', 'FW-WIFI', 760, 220, [
    { id: 'b33-fw-0', name: 'inside', ip: '192.168.33.1', prefix: 24 },
    { id: 'b33-fw-1', name: 'guest', ip: '192.168.99.1', prefix: 24 },
    { id: 'b33-fw-2', name: 'srv', ip: '10.33.0.1', prefix: 24 },
  ]);
  fw.config.firewallRules = [
    {
      id: 'b33-deny-guest',
      enabled: true,
      action: 'deny',
      protocol: 'any',
      source: '192.168.99.0/24',
      destination: '10.33.0.0/24',
    },
  ];
  const guest = dev('smartphone', 'b33-guest', 'MOVIL-INV', 140, 320, [
    { id: 'b33-g-0', name: 'Wi-Fi', kind: 'wifi', ip: '192.168.99.10', prefix: 24, gateway: '192.168.99.1' },
  ]);
  const srv = dev('server', 'b33-srv', 'SRV-INTERNO', 980, 220, [
    { id: 'b33-srv-0', name: 'eth0', ip: '10.33.0.10', prefix: 24, gateway: '10.33.0.1' },
  ]);
  const links = [
    lnk('b33-l1', guest, 'b33-g-0', ap, 'b33-ap-w2', 'auto', true),
    lnk('b33-l2', ap, 'b33-ap-lan', fw, 'b33-fw-1'),
    lnk('b33-l3', fw, 'b33-fw-2', srv, 'b33-srv-0'),
  ];
  const solution: TemplateBundle = {
    id: 'lesson-b3-3',
    name: 'B3.3 — Wi-Fi corporativo e invitados aislados',
    description: 'Bloquea el acceso de invitados Wi-Fi hacia servidores internos.',
    devices: [ap, fw, guest, srv],
    links,
    zones: [],
  };
  const initial = cloneBundle(solution);
  const initFw = initial.devices.find((d) => d.id === 'b33-fw');
  if (initFw) initFw.config.firewallRules = [];
  return { solution, initial };
}

// ==========================================================================
// B3.3b — Pruebas y optimización de B3.2 y B3.3
// ==========================================================================
function buildB33b(): { solution: TemplateBundle; initial: TemplateBundle } {
  const phone = dev('voip-phone', 'b33b-phone', 'VOIP-OPT', 160, 220, [
    { id: 'b33b-p-0', name: 'eth0', ip: '192.168.34.10', prefix: 24, gateway: '192.168.34.1' },
  ]);
  const rtr = dev('router', 'b33b-r1', 'R-OPT', 460, 220, [
    { id: 'b33b-r1-0', name: 'Gi0/0', ip: '192.168.34.1', prefix: 24 },
    { id: 'b33b-r1-1', name: 'Gi0/1', ip: '10.34.1.1', prefix: 24 },
  ]);
  const pbx = dev('server', 'b33b-pbx', 'PBX-OPT', 760, 220, [
    { id: 'b33b-pbx-0', name: 'eth0', ip: '10.34.1.20', prefix: 24, gateway: '10.34.1.1' },
  ]);
  const l1 = lnk('b33b-l1', phone, 'b33b-p-0', rtr, 'b33b-r1-0');
  const l2 = lnk('b33b-l2', rtr, 'b33b-r1-1', pbx, 'b33b-pbx-0');
  l2.qos = { enabled: true, voice: true, criticalPorts: [5060] };
  l2.packetLossPercent = 0;
  l2.latencyMs = 4;
  const solution: TemplateBundle = {
    id: 'lesson-b3-3b',
    name: 'B3.3b — Optimización y pruebas antes/después',
    description: 'Elimina pérdida de paquetes, activa QoS y valida conectividad.',
    devices: [phone, rtr, pbx],
    links: [l1, l2],
    zones: [],
  };
  const initial = cloneBundle(solution);
  initial.links[1].packetLossPercent = 25;
  initial.links[1].qos = { enabled: false, voice: false, criticalPorts: [] };
  return { solution, initial };
}

const b23 = buildB23();
const b311 = buildB311();
const b312 = buildB312();
const b313 = buildB313();
const b314 = buildB314();
const b32 = buildB32();
const b33 = buildB33();
const b33b = buildB33b();

export const LESSON_LABS_B2_B3: LabScenario[] = [
  {
    id: 'lesson-b2-3',
    title: 'B2.3 — Métricas de red contra umbrales',
    subtitle: 'Ajusta latencia (< 50 ms), pérdida (< 1 %) y capacidad (≥ 100 Mbps)',
    difficulty: 'Intermedio',
    duration: '10 min',
    hints: ['Edita el enlace PC-SONDA ↔ SRV-DEST: latencia ≤ 50 ms, pérdida ≤ 1 %, BW ≥ 100 Mbps.'],
    initialTopology: b23.initial,
    solution: b23.solution,
    objectives: [
      {
        id: 'b23-sla',
        title: 'Métricas dentro de umbral SLA',
        description: 'Latencia ≤ 50 ms, pérdida ≤ 1 % y ancho de banda ≥ 100 Mbps.',
        validate: (ctx) => {
          const l = ctx.links[0];
          return Boolean(
            l &&
              (l.latencyMs ?? 999) <= 50 &&
              (l.packetLossPercent ?? 100) <= 1 &&
              (l.bandwidthMbps ?? 0) >= 100,
          );
        },
        diagnose: (ctx) => {
          const l = ctx.links[0];
          return `Métricas fuera de umbral: latencia=${l?.latencyMs}ms, pérdida=${l?.packetLossPercent}%, BW=${l?.bandwidthMbps}Mbps.`;
        },
      },
    ],
  },
  {
    id: 'lesson-b3-1-1',
    title: 'B3.1.1 — Firewall perimetral LAN/DMZ/Internet',
    subtitle: 'Solo pasa el tráfico autorizado hacia la DMZ',
    difficulty: 'Intermedio',
    duration: '15 min',
    hints: ['Bloquea 203.0.113.0/30 → 192.168.10.0/24 y 192.168.50.0/24 → 192.168.10.0/24 en FW-PERIM.'],
    initialTopology: b311.initial,
    solution: b311.solution,
    objectives: [
      {
        id: 'b311-lan-dmz',
        title: 'LAN accede a DMZ',
        description: 'PC-LAN alcanza a WEB-DMZ.',
        validate: (ctx) => pingWorks(ctx, 'b311-lan', 'b311-dmz'),
      },
      {
        id: 'b311-block-lan',
        title: 'Internet y DMZ bloqueados hacia LAN',
        description: 'FW-PERIM bloquea tráfico desde Internet y DMZ hacia 192.168.10.0/24.',
        validate: (ctx) =>
          pingBlockedBy(ctx, 'b311-wan', 'b311-lan', 'b311-fw') &&
          pingBlockedBy(ctx, 'b311-dmz', 'b311-lan', 'b311-fw'),
        diagnose: () => 'FW-PERIM aún permite tráfico entrante desde Internet o DMZ hacia la LAN.',
      },
    ],
  },
  {
    id: 'lesson-b3-1-2',
    title: 'B3.1.2 — Analizador de contenidos web',
    subtitle: 'Bloquea la categoría streaming y registra el bloqueo',
    difficulty: 'Intermedio',
    duration: '15 min',
    hints: ['En UTM-FILTRO agrega una regla deny tcp/443 hacia 198.51.100.50.'],
    initialTopology: b312.initial,
    solution: b312.solution,
    objectives: [
      {
        id: 'b312-filter',
        title: 'Categoría streaming bloqueada',
        description: 'UTM-FILTRO bloquea acceso hacia SITIO-STREAMING (198.51.100.50).',
        validate: (ctx) => {
          const fw = findDevice(ctx, 'b312-fw');
          return Boolean(
            fw?.config.firewallRules.some(
              (r) => r.enabled && r.action === 'deny' && r.destination === '198.51.100.50',
            ),
          );
        },
        diagnose: () => 'UTM-FILTRO no tiene activa ninguna regla deny contra 198.51.100.50.',
      },
    ],
  },
  {
    id: 'lesson-b3-1-3',
    title: 'B3.1.3 — Matriz de políticas de servicios',
    subtitle: 'Asegura que Ventas solo acceda a HTTP y no a SSH (22)',
    difficulty: 'Intermedio',
    duration: '15 min',
    hints: ['En FW-MATRIZ bloquea TCP puerto 22 de 10.31.1.0/24 hacia 10.31.2.20.'],
    initialTopology: b313.initial,
    solution: b313.solution,
    objectives: [
      {
        id: 'b313-matrix',
        title: 'Política SSH bloqueada y portal alcanzable',
        description: 'FW-MATRIZ bloquea TCP 22 hacia SRV-PORTAL mientras permite conectividad general.',
        validate: (ctx) =>
          hasDenyRule(findDevice(ctx, 'b313-fw'), '10.31.1.0/24', '10.31.2.20', 'tcp') &&
          Boolean(
            findDevice(ctx, 'b313-fw')?.config.firewallRules.some((r) => r.enabled && r.port === '22'),
          ) &&
          pingWorks(ctx, 'b313-pc', 'b313-srv'),
        diagnose: () => 'Falta la regla deny TCP puerto 22 en FW-MATRIZ de 10.31.1.0/24 a 10.31.2.20.',
      },
    ],
  },
  {
    id: 'lesson-b3-1-4',
    title: 'B3.1.4 — Correlacionador de eventos',
    subtitle: 'Activa syslog en el correlacionador para unir eventos',
    difficulty: 'Intermedio',
    duration: '10 min',
    hints: ['Activa syslog en CORRELACIONADOR (Servicios → Syslog).'],
    initialTopology: b314.initial,
    solution: b314.solution,
    objectives: [
      {
        id: 'b314-siem',
        title: 'Correlacionador syslog activo',
        description: 'CORRELACIONADOR recibe eventos de FW-BORDE y SRV-AUTH.',
        validate: (ctx) =>
          Boolean(findDevice(ctx, 'b314-siem')?.config.services.syslog.enabled) &&
          pingWorks(ctx, 'b314-fw', 'b314-siem'),
        diagnose: () => 'El servicio Syslog de CORRELACIONADOR está desactivado.',
      },
    ],
  },
  {
    id: 'lesson-b3-2',
    title: 'B3.2 — Red alambrada voz/datos',
    subtitle: 'Activa DHCP de voz y QoS prioritario en el uplink',
    difficulty: 'Intermedio',
    duration: '15 min',
    hints: ['Habilita DHCP en R-SEDE y activa QoS de voz en el uplink SW-SEDE ↔ R-SEDE.'],
    initialTopology: b32.initial,
    solution: b32.solution,
    objectives: [
      {
        id: 'b32-voz',
        title: 'VLAN 20, DHCP y QoS activos',
        description: 'VOIP-SEDE en VLAN 20, DHCP de R-SEDE encendido y QoS de voz activo.',
        validate: (ctx) => {
          const uplink = ctx.links.find((l) => l.id === 'b32-lu');
          const rtr = findDevice(ctx, 'b32-r1');
          return (
            accessVlanForEndpoint(ctx, 'b32-phone') === 20 &&
            Boolean(rtr?.config.services.dhcp.enabled) &&
            Boolean(uplink?.qos?.enabled && uplink.qos.voice)
          );
        },
        diagnose: () => 'Falta activar DHCP en R-SEDE o QoS de voz en el uplink SW-SEDE ↔ R-SEDE.',
      },
    ],
  },
  {
    id: 'lesson-b3-3',
    title: 'B3.3 — Red inalámbrica voz/datos',
    subtitle: 'Aísla el SSID de invitados frente a servidores internos',
    difficulty: 'Intermedio',
    duration: '15 min',
    hints: ['En FW-WIFI agrega una regla deny de 192.168.99.0/24 hacia 10.33.0.0/24.'],
    initialTopology: b33.initial,
    solution: b33.solution,
    objectives: [
      {
        id: 'b33-guest-isolated',
        title: 'Invitados Wi-Fi aislados de servidores internos',
        description: 'FW-WIFI bloquea 192.168.99.0/24 → 10.33.0.0/24.',
        validate: (ctx) => pingBlockedBy(ctx, 'b33-guest', 'b33-srv', 'b33-fw'),
        diagnose: () => 'MOVIL-INV aún puede alcanzar SRV-INTERNO; agrega la regla deny en FW-WIFI.',
      },
    ],
  },
  {
    id: 'lesson-b3-3b',
    title: 'B3.3b — Pruebas y optimización',
    subtitle: 'Reduce pérdida de paquetes y activa QoS en el enlace hacia PBX',
    difficulty: 'Intermedio',
    duration: '10 min',
    hints: ['En el enlace R-OPT ↔ PBX-OPT baja la pérdida a 0 % y activa QoS de voz.'],
    initialTopology: b33b.initial,
    solution: b33b.solution,
    objectives: [
      {
        id: 'b33b-optimized',
        title: 'Enlace optimizado sin pérdida y con QoS',
        description: 'Pérdida ≤ 1 %, QoS de voz activo y ping VOIP-OPT → PBX-OPT exitoso.',
        validate: (ctx) => {
          const l2 = ctx.links.find((l) => l.id === 'b33b-l2');
          return Boolean(
            l2 &&
              (l2.packetLossPercent ?? 100) <= 1 &&
              l2.qos?.enabled &&
              l2.qos.voice &&
              pingWorks(ctx, 'b33b-phone', 'b33b-pbx'),
          );
        },
        diagnose: () => 'El enlace R-OPT ↔ PBX-OPT aún tiene 25 % de pérdida o falta QoS de voz.',
      },
    ],
  },
];
