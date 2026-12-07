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
import { detectNetworkAlerts } from '../engine/alertEngine';
import {
  accessVlanForEndpoint,
  findDevice,
  hasDenyRule,
  hasInterfaceConfig,
  hasTrunkInterface,
  hasVlan,
  isTrunkBetween,
  linkIsUp,
  pingBlockedBy,
  pingWorks,
  pingWithLinksDown,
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
    latencyMs: 1,
    packetLossPercent: 0,
    bandwidthMbps: 1000,
  };
}

function cloneBundle(bundle: TemplateBundle): TemplateBundle {
  return JSON.parse(JSON.stringify(bundle)) as TemplateBundle;
}

// ==========================================================================
// B1.1.1 — Arquitectura voz y datos en VLAN separadas
// ==========================================================================
function buildB111(): { solution: TemplateBundle; initial: TemplateBundle } {
  const sw = dev('switch-poe', 'b111-sw', 'SW-POE-ACCESO', 460, 220, [
    { id: 'b111-sw-1', name: 'Fa0/1', mode: 'access', vlan: 10 },
    { id: 'b111-sw-2', name: 'Fa0/2', mode: 'access', vlan: 20 },
    { id: 'b111-sw-g', name: 'Gi0/1', mode: 'trunk' },
  ]);
  sw.config.vlans = [
    { id: 10, name: 'DATOS' },
    { id: 20, name: 'VOZ' },
  ];
  const rtr = dev('router', 'b111-r1', 'R1-INTERVLAN', 760, 220, [
    { id: 'b111-r1-10', name: 'Gi0/0.10', ip: '192.168.10.1', prefix: 24, vlan: 10 },
    { id: 'b111-r1-20', name: 'Gi0/0.20', ip: '192.168.20.1', prefix: 24, vlan: 20 },
  ]);
  const pc = dev('pc', 'b111-pc', 'PC-DATOS', 140, 140, [
    { id: 'b111-pc-eth0', name: 'eth0', ip: '192.168.10.10', prefix: 24, gateway: '192.168.10.1' },
  ]);
  const phone = dev('voip-phone', 'b111-phone', 'TEL-VOZ', 140, 320, [
    { id: 'b111-phone-eth0', name: 'eth0', ip: '192.168.20.10', prefix: 24, gateway: '192.168.20.1' },
  ]);
  const links = [
    lnk('b111-l1', pc, 'b111-pc-eth0', sw, 'b111-sw-1'),
    lnk('b111-l2', phone, 'b111-phone-eth0', sw, 'b111-sw-2'),
    lnk('b111-l3', sw, 'b111-sw-g', rtr, 'b111-r1-10'),
  ];
  const solution: TemplateBundle = {
    id: 'lesson-b1-1-1',
    name: 'B1.1.1 — Arquitectura voz y datos',
    description: 'Separa PC-DATOS (VLAN 10) y TEL-VOZ (VLAN 20) en el switch PoE.',
    devices: [sw, rtr, pc, phone],
    links,
    zones: [],
  };
  const initial = cloneBundle(solution);
  const initSw = initial.devices.find((d) => d.id === 'b111-sw');
  if (initSw) initSw.interfaces[1].vlan = 10; // Teléfono en VLAN de datos por error
  return { solution, initial };
}

