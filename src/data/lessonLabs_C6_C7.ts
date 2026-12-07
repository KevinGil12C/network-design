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
import { findDevice, pingWorks } from '../engine/labEngine';
import { resolveDns } from '../engine/servicesEngine';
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
// C6.1 — DNS (A, CNAME, MX)
// ==========================================================================
function buildC61(): { solution: TemplateBundle; initial: TemplateBundle } {
  const pc = dev('pc', 'c61-pc', 'PC-DNS', 160, 220, [
    { id: 'c61-pc-eth0', name: 'eth0', ip: '192.168.61.10', prefix: 24, gateway: '192.168.61.1' },
  ]);
  const srv = dev('server', 'c61-dns', 'SRV-DNS', 640, 220, [
    { id: 'c61-dns-eth0', name: 'eth0', ip: '192.168.61.20', prefix: 24, gateway: '192.168.61.1' },
  ]);
  const svc = ensureDeviceServices(srv.config.services);
  svc.dns = {
    enabled: true,
    records: [
      { id: 'c61-a', name: 'web.empresa.local', type: 'A', value: '192.168.61.30', ttl: 300 },
      { id: 'c61-cname', name: 'www.empresa.local', type: 'CNAME', value: 'web.empresa.local', ttl: 300 },
      { id: 'c61-mx', name: 'empresa.local', type: 'MX', value: 'mail.empresa.local', ttl: 300 },
    ],
  };
  srv.config.services = svc;

  const links = [lnk('c61-l1', pc, 'c61-pc-eth0', srv, 'c61-dns-eth0')];
  const solution: TemplateBundle = {
    id: 'lesson-c6-1',
    name: 'C6.1 — DNS A, CNAME y MX',
    description: 'Configura registros A, CNAME y MX en SRV-DNS.',
    devices: [pc, srv],
    links,
    zones: [],
  };
  const initial = cloneBundle(solution);
  const initSrv = initial.devices.find((d) => d.id === 'c61-dns');
  if (initSrv?.config.services.dns) {
    initSrv.config.services.dns.records = [
      { id: 'c61-a', name: 'web.empresa.local', type: 'A', value: '192.168.61.30', ttl: 300 },
    ];
  }
  return { solution, initial };
}

// ==========================================================================
// C6.2 — Telnet vs SSH
// ==========================================================================
function buildC62(): { solution: TemplateBundle; initial: TemplateBundle } {
  const pc = dev('pc', 'c62-pc', 'ADMIN-PC', 160, 220, [
    { id: 'c62-pc-eth0', name: 'eth0', ip: '10.62.0.10', prefix: 24 },
  ]);
  const srv = dev('server', 'c62-srv', 'SRV-LINUX', 640, 220, [
    { id: 'c62-srv-eth0', name: 'eth0', ip: '10.62.0.20', prefix: 24 },
  ]);
  srv.config.sshEnabled = true;
  const links = [lnk('c62-l1', pc, 'c62-pc-eth0', srv, 'c62-srv-eth0')];
  const solution: TemplateBundle = {
    id: 'lesson-c6-2',
    name: 'C6.2 — Acceso remoto cifrado SSH',
    description: 'Habilita SSH (puerto 22) en lugar de administración en texto claro.',
    devices: [pc, srv],
    links,
    zones: [],
  };
  const initial = cloneBundle(solution);
  const initSrv = initial.devices.find((d) => d.id === 'c62-srv');
  if (initSrv) initSrv.config.sshEnabled = false;
  return { solution, initial };
}

// ==========================================================================
// C6.3a — FTP y SFTP
// ==========================================================================
function buildC63a(): { solution: TemplateBundle; initial: TemplateBundle } {
  const pc = dev('pc', 'c63a-pc', 'PC-OPERADOR', 160, 220, [
    { id: 'c63a-pc-eth0', name: 'eth0', ip: '192.168.63.10', prefix: 24 },
  ]);
  const nas = dev('nas', 'c63a-nas', 'NAS-ARCHIVOS', 640, 220, [
    { id: 'c63a-nas-eth0', name: 'eth0', ip: '192.168.63.20', prefix: 24 },
  ]);
  const svc = ensureDeviceServices(nas.config.services);
  svc.fileServer = {
    ...svc.fileServer,
    enabled: true,
    protocol: 'sftp',
    port: 22,
    files: [
      {
        id: 'c63a-f1',
        name: 'respaldo-config.txt',
        sizeKb: 12,
        updatedAt: 1764936000000,
        owner: 'admin',
        content: 'hostname R1',
      },
    ],
  };
  nas.config.services = svc;
  const links = [lnk('c63a-l1', pc, 'c63a-pc-eth0', nas, 'c63a-nas-eth0')];
  const solution: TemplateBundle = {
    id: 'lesson-c6-3a',
    name: 'C6.3a — Transferencia segura SFTP',
    description: 'Activa SFTP en NAS-ARCHIVOS y verifica el archivo en destino.',
    devices: [pc, nas],
    links,
    zones: [],
  };
  const initial = cloneBundle(solution);
  const initNas = initial.devices.find((d) => d.id === 'c63a-nas');
  if (initNas?.config.services.fileServer) {
    initNas.config.services.fileServer.enabled = false;
    initNas.config.services.fileServer.files = [];
  }
  return { solution, initial };
}

