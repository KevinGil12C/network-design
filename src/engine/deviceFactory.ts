/* ==========================================================================
 * Fábrica de dispositivos, metadatos y utilidades de interfaces
 * Autor: Kevin Jesus Coyote Gil (KevinGil12C) — MIT License 2026
 * ========================================================================== */

import type {
  BuiltinDeviceType,
  Device,
  DeviceConfig,
  DeviceInterface,
  DeviceMeta,
  DeviceServices,
  DeviceType,
  MediaType,
} from '../types/network';
import {
  getDeviceMeta,
  getDevicePlugin,
  getPluginNameBase,
  pluginCapabilities,
} from '../plugins/devicePlugins';
import type { DevicePlugin } from '../plugins/types';
import { registerBuiltins } from '../plugins/builtins';
import { detectIpConflicts, isApipa, maskToPrefix } from './subnetting';

const BUILTIN_DEVICE_META: Record<BuiltinDeviceType, DeviceMeta> = {
  router: {
    type: 'router',
    label: 'Router Empresarial',
    short: 'Router',
    category: 'routing',
    accent: '#3b82f6',
    rackUnits: 2,
    terminal: 'cisco',
    description: 'Enrutador L3 Cisco IOS con interfaces Gigabit, rutas estáticas, NAT y firewall.',
  },
  mikrotik: {
    type: 'mikrotik',
    label: 'MikroTik RouterOS (GNS3)',
    short: 'MikroTik',
    category: 'routing',
    accent: '#3b82f6',
    rackUnits: 1,
    terminal: 'cisco',
    description: 'Router MikroTik RB/CCR de 5 puertos Ethernet + SFP para enrutamiento avanzado y lab GNS3.',
  },
  'load-balancer': {
    type: 'load-balancer',
    label: 'Balanceador Multi-WAN',
    short: 'Balanceador',
    category: 'routing',
    accent: '#3b82f6',
    rackUnits: 1,
    terminal: 'cisco',
    description: 'Router balanceador Multi-WAN (ej. Omada ER605) con doble salida ISP y failover.',
  },
  'modem-ont': {
    type: 'modem-ont',
    label: 'Módem / ONT Fibra ISP',
    short: 'Módem ONT',
    category: 'wan',
    accent: '#64748b',
    rackUnits: 1,
    terminal: 'cisco',
    description: 'Módem / ONT de proveedor de Internet (GPON/DOCSIS) que entrega enlace WAN al router o firewall.',
  },
  'switch-l2': {
    type: 'switch-l2',
    label: 'Switch Capa 2',
    short: 'Switch L2',
    category: 'switching',
    accent: '#22d3ee',
    rackUnits: 1,
    terminal: 'cisco',
    description: 'Conmutador de acceso con VLANs 802.1Q, trunking y MAC learning.',
  },
  'switch-l3': {
    type: 'switch-l3',
    label: 'Switch Capa 3',
    short: 'Switch L3',
    category: 'switching',
    accent: '#0ea5e9',
    rackUnits: 1,
    terminal: 'cisco',
    description: 'Conmutador multicapa con SVIs y enrutamiento entre VLANs.',
  },
  'switch-poe': {
    type: 'switch-poe',
    label: 'Switch PoE',
    short: 'Switch PoE',
    category: 'switching',
    accent: '#0891b2',
    rackUnits: 1,
    terminal: 'cisco',
    description: 'Switch con alimentación PoE para APs, cámaras y teléfonos IP.',
  },
  firewall: {
    type: 'firewall',
    label: 'Firewall Next-Gen',
    short: 'Firewall',
    category: 'routing',
    accent: '#f97316',
    rackUnits: 2,
    terminal: 'cisco',
    description: 'Cortafuegos stateful con zonas inside/outside/dmz, ACL y NAT.',
  },
  pc: {
    type: 'pc',
    label: 'PC Escritorio',
    short: 'PC',
    category: 'endpoint',
    accent: '#10b981',
    rackUnits: 1,
    terminal: 'windows',
    description: 'Estación de trabajo con configuración IP, terminal CMD y navegador.',
  },
  laptop: {
    type: 'laptop',
    label: 'Laptop',
    short: 'Laptop',
    category: 'endpoint',
    accent: '#34d399',
    rackUnits: 1,
    terminal: 'windows',
    description: 'Equipo portátil con NIC Ethernet y Wi-Fi.',
  },
  server: {
    type: 'server',
    label: 'Servidor Multi-NIC',
    short: 'Servidor',
    category: 'endpoint',
    accent: '#8b5cf6',
    rackUnits: 2,
    terminal: 'linux',
    description: 'Servidor empresarial multipropósito con DHCP, DNS, Web/Proxy, BD SQL, Correo, FTP/SMB, Syslog y PBX.',
  },
  'server-web': {
    type: 'server-web',
    label: 'Servidor Web / Proxy',
    short: 'Srv Web',
    category: 'endpoint',
    accent: '#3b82f6',
    rackUnits: 1,
    terminal: 'linux',
    description: 'Servidor Nginx/Apache con HTTP/HTTPS y API REST (/api/status) prehabilitados.',
  },
  'server-db': {
    type: 'server-db',
    label: 'Servidor Base de Datos',
    short: 'Srv BD SQL',
    category: 'endpoint',
    accent: '#22c55e',
    rackUnits: 2,
    terminal: 'linux',
    description: 'Servidor dedicado MySQL 8.0 / PostgreSQL 16 listo para consultas remotas en puerto 3306.',
  },
  'server-mail': {
    type: 'server-mail',
    label: 'Servidor de Correo',
    short: 'Srv Correo',
    category: 'endpoint',
    accent: '#eab308',
    rackUnits: 2,
    terminal: 'linux',
    description: 'Servidor SMTP/IMAP/POP3 corporativo listo para envío y recepción de correo interno.',
  },
  'server-virt': {
    type: 'server-virt',
    label: 'Hipervisor Proxmox / ESXi',
    short: 'Proxmox VE',
    category: 'endpoint',
    accent: '#f97316',
    rackUnits: 2,
    terminal: 'linux',
    description: 'Host de virtualización con 4 NICs (gestión, VMs, almacenamiento) y panel web.',
  },
  nas: {
    type: 'nas',
    label: 'NAS Storage (Synology/QNAP)',
    short: 'NAS',
    category: 'endpoint',
    accent: '#22c55e',
    rackUnits: 2,
    terminal: 'linux',
    description: 'Almacenamiento en red NAS con 2 NICs y servidor de archivos SMB/FTP activo.',
  },
  'backup-nas': {
    type: 'backup-nas',
    label: 'NAS de Respaldo / Backup',
    short: 'NAS Backup',
    category: 'endpoint',
    accent: '#22c55e',
    rackUnits: 2,
    terminal: 'linux',
    description: 'NAS dedicado para copias de seguridad automatizadas (Veeam/SFTP/SMB) y snapshots.',
  },
  'license-server': {
    type: 'license-server',
    label: 'Servidor de Licencias (KMS/CONTPAQi)',
    short: 'Srv Licencias',
    category: 'endpoint',
    accent: '#eab308',
    rackUnits: 1,
    terminal: 'linux',
    description: 'Equipo dedicado a licenciamiento en red (CONTPAQi, Sentinel, FlexLM, KMS) con estado HTTP/API.',
  },
  'omada-controller': {
    type: 'omada-controller',
    label: 'Controladora Omada OC200',
    short: 'Omada OC200',
    category: 'switching',
    accent: '#3b82f6',
    rackUnits: 1,
    terminal: 'linux',
    description: 'Controladora hardware TP-Link Omada SDN para gestionar APs, switches y gateways desde el navegador.',
    typicalUse: 'Site / Rack principal, conectada al Switch PoE. Se administra vía GUI web desde cualquier PC o servidor.',
  },
  'omada-eap': {
    type: 'omada-eap',
    label: 'Access Point Omada EAP',
    short: 'Omada EAP',
    category: 'switching',
    accent: '#3b82f6',
    rackUnits: 1,
    terminal: 'cisco',
    description: 'Punto de acceso Wi-Fi empresarial TP-Link Omada (EAP245/EAP650) adoptado por Omada Controller.',
    typicalUse: 'Techos de oficinas, pasillos o salas de juntas, alimentado por cable Cat6 desde un Switch PoE.',
  },
  'wifi-repeater': {
    type: 'wifi-repeater',
    label: 'Repetidor / Extensor Wi-Fi',
    short: 'Repetidor Wi-Fi',
    category: 'switching',
    accent: '#3b82f6',
    rackUnits: 1,
    terminal: 'none',
    description: 'Repetidor inalámbrico / nodo Mesh que extiende la cobertura Wi-Fi con puerto LAN auxiliar.',
  },
  'ptp-antenna': {
    type: 'ptp-antenna',
    label: 'Antena Radioenlace PtP',
    short: 'Antena PtP',
    category: 'wan',
    accent: '#3b82f6',
    rackUnits: 1,
    terminal: 'cisco',
    description: 'Antena direccional punto a punto (Ubiquiti/MikroTik) para enlazar edificios o sucursales.',
  },
  smartphone: {
    type: 'smartphone',
    label: 'Equipo Wi-Fi (Móvil / Tablet)',
    short: 'Móvil Wi-Fi',
    category: 'endpoint',
    accent: '#22c55e',
    rackUnits: 1,
    terminal: 'windows',
    description: 'Dispositivo móvil conectado por Wi-Fi (DHCP/navegador/correo) para pruebas inalámbricas.',
  },
  'mfp-printer': {
    type: 'mfp-printer',
    label: 'Multifuncional Red (MFP)',
    short: 'Multifuncional',
    category: 'endpoint',
    accent: '#eab308',
    rackUnits: 1,
    terminal: 'none',
    description: 'Copiadora/escáner multifuncional de oficina (Ricoh/Xerox/Kyocera) con escaneo a carpeta SMB.',
  },
  'pbx-panasonic': {
    type: 'pbx-panasonic',
    label: 'Conmutador Panasonic (PBX)',
    short: 'PBX Panasonic',
    category: 'endpoint',
    accent: '#3b82f6',
    rackUnits: 2,
    terminal: 'linux',
    description: 'Central telefónica híbrida Panasonic KX-NS/TDA con troncales, extensiones análogas, digitales y SIP.',
  },
  'analog-phone': {
    type: 'analog-phone',
    label: 'Teléfono Análogo (RJ11)',
    short: 'Tel. Análogo',
    category: 'endpoint',
    accent: '#94a3b8',
    rackUnits: 1,
    terminal: 'none',
    description: 'Teléfono análogo convencional conectado a extensión del conmutador o adaptador ATA.',
  },
  'digital-phone': {
    type: 'digital-phone',
    label: 'Teléfono Digital Multilínea',
    short: 'Tel. Multilínea',
    category: 'endpoint',
    accent: '#3b82f6',
    rackUnits: 1,
    terminal: 'none',
    description: 'Teléfono digital propietario multilínea (tipo Panasonic KX-DT) con pantalla y teclas BLF.',
  },
  'ip-camera': {
    type: 'ip-camera',
    label: 'Cámara IP PoE',
    short: 'Cámara IP',
    category: 'endpoint',
    accent: '#94a3b8',
    rackUnits: 1,
    terminal: 'none',
    description: 'Cámara de videovigilancia IP alimentada por PoE conectada a NVR.',
  },
  'ptz-camera': {
    type: 'ptz-camera',
    label: 'Cámara Domo PTZ 360°',
    short: 'Cámara PTZ',
    category: 'endpoint',
    accent: '#94a3b8',
    rackUnits: 1,
    terminal: 'none',
    description: 'Cámara domo motorizada PTZ PoE+ para monitoreo perimetral y bodegas.',
  },
  nvr: {
    type: 'nvr',
    label: 'NVR Grabador CCTV',
    short: 'NVR CCTV',
    category: 'endpoint',
    accent: '#64748b',
    rackUnits: 2,
    terminal: 'linux',
    description: 'Grabador de video en red (NVR) con doble NIC para red de cámaras y monitoreo LAN.',
  },
  'alarm-panel': {
    type: 'alarm-panel',
    label: 'Panel de Alarma IP',
    short: 'Alarma IP',
    category: 'endpoint',
    accent: '#ef4444',
    rackUnits: 1,
    terminal: 'none',
    description: 'Central de alarma contra intrusión (DSC/Hikvision) con comunicador Ethernet IP.',
  },
  'access-control': {
    type: 'access-control',
    label: 'Biométrico / Control Acceso',
    short: 'Biométrico',
    category: 'endpoint',
    accent: '#3b82f6',
    rackUnits: 1,
    terminal: 'none',
    description: 'Terminal biométrico de asistencia y control de puertas (ZKTeco) conectado por Ethernet.',
  },
  ups: {
    type: 'ups',
    label: 'UPS Rack 2U (No-Break)',
    short: 'UPS Rack',
    category: 'physical',
    accent: '#eab308',
    rackUnits: 2,
    terminal: 'none',
    description: 'Sistema de energía ininterrumpida (UPS) para rack 19" con tarjeta de gestión de red.',
  },
  'access-point': {
    type: 'access-point',
    label: 'Access Point Wi-Fi',
    short: 'Access Point',
    category: 'switching',
    accent: '#a855f7',
    rackUnits: 1,
    terminal: 'cisco',
    description: 'Punto de acceso inalámbrico que extiende la LAN a clientes Wi-Fi.',
  },
  printer: {
    type: 'printer',
    label: 'Impresora de Red',
    short: 'Impresora',
    category: 'endpoint',
    accent: '#eab308',
    rackUnits: 1,
    terminal: 'none',
    description: 'Impresora con interfaz Ethernet y dirección IP fija o DHCP.',
  },
  'voip-phone': {
    type: 'voip-phone',
    label: 'Teléfono VoIP',
    short: 'Teléfono IP',
    category: 'endpoint',
    accent: '#f43f5e',
    rackUnits: 1,
    terminal: 'none',
    description: 'Teléfono SIP que registra extensiones contra la PBX del servidor.',
  },
  cloud: {
    type: 'cloud',
    label: 'Nube Internet',
    short: 'Internet',
    category: 'wan',
    accent: '#64748b',
    rackUnits: 1,
    terminal: 'none',
    description: 'Nube WAN/Internet para simular enlaces de proveedor y salida a Internet.',
  },
  'patch-panel': {
    type: 'patch-panel',
    label: 'Patch Panel 24P',
    short: 'Patch Panel',
    category: 'physical',
    accent: '#94a3b8',
    rackUnits: 1,
    terminal: 'none',
    description: 'Panel de parcheo Cat6 de 24 puertos para cableado estructurado.',
  },
  'wall-jack': {
    type: 'wall-jack',
    label: 'Roseta RJ45',
    short: 'Roseta',
    category: 'physical',
    accent: '#cbd5e1',
    rackUnits: 1,
    terminal: 'none',
    description: 'Roseta de pared RJ45 que representa la toma final del cableado.',
  },
};