// ==========================================================================
// B1.1.4 — Diseño físico en Rack 42U
// ==========================================================================
function buildB114(): { solution: TemplateBundle; initial: TemplateBundle } {
  const ups = dev('ups', 'b114-ups', 'UPS-2U', 200, 200, []);
  ups.rack = { position: 1, units: 2 };
  const sw = dev('switch-l2', 'b114-sw', 'SW-TOR', 440, 200, [
    { id: 'b114-sw-1', name: 'Gi0/1', mode: 'access', vlan: 1 },
  ]);
  sw.rack = { position: 4, units: 1 };
  const srv = dev('server', 'b114-srv', 'SRV-APP-2U', 680, 200, [
    { id: 'b114-srv-0', name: 'eth0', ip: '192.168.1.10', prefix: 24 },
  ]);
  srv.rack = { position: 6, units: 2 };
  const solution: TemplateBundle = {
    id: 'lesson-b1-1-4',
    name: 'B1.1.4 — Montaje físico en Rack 42U',
    description: 'Ubica UPS, switch y servidor en el rack sin traslapes dentro de 1..42U.',
    devices: [ups, sw, srv],
    links: [lnk('b114-l1', srv, 'b114-srv-0', sw, 'b114-sw-1')],
    zones: [],
  };
  const initial = cloneBundle(solution);
  const initSw = initial.devices.find((d) => d.id === 'b114-sw');
  if (initSw) initSw.rack = { position: 2, units: 1 }; // Traslapa con UPS (U1-U2)!
  return { solution, initial };
}

// ==========================================================================
// B1.1.5 — Matriz de pruebas y documentación
// ==========================================================================
function buildB115(): { solution: TemplateBundle; initial: TemplateBundle } {
  const pc = dev('pc', 'b115-pc', 'PC-TEST', 160, 220, [
    { id: 'b115-pc-eth0', name: 'eth0', ip: '10.15.1.10', prefix: 24, gateway: '10.15.1.1' },
  ]);
  const rtr = dev('router', 'b115-r1', 'R-TEST', 460, 220, [
    { id: 'b115-r1-0', name: 'Gi0/0', ip: '10.15.1.1', prefix: 24 },
    { id: 'b115-r1-1', name: 'Gi0/1', ip: '10.15.2.1', prefix: 24 },
  ]);
  const srv = dev('web-server', 'b115-srv', 'SRV-DOC', 760, 220, [
    { id: 'b115-srv-0', name: 'eth0', ip: '10.15.2.20', prefix: 24, gateway: '10.15.2.1' },
  ]);
  const links = [
    lnk('b115-l1', pc, 'b115-pc-eth0', rtr, 'b115-r1-0'),
    lnk('b115-l2', rtr, 'b115-r1-1', srv, 'b115-srv-0'),
  ];
  const solution: TemplateBundle = {
    id: 'lesson-b1-1-5',
    name: 'B1.1.5 — Matriz de pruebas de conectividad',
    description: 'Verifica conectividad extremo a extremo para documentar el informe.',
    devices: [pc, rtr, srv],
    links,
    zones: [],
  };
  const initial = cloneBundle(solution);
  const initL2 = initial.links.find((l) => l.id === 'b115-l2');
  if (initL2) initL2.status = 'down';
  return { solution, initial };
}

// ==========================================================================
// B1.1.6 — Implementación por fases con reversión
// ==========================================================================
function buildB116(): { solution: TemplateBundle; initial: TemplateBundle } {
  const r1 = dev('router', 'b116-r1', 'R-PROD', 460, 220, [
    { id: 'b116-r1-0', name: 'Gi0/0', ip: '172.16.16.1', prefix: 24 },
  ]);
  r1.config.notes = 'baseline=v1.0;change=safe';
  const pc = dev('pc', 'b116-pc', 'PC-OPER', 160, 220, [
    { id: 'b116-pc-0', name: 'eth0', ip: '172.16.16.10', prefix: 24, gateway: '172.16.16.1' },
  ]);
  const links = [lnk('b116-l1', pc, 'b116-pc-0', r1, 'b116-r1-0')];
  const solution: TemplateBundle = {
    id: 'lesson-b1-1-6',
    name: 'B1.1.6 — Despliegue por fases y reversión',
    description: 'Restaura la configuración base estable tras un cambio fallido.',
    devices: [r1, pc],
    links,
    zones: [],
  };
  const initial = cloneBundle(solution);
  const initR1 = initial.devices.find((d) => d.id === 'b116-r1');
  if (initR1) {
    initR1.interfaces[0].ip = '172.16.99.1'; // Cambio erróneo sin revertir
    initR1.config.notes = 'baseline=v1.0;change=broken';
  }
  return { solution, initial };
}

