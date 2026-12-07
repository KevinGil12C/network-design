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
    latencyMs: 1,
    packetLossPercent: 0,
    bandwidthMbps: 1000,
  };
}

function cloneBundle(bundle: TemplateBundle): TemplateBundle {
  return JSON.parse(JSON.stringify(bundle)) as TemplateBundle;
}

// ==========================================================================
// D1.2 — Forense digital: Preservación de PCAP y cadena de custodia SHA-256
// ==========================================================================
function buildD12(): { solution: TemplateBundle; initial: TemplateBundle } {
  const srv = dev('server', 'd12-srv', 'SRV-EVIDENCIA', 280, 220, [
    { id: 'd12-s-0', name: 'eth0', ip: '10.12.0.10', prefix: 24, gateway: '10.12.0.1' },
  ]);
  srv.config.notes = 'pcap=captura-aislada.pcap;sha256=e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855;custody=signed';

  const fw = dev('router', 'd12-r1', 'R-AISLADO', 540, 220, [
    { id: 'd12-r-0', name: 'Gi0/0', ip: '10.12.0.1', prefix: 24 },
  ]);

  const solution: TemplateBundle = {
    id: 'lesson-d1-2',
    name: 'D1.2 — Preservación forense y cadena de custodia SHA-256',
    description: 'Registra hash SHA-256 íntegro y cadena de custodia de la evidencia PCAP.',
    devices: [srv, fw],
    links: [lnk('d12-l1', srv, 'd12-s-0', fw, 'd12-r-0')],
    zones: [],
  };

  const initial = cloneBundle(solution);
  const initSrv = initial.devices.find((d) => d.id === 'd12-srv');
  if (initSrv) initSrv.config.notes = 'pcap=captura-aislada.pcap;sha256=pending;custody=open';
  return { solution, initial };
}

// ==========================================================================
// D2.1 — Vulnerabilidades: Auditoría y cierre de servicios innecesarios
// ==========================================================================
function buildD21(): { solution: TemplateBundle; initial: TemplateBundle } {
  const srv = dev('server', 'd21-srv', 'SRV-AUDIT', 280, 220, [
    { id: 'd21-s-0', name: 'eth0', ip: '10.21.0.10', prefix: 24, gateway: '10.21.0.1' },
  ]);
  srv.config.services.http = { enabled: true, port: 80, title: 'Web Segura', html: '<h1>OK</h1>' };
  srv.config.services.fileServer.enabled = false;
  srv.config.sshEnabled = true;
  srv.config.notes = 'audit=closed-insecure-services;severity-high-mitigated';

  const fw = dev('router', 'd21-r1', 'R-AUDIT', 540, 220, [
    { id: 'd21-r-0', name: 'Gi0/0', ip: '10.21.0.1', prefix: 24 },
  ]);
  fw.config.services.firewallEnabled = true;
  fw.config.firewallRules = [
    { id: 'd21-fw1', action: 'deny', protocol: 'tcp', source: '0.0.0.0/0', destination: '10.21.0.10', port: '23', enabled: true },
  ];

  const solution: TemplateBundle = {
    id: 'lesson-d2-1',
    name: 'D2.1 — Auditoría defensiva de servicios expuestos',
    description: 'Cierra fileServer innecesario, bloquea puerto Telnet (23) y registra hallazgos.',
    devices: [srv, fw],
    links: [lnk('d21-l1', srv, 'd21-s-0', fw, 'd21-r-0')],
    zones: [],
  };

  const initial = cloneBundle(solution);
  const initSrv = initial.devices.find((d) => d.id === 'd21-srv');
  const initFw = initial.devices.find((d) => d.id === 'd21-r1');
  if (initSrv) {
    initSrv.config.services.fileServer.enabled = true;
    initSrv.config.notes = 'audit=pending';
  }
  if (initFw) {
    initFw.config.services.firewallEnabled = false;
    initFw.config.firewallRules = [];
  }
  return { solution, initial };
}