export const DEVICE_META = new Proxy(BUILTIN_DEVICE_META, {
  get(target, key, receiver) {
    if (typeof key === 'string' && !Object.prototype.hasOwnProperty.call(target, key)) {
      return getDeviceMeta(key as DeviceType);
    }
    return Reflect.get(target, key, receiver);
  },
}) as Record<BuiltinDeviceType, DeviceMeta> & Record<string, DeviceMeta>;

export const MEDIA_META: Record<
  MediaType,
  { label: string; short: string; color: string; maxLength: number; description: string }
> = {
  auto: {
    label: 'Cable Automático',
    short: 'Auto',
    color: '#06b6d4',
    maxLength: 100,
    description: 'Selecciona automáticamente el mejor medio (rayo).',
  },
  cat6: {
    label: 'UTP Cat6',
    short: 'Cat6',
    color: '#10b981',
    maxLength: 100,
    description: 'Cobre UTP Cat6, máximo 100 m por canal.',
  },
  fiber: {
    label: 'Fibra Óptica SFP',
    short: 'Fibra',
    color: '#a855f7',
    maxLength: 10000,
    description: 'Fibra óptica SFP para distancias extendidas.',
  },
  serial: {
    label: 'Serial DCE/DTE',
    short: 'Serial',
    color: '#f59e0b',
    maxLength: 3000,
    description: 'Enlace serial WAN con reloj DCE/DTE.',
  },
  console: {
    label: 'Cable Consola',
    short: 'Consola',
    color: '#3b82f6',
    maxLength: 5,
    description: 'Cable consola azul para administración fuera de banda.',
  },
};