// ==========================================================================
// B1.1.7 — Monitoreo: detectar y resolver una falla provocada
// ==========================================================================
function buildB117(): { solution: TemplateBundle; initial: TemplateBundle } {
  const pc1 = dev('pc', 'b117-pc1', 'PC-MON-1', 160, 220, [
    { id: 'b117-pc1-0', name: 'eth0', ip: '192.168.70.10', prefix: 24 },
  ]);
  const sw = dev('switch-l2', 'b117-sw', 'SW-MON', 460, 220, [
    { id: 'b117-sw-1', name: 'Fa0/1', mode: 'access', vlan: 1 },
    { id: 'b117-sw-2', name: 'Fa0/2', mode: 'access', vlan: 1 },
  ]);
  const pc2 = dev('pc', 'b117-pc2', 'PC-MON-2', 760, 220, [
    { id: 'b117-pc2-0', name: 'eth0', ip: '192.168.70.20', prefix: 24 },
  ]);
  const links = [
    lnk('b117-l1', pc1, 'b117-pc1-0', sw, 'b117-sw-1'),
    lnk('b117-l2', sw, 'b117-sw-2', pc2, 'b117-pc2-0'),
  ];
  const solution: TemplateBundle = {
    id: 'lesson-b1-1-7',
    name: 'B1.1.7 — Monitoreo y atención de alertas',
    description: 'Elimina alertas de conflicto IP y enlaces caídos.',
    devices: [pc1, sw, pc2],
    links,
    zones: [],
  };
  const initial = cloneBundle(solution);
  const initPc2 = initial.devices.find((d) => d.id === 'b117-pc2');
  if (initPc2) initPc2.interfaces[0].ip = '192.168.70.10'; // Conflicto IP intencional!
  return { solution, initial };
}

// ==========================================================================
// B1.2.2 — Capa de Acceso (puertos access y trunk)
// ==========================================================================
function buildB122(): { solution: TemplateBundle; initial: TemplateBundle } {
  const sw1 = dev('switch-l2', 'b122-sw1', 'SW-ACC-1', 340, 220, [
    { id: 'b122-sw1-1', name: 'Fa0/1', mode: 'access', vlan: 30 },
    { id: 'b122-sw1-t', name: 'Gi0/1', mode: 'trunk' },
  ]);
  const sw2 = dev('switch-l2', 'b122-sw2', 'SW-ACC-2', 620, 220, [
    { id: 'b122-sw2-1', name: 'Fa0/1', mode: 'access', vlan: 30 },
    { id: 'b122-sw2-t', name: 'Gi0/1', mode: 'trunk' },
  ]);
  for (const s of [sw1, sw2]) s.config.vlans = [{ id: 30, name: 'VENTAS' }];
  const pc1 = dev('pc', 'b122-pc1', 'PC-V1', 120, 220, [
    { id: 'b122-pc1-0', name: 'eth0', ip: '10.30.0.10', prefix: 24 },
  ]);
  const pc2 = dev('pc', 'b122-pc2', 'PC-V2', 840, 220, [
    { id: 'b122-pc2-0', name: 'eth0', ip: '10.30.0.20', prefix: 24 },
  ]);
  const links = [
    lnk('b122-l1', pc1, 'b122-pc1-0', sw1, 'b122-sw1-1'),
    lnk('b122-lt', sw1, 'b122-sw1-t', sw2, 'b122-sw2-t'),
    lnk('b122-l2', sw2, 'b122-sw2-1', pc2, 'b122-pc2-0'),
  ];
  const solution: TemplateBundle = {
    id: 'lesson-b1-2-2',
    name: 'B1.2.2 — Capa de Acceso (VLAN 30)',
    description: 'Alinea puertos access y trunk extremo a extremo.',
    devices: [sw1, sw2, pc1, pc2],
    links,
    zones: [],
  };
  const initial = cloneBundle(solution);
  const initSw2 = initial.devices.find((d) => d.id === 'b122-sw2');
  if (initSw2) initSw2.interfaces[0].vlan = 1; // Puerto en VLAN 1 por error
  return { solution, initial };
}