// ==========================================================================
// D2.3 — Ataques: Reconocer escaneo simulado en Syslog defensivo
// ==========================================================================
function buildD23(): { solution: TemplateBundle; initial: TemplateBundle } {
  const srv = dev('server', 'd23-srv', 'SRV-SIEM-LAB', 280, 220, [
    { id: 'd23-s-0', name: 'eth0', ip: '10.23.0.50', prefix: 24, gateway: '10.23.0.1' },
  ]);
  srv.config.services.syslog = {
    enabled: true,
    entries: [
      { id: 'd23-e1', timestamp: 100, severity: 'warning', source: 'FW-LAB', message: 'SYN probe from 192.0.2.99 to dst=10.23.0.50 ports=22,80,443' },
    ],
  };
  srv.config.notes = 'scan-src=192.0.2.99;scan-ports=22,80,443';

  const fw = dev('router', 'd23-r1', 'FW-LAB', 540, 220, [
    { id: 'd23-r-0', name: 'Gi0/0', ip: '10.23.0.1', prefix: 24 },
  ]);
  fw.config.services.firewallEnabled = true;
  fw.config.firewallRules = [
    { id: 'd23-fw1', action: 'deny', protocol: 'any', source: '192.0.2.99', destination: '10.23.0.0/24', port: 'any', enabled: true },
  ];

  const solution: TemplateBundle = {
    id: 'lesson-d2-3',
    name: 'D2.3 — Detección defensiva de escaneo en registros',
    description: 'Identifica origen 192.0.2.99 y puertos sondeados (22,80,443) y bloquéalo en FW-LAB.',
    devices: [srv, fw],
    links: [lnk('d23-l1', srv, 'd23-s-0', fw, 'd23-r-0')],
    zones: [],
  };

  const initial = cloneBundle(solution);
  const initSrv = initial.devices.find((d) => d.id === 'd23-srv');
  const initFw = initial.devices.find((d) => d.id === 'd23-r1');
  if (initSrv) initSrv.config.notes = 'scan-src=unknown;scan-ports=unknown';
  if (initFw) {
    initFw.config.services.firewallEnabled = false;
    initFw.config.firewallRules = [];
  }
  return { solution, initial };
}

// ==========================================================================
// D2.5 — Mecanismos de seguridad: ACL defensiva en red aislada
// ==========================================================================
function buildD25(): { solution: TemplateBundle; initial: TemplateBundle } {
  const r = dev('router', 'd25-r1', 'R-ACL-DEF', 440, 220, [
    { id: 'd25-r-ext', name: 'Gi0/0', ip: '10.25.1.1', prefix: 24 },
    { id: 'd25-r-srv', name: 'Gi0/1', ip: '10.25.2.1', prefix: 24 },
  ]);
  r.config.services.firewallEnabled = true;
  r.config.firewallRules = [
    { id: 'd25-fw1', action: 'allow', protocol: 'tcp', source: '10.25.1.0/24', destination: '10.25.2.10', port: '443', enabled: true },
    { id: 'd25-fw2', action: 'deny', protocol: 'tcp', source: '10.25.1.0/24', destination: '10.25.2.10', port: '22', enabled: true },
  ];

  const pc = dev('pc', 'd25-pc', 'PC-CLIENTE', 160, 220, [
    { id: 'd25-p-0', name: 'eth0', ip: '10.25.1.10', prefix: 24, gateway: '10.25.1.1' },
  ]);
  const srv = dev('server', 'd25-srv', 'SRV-APP', 720, 220, [
    { id: 'd25-s-0', name: 'eth0', ip: '10.25.2.10', prefix: 24, gateway: '10.25.2.1' },
  ]);

  const solution: TemplateBundle = {
    id: 'lesson-d2-5',
    name: 'D2.5 — Implementación y verificación de ACL defensiva',
    description: 'Permite HTTPS (443) hacia SRV-APP y bloquea SSH (22) desde PC-CLIENTE.',
    devices: [r, pc, srv],
    links: [
      lnk('d25-l1', pc, 'd25-p-0', r, 'd25-r-ext'),
      lnk('d25-l2', r, 'd25-r-srv', srv, 'd25-s-0'),
    ],
    zones: [],
  };

  const initial = cloneBundle(solution);
  const initR = initial.devices.find((d) => d.id === 'd25-r1');
  if (initR) {
    initR.config.services.firewallEnabled = false;
    initR.config.firewallRules = [];
  }
  return { solution, initial };
}

const d12 = buildD12();
const d21 = buildD21();
const d23 = buildD23();
const d25 = buildD25();