export const NAME_BASE: Record<BuiltinDeviceType, string> = {
  router: 'Router',
  mikrotik: 'MikroTik',
  'load-balancer': 'Balanceador',
  'modem-ont': 'ModemONT',
  'switch-l2': 'Switch',
  'switch-l3': 'SwitchL3',
  'switch-poe': 'SwitchPoE',
  firewall: 'Firewall',
  'omada-controller': 'OmadaOC200',
  'omada-eap': 'OmadaEAP',
  'wifi-repeater': 'Repeater',
  'ptp-antenna': 'AntenaPtP',
  pc: 'PC',
  laptop: 'Laptop',
  smartphone: 'Movil',
  server: 'Server',
  'server-web': 'SRV-Web',
  'server-db': 'SRV-DB',
  'server-mail': 'SRV-Mail',
  'server-virt': 'Proxmox',
  'license-server': 'SRV-Licencias',
  nas: 'NAS',
  'backup-nas': 'NAS-Backup',
  'access-point': 'AP',
  printer: 'Printer',
  'mfp-printer': 'Multifuncional',
  'pbx-panasonic': 'PBX-Panasonic',
  'voip-phone': 'PhoneIP',
  'analog-phone': 'TelAnalogo',
  'digital-phone': 'TelMultilinea',
  'ip-camera': 'CamIP',
  'ptz-camera': 'CamPTZ',
  nvr: 'NVR',
  'alarm-panel': 'AlarmaIP',
  'access-control': 'Biometrico',
  ups: 'UPS',
  cloud: 'Internet',
  'patch-panel': 'PatchPanel',
  'wall-jack': 'Roseta',
};

