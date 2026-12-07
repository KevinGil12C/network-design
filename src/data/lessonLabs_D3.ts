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
import { findDevice } from '../engine/labEngine';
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
// D5.1.1 — Firewall UTM: Denegación por defecto y reglas explícitas
// ==========================================================================
function buildD511(): { solution: TemplateBundle; initial: TemplateBundle } {
  const fw = dev('router', 'd511-fw', 'FW-UTM', 440, 220, [
    { id: 'd511-fw-lan', name: 'Gi0/0', ip: '10.51.1.1', prefix: 24 },
    { id: 'd511-fw-dmz', name: 'Gi0/1', ip: '10.51.2.1', prefix: 24 },
  ]);
  fw.config.services.firewallEnabled = true;
  fw.config.firewallRules = [
    { id: 'd511-r1', action: 'allow', protocol: 'tcp', source: '10.51.1.0/24', destination: '10.51.2.10', port: '443', enabled: true },
    { id: 'd511-r2', action: 'deny', protocol: 'any', source: '0.0.0.0/0', destination: '0.0.0.0/0', port: 'any', enabled: true },
  ];

  const pc = dev('pc', 'd511-pc', 'PC-LAN', 160, 220, [
    { id: 'd511-p-0', name: 'eth0', ip: '10.51.1.10', prefix: 24, gateway: '10.51.1.1' },
  ]);
  const srv = dev('server', 'd511-srv', 'SRV-DMZ', 720, 220, [
    { id: 'd511-s-0', name: 'eth0', ip: '10.51.2.10', prefix: 24, gateway: '10.51.2.1' },
  ]);

  const solution: TemplateBundle = {
    id: 'lesson-d5-1-1',
    name: 'D5.1.1 — Firewall UTM con denegación por defecto',
    description: 'Permite únicamente TCP 443 hacia SRV-DMZ y cierra con deny any any.',
    devices: [fw, pc, srv],
    links: [
      lnk('d511-l1', pc, 'd511-p-0', fw, 'd511-fw-lan'),
      lnk('d511-l2', fw, 'd511-fw-dmz', srv, 'd511-s-0'),
    ],
    zones: [],
  };

  const initial = cloneBundle(solution);
  const initFw = initial.devices.find((d) => d.id === 'd511-fw');
  if (initFw) {
    initFw.config.services.firewallEnabled = false;
    initFw.config.firewallRules = [];
  }
  return { solution, initial };
}

// ==========================================================================
// D5.1.3 — Antivirus: Cuarentena de muestra ficticia inofensiva y aislamiento
// ==========================================================================
function buildD513(): { solution: TemplateBundle; initial: TemplateBundle } {
  const pc = dev('pc', 'd513-pc', 'PC-ENDPOINT', 260, 220, [
    { id: 'd513-p-0', name: 'eth0', ip: '10.53.0.10', prefix: 24, gateway: '10.53.0.1' },
  ]);
  pc.config.notes = 'av-sample=eicar-test.txt;quarantine=true;host-isolated=true';

  const sw = dev('switch-l2', 'd513-sw', 'SW-AISLADO', 560, 220, [
    { id: 'd513-sw-0', name: 'Fa0/1' },
  ]);

  const link = lnk('d513-l1', pc, 'd513-p-0', sw, 'd513-sw-0');
  link.status = 'down'; // Equipo aislado en cuarentena

  const solution: TemplateBundle = {
    id: 'lesson-d5-1-3',
    name: 'D5.1.3 — Antivirus y aislamiento en cuarentena',
    description: 'Envía la muestra ficticia a cuarentena y aísla PC-ENDPOINT de la red.',
    devices: [pc, sw],
    links: [link],
    zones: [],
  };

  const initial = cloneBundle(solution);
  const initPc = initial.devices.find((d) => d.id === 'd513-pc');
  if (initPc) initPc.config.notes = 'av-sample=eicar-test.txt;quarantine=false;host-isolated=false';
  initial.links[0].status = 'up';
  return { solution, initial };
}

// ==========================================================================
// D6.2.2 — Hardening Linux: Desactivar servicios innecesarios y asegurar SSH
// ==========================================================================
function buildD622(): { solution: TemplateBundle; initial: TemplateBundle } {
  const srv = dev('server', 'd622-srv', 'SRV-LINUX-HARD', 280, 220, [
    { id: 'd622-s-0', name: 'eth0', ip: '10.62.0.10', prefix: 24, gateway: '10.62.0.1' },
  ]);
  srv.config.sshEnabled = true;
  srv.config.services.fileServer.enabled = false;
  srv.config.services.http.enabled = false;
  srv.config.notes = 'ssh-root-login=no;ssh-pubkey-only=yes;unused-services=disabled';

  const fw = dev('router', 'd622-fw', 'FW-LINUX', 560, 220, [
    { id: 'd622-f-0', name: 'Gi0/0', ip: '10.62.0.1', prefix: 24 },
  ]);
  fw.config.services.firewallEnabled = true;
  fw.config.firewallRules = [
    { id: 'd622-r1', action: 'allow', protocol: 'tcp', source: '10.62.0.0/24', destination: '10.62.0.10', port: '22', enabled: true },
  ];

  const solution: TemplateBundle = {
    id: 'lesson-d6-2-2',
    name: 'D6.2.2 — Hardening de servidor Linux y SSH',
    description: 'Apaga servicios innecesarios y asegura SSH (sin root, con llave pública).',
    devices: [srv, fw],
    links: [lnk('d622-l1', srv, 'd622-s-0', fw, 'd622-f-0')],
    zones: [],
  };

  const initial = cloneBundle(solution);
  const initSrv = initial.devices.find((d) => d.id === 'd622-srv');
  if (initSrv) {
    initSrv.config.services.fileServer.enabled = true;
    initSrv.config.services.http.enabled = true;
    initSrv.config.notes = 'ssh-root-login=yes;ssh-pubkey-only=no';
  }
  return { solution, initial };
}

