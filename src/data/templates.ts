/* ==========================================================================
 * Plantillas precargadas — Network Design
 * Autor: Kevin Jesus Coyote Gil (KevinGil12C) — MIT License 2026
 * ========================================================================== */

import type {
  Device,
  DeviceInterface,
  DeviceType,
  DhcpPool,
  DnsRecord,
  FirewallRule,
  Link,
  MediaType,
  SubnetZone,
  TemplateBundle,
  Vlan,
} from '../types/network';
import { createDevice } from '../engine/deviceFactory';
import { prefixToMask } from '../engine/subnetting';

function dev(type: DeviceType, name: string, x: number, y: number): Device {
  const device = createDevice(type, x, y, name);
  device.config.hostname = name.toLowerCase().replace(/\s+/g, '-');
  return device;
}

function iface(device: Device, name: string): DeviceInterface {
  const found = device.interfaces.find((i) => i.name === name);
  if (!found) throw new Error(`Interfaz ${name} no encontrada en ${device.name}`);
  return found;
}

function setIp(device: Device, name: string, ip: string, prefix: number, gateway?: string): void {
  const mask = prefixToMask(prefix);
  device.interfaces = device.interfaces.map((i) =>
    i.name === name ? { ...i, ip, mask, gateway, dhcp: false, enabled: true } : i,
  );
}

function setDhcp(device: Device, name: string, gateway?: string): void {
  device.interfaces = device.interfaces.map((i) =>
    i.name === name ? { ...i, dhcp: true, gateway } : i,
  );
}

function setVlanPort(device: Device, name: string, vlan: number, mode: 'access' | 'trunk' = 'access'): void {
  device.interfaces = device.interfaces.map((i) =>
    i.name === name ? { ...i, vlan: mode === 'trunk' ? undefined : vlan, mode } : i,
  );
}

function setVlans(device: Device, vlans: Vlan[]): void {
  device.config.vlans = vlans;
}

function addRoute(device: Device, destination: string, prefix: number, nextHop: string): void {
  device.config.staticRoutes.push({
    id: `route-${device.id}-${device.config.staticRoutes.length}-${Math.random().toString(36).slice(2, 6)}`,
    destination,
    prefix,
    nextHop,
    metric: 1,
  });
}

function addRule(device: Device, rule: Omit<FirewallRule, 'id'>): void {
  device.config.firewallRules.push({
    ...rule,
    id: `acl-${device.id}-${device.config.firewallRules.length}-${Math.random().toString(36).slice(2, 6)}`,
  });
}

function mkLink(
  source: Device,
  sourceIface: string,
  target: Device,
  targetIface: string,
  media: MediaType = 'cat6',
  lengthM = 10,
  quality?: { latencyMs?: number; packetLossPercent?: number; bandwidthMbps?: number },
): Link {
  const isWan = source.type === 'cloud' || target.type === 'cloud' || media === 'serial';
  const sourceInterface = iface(source, sourceIface);
  const targetInterface = iface(target, targetIface);
  return {
    id: `link-${source.id}-${target.id}-${Math.random().toString(36).slice(2, 7)}`,
    source: source.id,
    sourceInterface: sourceInterface.id,
    target: target.id,
    targetInterface: targetInterface.id,
    media,
    lengthM,
    wireless: sourceInterface.kind === 'wifi' && targetInterface.kind === 'wifi',
    status: 'up',
    latencyMs: quality?.latencyMs ?? (isWan ? 45 : media === 'fiber' ? 2 : 1),
    packetLossPercent: quality?.packetLossPercent ?? (isWan ? 2 : 0),
    bandwidthMbps: quality?.bandwidthMbps ?? (media === 'fiber' ? 10000 : isWan ? 100 : 1000),
  };
}

function mkZone(
  name: string,
  network: string,
  prefix: number,
  vlanId: number | undefined,
  color: string,
  x: number,
  y: number,
  width: number,
  height: number,
  gateway?: string,
): SubnetZone {
  return {
    id: `zone-${name.toLowerCase().replace(/\s+/g, '-')}-${Math.random().toString(36).slice(2, 6)}`,
    name,
    network,
    prefix,
    vlanId,
    color,
    x,
    y,
    width,
    height,
    gateway,
    autoAssign: false,
  };
}

function dnsRecord(name: string, value: string, type: 'A' | 'CNAME' | 'MX' = 'A'): DnsRecord {
  return {
    id: `dns-${name.replace(/[^a-z0-9]/gi, '-')}-${Math.random().toString(36).slice(2, 6)}`,
    name,
    type,
    value,
    ttl: 3600,
  };
}

function dhcpPool(
  name: string,
  network: string,
  mask: string,
  gateway: string,
  dnsServer: string,
  startIp: string,
  endIp: string,
  reservations: DhcpPool['reservations'] = [],
): DhcpPool {
  return {
    id: `pool-${name.toLowerCase()}-${Math.random().toString(36).slice(2, 6)}`,
    name,
    network,
    mask,
    gateway,
    dnsServer,
    startIp,
    endIp,
    reservations,
    enabled: true,
  };
}