let macCounter = 0;

export function randomMac(): string {
  macCounter += 1;
  const a = (macCounter * 37 + 0x1a) & 255;
  const b = Math.floor(Math.random() * 256);
  const c = Math.floor(Math.random() * 256);
  const d = Math.floor(Math.random() * 256);
  return ['02', a.toString(16), b.toString(16), c.toString(16), d.toString(16), '01']
    .map((part) => part.padStart(2, '0').toUpperCase())
    .join(':');
}

export function createEmptyServices(): DeviceServices {
  return {
    dhcp: { enabled: false, pools: [], leases: [] },
    dns: { enabled: false, records: [] },
    http: {
      enabled: false,
      port: 80,
      httpsEnabled: false,
      httpsPort: 443,
      title: 'Intranet Network Design',
      html: '<h1>Bienvenido a la intranet</h1><p>Servidor HTTP de Network Design.</p>',
      routes: [],
    },
    database: {
      enabled: false,
      engine: 'mysql',
      port: 3306,
      username: 'root',
      password: 'admin123',
      databases: ['inventario_db', 'ventas_db'],
      allowedIps: ['0.0.0.0/0'],
    },
    mail: {
      enabled: false,
      domain: 'empresa.local',
      smtpPort: 25,
      imapPort: 143,
      pop3Port: 110,
      accounts: [],
      messages: [],
    },
    fileServer: {
      enabled: false,
      protocol: 'ftp',
      port: 21,
      users: [
        {
          id: 'ftp-admin',
          username: 'admin',
          password: 'ftp123',
          permission: 'admin',
        },
      ],
      files: [],
    },
    syslog: { enabled: false, entries: [] },
    pbx: { enabled: false, extensions: [] },
    firewallEnabled: false,
    nat: { enabled: false, rules: [] },
  };
}

export function ensureDeviceServices(services?: Partial<DeviceServices>): DeviceServices {
  const empty = createEmptyServices();
  if (!services) return empty;
  return {
    dhcp: services.dhcp ?? empty.dhcp,
    dns: services.dns ?? empty.dns,
    http: {
      ...empty.http,
      ...(services.http ?? {}),
      routes: services.http?.routes ?? [],
    },
    database: {
      ...empty.database,
      ...(services.database ?? {}),
    },
    mail: {
      ...empty.mail,
      ...(services.mail ?? {}),
      accounts: services.mail?.accounts ?? [],
      messages: services.mail?.messages ?? [],
    },
    fileServer: {
      ...empty.fileServer,
      ...(services.fileServer ?? {}),
      users: services.fileServer?.users ?? empty.fileServer.users,
      files: services.fileServer?.files ?? [],
    },
    syslog: services.syslog ?? empty.syslog,
    pbx: services.pbx ?? empty.pbx,
    firewallEnabled: Boolean(services.firewallEnabled),
    nat: services.nat ?? empty.nat,
  };
}

export function createInterface(
  name: string,
  kind: DeviceInterface['kind'] = 'ethernet',
  overrides: Partial<DeviceInterface> = {},
): DeviceInterface {
  return {
    id: `if-${name.replace(/[^a-zA-Z0-9]/g, '-').toLowerCase()}-${Math.random()
      .toString(36)
      .slice(2, 7)}`,
    name,
    kind,
    mac: randomMac(),
    enabled: true,
    speed: kind === 'serial' ? '1.5 Mbps' : kind === 'fiber' ? '10 Gbps' : '1 Gbps',
    ...overrides,
  };
}

