import type {
  Device,
  DeviceType,
  InterfaceKind,
  LabScenario,
  Link,
  MediaType,
  TemplateBundle,
} from '../types/network';
import { createDevice, createInterface } from '../engine/deviceFactory';
import { findDevice, pingWorks } from '../engine/labEngine';
import { prefixToMask } from '../engine/subnetting';
import { pollSnmpDevices } from '../engine/snmpEngine';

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
  lengthM = 15,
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
// A5.2 — Gestión IoT: VLAN IoT aislada (VLAN 60) y alerta al desconectar sensor
// ==========================================================================
function buildA52(): { solution: TemplateBundle; initial: TemplateBundle } {
  const r = dev('router', 'a52-r1', 'R-IOT-GW', 440, 140, [
    { id: 'a52-r-iot', name: 'Gi0/0', ip: '10.60.0.1', prefix: 24 },
    { id: 'a52-r-adm', name: 'Gi0/1', ip: '10.99.0.1', prefix: 24 },
  ]);
  r.config.services.firewallEnabled = true;
  r.config.firewallRules = [
    { id: 'a52-fw1', action: 'deny', protocol: 'any', source: '10.60.0.0/24', destination: '10.99.0.0/24', port: 'any', enabled: true },
  ];

  const sw = dev('switch-l2', 'a52-sw', 'SW-IOT', 440, 280, [
    { id: 'a52-sw-1', name: 'Fa0/1', mode: 'access', vlan: 60 },
    { id: 'a52-sw-2', name: 'Fa0/2', mode: 'access', vlan: 60 },
  ]);
  sw.config.vlans = [{ id: 60, name: 'IOT-SENSORES' }];

  const s1 = dev('iot-sensor', 'a52-s1', 'SENSOR-TEMP-1', 200, 360, [
    { id: 'a52-s1-0', name: 'eth0', ip: '10.60.0.11', prefix: 24, gateway: '10.60.0.1' },
  ]);
  s1.config.snmp = { enabled: true, community: 'iot-ro', pollIntervalSeconds: 60 };

  const s2 = dev('iot-sensor', 'a52-s2', 'SENSOR-HUM-2', 680, 360, [
    { id: 'a52-s2-0', name: 'eth0', ip: '10.60.0.12', prefix: 24, gateway: '10.60.0.1' },
  ]);
  s2.config.snmp = { enabled: true, community: 'iot-ro', pollIntervalSeconds: 60 };

  const l1 = lnk('a52-l1', s1, 'a52-s1-0', sw, 'a52-sw-1');
  const l2 = lnk('a52-l2', s2, 'a52-s2-0', sw, 'a52-sw-2');
  l2.status = 'down'; // Sensor desconectado detectado por monitoreo

  const solution: TemplateBundle = {
    id: 'lesson-a5-2',
    name: 'A5.2 — Gestión IoT en VLAN 60 aislada',
    description: 'Separa sensores en VLAN 60 con aislamiento y detecta sensor desconectado.',
    devices: [r, sw, s1, s2],
    links: [l1, l2],
    zones: [],
  };

  const initial = cloneBundle(solution);
  const initR = initial.devices.find((d) => d.id === 'a52-r1');
  const initSw = initial.devices.find((d) => d.id === 'a52-sw');
  if (initR) {
    initR.config.services.firewallEnabled = false;
    initR.config.firewallRules = [];
  }
  if (initSw) {
    initSw.config.vlans = [{ id: 1, name: 'default' }];
    for (const iface of initSw.interfaces) iface.vlan = 1;
  }
  return { solution, initial };
}

// ==========================================================================
// A5.3 — Proyecto IoT integral: Sensores + Gateway + Servidor + Panel + Falla
// ==========================================================================
function buildA53(): { solution: TemplateBundle; initial: TemplateBundle } {
  const s1 = dev('iot-sensor', 'a53-s1', 'SENSOR-CLIMA', 120, 140, [
    { id: 'a53-s1-0', name: 'eth0', ip: '10.53.1.11', prefix: 24, gateway: '10.53.1.1' },
  ]);
  s1.config.notes = 'telemetry=22.4C;protocol=mqtt';

  const s2 = dev('iot-sensor', 'a53-s2', 'SENSOR-ENERGIA', 120, 300, [
    { id: 'a53-s2-0', name: 'eth0', ip: '10.53.1.12', prefix: 24, gateway: '10.53.1.1' },
  ]);
  s2.config.snmp = { enabled: true, community: 'iot-ro', pollIntervalSeconds: 60 };
  s2.config.notes = 'telemetry=offline;alert=sensor-disconnected';

  const gw = dev('router', 'a53-gw', 'GW-EDIFICIO', 380, 220, [
    { id: 'a53-gw-0', name: 'Gi0/0', ip: '10.53.1.1', prefix: 24 },
    { id: 'a53-gw-1', name: 'Gi0/1', ip: '10.53.2.1', prefix: 24 },
  ]);
  gw.config.services.syslog = {
    enabled: true,
    entries: [{ id: 'iot-1', timestamp: 1, severity: 'warning', source: 'GW-EDIFICIO', message: 'SENSOR-ENERGIA timeout detected' }],
  };

  const srv = dev('server', 'a53-srv', 'SRV-IOT-MQTT', 640, 220, [
    { id: 'a53-srv-0', name: 'eth0', ip: '10.53.2.50', prefix: 24, gateway: '10.53.2.1' },
  ]);
  srv.config.services.http = { enabled: true, port: 80, title: 'Panel Edificio Inteligente', html: '<h1>Telemetría Activa</h1>' };

  const panel = dev('pc', 'a53-pc', 'PANEL-OPERADOR', 820, 220, [
    { id: 'a53-pc-0', name: 'eth0', ip: '10.53.2.100', prefix: 24, gateway: '10.53.2.1' },
  ]);

  const l1 = lnk('a53-l1', s1, 'a53-s1-0', gw, 'a53-gw-0');
  const l2 = lnk('a53-l2', s2, 'a53-s2-0', gw, 'a53-gw-0');
  l2.status = 'down'; // Falla simulada en sensor de energía
  const l3 = lnk('a53-l3', gw, 'a53-gw-1', srv, 'a53-srv-0');
  const l4 = lnk('a53-l4', srv, 'a53-srv-0', panel, 'a53-pc-0');

  const solution: TemplateBundle = {
    id: 'lesson-a5-3',
    name: 'A5.3 — Proyecto IoT integral de edificio inteligente',
    description: 'Telemetría activa hacia SRV-IOT-MQTT, panel web operativo y detección de falla en SENSOR-ENERGIA.',
    devices: [s1, s2, gw, srv, panel],
    links: [l1, l2, l3, l4],
    zones: [],
  };

  const initial = cloneBundle(solution);
  const initSrv = initial.devices.find((d) => d.id === 'a53-srv');
  const initGw = initial.devices.find((d) => d.id === 'a53-gw');
  if (initSrv) initSrv.config.services.http.enabled = false;
  if (initGw) initGw.config.services.syslog = { enabled: false, entries: [] };
  return { solution, initial };
}