// ==========================================================================
// B1.2.3 — Capa de Distribución (inter-VLAN + filtrado)
// ==========================================================================
function buildB123(): { solution: TemplateBundle; initial: TemplateBundle } {
  const rtr = dev('router', 'b123-r1', 'DIST-L3', 480, 220, [
    { id: 'b123-r1-10', name: 'Gi0/0', ip: '10.10.0.1', prefix: 24 },
    { id: 'b123-r1-20', name: 'Gi0/1', ip: '10.20.0.1', prefix: 24 },
    { id: 'b123-r1-30', name: 'Gi0/2', ip: '10.30.0.1', prefix: 24 },
  ]);
  rtr.config.services.firewallEnabled = true;
  rtr.config.firewallRules = [
    {
      id: 'b123-deny-guest',
      enabled: true,
      action: 'deny',
      protocol: 'icmp',
      source: '10.20.0.0/24',
      destination: '10.30.0.0/24',
    },
  ];
  const pcAdmin = dev('pc', 'b123-admin', 'PC-ADMIN', 160, 120, [
    { id: 'b123-admin-0', name: 'eth0', ip: '10.10.0.10', prefix: 24, gateway: '10.10.0.1' },
  ]);
  const pcGuest = dev('pc', 'b123-guest', 'PC-INVITADO', 160, 320, [
    { id: 'b123-guest-0', name: 'eth0', ip: '10.20.0.10', prefix: 24, gateway: '10.20.0.1' },
  ]);
  const srv = dev('server', 'b123-srv', 'SRV-FINANZAS', 800, 220, [
    { id: 'b123-srv-0', name: 'eth0', ip: '10.30.0.50', prefix: 24, gateway: '10.30.0.1' },
  ]);
  const links = [
    lnk('b123-l1', pcAdmin, 'b123-admin-0', rtr, 'b123-r1-10'),
    lnk('b123-l2', pcGuest, 'b123-guest-0', rtr, 'b123-r1-20'),
    lnk('b123-l3', rtr, 'b123-r1-30', srv, 'b123-srv-0'),
  ];
  const solution: TemplateBundle = {
    id: 'lesson-b1-2-3',
    name: 'B1.2.3 — Capa de Distribución y filtrado',
    description: 'Permite Admin → Finanzas y bloquea Invitados → Finanzas.',
    devices: [rtr, pcAdmin, pcGuest, srv],
    links,
    zones: [],
  };
  const initial = cloneBundle(solution);
  const initRtr = initial.devices.find((d) => d.id === 'b123-r1');
  if (initRtr) initRtr.config.firewallRules = [];
  return { solution, initial };
}