export function buildInterfaces(type: DeviceType): DeviceInterface[] {
  switch (type) {
    case 'router':
      return [
        createInterface('GigabitEthernet0/0'),
        createInterface('GigabitEthernet0/1'),
        createInterface('GigabitEthernet0/2'),
      ];
    case 'mikrotik':
      return [
        createInterface('ether1', 'ethernet', { description: 'WAN' }),
        createInterface('ether2'),
        createInterface('ether3'),
        createInterface('ether4'),
        createInterface('ether5'),
        createInterface('sfp1', 'fiber'),
      ];
    case 'load-balancer':
      return [
        createInterface('WAN1', 'ethernet', { description: 'ISP1' }),
        createInterface('WAN2', 'ethernet', { description: 'ISP2' }),
        createInterface('LAN1', 'ethernet', { description: 'LAN' }),
        createInterface('LAN2', 'ethernet', { description: 'LAN' }),
      ];
    case 'modem-ont':
      return [
        createInterface('PON0/0', 'fiber', { description: 'ISP Fibra' }),
        createInterface('LAN1', 'ethernet', { description: 'Bridge/Router' }),
        createInterface('LAN2', 'ethernet'),
      ];
    case 'firewall':
      return [
        createInterface('GigabitEthernet0/0', 'ethernet', { description: 'inside' }),
        createInterface('GigabitEthernet0/1', 'ethernet', { description: 'outside' }),
        createInterface('GigabitEthernet0/2', 'ethernet', { description: 'dmz' }),
      ];
    case 'switch-l2':
    case 'switch-l3':
    case 'switch-poe':
      return [
        ...Array.from({ length: 8 }, (_, i) =>
          createInterface(`FastEthernet0/${i + 1}`, 'ethernet', {
            speed: '100 Mbps',
            mode: 'access',
            vlan: 1,
          }),
        ),
        createInterface('GigabitEthernet0/1', 'ethernet', { mode: 'access', vlan: 1 }),
        createInterface('GigabitEthernet0/2', 'ethernet', { mode: 'access', vlan: 1 }),
      ];
    case 'access-point':
    case 'omada-eap':
    case 'wifi-repeater':
      return [
        createInterface('GigabitEthernet0/1', 'ethernet'),
        createInterface('wlan0', 'wifi', { speed: '300 Mbps' }),
      ];
    case 'ptp-antenna':
      return [
        createInterface('eth0', 'ethernet', { description: 'PoE LAN' }),
        createInterface('wlan0', 'wifi', { speed: '450 Mbps', description: 'Enlace PtP 5GHz' }),
      ];
    case 'pbx-panasonic':
      return [
        createInterface('LAN0', 'ethernet', { description: 'SIP / Mgmt' }),
        createInterface('EXT1', 'ethernet', { description: 'Ext. 101' }),
        createInterface('EXT2', 'ethernet', { description: 'Ext. 102' }),
        createInterface('EXT3', 'ethernet', { description: 'Ext. 103' }),
        createInterface('EXT4', 'ethernet', { description: 'Ext. 104' }),
        createInterface('CO1', 'serial', { description: 'Troncal PSTN' }),
      ];
    case 'server':
    case 'server-web':
    case 'server-db':
    case 'server-mail':
    case 'license-server':
    case 'nas':
    case 'backup-nas':
    case 'nvr':
      return [
        createInterface('eth0'),
        createInterface('eth1'),
      ];
    case 'server-virt':
      return [
        createInterface('eth0', 'ethernet', { description: 'mgmt' }),
        createInterface('eth1', 'ethernet', { description: 'vm-trunk' }),
        createInterface('eth2', 'ethernet', { description: 'storage' }),
        createInterface('eth3', 'fiber', { description: 'cluster' }),
      ];
    case 'omada-controller':
      return [
        createInterface('eth0', 'ethernet', { description: 'PoE-In / Mgmt' }),
        createInterface('eth1', 'ethernet'),
      ];
    case 'laptop':
      return [createInterface('eth0'), createInterface('wlan0', 'wifi', { speed: '300 Mbps' })];
    case 'smartphone':
      return [createInterface('wlan0', 'wifi', { speed: '300 Mbps' })];
    case 'pc':
    case 'printer':
    case 'mfp-printer':
    case 'voip-phone':
    case 'analog-phone':
    case 'digital-phone':
    case 'ip-camera':
    case 'ptz-camera':
    case 'alarm-panel':
    case 'access-control':
    case 'ups':
    case 'wall-jack':
      return [createInterface('eth0')];
    case 'cloud':
      return [createInterface('GigabitEthernet0/0'), createInterface('GigabitEthernet0/1')];
    case 'patch-panel':
      return Array.from({ length: 24 }, (_, i) =>
        createInterface(`Fa0/${i + 1}`, 'ethernet', { speed: '1 Gbps' }),
      );
    default:
      return [createInterface('eth0')];
  }
}

function buildPluginInterfaces(plugin: DevicePlugin | undefined, type: DeviceType): DeviceInterface[] {
  if (!plugin) return buildInterfaces(type);
  try {
    return plugin.buildInterfaces();
  } catch {
    return buildInterfaces(type);
  }
}