function enableHttp(device: Device, title: string, html: string): void {
  device.config.services.http = { enabled: true, port: 80, title, html };
}

function enableDns(device: Device, records: DnsRecord[]): void {
  device.config.services.dns = { enabled: true, records };
}

function enableDhcp(device: Device, pools: DhcpPool[]): void {
  device.config.services.dhcp = { enabled: true, pools, leases: device.config.services.dhcp.leases };
}

function enableSyslog(device: Device, message: string): void {
  device.config.services.syslog = {
    enabled: true,
    entries: [
      {
        id: `log-${Math.random().toString(36).slice(2, 8)}`,
        timestamp: Date.now() - 60000,
        severity: 'info',
        source: device.name,
        message,
      },
    ],
  };
}

function buildOffice(): TemplateBundle {
  const r1 = dev('router', 'R1', 920, 260);
  setIp(r1, 'GigabitEthernet0/0', '192.168.10.1', 24);
  setIp(r1, 'GigabitEthernet0/1', '203.0.113.2', 30);
  addRoute(r1, '0.0.0.0', 0, '203.0.113.1');

  const cloud = dev('cloud', 'Internet', 1200, 260);
  setIp(cloud, 'GigabitEthernet0/0', '203.0.113.1', 30);
  addRoute(cloud, '192.168.10.0', 24, '203.0.113.2');

  const sw = dev('switch-l2', 'SW1', 640, 260);
  setVlans(sw, [
    { id: 1, name: 'default' },
    { id: 10, name: 'VLAN10-OFICINA' },
  ]);
  ['FastEthernet0/1', 'FastEthernet0/2', 'FastEthernet0/3', 'FastEthernet0/4', 'FastEthernet0/5', 'FastEthernet0/6', 'GigabitEthernet0/1'].forEach(
    (port) => setVlanPort(sw, port, 10),
  );

  const pc1 = dev('pc', 'PC1', 160, 140);
  setIp(pc1, 'eth0', '192.168.10.10', 24, '192.168.10.1');
  const pc2 = dev('pc', 'PC2', 160, 300);
  setIp(pc2, 'eth0', '192.168.10.11', 24, '192.168.10.1');
  const printer = dev('printer', 'Printer1', 160, 460);
  setIp(printer, 'eth0', '192.168.10.30', 24, '192.168.10.1');
  const server = dev('server', 'SRV-Oficina', 380, 140);
  setIp(server, 'eth0', '192.168.10.20', 24, '192.168.10.1');
  const laptop = dev('laptop', 'Laptop1', 380, 320);
  setIp(laptop, 'eth0', '192.168.10.101', 24, '192.168.10.1');
  setDhcp(laptop, 'eth0', '192.168.10.1');
  const ap = dev('access-point', 'AP1', 600, 470);
  setIp(ap, 'GigabitEthernet0/1', '192.168.10.5', 24, '192.168.10.1');

  enableHttp(
    server,
    'Intranet Oficina PyME',
    `<div style="font-family:system-ui;padding:24px">
      <h1 style="color:#06b6d4">Intranet Oficina PyME</h1>
      <p>Servidor empresarial completo de <strong>Network Design</strong>.</p>
      <ul>
        <li>Web / API: <code>intranet.local</code> · <code>intranet.local/api/status</code> · <code>intranet.local/intranet</code></li>
        <li>Base de Datos: MySQL 8.0 en <code>192.168.10.20:3306</code> (<code>inventario_db</code>, <code>ventas_db</code>)</li>
        <li>Correo: <code>admin@empresa.local</code> / <code>soporte@empresa.local</code> (SMTP:25 / IMAP:143)</li>
        <li>Archivos FTP: <code>files.local:21</code> (usuario <code>admin</code> / <code>ftp123</code>)</li>
      </ul>
      <p>Autor de la plataforma: Kevin Jesus Coyote Gil (@KevinGil12C).</p>
    </div>`,
  );
  server.config.services.http.httpsEnabled = true;
  server.config.services.http.httpsPort = 443;
  server.config.services.http.routes = [
    {
      id: 'route-api-status',
      path: '/api/status',
      contentType: 'application/json',
      statusCode: 200,
      body: JSON.stringify(
        {
          status: 'ok',
          server: 'SRV-Oficina',
          services: ['http', 'https', 'mysql', 'smtp', 'imap', 'ftp', 'dns', 'dhcp'],
          uptime: '99.98%',
        },
        null,
        2,
      ),
      enabled: true,
    },
    {
      id: 'route-intranet',
      path: '/intranet',
      contentType: 'text/html',
      statusCode: 200,
      body: '<div style="font-family:system-ui;padding:24px"><h1 style="color:#10b981">Portal Interno /intranet</h1><p>Acceso corporativo verificado (200 OK).</p></div>',
      enabled: true,
    },
    {
      id: 'route-admin-403',
      path: '/admin',
      contentType: 'text/html',
      statusCode: 403,
      body: '<h1>403 Forbidden</h1><p>Acceso restringido a administradores.</p>',
      enabled: true,
    },
  ];
  server.config.services.database = {
    enabled: true,
    engine: 'mysql',
    port: 3306,
    username: 'root',
    password: 'admin123',
    databases: ['inventario_db', 'ventas_db'],
    allowedIps: ['192.168.10.0/24'],
  };
  server.config.services.mail = {
    enabled: true,
    domain: 'empresa.local',
    smtpPort: 25,
    imapPort: 143,
    pop3Port: 110,
    accounts: [
      { id: 'mail-admin', address: 'admin@empresa.local', name: 'Administrador TI', password: 'mail123' },
      { id: 'mail-soporte', address: 'soporte@empresa.local', name: 'Mesa de Soporte', password: 'mail123' },
    ],
    messages: [
      {
        id: 'mail-welcome-1',
        from: 'admin@empresa.local',
        to: 'soporte@empresa.local',
        subject: 'Servidor de correo operativo',
        body: 'El servidor SMTP/IMAP de SRV-Oficina ya se encuentra en línea con registro MX válido.',
        timestamp: Date.now() - 180000,
        read: false,
      },
    ],
  };
  server.config.services.fileServer = {
    enabled: true,
    protocol: 'ftp',
    port: 21,
    users: [
      { id: 'ftp-admin', username: 'admin', password: 'ftp123', permission: 'admin' },
      { id: 'ftp-guest', username: 'invitado', password: 'guest', permission: 'read' },
    ],
    files: [
      {
        id: 'file-cfg',
        name: 'respaldo-router.cfg',
        sizeKb: 24,
        updatedAt: Date.now() - 3600000,
        owner: 'admin',
        content: 'hostname R1\ninterface GigabitEthernet0/0\n ip address 192.168.10.1 255.255.255.0\n no shutdown\nend',
      },
      {
        id: 'file-manual',
        name: 'manual-red.pdf',
        sizeKb: 1420,
        updatedAt: Date.now() - 7200000,
        owner: 'admin',
        content: 'Manual Corporativo de Direccionamiento IP y VLANs — Oficina PyME (192.168.10.0/24).',
      },
      {
        id: 'file-exe',
        name: 'instalador.exe',
        sizeKb: 8640,
        updatedAt: Date.now() - 86400000,
        owner: 'admin',
        content: '[BINARIO SIMULADO] Agente de monitoreo corporativo v2.4',
      },
    ],
  };
  enableDns(server, [
    dnsRecord('intranet.local', '192.168.10.20'),
    dnsRecord('files.local', '192.168.10.20'),
    dnsRecord('db.empresa.local', '192.168.10.20'),
    dnsRecord('mail.empresa.local', '192.168.10.20'),
    dnsRecord('empresa.local', 'mail.empresa.local', 'MX'),
    dnsRecord('www.oficina.local', 'intranet.local', 'CNAME'),
  ]);
  enableDhcp(server, [
    dhcpPool('LAN-OFICINA', '192.168.10.0', '255.255.255.0', '192.168.10.1', '192.168.10.20', '192.168.10.100', '192.168.10.150', [
      { mac: laptop.interfaces[0].mac, ip: '192.168.10.101', hostname: 'Laptop1' },
    ]),
  ]);
  server.config.services.dhcp.leases = [
    {
      id: 'lease-laptop-1',
      mac: laptop.interfaces[0].mac,
      ip: '192.168.10.101',
      hostname: 'Laptop1',
      poolId: server.config.services.dhcp.pools[0].id,
      expiresAt: Date.now() + 86400000,
    },
  ];
  enableSyslog(server, 'SRV-Oficina: servicios DHCP/DNS/HTTP/PBX iniciados');
  server.config.services.pbx = {
    enabled: true,
    extensions: [
      { id: 'sip-100', number: '100', name: 'Recepción', password: 'sip100' },
      { id: 'sip-101', number: '101', name: 'Ventas', password: 'sip101' },
      { id: 'sip-102', number: '102', name: 'Soporte', password: 'sip102' },
    ],
  };

  const links = [
    mkLink(r1, 'GigabitEthernet0/0', sw, 'GigabitEthernet0/1'),
    mkLink(r1, 'GigabitEthernet0/1', cloud, 'GigabitEthernet0/0', 'fiber', 1200),
    mkLink(sw, 'FastEthernet0/1', pc1, 'eth0'),
    mkLink(sw, 'FastEthernet0/2', pc2, 'eth0'),
    mkLink(sw, 'FastEthernet0/3', printer, 'eth0'),
    mkLink(sw, 'FastEthernet0/4', server, 'eth0'),
    mkLink(sw, 'FastEthernet0/5', laptop, 'eth0'),
    mkLink(sw, 'FastEthernet0/6', ap, 'GigabitEthernet0/1'),
  ];

  const zones = [
    mkZone('LAN Oficina', '192.168.10.0', 24, 10, '#06b6d4', 40, 80, 780, 560, '192.168.10.1'),
  ];

  return {
    id: 'oficina-pyme',
    name: 'Oficina PyME',
    description:
      'LAN de oficina con router de borde, switch de acceso, PCs, impresora, AP Wi-Fi y un servidor con DHCP/DNS/HTTP/PBX. Ideal para el primer contacto.',
    devices: [r1, cloud, sw, pc1, pc2, printer, server, laptop, ap],
    links,
    zones,
  };
}