const a52 = buildA52();
const a53 = buildA53();

export const LESSON_LABS_A3: LabScenario[] = [
  {
    id: 'lesson-a5-2',
    title: 'A5.2 — Gestión IoT en VLAN aislada y vigilancia de sensores',
    subtitle: 'Asigna VLAN 60 en SW-IOT, bloquea hacia Administración (10.99.0.0/24) y detecta sensor caído',
    difficulty: 'Intermedio',
    duration: '15 min',
    hints: [
      'Crea la VLAN 60 (IOT-SENSORES) en SW-IOT y asigna ambos puertos a VLAN 60.',
      'Habilita firewall en R-IOT-GW bloqueando 10.60.0.0/24 -> 10.99.0.0/24.',
    ],
    initialTopology: a52.initial,
    solution: a52.solution,
    objectives: [
      {
        id: 'a52-vlan-acl',
        title: 'VLAN 60 IoT aislada y detección de sensor caído',
        description: 'SW-IOT usa VLAN 60, R-IOT-GW bloquea hacia 10.99.0.0/24 y SNMP detecta SENSOR-HUM-2 caído.',
        validate: (ctx) => {
          const r = findDevice(ctx, 'a52-r1');
          const sw = findDevice(ctx, 'a52-sw');
          const vlanOk = Boolean(sw?.config.vlans.some((v) => v.id === 60) && sw.interfaces.every((i) => i.vlan === 60));
          const fwOk = Boolean(
            r?.config.services.firewallEnabled &&
            r.config.firewallRules.some((ru) => ru.enabled && ru.action === 'deny' && ru.destination.includes('10.99.0.')),
          );
          const samples = pollSnmpDevices(ctx.devices, ctx.links, 'iot-ro', 60, 60);
          const downDetected = samples.some((s) => s.deviceId === 'a52-s2' && s.downInterfaces.length > 0);
          return vlanOk && fwOk && downDetected;
        },
        diagnose: () => 'Falta configurar VLAN 60 en SW-IOT o activar el bloqueo de firewall hacia 10.99.0.0/24 en R-IOT-GW.',
      },
    ],
  },
  {
    id: 'lesson-a5-3',
    title: 'A5.3 — Proyecto IoT: Edificio inteligente con telemetría y panel',
    subtitle: 'Activa panel HTTP en SRV-IOT-MQTT y Syslog en GW-EDIFICIO detectando falla de SENSOR-ENERGIA',
    difficulty: 'Intermedio',
    duration: '15 min',
    hints: [
      'Activa HTTP en SRV-IOT-MQTT para publicar el panel de telemetría.',
      'Activa Syslog en GW-EDIFICIO registrando el aviso de SENSOR-ENERGIA y verifica ping de SENSOR-CLIMA a SRV-IOT-MQTT.',
    ],
    initialTopology: a53.initial,
    solution: a53.solution,
    objectives: [
      {
        id: 'a53-iot-project',
        title: 'Telemetría operativa, panel activo y falla registrada',
        description: 'SENSOR-CLIMA alcanza SRV-IOT-MQTT, panel HTTP activo y GW-EDIFICIO registra alerta de SENSOR-ENERGIA.',
        validate: (ctx) => {
          const srv = findDevice(ctx, 'a53-srv');
          const gw = findDevice(ctx, 'a53-gw');
          return Boolean(
            srv?.config.services.http.enabled &&
            gw?.config.services.syslog.enabled &&
            gw.config.services.syslog.entries.length >= 1 &&
            pingWorks(ctx, 'a53-s1', 'a53-srv'),
          );
        },
        diagnose: () => 'El panel HTTP de SRV-IOT-MQTT o la bitácora Syslog de GW-EDIFICIO siguen deshabilitados.',
      },
    ],
  },
];