// ==========================================================================
// C6.4 — SMTP, MIME, POP, IMAP
// ==========================================================================
function buildC64(): { solution: TemplateBundle; initial: TemplateBundle } {
  const pc = dev('pc', 'c64-pc', 'PC-USUARIO', 160, 220, [
    { id: 'c64-pc-eth0', name: 'eth0', ip: '192.168.64.10', prefix: 24 },
  ]);
  const mail = dev('mail-server', 'c64-mail', 'SRV-CORREO', 640, 220, [
    { id: 'c64-mail-eth0', name: 'eth0', ip: '192.168.64.20', prefix: 24 },
  ]);
  const svc = ensureDeviceServices(mail.config.services);
  svc.mail = {
    ...svc.mail,
    enabled: true,
    domain: 'campus.local',
    accounts: [
      { id: 'c64-acc1', address: 'ana@campus.local', name: 'Ana', password: 'demo' },
      { id: 'c64-acc2', address: 'luis@campus.local', name: 'Luis', password: 'demo' },
    ],
    messages: [
      {
        id: 'c64-msg1',
        from: 'ana@campus.local',
        to: 'luis@campus.local',
        subject: 'Entrega con adjunto MIME',
        body: 'Adjunto reporte.pdf codificado en Base64 MIME.',
        timestamp: 1764936000000,
        read: false,
      },
    ],
  };
  mail.config.services = svc;
  const links = [lnk('c64-l1', pc, 'c64-pc-eth0', mail, 'c64-mail-eth0')];
  const solution: TemplateBundle = {
    id: 'lesson-c6-4',
    name: 'C6.4 — Correo SMTP/IMAP/MIME',
    description: 'Habilita el servidor de correo y entrega un mensaje entre cuentas.',
    devices: [pc, mail],
    links,
    zones: [],
  };
  const initial = cloneBundle(solution);
  const initMail = initial.devices.find((d) => d.id === 'c64-mail');
  if (initMail?.config.services.mail) {
    initMail.config.services.mail.enabled = false;
    initMail.config.services.mail.messages = [];
  }
  return { solution, initial };
}

// ==========================================================================
// C6.5 — HTTP y HTTPS
// ==========================================================================
function buildC65(): { solution: TemplateBundle; initial: TemplateBundle } {
  const pc = dev('pc', 'c65-pc', 'PC-NAVEGADOR', 160, 220, [
    { id: 'c65-pc-eth0', name: 'eth0', ip: '192.168.65.10', prefix: 24 },
  ]);
  const web = dev('web-server', 'c65-web', 'SRV-WEB', 640, 220, [
    { id: 'c65-web-eth0', name: 'eth0', ip: '192.168.65.20', prefix: 24 },
  ]);
  const svc = ensureDeviceServices(web.config.services);
  svc.http = {
    ...svc.http,
    enabled: true,
    httpsEnabled: true,
    title: 'Sitio Seguro',
    html: '<h1>HTTPS Activo</h1>',
  };
  web.config.services = svc;
  const links = [lnk('c65-l1', pc, 'c65-pc-eth0', web, 'c65-web-eth0')];
  const solution: TemplateBundle = {
    id: 'lesson-c6-5',
    name: 'C6.5 — HTTP y HTTPS',
    description: 'Publica el sitio web con soporte HTTP (80) y HTTPS (443).',
    devices: [pc, web],
    links,
    zones: [],
  };
  const initial = cloneBundle(solution);
  const initWeb = initial.devices.find((d) => d.id === 'c65-web');
  if (initWeb?.config.services.http) {
    initWeb.config.services.http.httpsEnabled = false;
  }
  return { solution, initial };
}