function buildVlans(): TemplateBundle {
  const r1 = dev('router', 'R1', 920, 300);
  setIp(r1, 'GigabitEthernet0/0', '192.168.10.1', 24);
  setIp(r1, 'GigabitEthernet0/1', '192.168.20.1', 24);
  setIp(r1, 'GigabitEthernet0/2', '192.168.30.1', 24);

  const sw = dev('switch-l2', 'SW1', 560, 300);
  setVlans(sw, [
    { id: 1, name: 'default' },
    { id: 10, name: 'VLAN10-VENTAS' },
    { id: 20, name: 'VLAN20-ADMIN' },
    { id: 30, name: 'VLAN30-SERVERS' },
  ]);
  setVlanPort(sw, 'FastEthernet0/1', 10);
  setVlanPort(sw, 'FastEthernet0/2', 20);
  setVlanPort(sw, 'FastEthernet0/3', 30);
  setVlanPort(sw, 'FastEthernet0/4', 10);
  setVlanPort(sw, 'FastEthernet0/5', 20);
  setVlanPort(sw, 'FastEthernet0/6', 30);
  setVlanPort(sw, 'FastEthernet0/7', 20);
  setVlanPort(sw, 'GigabitEthernet0/1', 1, 'trunk');

  const pc1 = dev('pc', 'PC-Ventas', 140, 140);
  setIp(pc1, 'eth0', '192.168.10.10', 24, '192.168.10.1');
  const pc2 = dev('pc', 'PC-Admin', 140, 390);
  setIp(pc2, 'eth0', '192.168.20.10', 24, '192.168.20.1');
  const printer = dev('printer', 'Printer-Admin', 350, 390);
  setIp(printer, 'eth0', '192.168.20.20', 24, '192.168.20.1');
  const server = dev('server', 'SRV-Core', 140, 640);
  setIp(server, 'eth0', '192.168.30.10', 24, '192.168.30.1');
  enableHttp(
    server,
    'Servidor VLAN 30',
    `<div style="font-family:system-ui;padding:24px">
      <h1 style="color:#10b981">Servidor corporativo — VLAN 30</h1>
      <p>Este servidor vive en una VLAN segmentada. El router R1 enruta entre VLAN 10, 20 y 30.</p>
      <p>Prueba ping desde PC-Ventas (VLAN 10) hacia SRV-Core (VLAN 30).</p>
    </div>`,
  );
  enableDns(server, [
    dnsRecord('srv-core.vlan', '192.168.30.10'),
    dnsRecord('mail.vlan.local', '192.168.30.10'),
    dnsRecord('vlan.local', 'mail.vlan.local', 'MX'),
  ]);
  server.config.services.database = {
    enabled: true,
    engine: 'postgresql',
    port: 5432,
    username: 'postgres',
    password: 'pg123',
    databases: ['erp_db', 'inventario_db'],
    allowedIps: ['192.168.10.0/24', '192.168.20.0/24', '192.168.30.0/24'],
  };
  server.config.services.mail = {
    enabled: true,
    domain: 'vlan.local',
    smtpPort: 25,
    imapPort: 143,
    pop3Port: 110,
    accounts: [
      { id: 'vlan-ventas', address: 'ventas@vlan.local', name: 'Ventas', password: 'mail123' },
      { id: 'vlan-admin', address: 'admin@vlan.local', name: 'Admin', password: 'mail123' },
    ],
    messages: [],
  };
  server.config.services.fileServer = {
    enabled: true,
    protocol: 'sftp',
    port: 22,
    users: [{ id: 'sftp-admin', username: 'admin', password: 'sftp123', permission: 'admin' }],
    files: [
      {
        id: 'vlan-cfg',
        name: 'respaldo-sw1.cfg',
        sizeKb: 18,
        updatedAt: Date.now() - 1200000,
        owner: 'admin',
        content: 'vlan 10 name VLAN10-VENTAS\nvlan 20 name VLAN20-ADMIN\nvlan 30 name VLAN30-SERVERS',
      },
    ],
  };

  const links = [
    mkLink(r1, 'GigabitEthernet0/0', sw, 'FastEthernet0/1'),
    mkLink(r1, 'GigabitEthernet0/1', sw, 'FastEthernet0/2'),
    mkLink(r1, 'GigabitEthernet0/2', sw, 'FastEthernet0/3'),
    mkLink(sw, 'FastEthernet0/4', pc1, 'eth0'),
    mkLink(sw, 'FastEthernet0/5', pc2, 'eth0'),
    mkLink(sw, 'FastEthernet0/6', server, 'eth0'),
    mkLink(sw, 'FastEthernet0/7', printer, 'eth0'),
  ];

  const zones = [
    mkZone('VLAN 10 · Ventas', '192.168.10.0', 24, 10, '#06b6d4', 40, 60, 460, 240, '192.168.10.1'),
    mkZone('VLAN 20 · Administración', '192.168.20.0', 24, 20, '#10b981', 40, 320, 460, 240, '192.168.20.1'),
    mkZone('VLAN 30 · Servidores', '192.168.30.0', 24, 30, '#8b5cf6', 40, 580, 460, 240, '192.168.30.1'),
  ];

  return {
    id: 'vlans',
    name: 'Red con VLANs',
    description:
      'Segmentación 802.1Q con tres VLANs, enrutamiento inter-VLAN mediante R1 y servidor centralizado. Practica trunking, acceso y troubleshooting de VLAN mismatch.',
    devices: [r1, sw, pc1, pc2, printer, server],
    links,
    zones,
  };
}