// ==========================================================================
// B1.2.4 — Capa de Núcleo (rutas redundantes OSPF)
// ==========================================================================
function buildB124(): { solution: TemplateBundle; initial: TemplateBundle } {
  const c1 = dev('router', 'b124-c1', 'CORE-1', 340, 120, [
    { id: 'b124-c1-lan', name: 'Gi0/0', ip: '10.1.0.1', prefix: 24 },
    { id: 'b124-c1-c2', name: 'Gi0/1', ip: '172.16.1.1', prefix: 30 },
    { id: 'b124-c1-c3', name: 'Gi0/2', ip: '172.16.2.1', prefix: 30 },
  ]);
  const c2 = dev('router', 'b124-c2', 'CORE-2', 660, 120, [
    { id: 'b124-c2-c1', name: 'Gi0/0', ip: '172.16.1.2', prefix: 30 },
    { id: 'b124-c2-c3', name: 'Gi0/1', ip: '172.16.3.1', prefix: 30 },
    { id: 'b124-c2-lan', name: 'Gi0/2', ip: '10.2.0.1', prefix: 24 },
  ]);
  const c3 = dev('router', 'b124-c3', 'CORE-3', 500, 320, [
    { id: 'b124-c3-c1', name: 'Gi0/0', ip: '172.16.2.2', prefix: 30 },
    { id: 'b124-c3-c2', name: 'Gi0/1', ip: '172.16.3.2', prefix: 30 },
  ]);
  c1.config.ospf = { enabled: true, processId: 1, area: 0, networks: ['10.1.0.0/24', '172.16.1.0/30', '172.16.2.0/30'] };
  c2.config.ospf = { enabled: true, processId: 1, area: 0, networks: ['10.2.0.0/24', '172.16.1.0/30', '172.16.3.0/30'] };
  c3.config.ospf = { enabled: true, processId: 1, area: 0, networks: ['172.16.2.0/30', '172.16.3.0/30'] };

  const pc1 = dev('pc', 'b124-pc1', 'PC-SEDE-1', 120, 120, [
    { id: 'b124-pc1-0', name: 'eth0', ip: '10.1.0.10', prefix: 24, gateway: '10.1.0.1' },
  ]);
  const pc2 = dev('pc', 'b124-pc2', 'PC-SEDE-2', 880, 120, [
    { id: 'b124-pc2-0', name: 'eth0', ip: '10.2.0.10', prefix: 24, gateway: '10.2.0.1' },
  ]);
  const links = [
    lnk('b124-l-p1', pc1, 'b124-pc1-0', c1, 'b124-c1-lan'),
    lnk('b124-l-p2', pc2, 'b124-pc2-0', c2, 'b124-c2-lan'),
    lnk('b124-l-12', c1, 'b124-c1-c2', c2, 'b124-c2-c1', 'fiber'),
    lnk('b124-l-13', c1, 'b124-c1-c3', c3, 'b124-c3-c1', 'fiber'),
    lnk('b124-l-23', c2, 'b124-c2-c3', c3, 'b124-c3-c2', 'fiber'),
  ];
  const solution: TemplateBundle = {
    id: 'lesson-b1-2-4',
    name: 'B1.2.4 — Núcleo redundante OSPF',
    description: 'Triángulo de núcleo OSPF con conmutación automática ante caída.',
    devices: [c1, c2, c3, pc1, pc2],
    links,
    zones: [],
  };
  const initial = cloneBundle(solution);
  const initL13 = initial.links.find((l) => l.id === 'b124-l-13');
  if (initL13) initL13.status = 'down';
  return { solution, initial };
}

// ==========================================================================
// B1.2.5 — Soporte IoT sin afectar voz
// ==========================================================================
function buildB125(): { solution: TemplateBundle; initial: TemplateBundle } {
  const sw = dev('switch-poe', 'b125-sw', 'SW-PISO', 460, 220, [
    { id: 'b125-sw-1', name: 'Fa0/1', mode: 'access', vlan: 20 },
    { id: 'b125-sw-2', name: 'Fa0/2', mode: 'access', vlan: 40 },
    { id: 'b125-sw-u', name: 'Gi0/1', mode: 'trunk' },
  ]);
  sw.config.vlans = [
    { id: 20, name: 'VOZ' },
    { id: 40, name: 'IOT' },
  ];
  const phone = dev('voip-phone', 'b125-phone', 'TEL-VOZ', 160, 140, [
    { id: 'b125-phone-0', name: 'eth0', ip: '192.168.20.10', prefix: 24, gateway: '192.168.20.1' },
  ]);
  const cam = dev('ip-camera', 'b125-iot', 'SENSOR-IOT', 160, 320, [
    { id: 'b125-iot-0', name: 'eth0', ip: '192.168.40.10', prefix: 24, gateway: '192.168.40.1' },
  ]);
  const rtr = dev('router', 'b125-r1', 'R-CORE', 760, 220, [
    { id: 'b125-r1-0', name: 'Gi0/0', ip: '192.168.20.1', prefix: 24 },
  ]);
  const uplink = lnk('b125-lu', sw, 'b125-sw-u', rtr, 'b125-r1-0');
  uplink.qos = { enabled: true, voice: true, criticalPorts: [5060] };
  const links = [
    lnk('b125-l1', phone, 'b125-phone-0', sw, 'b125-sw-1'),
    lnk('b125-l2', cam, 'b125-iot-0', sw, 'b125-sw-2'),
    uplink,
  ];
  const solution: TemplateBundle = {
    id: 'lesson-b1-2-5',
    name: 'B1.2.5 — Integración IoT sin afectar voz',
    description: 'Separa IoT en VLAN 40 y protege voz con QoS en el uplink.',
    devices: [sw, phone, cam, rtr],
    links,
    zones: [],
  };
  const initial = cloneBundle(solution);
  const initSw = initial.devices.find((d) => d.id === 'b125-sw');
  if (initSw) initSw.interfaces[1].vlan = 20; // IoT metido en VLAN de voz!
  const initUplink = initial.links.find((l) => l.id === 'b125-lu');
  if (initUplink) initUplink.qos = { enabled: false, voice: false, criticalPorts: [] };
  return { solution, initial };
}