export function createDevice(
  type: DeviceType,
  x: number,
  y: number,
  name?: string,
  id?: string,
): Device {
  const plugin = getDevicePlugin(type);
  type = plugin?.type ?? type;
  const meta = getDeviceMeta(type);
  const finalName = name ?? getPluginNameBase(type);
  let services = createEmptyServices();
  if (plugin?.createServices) {
    try {
      services = ensureDeviceServices(plugin.createServices());
    } catch {
      services = createEmptyServices();
    }
  }

  if (type === 'server-web') {
    services.http = {
      enabled: true,
      port: 80,
      httpsEnabled: true,
      httpsPort: 443,
      title: `Servidor Web · ${finalName}`,
      html: `<div style="font-family:system-ui;padding:24px"><h1>${finalName}</h1><p>Servidor Web HTTP/HTTPS operativo.</p></div>`,
      routes: [
        {
          id: 'route-status',
          path: '/api/status',
          contentType: 'application/json',
          statusCode: 200,
          body: JSON.stringify({ status: 'ok', host: finalName, engine: 'nginx' }, null, 2),
          enabled: true,
        },
      ],
    };
  } else if (type === 'server-db') {
    services.database.enabled = true;
  } else if (type === 'server-mail') {
    services.mail = {
      enabled: true,
      domain: 'empresa.local',
      smtpPort: 25,
      imapPort: 143,
      pop3Port: 110,
      accounts: [
        { id: 'acc-admin', address: 'admin@empresa.local', name: 'Admin', password: 'mail123' },
        { id: 'acc-soporte', address: 'soporte@empresa.local', name: 'Soporte', password: 'mail123' },
      ],
      messages: [],
    };
  } else if (type === 'nas') {
    services.fileServer = {
      enabled: true,
      protocol: 'smb',
      port: 445,
      users: [
        { id: 'nas-admin', username: 'admin', password: 'nas123', permission: 'admin' },
      ],
      files: [
        {
          id: 'nas-bkp',
          name: 'respaldo-site.tar.gz',
          sizeKb: 42500,
          updatedAt: Date.now(),
          owner: 'admin',
          content: 'Respaldo automatizado del site de comunicaciones.',
        },
        {
          id: 'nas-cfg',
          name: 'inventario-ips.csv',
          sizeKb: 14,
          updatedAt: Date.now(),
          owner: 'admin',
          content: 'hostname,ip,vlan\nR-Core,192.168.10.1,10\nNAS1,192.168.10.25,10',
        },
      ],
    };
  } else if (type === 'omada-controller') {
    services.http = {
      enabled: true,
      port: 8088,
      httpsEnabled: true,
      httpsPort: 8043,
      title: 'Omada SDN Controller',
      html: `<div style="font-family:system-ui;padding:24px"><h1>TP-Link Omada SDN Controller (${finalName})</h1><p>Gestión centralizada de Access Points, Switches y Gateways.</p></div>`,
      routes: [],
    };
    services.syslog.enabled = true;
  } else if (type === 'server-virt') {
    services.http = {
      enabled: true,
      port: 8006,
      httpsEnabled: true,
      httpsPort: 8006,
      title: `Proxmox VE · ${finalName}`,
      html: `<div style="font-family:system-ui;padding:24px"><h1>Proxmox Virtual Environment (${finalName})</h1><p>Nodo hipervisor KVM/LXC listo con 4 NICs físicas.</p></div>`,
      routes: [],
    };
  } else if (type === 'license-server') {
    services.http = {
      enabled: true,
      port: 80,
      title: `Servidor de Licencias · ${finalName}`,
      html: `<div style="font-family:system-ui;padding:24px"><h1>Servidor de Licencias (${finalName})</h1><p>Licencias activas: CONTPAQi (15/20), AutoCAD FlexLM (4/10), KMS Windows.</p></div>`,
      routes: [
        {
          id: 'route-lic-status',
          path: '/api/status',
          contentType: 'application/json',
          statusCode: 200,
          body: JSON.stringify(
            {
              status: 'licensed',
              server: finalName,
              licenses: { contpaqi: '15/20', flexlm: '4/10', kms: 'active' },
            },
            null,
            2,
          ),
          enabled: true,
        },
      ],
    };
  } else if (type === 'backup-nas') {
    services.fileServer = {
      enabled: true,
      protocol: 'sftp',
      port: 22,
      users: [
        { id: 'bkp-admin', username: 'backup', password: 'bkp123', permission: 'admin' },
      ],
      files: [
        {
          id: 'bkp-daily',
          name: 'backup-diario-bd.sql.gz',
          sizeKb: 184000,
          updatedAt: Date.now(),
          owner: 'backup',
          content: '-- Snapshot nocturno automatizado de bases de datos empresariales',
        },
        {
          id: 'bkp-vm',
          name: 'vm-erp-snapshot.vma',
          sizeKb: 920000,
          updatedAt: Date.now(),
          owner: 'backup',
          content: '[SNAPSHOT] Imagen incremental de servidor ERP',
        },
      ],
    };
  } else if (type === 'pbx-panasonic') {
    services.pbx = {
      enabled: true,
      extensions: [
        { id: 'pan-101', number: '101', name: 'Recepción', password: '101' },
        { id: 'pan-102', number: '102', name: 'Dirección', password: '102' },
        { id: 'pan-103', number: '103', name: 'Ventas', password: '103' },
        { id: 'pan-104', number: '104', name: 'Soporte TI', password: '104' },
      ],
    };
  }

  const capabilities = pluginCapabilities(type);
  const baseConfig: DeviceConfig = {
    hostname: finalName.toLowerCase().replace(/\s+/g, '-'),
    vlans: capabilities.switch || type === 'access-point' ? [{ id: 1, name: 'default' }] : [],
    staticRoutes: [],
    rip: { enabled: false, networks: [] },
    ospf: { enabled: false, area: 0, networks: [] },
    bgp: {
      enabled: false,
      asn: 65000,
      localPref: 100,
      neighbors: [],
      networks: [],
      redistribute: { ospf: false, rip: false },
    },
    wanFailover: { enabled: false },
    stp: { enabled: capabilities.switch, priority: 32768 },
    firewallRules: [],
    services,
  };
  let config = baseConfig;
  if (plugin?.createConfig) {
    try {
      config = plugin.createConfig(baseConfig) ?? baseConfig;
    } catch {
      config = baseConfig;
    }
  }

  return {
    id: id ?? `dev-${type}-${Math.random().toString(36).slice(2, 9)}`,
    type,
    name: finalName,
    x,
    y,
    interfaces: buildPluginInterfaces(plugin, type),
    config,
    status: 'ok',
    rack: { position: 0, units: meta.rackUnits },
  };
}