function buildDualWan(): TemplateBundle {
  const cloud = dev('cloud', 'Internet', 80, 280);
  setIp(cloud, 'GigabitEthernet0/0', '203.0.113.1', 30);
  setIp(cloud, 'GigabitEthernet0/1', '198.51.100.1', 30);
  addRoute(cloud, '192.168.100.0', 24, '203.0.113.2');
  addRoute(cloud, '192.168.200.0', 24, '198.51.100.2');

  const isp1 = dev('router', 'ISP1', 380, 130);
  setIp(isp1, 'GigabitEthernet0/0', '192.168.100.1', 24);
  setIp(isp1, 'GigabitEthernet0/1', '203.0.113.2', 30);
  setIp(isp1, 'GigabitEthernet0/2', '192.168.100.254', 24);
  addRoute(isp1, '0.0.0.0', 0, '203.0.113.1');

  const isp2 = dev('router', 'ISP2', 380, 450);
  setIp(isp2, 'GigabitEthernet0/0', '192.168.200.1', 24);
  setIp(isp2, 'GigabitEthernet0/1', '198.51.100.2', 30);
  addRoute(isp2, '0.0.0.0', 0, '198.51.100.1');

  const server = dev('server', 'SRV-DualWAN', 800, 290);
  setIp(server, 'eth0', '192.168.100.10', 24, '192.168.100.1');
  setIp(server, 'eth1', '192.168.200.10', 24, '192.168.200.1');
  enableHttp(
    server,
    'Servidor Multi-NIC',
    `<div style="font-family:system-ui;padding:24px">
      <h1 style="color:#8b5cf6">Servidor Multi-NIC · Dual WAN</h1>
      <p>eth0: 192.168.100.10/24 (ISP1) · eth1: 192.168.200.10/24 (ISP2).</p>
      <p>Alta disponibilidad de salida a Internet mediante dos proveedores.</p>
    </div>`,
  );
  enableDns(server, [
    dnsRecord('www.dualwan.local', '192.168.100.10'),
    dnsRecord('intranet.dualwan.local', '192.168.100.10'),
  ]);
  enableSyslog(server, 'SRV-DualWAN: enlaces WAN1 y WAN2 monitoreados');

  const pc1 = dev('pc', 'PC-Cliente', 640, 130);
  setIp(pc1, 'eth0', '192.168.100.50', 24, '192.168.100.1');

  const links = [
    mkLink(cloud, 'GigabitEthernet0/0', isp1, 'GigabitEthernet0/1', 'fiber', 1500),
    mkLink(cloud, 'GigabitEthernet0/1', isp2, 'GigabitEthernet0/1', 'fiber', 1800),
    mkLink(isp1, 'GigabitEthernet0/0', server, 'eth0'),
    mkLink(isp2, 'GigabitEthernet0/0', server, 'eth1'),
    mkLink(isp1, 'GigabitEthernet0/2', pc1, 'eth0'),
  ];

  const zones = [
    mkZone('WAN 1 · ISP1', '192.168.100.0', 24, undefined, '#06b6d4', 260, 50, 760, 260, '192.168.100.1'),
    mkZone('WAN 2 · ISP2', '192.168.200.0', 24, undefined, '#10b981', 260, 380, 760, 260, '192.168.200.1'),
  ];

  return {
    id: 'dual-wan',
    name: 'Dual-WAN con Servidor Multi-NIC',
    description:
      'Servidor con dos NIC conectadas a proveedores distintos, rutas por defecto y cliente LAN. Escenario de alta disponibilidad y balanceo de salida a Internet.',
    devices: [cloud, isp1, isp2, server, pc1],
    links,
    zones,
  };
}