const d511 = buildD511();
const d513 = buildD513();
const d622 = buildD622();

export const LESSON_LABS_D3: LabScenario[] = [
  {
    id: 'lesson-d5-1-1',
    title: 'D5.1.1 — Firewall UTM con denegación por defecto',
    subtitle: 'Activa FW-UTM permitiendo TCP 443 hacia 10.51.2.10 y cerrando con deny any any',
    difficulty: 'Intermedio',
    duration: '15 min',
    hints: [
      'Activa firewallEnabled en FW-UTM.',
      'Agrega regla allow TCP 443 de 10.51.1.0/24 a 10.51.2.10 y regla final deny any 0.0.0.0/0 -> 0.0.0.0/0.',
    ],
    initialTopology: d511.initial,
    solution: d511.solution,
    objectives: [
      {
        id: 'd511-utm',
        title: 'Política deny-by-default y HTTPS permitido',
        description: 'FW-UTM permite TCP 443 y cierra con deny any 0.0.0.0/0.',
        validate: (ctx) => {
          const fw = findDevice(ctx, 'd511-fw');
          if (!fw?.config.services.firewallEnabled) return false;
          const allow443 = fw.config.firewallRules.some(
            (r) => r.enabled && r.action === 'allow' && r.port === '443',
          );
          const denyDefault = fw.config.firewallRules.some(
            (r) => r.enabled && r.action === 'deny' && r.protocol === 'any' && r.destination === '0.0.0.0/0',
          );
          return allow443 && denyDefault && ctx.links.every((l) => l.status === 'up');
        },
        diagnose: () => 'FW-UTM no tiene activa la regla allow TCP 443 o falta el cierre deny any 0.0.0.0/0.',
      },
    ],
  },
  {
    id: 'lesson-d5-1-3',
    title: 'D5.1.3 — Cuarentena antivirus y aislamiento de equipo',
    subtitle: 'Aísla PC-ENDPOINT desconectando su enlace y marcando quarantine=true',
    difficulty: 'Básico',
    duration: '10 min',
    hints: [
      'Marca quarantine=true;host-isolated=true en las notas de PC-ENDPOINT.',
      'Pasa el enlace d513-l1 a estado down para contener propagación.',
    ],
    initialTopology: d513.initial,
    solution: d513.solution,
    objectives: [
      {
        id: 'd513-quarantine',
        title: 'Muestra en cuarentena y endpoint aislado',
        description: 'PC-ENDPOINT tiene quarantine=true y enlace en estado down.',
        validate: (ctx) => {
          const pc = findDevice(ctx, 'd513-pc');
          const l = ctx.links.find((lk) => lk.id === 'd513-l1');
          const notes = pc?.config.notes ?? '';
          return notes.includes('quarantine=true') && notes.includes('host-isolated=true') && l?.status === 'down';
        },
        diagnose: () => 'PC-ENDPOINT aún no está aislado (enlace up) o la muestra no se marcó en cuarentena.',
      },
    ],
  },
  {
    id: 'lesson-d6-2-2',
    title: 'D6.2.2 — Hardening de servidor Linux y SSH',
    subtitle: 'Desactiva HTTP/fileServer innecesarios y asegura SSH en SRV-LINUX-HARD',
    difficulty: 'Intermedio',
    duration: '15 min',
    hints: [
      'Desactiva services.http y services.fileServer en SRV-LINUX-HARD.',
      'Configura ssh-root-login=no;ssh-pubkey-only=yes en sus notas.',
    ],
    initialTopology: d622.initial,
    solution: d622.solution,
    objectives: [
      {
        id: 'd622-hardened',
        title: 'Servicios innecesarios apagados y SSH endurecido',
        description: 'HTTP/fileServer apagados, SSH activo sin root login y con llaves públicas.',
        validate: (ctx) => {
          const srv = findDevice(ctx, 'd622-srv');
          if (!srv) return false;
          const notes = srv.config.notes ?? '';
          return Boolean(
            srv.config.sshEnabled &&
            !srv.config.services.http.enabled &&
            !srv.config.services.fileServer.enabled &&
            notes.includes('ssh-root-login=no') &&
            notes.includes('ssh-pubkey-only=yes'),
          );
        },
        diagnose: () => 'Quedan servicios innecesarios activos (HTTP/fileServer) o SSH permite root/contraseña sin endurecer.',
      },
    ],
  },
];