// ==========================================================================
// C7.1 — IoT: sensor que reporta a un servidor
// ==========================================================================
function buildC71(): { solution: TemplateBundle; initial: TemplateBundle } {
  const sensor = dev('ip-camera', 'c71-sensor', 'SENSOR-TEMP-01', 160, 220, [
    { id: 'c71-s-eth0', name: 'eth0', ip: '10.71.10.15', prefix: 24, gateway: '10.71.10.1' },
  ]);
  sensor.config.notes = 'telemetry=mqtt;topic=aula/temperatura;target=10.71.20.10';
  const gw = dev('router', 'c71-gw', 'GW-IOT', 440, 220, [
    { id: 'c71-gw-lan', name: 'Gi0/0', ip: '10.71.10.1', prefix: 24 },
    { id: 'c71-gw-srv', name: 'Gi0/1', ip: '10.71.20.1', prefix: 24 },
  ]);
  const srv = dev('server', 'c71-srv', 'SRV-TELEMETRIA', 740, 220, [
    { id: 'c71-srv-eth0', name: 'eth0', ip: '10.71.20.10', prefix: 24, gateway: '10.71.20.1' },
  ]);
  const links = [
    lnk('c71-l1', sensor, 'c71-s-eth0', gw, 'c71-gw-lan'),
    lnk('c71-l2', gw, 'c71-gw-srv', srv, 'c71-srv-eth0'),
  ];
  const solution: TemplateBundle = {
    id: 'lesson-c7-1',
    name: 'C7.1 — Telemetría IoT hacia servidor',
    description: 'Conecta el sensor IoT a través del gateway hacia SRV-TELEMETRIA.',
    devices: [sensor, gw, srv],
    links,
    zones: [],
  };
  const initial = cloneBundle(solution);
  const initSensor = initial.devices.find((d) => d.id === 'c71-sensor');
  if (initSensor) initSensor.interfaces[0].gateway = undefined;
  return { solution, initial };
}

const c61 = buildC61();
const c62 = buildC62();
const c63a = buildC63a();
const c64 = buildC64();
const c65 = buildC65();
const c71 = buildC71();

const c61Objectives: LabObjective[] = [
  {
    id: 'c61-a-cname',
    title: 'Registros A y CNAME activos',
    description: 'www.empresa.local (CNAME) resuelve vía web.empresa.local a 192.168.61.30.',
    validate: (ctx) => {
      const dns = findDevice(ctx, 'c61-dns');
      return dns ? resolveDns('www.empresa.local', [dns])?.ip === '192.168.61.30' : false;
    },
    diagnose: () => 'Falta el registro CNAME www.empresa.local → web.empresa.local en SRV-DNS.',
  },
  {
    id: 'c61-mx',
    title: 'Registro MX configurado',
    description: 'empresa.local tiene un registro MX apuntando a mail.empresa.local.',
    validate: (ctx) =>
      Boolean(
        findDevice(ctx, 'c61-dns')?.config.services.dns.records.some(
          (r) => r.type === 'MX' && r.name === 'empresa.local',
        ),
      ),
    diagnose: () => 'Falta el registro MX para empresa.local en SRV-DNS.',
  },
];

const c62Objectives: LabObjective[] = [
  {
    id: 'c62-ssh',
    title: 'SSH habilitado en SRV-LINUX',
    description: 'Activa SSH (puerto 22 cifrado) en SRV-LINUX.',
    validate: (ctx) => Boolean(findDevice(ctx, 'c62-srv')?.config.sshEnabled),
    diagnose: () => 'SSH está deshabilitado en SRV-LINUX; actívalo en el inspector.',
  },
  {
    id: 'c62-ping',
    title: 'Conectividad ADMIN-PC → SRV-LINUX',
    description: 'ADMIN-PC alcanza a SRV-LINUX.',
    validate: (ctx) => pingWorks(ctx, 'c62-pc', 'c62-srv'),
  },
];

const c63aObjectives: LabObjective[] = [
  {
    id: 'c63a-sftp',
    title: 'Servicio SFTP activo',
    description: 'Habilita el servidor de archivos en modo SFTP.',
    validate: (ctx) => {
      const filesSvc = findDevice(ctx, 'c63a-nas')?.config.services.fileServer;
      return Boolean(filesSvc?.enabled && filesSvc.protocol === 'sftp');
    },
    diagnose: () => 'El servicio de archivos en NAS-ARCHIVOS está desactivado o no usa SFTP.',
  },
  {
    id: 'c63a-file',
    title: 'Archivo transferido en destino',
    description: 'NAS-ARCHIVOS contiene al menos un archivo publicado.',
    validate: (ctx) => (findDevice(ctx, 'c63a-nas')?.config.services.fileServer.files.length ?? 0) > 0,
    diagnose: () => 'No hay archivos disponibles en NAS-ARCHIVOS.',
  },
];

const c64Objectives: LabObjective[] = [
  {
    id: 'c64-mail-on',
    title: 'Servidor SMTP/IMAP habilitado',
    description: 'Activa el servicio de correo en SRV-CORREO.',
    validate: (ctx) => Boolean(findDevice(ctx, 'c64-mail')?.config.services.mail.enabled),
    diagnose: () => 'El servicio de correo en SRV-CORREO está apagado.',
  },
  {
    id: 'c64-msg',
    title: 'Mensaje entregado en buzón',
    description: 'Existe al menos un correo entregado en SRV-CORREO.',
    validate: (ctx) => (findDevice(ctx, 'c64-mail')?.config.services.mail.messages.length ?? 0) > 0,
    diagnose: () => 'Aún no hay mensajes registrados en SRV-CORREO.',
  },
];