function buildDmz(): TemplateBundle {
  const cloud = dev('cloud', 'Internet', 80, 300);
  setIp(cloud, 'GigabitEthernet0/0', '198.51.100.2', 30);
  addRoute(cloud, '203.0.113.0', 30, '198.51.100.1');

  const isp = dev('router', 'ISP-Router', 300, 300);
  setIp(isp, 'GigabitEthernet0/0', '203.0.113.1', 30);
  setIp(isp, 'GigabitEthernet0/1', '198.51.100.1', 30);
  addRoute(isp, '0.0.0.0', 0, '198.51.100.2');
  addRoute(isp, '192.168.10.0', 24, '203.0.113.2');
  addRoute(isp, '192.168.50.0', 24, '203.0.113.2');

  const fw = dev('firewall', 'FW-Edge', 540, 300);
  setIp(fw, 'GigabitEthernet0/0', '192.168.10.1', 24);
  setIp(fw, 'GigabitEthernet0/1', '203.0.113.2', 30);
  setIp(fw, 'GigabitEthernet0/2', '192.168.50.1', 24);
  addRoute(fw, '0.0.0.0', 0, '203.0.113.1');
  addRule(fw, {
    action: 'deny',
    protocol: 'any',
    source: '192.168.50.0/24',
    destination: '192.168.10.0/24',
    enabled: true,
    description: 'DMZ no puede iniciar tráfico hacia la LAN interna',
  });
  addRule(fw, {
    action: 'deny',
    protocol: 'icmp',
    source: '0.0.0.0/0',
    destination: '192.168.10.0/24',
    enabled: true,
    description: 'Bloquear ping desde Internet hacia la LAN',
  });
  fw.config.services.nat = {
    enabled: true,
    rules: [
      {
        id: 'nat-dmz-web',
        type: 'static',
        insideLocal: '192.168.50.10',
        insideGlobal: '203.0.113.2',
        enabled: true,
      },
    ],
  };

  const swLan = dev('switch-l2', 'SW-LAN', 800, 430);
  setVlans(swLan, [{ id: 1, name: 'default' }]);
  setVlanPort(swLan, 'GigabitEthernet0/1', 1);
  setVlanPort(swLan, 'FastEthernet0/1', 1);
  setVlanPort(swLan, 'FastEthernet0/2', 1);

  const swDmz = dev('switch-l2', 'SW-DMZ', 800, 160);
  setVlans(swDmz, [{ id: 1, name: 'default' }]);
  setVlanPort(swDmz, 'GigabitEthernet0/1', 1);
  setVlanPort(swDmz, 'FastEthernet0/1', 1);

  const pc1 = dev('pc', 'PC-LAN1', 1040, 360);
  setIp(pc1, 'eth0', '192.168.10.10', 24, '192.168.10.1');
  const pc2 = dev('pc', 'PC-LAN2', 1040, 520);
  setIp(pc2, 'eth0', '192.168.10.11', 24, '192.168.10.1');

  const web = dev('server', 'WEB-DMZ', 1040, 160);
  setIp(web, 'eth0', '192.168.50.10', 24, '192.168.50.1');
  enableHttp(
    web,
    'Portal Empresarial',
    `<div style="font-family:system-ui;padding:24px">
      <h1 style="color:#f59e0b">Portal público de la empresa</h1>
      <p>Servidor web alojado en la DMZ (192.168.50.10).</p>
      <p>La LAN puede alcanzar la DMZ, pero la DMZ no puede iniciar tráfico hacia la LAN.</p>
      <p>Dominio: www.empresa.com</p>
    </div>`,
  );
  enableDns(web, [
    dnsRecord('www.empresa.com', '192.168.50.10'),
    dnsRecord('intranet.empresa.com', '192.168.50.10'),
  ]);
  enableSyslog(web, 'WEB-DMZ: servicio HTTP publicado en el puerto 80');

  const links = [
    mkLink(cloud, 'GigabitEthernet0/0', isp, 'GigabitEthernet0/1', 'fiber', 900),
    mkLink(isp, 'GigabitEthernet0/0', fw, 'GigabitEthernet0/1'),
    mkLink(fw, 'GigabitEthernet0/0', swLan, 'GigabitEthernet0/1'),
    mkLink(fw, 'GigabitEthernet0/2', swDmz, 'GigabitEthernet0/1'),
    mkLink(swLan, 'FastEthernet0/1', pc1, 'eth0'),
    mkLink(swLan, 'FastEthernet0/2', pc2, 'eth0'),
    mkLink(swDmz, 'FastEthernet0/1', web, 'eth0'),
  ];

  const zones = [
    mkZone('LAN Interna', '192.168.10.0', 24, 1, '#06b6d4', 700, 330, 500, 320, '192.168.10.1'),
    mkZone('DMZ', '192.168.50.0', 24, 1, '#f59e0b', 700, 60, 500, 230, '192.168.50.1'),
    mkZone('WAN / ISP', '203.0.113.0', 30, undefined, '#64748b', 220, 200, 420, 200, '203.0.113.1'),
  ];

  return {
    id: 'dmz',
    name: 'DMZ Empresarial',
    description:
      'Arquitectura de borde con firewall Next-Gen, DMZ para servidores públicos, LAN interna protegida, NAT estático y ACLs de segmentación.',
    devices: [cloud, isp, fw, swLan, swDmz, pc1, pc2, web],
    links,
    zones,
  };
}