export function nextDeviceName(type: DeviceType, devices: Device[]): string {
  const base = getPluginNameBase(type);
  const existing = new Set(devices.map((d) => d.name));
  let index = 1;
  while (existing.has(`${base}${index}`)) index += 1;
  return `${base}${index}`;
}

export function getInterfaceByName(
  device: Device,
  name: string,
): DeviceInterface | undefined {
  return device.interfaces.find((i) => i.name === name);
}

export function primaryInterface(device: Device): DeviceInterface | undefined {
  return (
    device.interfaces.find((i) => i.ip && i.ip.length > 0 && i.enabled) ??
    device.interfaces.find((i) => i.enabled) ??
    device.interfaces[0]
  );
}

export function ipInterfaces(device: Device): DeviceInterface[] {
  return device.interfaces.filter((i) => i.ip && i.ip.length > 0);
}

export function isSwitch(device: Device): boolean {
  return pluginCapabilities(device.type).switch;
}

export function isRouterLike(device: Device): boolean {
  return pluginCapabilities(device.type).router;
}

export function isServerLike(device: Device): boolean {
  return pluginCapabilities(device.type).server;
}

export function isEndDevice(device: Device): boolean {
  return pluginCapabilities(device.type).endpoint;
}

export function isTerminalDevice(device: Device): boolean {
  return pluginCapabilities(device.type).terminal;
}

export const DEVICE_TYPICAL_USE: Record<BuiltinDeviceType, string> = {
  router: 'Borde de la red o interconexión entre VLANs/sucursales. Conecta el Módem/ISP hacia los Switches.',
  mikrotik: 'Sites de PyMEs, WISPs y laboratorios GNS3. Enrutamiento avanzado, VPN, colas de ancho de banda y failover.',
  'load-balancer': 'Entrada del site cuando hay 2 proveedores de Internet (ISP1 + ISP2) para balanceo y alta disponibilidad.',
  'modem-ont': 'Punto de llegada de la fibra óptica o coaxial del proveedor (Telmex, Totalplay, Izzi). Va antes del Router/Firewall.',
  'switch-l2': 'Cuarto de comunicaciones (IDF/MDF) para dar conectividad Ethernet y VLANs a PCs, impresoras y teléfonos.',
  'switch-l3': 'Core de edificios o campus grandes. Conmuta puertos y además enruta tráfico entre VLANs a velocidad de cable.',
  'switch-poe': 'Rack de acceso para alimentar por un solo cable Cat6 a Access Points Omada, Cámaras IP y Teléfonos VoIP.',
  firewall: 'Perímetro de la red (entre el Módem/ISP y la LAN/DMZ) para filtrar puertos, bloquear intrusiones y hacer NAT.',
  'omada-controller': 'Site / Rack conectado al Switch PoE. Gestiona y adopta todos los APs Omada EAP y switches desde su GUI web.',
  'omada-eap': 'Techos de oficinas, bodegas o salas de juntas. Se alimenta por PoE y se administra desde Omada Controller.',
  'wifi-repeater': 'Zonas con señal Wi-Fi débil donde no llega cableado estructurado (pasillos, oficinas alejadas).',
  'ptp-antenna': 'Azoteas o torres para enlazar dos edificios o sucursales por radioenlace direccional de 5 GHz.',
  pc: 'Estación de trabajo fija en escritorios de oficina conectada a una roseta RJ45 / Switch de acceso.',
  laptop: 'Equipo portátil de usuarios móviles conectado por Ethernet en escritorio o por Wi-Fi a los APs.',
  smartphone: 'Celulares o tablets corporativos conectados por Wi-Fi para probar DHCP, navegación y correo.',
  server: 'Site / Rack principal. Aloja servicios internos críticos (DHCP, DNS, Web, BD, Correo, Archivos).',
  'server-web': 'DMZ o red de servidores. Publica portales internos, intranets, APIs REST y proxy reverso HTTP/HTTPS.',
  'server-db': 'Red aislada de servidores (VLAN Servidores). Aloja bases de datos MySQL/PostgreSQL accesibles solo por IP autorizada.',
  'server-mail': 'Site o DMZ. Gestiona los buzones corporativos (@empresa.local) por SMTP/IMAP con registro DNS MX.',
  'server-virt': 'Rack del Data Center. Ejecuta múltiples máquinas virtuales (VMs) sobre un solo hardware con varias NICs.',
  'license-server': 'Red de servidores internos. Centraliza llaves de software en red (CONTPAQi, AutoCAD FlexLM, KMS Windows).',
  nas: 'Site / Rack. Repositorio central de carpetas compartidas (SMB/FTP) para documentos de toda la empresa.',
  'backup-nas': 'VLAN separada o sitio remoto. Recibe copias de seguridad nocturnas de servidores, BDs y máquinas virtuales.',
  'access-point': 'Techos o paredes de áreas comunes para dar cobertura inalámbrica corporativa y de invitados.',
  printer: 'Áreas compartidas de oficina con IP fija o reserva DHCP para impresión en red.',
  'mfp-printer': 'Pasillos o centros de copiado. Imprime en red y escanea documentos directo a carpetas compartidas del NAS.',
  'pbx-panasonic': 'Site telefónico. Recibe líneas telefónicas externas (troncales) y distribuye extensiones a toda la oficina.',
  'voip-phone': 'Escritorios de oficina. Se conecta al Switch PoE y se registra contra la central PBX por red IP.',
  'analog-phone': 'Caseta de vigilancia, bodegas o escritorios básicos. Se conecta por par telefónico al conmutador.',
  'digital-phone': 'Recepción, dirección y asistentes. Conectado al conmutador Panasonic con teclas rápidas (BLF) para múltiples líneas.',
  'ip-camera': 'Accesos, pasillos y perímetros. Alimentada por PoE desde el switch, graba continuamente hacia el NVR.',
  'ptz-camera': 'Estacionamientos, patios y almacenes amplios con giro 360° y zoom óptico conectado por PoE+.',
  nvr: 'Rack de seguridad / site. Recibe el video de todas las cámaras IP y lo almacena en discos duros locales.',
  'alarm-panel': 'Cuarto seguro / site. Centraliza sensores de movimiento/puertas y reporta alertas por red IP.',
  'access-control': 'Entradas principales y puertas del site. Registra asistencia y apertura de puertas por huella/tarjeta vía Ethernet.',
  ups: 'Parte inferior del Rack 19" (por peso). Protege routers, switches y servidores ante cortes de luz.',
  cloud: 'Representa la red externa de Internet o la nube del proveedor ISP fuera de tu edificio.',
  'patch-panel': 'Rack 19". Recibe todos los cables fijos de las rosetas de oficina para ordenarlos antes del switch.',
  'wall-jack': 'Pared junto a cada escritorio. Toma RJ45 final donde el usuario conecta su PC o teléfono.',
};