const b111 = buildB111();
const b114 = buildB114();
const b115 = buildB115();
const b116 = buildB116();
const b117 = buildB117();
const b122 = buildB122();
const b123 = buildB123();
const b124 = buildB124();
const b125 = buildB125();

const b111Objectives: LabObjective[] = [
  {
    id: 'b111-vlans',
    title: 'VLAN 10 (Datos) y VLAN 20 (Voz) en switch',
    description: 'PC-DATOS en VLAN 10 y TEL-VOZ en VLAN 20.',
    validate: (ctx) =>
      accessVlanForEndpoint(ctx, 'b111-pc') === 10 &&
      accessVlanForEndpoint(ctx, 'b111-phone') === 20,
    diagnose: () => 'TEL-VOZ sigue conectado a la VLAN 10; muévelo a la VLAN 20 en el puerto Fa0/2 del switch.',
  },
];

const b114Objectives: LabObjective[] = [
  {
    id: 'b114-rack-no-overlap',
    title: 'Rack 42U sin traslapes',
    description: 'Todos los equipos caben entre U1 y U42 sin solaparse.',
    validate: (ctx) => {
      const used = new Set<number>();
      for (const d of ctx.devices) {
        const start = d.rack?.position ?? 1;
        const size = d.rack?.units ?? 1;
        if (start < 1 || start + size - 1 > 42) return false;
        for (let u = start; u < start + size; u += 1) {
          if (used.has(u)) return false;
          used.add(u);
        }
      }
      return true;
    },
    diagnose: () => 'Hay unidades U traslapadas en el rack (SW-TOR en U2 choca con UPS-2U en U1–U2).',
  },
];

const b115Objectives: LabObjective[] = [
  {
    id: 'b115-connectivity',
    title: 'Matriz de pruebas 100% operativa',
    description: 'PC-TEST alcanza por ping a SRV-DOC a través de R-TEST.',
    validate: (ctx) => pingWorks(ctx, 'b115-pc', 'b115-srv'),
    diagnose: () => 'El enlace R-TEST ↔ SRV-DOC está caído (down); enciéndelo para aprobar la matriz de pruebas.',
  },
];

const b116Objectives: LabObjective[] = [
  {
    id: 'b116-rollback',
    title: 'Reversión a línea base estable',
    description: 'R-PROD recupera 172.16.16.1/24 y PC-OPER tiene conectividad.',
    validate: (ctx) =>
      hasInterfaceConfig(findDevice(ctx, 'b116-r1'), '172.16.16.1', { prefix: 24 }) &&
      pingWorks(ctx, 'b116-pc', 'b116-r1'),
    diagnose: () => 'R-PROD conserva la IP errónea 172.16.99.1; reviértela a 172.16.16.1/24.',
  },
];

const b117Objectives: LabObjective[] = [
  {
    id: 'b117-no-alerts',
    title: 'Sin alertas críticas activas',
    description: 'Resuelve el conflicto IP entre PC-MON-1 y PC-MON-2.',
    validate: (ctx) =>
      detectNetworkAlerts(ctx.devices, ctx.links, []).length === 0 &&
      pingWorks(ctx, 'b117-pc1', 'b117-pc2'),
    diagnose: () => 'Existe un conflicto IP (192.168.70.10 duplicada en PC-MON-1 y PC-MON-2). Cambia PC-MON-2 a 192.168.70.20.',
  },
];