const c65Objectives: LabObjective[] = [
  {
    id: 'c65-https',
    title: 'HTTP y HTTPS habilitados',
    description: 'SRV-WEB responde tanto por HTTP (80) como por HTTPS (443).',
    validate: (ctx) => {
      const http = findDevice(ctx, 'c65-web')?.config.services.http;
      return Boolean(http?.enabled && http.httpsEnabled);
    },
    diagnose: () => 'HTTPS (puerto 443) está deshabilitado en SRV-WEB.',
  },
  {
    id: 'c65-ping',
    title: 'Conectividad cliente → servidor web',
    description: 'PC-NAVEGADOR alcanza a SRV-WEB.',
    validate: (ctx) => pingWorks(ctx, 'c65-pc', 'c65-web'),
  },
];

const c71Objectives: LabObjective[] = [
  {
    id: 'c71-gw',
    title: 'Gateway IoT configurado en el sensor',
    description: 'SENSOR-TEMP-01 usa 10.71.10.1 como gateway.',
    validate: (ctx) => findDevice(ctx, 'c71-sensor')?.interfaces[0]?.gateway === '10.71.10.1',
    diagnose: () => 'SENSOR-TEMP-01 no tiene configurado su gateway 10.71.10.1.',
  },
  {
    id: 'c71-reach',
    title: 'Entrega de telemetría a SRV-TELEMETRIA',
    description: 'SENSOR-TEMP-01 alcanza a SRV-TELEMETRIA (10.71.20.10).',
    validate: (ctx) => pingWorks(ctx, 'c71-sensor', 'c71-srv'),
  },
];

export const LESSON_LABS_C6_C7: LabScenario[] = [
  {
    id: 'lesson-c6-1',
    title: 'C6.1 — Registros DNS A, CNAME y MX',
    subtitle: 'Completa la zona DNS en SRV-DNS',
    difficulty: 'Básico',
    duration: '15 min',
    hints: ['Agrega CNAME www.empresa.local → web.empresa.local y MX empresa.local → mail.empresa.local.'],
    initialTopology: c61.initial,
    solution: c61.solution,
    objectives: c61Objectives,
  },
  {
    id: 'lesson-c6-2',
    title: 'C6.2 — Acceso remoto seguro con SSH',
    subtitle: 'Habilita SSH en SRV-LINUX',
    difficulty: 'Básico',
    duration: '10 min',
    hints: ['Activa la opción SSH en el inspector de SRV-LINUX.'],
    initialTopology: c62.initial,
    solution: c62.solution,
    objectives: c62Objectives,
  },
  {
    id: 'lesson-c6-3a',
    title: 'C6.3a — Transferencia con SFTP',
    subtitle: 'Habilita SFTP y publica un archivo en el NAS',
    difficulty: 'Básico',
    duration: '10 min',
    hints: ['Abre Servicios → Archivos en NAS-ARCHIVOS, actívalo en SFTP y crea un archivo.'],
    initialTopology: c63a.initial,
    solution: c63a.solution,
    objectives: c63aObjectives,
  },
  {
    id: 'lesson-c6-4',
    title: 'C6.4 — Correo SMTP/IMAP/MIME',
    subtitle: 'Activa el servidor de correo y entrega un mensaje',
    difficulty: 'Intermedio',
    duration: '15 min',
    hints: ['Activa el servicio de correo en SRV-CORREO y envía un mensaje entre cuentas.'],
    initialTopology: c64.initial,
    solution: c64.solution,
    objectives: c64Objectives,
  },
  {
    id: 'lesson-c6-5',
    title: 'C6.5 — Publicación HTTP y HTTPS',
    subtitle: 'Habilita HTTPS (443) además de HTTP (80) en SRV-WEB',
    difficulty: 'Básico',
    duration: '10 min',
    hints: ['En SRV-WEB → Servicios → Web activa HTTPS.'],
    initialTopology: c65.initial,
    solution: c65.solution,
    objectives: c65Objectives,
  },
  {
    id: 'lesson-c7-1',
    title: 'C7.1 — Reporte IoT hacia servidor',
    subtitle: 'Configura el gateway del sensor para reportar a SRV-TELEMETRIA',
    difficulty: 'Básico',
    duration: '10 min',
    hints: ['Configura 10.71.10.1 como gateway en SENSOR-TEMP-01.'],
    initialTopology: c71.initial,
    solution: c71.solution,
    objectives: c71Objectives,
  },
];