export function getDeviceTypicalUse(type: DeviceType): string {
  const meta = getDeviceMeta(type);
  return (
    meta.typicalUse ??
    DEVICE_TYPICAL_USE[type as BuiltinDeviceType] ??
    `Dispositivo ${meta.short} listo para integrarse en el diseño de red.`
  );
}

export function normalizeDevices(devices: Device[]): Device[] {
  const conflicts = detectIpConflicts(devices);
  return devices.map((device) => {
    const capabilities = pluginCapabilities(device.type);
    const hasConflict = conflicts.some((conflict) => conflict.deviceIds.includes(device.id));
    const hasApipa = device.interfaces.some((iface) => isApipa(iface.ip));
    const needsIp =
      capabilities.endpoint &&
      !device.interfaces.some((iface) => iface.enabled && iface.ip) &&
      !device.interfaces.some((iface) => iface.dhcp);
    let status: Device['status'] = 'ok';
    if (hasConflict) status = 'error';
    else if (hasApipa || needsIp) status = 'warning';
    return {
      ...device,
      status,
      config: {
        ...device.config,
        rip: device.config?.rip ?? { enabled: false, networks: [] },
        ospf: device.config?.ospf ?? { enabled: false, area: 0, networks: [] },
        bgp: device.config?.bgp ?? {
          enabled: false,
          asn: 65000,
          localPref: 100,
          neighbors: [],
          networks: [],
          redistribute: { ospf: false, rip: false },
        },
        wanFailover: device.config?.wanFailover ?? { enabled: false },
        stp: device.config?.stp ?? { enabled: capabilities.switch, priority: 32768 },
        services: ensureDeviceServices(device.config?.services),
      },
    };
  });
}

export function deviceSummary(device: Device): string {
  const iface = primaryInterface(device);
  if (!iface?.ip) return 'Sin IP configurada';
  const prefix = iface.mask ? maskToPrefixSafe(iface.mask) : 24;
  return `${iface.ip}/${prefix}`;
}

function maskToPrefixSafe(mask: string): number {
  return maskToPrefix(mask) ?? 24;
}

export function cloneDevice(device: Device, offsetX = 40, offsetY = 40): Device {
  return {
    ...device,
    id: `dev-${device.type}-${Math.random().toString(36).slice(2, 9)}`,
    name: `${device.name}-copy`,
    x: device.x + offsetX,
    y: device.y + offsetY,
    interfaces: device.interfaces.map((i) => ({
      ...i,
      id: `if-${Math.random().toString(36).slice(2, 9)}`,
      mac: randomMac(),
    })),
    config: {
      ...device.config,
      vlans: device.config.vlans.map((v) => ({ ...v })),
      staticRoutes: device.config.staticRoutes.map((r) => ({ ...r, id: `route-${Math.random().toString(36).slice(2, 8)}` })),
      rip: { enabled: device.config.rip?.enabled ?? false, networks: [...(device.config.rip?.networks ?? [])] },
      ospf: {
        enabled: device.config.ospf?.enabled ?? false,
        processId: device.config.ospf?.processId,
        area: device.config.ospf?.area ?? 0,
        networks: [...(device.config.ospf?.networks ?? [])],
      },
      bgp: {
        enabled: device.config.bgp?.enabled ?? false,
        asn: device.config.bgp?.asn ?? 65000,
        routerId: device.config.bgp?.routerId,
        localPref: device.config.bgp?.localPref ?? 100,
        neighbors: (device.config.bgp?.neighbors ?? []).map((neighbor) => ({ ...neighbor })),
        networks: [...(device.config.bgp?.networks ?? [])],
        redistribute: {
          ospf: device.config.bgp?.redistribute?.ospf ?? false,
          rip: device.config.bgp?.redistribute?.rip ?? false,
        },
      },
      wanFailover: {
        enabled: device.config.wanFailover?.enabled ?? false,
        primaryInterfaceId: device.config.wanFailover?.primaryInterfaceId,
        backupInterfaceId: device.config.wanFailover?.backupInterfaceId,
      },
      stp: { enabled: device.config.stp?.enabled ?? false, priority: device.config.stp?.priority ?? 32768 },
      firewallRules: device.config.firewallRules.map((r) => ({ ...r, id: `acl-${Math.random().toString(36).slice(2, 8)}` })),
      services: JSON.parse(JSON.stringify(device.config.services)) as DeviceServices,
    },
  };
}

registerBuiltins();