const b122Objectives: LabObjective[] = [
  {
    id: 'b122-access',
    title: 'Puertos de acceso y trunk en VLAN 30',
    description: 'PC-V1 y PC-V2 pertenecen a VLAN 30 sobre trunk y se comunican.',
    validate: (ctx) =>
      hasVlan(findDevice(ctx, 'b122-sw1'), 30) &&
      hasVlan(findDevice(ctx, 'b122-sw2'), 30) &&
      isTrunkBetween(ctx, 'b122-sw1', 'b122-sw2') &&
      accessVlanForEndpoint(ctx, 'b122-pc1') === 30 &&
      accessVlanForEndpoint(ctx, 'b122-pc2') === 30 &&
      pingWorks(ctx, 'b122-pc1', 'b122-pc2'),
    diagnose: () => 'Fa0/1 de SW-ACC-2 está en VLAN 1 en lugar de VLAN 30.',
  },
];

const b123Objectives: LabObjective[] = [
  {
    id: 'b123-policy',
    title: 'Enrutamiento inter-VLAN y bloqueo a invitados',
    description: 'PC-ADMIN alcanza a SRV-FINANZAS, pero PC-INVITADO es bloqueado por DIST-L3.',
    validate: (ctx) => {
      const rtr = findDevice(ctx, 'b123-r1');
      const hasRule = Boolean(
        rtr?.config.firewallRules.some(
          (r) =>
            r.enabled &&
            r.action === 'deny' &&
            r.source === '10.20.0.0/24' &&
            r.destination === '10.30.0.0/24',
        ),
      );
      return (
        hasRule &&
        pingWorks(ctx, 'b123-admin', 'b123-srv') &&
        !pingWorks(ctx, 'b123-guest', 'b123-srv')
      );
    },
    diagnose: () => 'Falta la regla deny en DIST-L3 para bloquear 10.20.0.0/24 → 10.30.0.0/24.',
  },
];

const b124Objectives: LabObjective[] = [
  {
    id: 'b124-redundant-core',
    title: 'Núcleo OSPF redundante ante corte',
    description: 'Todos los enlaces de núcleo activos y conectividad preservada si cae CORE-1 ↔ CORE-2.',
    validate: (ctx) =>
      linkIsUp(ctx, 'b124-l-12') &&
      linkIsUp(ctx, 'b124-l-13') &&
      linkIsUp(ctx, 'b124-l-23') &&
      pingWithLinksDown(ctx, 'b124-pc1', 'b124-pc2', ['b124-l-12'])?.success === true,
    diagnose: () => 'El enlace CORE-1 ↔ CORE-3 está caído; enciéndelo para habilitar la ruta redundante.',
  },
];

const b125Objectives: LabObjective[] = [
  {
    id: 'b125-iot-isolated',
    title: 'IoT en VLAN 40 y QoS de voz en uplink',
    description: 'SENSOR-IOT separado en VLAN 40 y QoS prioritario para voz activo.',
    validate: (ctx) => {
      const uplink = ctx.links.find((l) => l.id === 'b125-lu');
      return (
        accessVlanForEndpoint(ctx, 'b125-phone') === 20 &&
        accessVlanForEndpoint(ctx, 'b125-iot') === 40 &&
        Boolean(uplink?.qos?.enabled && uplink.qos.voice)
      );
    },
    diagnose: () => 'SENSOR-IOT está en la VLAN 20 de voz o falta activar QoS de voz en el uplink hacia R-CORE.',
  },
];