function buildHomeNetwork(): TemplateBundle {
  const isp = dev('cloud', 'Internet ISP', 80, 230);
  setIp(isp, 'GigabitEthernet0/0', '200.52.10.1', 30);
  addRoute(isp, '192.168.1.0', 24, '200.52.10.2');
  isp.config.tag = 'Fibra ISP';
  isp.config.color = '#64748b';

  const modem = dev('modem-ont', 'Modem-Casa', 340, 230);
  setIp(modem, 'PON0/0', '200.52.10.2', 30);
  setIp(modem, 'LAN1', '192.168.1.1', 24);
  addRoute(modem, '0.0.0.0', 0, '200.52.10.1');
  modem.config.tag = 'Gateway / DHCP';
  modem.config.color = '#3b82f6';
  enableDhcp(modem, [
    dhcpPool('CASA-DHCP', '192.168.1.0', '255.255.255.0', '192.168.1.1', '192.168.1.1', '192.168.1.10', '192.168.1.100'),
  ]);

  const sw = dev('switch-l2', 'Switch-Sala', 600, 230);
  sw.config.tag = 'Sala';
  sw.config.color = '#22c55e';

  const pc = dev('pc', 'PC-Estudio', 860, 90);
  setIp(pc, 'eth0', '192.168.1.10', 24, '192.168.1.1');
  pc.config.tag = 'Cable Cat6';
  pc.config.color = '#22c55e';

  const laptop = dev('laptop', 'Laptop-Sala', 860, 210);
  setIp(laptop, 'eth0', '192.168.1.11', 24, '192.168.1.1');
  laptop.config.tag = 'Wi-Fi 5G';
  laptop.config.color = '#3b82f6';

  const repeater = dev('wifi-repeater', 'Repetidor-Piso2', 600, 410);
  setIp(repeater, 'GigabitEthernet0/1', '192.168.1.2', 24, '192.168.1.1');
  repeater.config.tag = 'Planta Alta';
  repeater.config.color = '#eab308';

  const phone = dev('smartphone', 'Celular-WiFi', 860, 330);
  setIp(phone, 'wlan0', '192.168.1.12', 24, '192.168.1.1');
  phone.config.tag = 'Wi-Fi';

  const printer = dev('printer', 'Impresora-Casa', 860, 440);
  setIp(printer, 'eth0', '192.168.1.20', 24, '192.168.1.1');
  printer.config.tag = 'IP Fija';

  const links = [
    mkLink(isp, 'GigabitEthernet0/0', modem, 'PON0/0', 'fiber', 300),
    mkLink(modem, 'LAN1', sw, 'GigabitEthernet0/1'),
    mkLink(sw, 'FastEthernet0/1', pc, 'eth0'),
    mkLink(sw, 'FastEthernet0/2', laptop, 'eth0'),
    mkLink(sw, 'FastEthernet0/3', repeater, 'GigabitEthernet0/1'),
    mkLink(sw, 'FastEthernet0/4', printer, 'eth0'),
    mkLink(repeater, 'wlan0', phone, 'wlan0'),
  ];

  const zones = [
    mkZone('Red Local de Casa', '192.168.1.0', 24, 1, '#3b82f6', 500, 40, 560, 490, '192.168.1.1'),
  ];

  const notes = [
    {
      id: 'note-casa-1',
      title: 'Cómo funciona una red de casa',
      text: '1. La fibra del ISP llega al Módem ONT (192.168.1.1).\n2. El Módem reparte IPs por DHCP (192.168.1.10 – .100) y hace NAT hacia Internet.\n3. El Repetidor extiende el Wi-Fi al segundo piso.\n4. Haz clic derecho en cualquier equipo o prueba un Ping desde PC-Estudio a Impresora-Casa.',
      color: '#eab308',
      x: 70,
      y: 360,
      width: 360,
      height: 155,
    },
  ];

  return {
    id: 'red-casa',
    name: 'Red Básica de Casa',
    description:
      'Ejemplo práctico de red doméstica: fibra del ISP, Módem ONT con DHCP, repetidor Wi-Fi para segundo piso, PC, laptop, celular e impresora.',
    devices: [isp, modem, sw, pc, laptop, repeater, phone, printer],
    links,
    zones,
    notes,
  };
}