export const LESSON_LABS_D1: LabScenario[] = [
  {
    id: 'lesson-d1-2',
    title: 'D1.2 — Preservación forense PCAP y hash SHA-256',
    subtitle: 'Registra hash SHA-256 de 64 hexadecimales y firma de custodia en SRV-EVIDENCIA',
    difficulty: 'Intermedio',
    duration: '10 min',
    hints: [
      'Calcula el SHA-256 del archivo PCAP y regístralo en notas: sha256=<64hex>;custody=signed.',
    ],
    initialTopology: d12.initial,
    solution: d12.solution,
    objectives: [
      {
        id: 'd12-custody',
        title: 'Hash SHA-256 válido y custodia firmada',
        description: 'SRV-EVIDENCIA registra SHA-256 (64 hex) y custody=signed.',
        validate: (ctx) => {
          const notes = findDevice(ctx, 'd12-srv')?.config.notes ?? '';
          return /sha256=[0-9a-f]{64}/i.test(notes) && notes.includes('custody=signed');
        },
        diagnose: () => 'Falta registrar un hash SHA-256 válido (64 caracteres hex) o firmar la cadena de custodia (custody=signed).',
      },
    ],
  },
  {
    id: 'lesson-d2-1',
    title: 'D2.1 — Auditoría defensiva de puertos y servicios',
    subtitle: 'Desactiva fileServer innecesario, bloquea Telnet (23) en R-AUDIT y documenta mitigación',
    difficulty: 'Intermedio',
    duration: '15 min',
    hints: [
      'Deshabilita fileServer en SRV-AUDIT y marca audit=closed-insecure-services.',
      'Activa firewall en R-AUDIT bloqueando TCP puerto 23.',
    ],
    initialTopology: d21.initial,
    solution: d21.solution,
    objectives: [
      {
        id: 'd21-hardened',
        title: 'Servicios innecesarios cerrados y Telnet bloqueado',
        description: 'fileServer deshabilitado, firewall bloqueando TCP 23 y auditoría cerrada.',
        validate: (ctx) => {
          const srv = findDevice(ctx, 'd21-srv');
          const fw = findDevice(ctx, 'd21-r1');
          return Boolean(
            srv &&
            !srv.config.services.fileServer.enabled &&
            (srv.config.notes ?? '').includes('audit=closed-insecure-services') &&
            fw?.config.services.firewallEnabled &&
            fw.config.firewallRules.some((ru) => ru.enabled && ru.action === 'deny' && ru.port === '23'),
          );
        },
        diagnose: () => 'Persisten servicios expuestos (fileServer activo o puerto Telnet 23 sin bloquear en R-AUDIT).',
      },
    ],
  },
  {
    id: 'lesson-d2-3',
    title: 'D2.3 — Detección defensiva de escaneo en registros',
    subtitle: 'Identifica origen 192.0.2.99 y puertos 22,80,443 y bloquéalo en FW-LAB',
    difficulty: 'Intermedio',
    duration: '15 min',
    hints: [
      'Lee el evento Syslog en SRV-SIEM-LAB: origen 192.0.2.99, puertos 22,80,443.',
      'Registra scan-src=192.0.2.99;scan-ports=22,80,443 en SRV-SIEM-LAB y bloquea 192.0.2.99 en FW-LAB.',
    ],
    initialTopology: d23.initial,
    solution: d23.solution,
    objectives: [
      {
        id: 'd23-detected',
        title: 'Origen y puertos identificados + bloqueo defensivo',
        description: 'SRV-SIEM-LAB documenta origen/puertos y FW-LAB bloquea 192.0.2.99.',
        validate: (ctx) => {
          const srv = findDevice(ctx, 'd23-srv');
          const fw = findDevice(ctx, 'd23-r1');
          const notes = srv?.config.notes ?? '';
          return Boolean(
            notes.includes('scan-src=192.0.2.99') &&
            notes.includes('scan-ports=22,80,443') &&
            fw?.config.services.firewallEnabled &&
            fw.config.firewallRules.some((ru) => ru.enabled && ru.action === 'deny' && ru.source === '192.0.2.99'),
          );
        },
        diagnose: () => 'Falta identificar origen/puertos del escaneo en SRV-SIEM-LAB o bloquear 192.0.2.99 en FW-LAB.',
      },
    ],
  },
  {
    id: 'lesson-d2-5',
    title: 'D2.5 — Implementación de ACL defensiva en R-ACL-DEF',
    subtitle: 'Permite TCP 443 y deniega TCP 22 desde 10.25.1.0/24 hacia 10.25.2.10',
    difficulty: 'Intermedio',
    duration: '15 min',
    hints: [
      'Activa firewallEnabled en R-ACL-DEF.',
      'Agrega allow TCP 443 y deny TCP 22 desde 10.25.1.0/24 hacia 10.25.2.10.',
    ],
    initialTopology: d25.initial,
    solution: d25.solution,
    objectives: [
      {
        id: 'd25-acl',
        title: 'Política ACL HTTPS permitido y SSH denegado',
        description: 'R-ACL-DEF aplica reglas para 443 (allow) y 22 (deny) con conectividad IP.',
        validate: (ctx) => {
          const r = findDevice(ctx, 'd25-r1');
          if (!r?.config.services.firewallEnabled) return false;
          const allow443 = r.config.firewallRules.some(
            (ru) => ru.enabled && ru.action === 'allow' && ru.port === '443',
          );
          const deny22 = r.config.firewallRules.some(
            (ru) => ru.enabled && ru.action === 'deny' && ru.port === '22',
          );
          return allow443 && deny22 && pingWorks(ctx, 'd25-pc', 'd25-srv');
        },
        diagnose: () => 'R-ACL-DEF no tiene habilitadas las reglas ACL para permitir 443 y denegar 22.',
      },
    ],
  },
];