export const LESSON_LABS_B1: LabScenario[] = [
  {
    id: 'lesson-b1-1-1',
    title: 'B1.1.1 — Arquitectura voz y datos',
    subtitle: 'Separa PC y teléfono IP en VLAN 10 y VLAN 20',
    difficulty: 'Básico',
    duration: '10 min',
    hints: ['Cambia el puerto Fa0/2 de SW-POE-ACCESO a VLAN 20.'],
    initialTopology: b111.initial,
    solution: b111.solution,
    objectives: b111Objectives,
  },
  {
    id: 'lesson-b1-1-4',
    title: 'B1.1.4 — Diseño físico en Rack 42U',
    subtitle: 'Ubica equipos en el rack sin traslapes',
    difficulty: 'Básico',
    duration: '10 min',
    hints: ['Mueve SW-TOR a U4 (fuera de U1–U2 ocupadas por el UPS).'],
    initialTopology: b114.initial,
    solution: b114.solution,
    objectives: b114Objectives,
  },
  {
    id: 'lesson-b1-1-5',
    title: 'B1.1.5 — Matriz de pruebas',
    subtitle: 'Restablece el enlace y valida la conectividad para documentar',
    difficulty: 'Básico',
    duration: '10 min',
    hints: ['Enciende el enlace R-TEST ↔ SRV-DOC (status up).'],
    initialTopology: b115.initial,
    solution: b115.solution,
    objectives: b115Objectives,
  },
  {
    id: 'lesson-b1-1-6',
    title: 'B1.1.6 — Despliegue y reversión',
    subtitle: 'Revierte R-PROD a su línea base 172.16.16.1/24',
    difficulty: 'Básico',
    duration: '10 min',
    hints: ['Cambia la IP de R-PROD de 172.16.99.1 a 172.16.16.1.'],
    initialTopology: b116.initial,
    solution: b116.solution,
    objectives: b116Objectives,
  },
  {
    id: 'lesson-b1-1-7',
    title: 'B1.1.7 — Monitoreo y alertas',
    subtitle: 'Resuelve el conflicto IP detectado por el monitor',
    difficulty: 'Básico',
    duration: '10 min',
    hints: ['Asigna 192.168.70.20/24 a PC-MON-2.'],
    initialTopology: b117.initial,
    solution: b117.solution,
    objectives: b117Objectives,
  },
  {
    id: 'lesson-b1-2-2',
    title: 'B1.2.2 — Capa de Acceso',
    subtitle: 'Configura VLAN 30 de extremo a extremo sobre trunk',
    difficulty: 'Intermedio',
    duration: '15 min',
    hints: ['Cambia Fa0/1 de SW-ACC-2 a VLAN 30.'],
    initialTopology: b122.initial,
    solution: b122.solution,
    objectives: b122Objectives,
  },
  {
    id: 'lesson-b1-2-3',
    title: 'B1.2.3 — Capa de Distribución',
    subtitle: 'Enruta inter-VLAN y bloquea invitados hacia Finanzas',
    difficulty: 'Intermedio',
    duration: '15 min',
    hints: ['Agrega una regla deny (icmp) en DIST-L3 desde 10.20.0.0/24 a 10.30.0.0/24.'],
    initialTopology: b123.initial,
    solution: b123.solution,
    objectives: b123Objectives,
  },
  {
    id: 'lesson-b1-2-4',
    title: 'B1.2.4 — Capa de Núcleo redundante',
    subtitle: 'Activa el enlace alterno OSPF para tolerar fallas',
    difficulty: 'Intermedio',
    duration: '15 min',
    hints: ['Enciende el enlace CORE-1 ↔ CORE-3.'],
    initialTopology: b124.initial,
    solution: b124.solution,
    objectives: b124Objectives,
  },
  {
    id: 'lesson-b1-2-5',
    title: 'B1.2.5 — Soporte IoT sin afectar voz',
    subtitle: 'Separa SENSOR-IOT en VLAN 40 y activa QoS de voz',
    difficulty: 'Intermedio',
    duration: '15 min',
    hints: ['Mueve Fa0/2 de SW-PISO a VLAN 40 y activa QoS de voz en el uplink hacia R-CORE.'],
    initialTopology: b125.initial,
    solution: b125.solution,
    objectives: b125Objectives,
  },
];