function buildMatrizIsp(): TemplateBundle {
  const isp = dev('cloud', 'ISP-Cloud', 80, 260);
  setIp(isp, 'GigabitEthernet0/0', '198.51.100.1', 30);
  addRoute(isp, '192.168.10.0', 24, '198.51.100.2');
  addRoute(isp, '192.168.50.0', 24, '198.51.100.2');
  isp.config.services.isp = {
    publicDns: '8.8.8.8',
    publicWebHosts: [
      dnsRecord('www.ejemplo.com', '203.0.113.10'),
      dnsRecord('mail.ejemplo.com', '203.0.113.11'),
      dnsRecord('ejemplo.com', 'mail.ejemplo.com', 'MX'),
      dnsRecord('portal.ejemplo.com', 'www.ejemplo.com', 'CNAME'),
    ],
    mailRelay: 'mail.ejemplo.com',
    natPool: '203.0.113.1',
  };
  isp.config.tag = 'ISP simulado';
  isp.config.color = '#64748b';

  const fw = dev('firewall', 'FW-Matriz', 420, 260);
  setIp(fw, 'GigabitEthernet0/0', '192.168.10.1', 24);
  setIp(fw, 'GigabitEthernet0/1', '198.51.100.2', 30);
  setIp(fw, 'GigabitEthernet0/2', '192.168.50.1', 24);
  addRoute(fw, '0.0.0.0', 0, '198.51.100.1');
  fw.config.services.nat = {
    enabled: true,
    rules: [
      {
        id: 'nat-pat-lan',
        type: 'pat',
        insideLocal: '192.168.10.0/24',
        insideGlobal: '203.0.113.1',
        enabled: true,
      },
      {
        id: 'nat-static-web',
        type: 'static',
        insideLocal: '192.168.50.10',
        insideGlobal: '203.0.113.10',
        enabled: true,
      },
    ],
  };
  fw.config.tag = 'NAT PAT / Gateway';
  fw.config.color = '#f97316';

  const swLan = dev('switch-l2', 'SW-LAN', 760, 380);
  setVlans(swLan, [{ id: 1, name: 'default' }]);
  ['GigabitEthernet0/1', 'FastEthernet0/1'].forEach((port) => setVlanPort(swLan, port, 1));

  const swDmz = dev('switch-l2', 'SW-DMZ', 760, 140);
  setVlans(swDmz, [{ id: 1, name: 'default' }]);
  ['GigabitEthernet0/1', 'FastEthernet0/1'].forEach((port) => setVlanPort(swDmz, port, 1));

  const pc = dev('pc', 'PC-LAN', 1040, 360);
  setIp(pc, 'eth0', '192.168.10.10', 24, '192.168.10.1');

  const web = dev('server-web', 'WEB-DMZ', 1040, 140);
  setIp(web, 'eth0', '192.168.50.10', 24, '192.168.50.1');
  enableHttp(
    web,
    'www.ejemplo.com',
    `<div style="font-family:system-ui;padding:24px">
      <h1 style="color:#f59e0b">www.ejemplo.com</h1>
      <p>Servidor web publicado en la DMZ (192.168.50.10) mediante NAT del firewall.</p>
      <p>El ISP simulado publica 8.8.8.8, mail.ejemplo.com y el pool 203.0.113.1.</p>
    </div>`,
  );
  enableDns(web, [dnsRecord('intranet.local', '192.168.50.10')]);
  enableSyslog(web, 'WEB-DMZ: sitio www.ejemplo.com publicado vía ISP simulado');

  const links = [
    mkLink(isp, 'GigabitEthernet0/0', fw, 'GigabitEthernet0/1', 'fiber', 900),
    mkLink(fw, 'GigabitEthernet0/0', swLan, 'GigabitEthernet0/1'),
    mkLink(fw, 'GigabitEthernet0/2', swDmz, 'GigabitEthernet0/1'),
    mkLink(swLan, 'FastEthernet0/1', pc, 'eth0'),
    mkLink(swDmz, 'FastEthernet0/1', web, 'eth0'),
  ];

  const zones = [
    mkZone('LAN Matriz', '192.168.10.0', 24, 1, '#06b6d4', 700, 330, 520, 280, '192.168.10.1'),
    mkZone('DMZ Publicada', '192.168.50.0', 24, 1, '#f59e0b', 700, 40, 520, 240, '192.168.50.1'),
    mkZone('ISP simulado', '198.51.100.0', 30, undefined, '#64748b', 220, 180, 420, 180, '198.51.100.1'),
  ];

  return {
    id: 'matriz-isp',
    name: 'Matriz + ISP simulado',
    description:
      'Topología matriz con firewall perimetral, NAT PAT, LAN de clientes, DMZ publicada y un cloud ISP simulado con DNS público 8.8.8.8, registros ejemplo.com y pool de NAT 203.0.113.1.',
    devices: [isp, fw, swLan, swDmz, pc, web],
    links,
    zones,
  };
}

export const TEMPLATES: TemplateBundle[] = [
  buildHomeNetwork(),
  buildOffice(),
  buildVlans(),
  buildDualWan(),
  buildDmz(),
  buildMatrizIsp(),
];

export function getTemplate(id: string): TemplateBundle | undefined {
  const template = TEMPLATES.find((t) => t.id === id);
  if (!template) return undefined;
  return JSON.parse(JSON.stringify(template)) as TemplateBundle;
}

export function emptyWorkspace(): TemplateBundle {
  return {
    id: 'blank',
    name: 'Espacio en blanco',
    description: 'Lienzo vacío para construir desde cero.',
    devices: [],
    links: [],
    zones: [],
  };
}
