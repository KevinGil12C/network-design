import type {
  CanvasNote,
  Device,
  DeviceInterface,
  IpConflict,
  Link,
  PacketLogEntry,
  PingBurstResult,
  SubnetZone,
} from '../types/network';
import { DEVICE_META } from './deviceFactory';
import {
  detectIpConflicts,
  getSubnetInfo,
  ipInSubnet,
  maskToPrefix,
} from './subnetting';

export interface ReportInput {
  workspaceName: string;
  devices: Device[];
  links: Link[];
  zones: SubnetZone[];
  notes?: CanvasNote[];
  packetLogs?: PacketLogEntry[];
  lastBurst?: PingBurstResult | null;
}

type Escape = (value: unknown) => string;

const REDACTION = '••••';
const EMPTY = '—';

const SECRET_WORD =
  'password|passwd|passphrase|secret|secreto|clave|contraseña|contrasena|token|api[_-]?key|private[_-]?key|credential';
const SECRET_KEY_RE = new RegExp(SECRET_WORD, 'i');
const SECRET_ASSIGNED_RE = new RegExp(`((?:${SECRET_WORD})\\s*[:=]\\s*)([^\\s,;]+)`, 'gi');
const SECRET_SPACED_RE = new RegExp(`((?:${SECRET_WORD})\\s+)([^\\s,;:=]+)`, 'gi');

const CSS = `
:root {
  --ink: #0f172a;
  --muted: #64748b;
  --line: #cbd5e1;
  --soft: #f8fafc;
  --accent: #1d4ed8;
  --accent-soft: #eef2ff;
  --ok: #047857;
  --warn: #b45309;
  --danger: #b91c1c;
}
*, *::before, *::after { box-sizing: border-box; }
body {
  margin: 0;
  background: #e2e8f0;
  color: var(--ink);
  font-family: "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
  font-size: 12px;
  line-height: 1.45;
}
.report {
  max-width: 1180px;
  margin: 0 auto;
  padding: 32px;
  background: #ffffff;
  box-shadow: 0 10px 30px rgba(15, 23, 42, 0.12);
}
.hero {
  padding-bottom: 18px;
  border-bottom: 3px solid var(--accent);
}
.kicker {
  display: block;
  margin-bottom: 6px;
  color: var(--accent);
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.08em;
  text-transform: uppercase;
}
h1, h2, h3, p { margin-top: 0; }
h1 {
  margin-bottom: 6px;
  font-size: 27px;
  line-height: 1.2;
  overflow-wrap: anywhere;
}
h2 {
  margin-bottom: 10px;
  padding-bottom: 6px;
  border-bottom: 1px solid var(--line);
  color: var(--accent);
  font-size: 16px;
}
h3 { margin-bottom: 6px; font-size: 13px; }
.subtitle { margin-bottom: 0; color: var(--muted); }
.section {
  margin-top: 24px;
  break-inside: avoid;
  page-break-inside: avoid;
}
.metrics {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
  gap: 10px;
  margin-bottom: 16px;
}
.metric {
  padding: 10px 12px;
  border: 1px solid var(--line);
  border-left: 4px solid var(--accent);
  border-radius: 5px;
  background: var(--soft);
  break-inside: avoid;
  page-break-inside: avoid;
}
.metric span {
  display: block;
  color: var(--muted);
  font-size: 10px;
  font-weight: 600;
  text-transform: uppercase;
}
.metric strong { display: block; font-size: 19px; line-height: 1.25; }
table {
  width: 100%;
  margin: 10px 0 18px;
  border-collapse: collapse;
  font-size: 11px;
  table-layout: auto;
}
caption {
  padding: 6px 0;
  color: var(--ink);
  font-weight: 700;
  text-align: left;
}
th, td {
  border: 1px solid var(--line);
  padding: 6px 8px;
  text-align: left;
  vertical-align: top;
  overflow-wrap: anywhere;
  white-space: pre-wrap;
}
th {
  background: var(--accent-soft);
  color: var(--ink);
  font-weight: 700;
}
tbody tr:nth-child(even) { background: var(--soft); }
.empty { color: var(--muted); text-align: center; }
.footer {
  margin-top: 28px;
  padding-top: 12px;
  border-top: 1px solid var(--line);
  color: var(--muted);
  font-size: 10px;
}
@media print {
  @page { size: A4 landscape; margin: 12mm; }
  html, body { background: #ffffff; }
  body {
    print-color-adjust: exact;
    -webkit-print-color-adjust: exact;
    font-size: 10px;
  }
  .report { max-width: none; padding: 0; box-shadow: none; }
  .section, .metric, tr { break-inside: avoid; page-break-inside: avoid; }
  thead { display: table-header-group; }
  h1, h2, h3, caption { break-after: avoid; page-break-after: avoid; }
}
`;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function collectStrings(value: unknown, found: Set<string>): void {
  if (typeof value === 'string') {
    if (value.length >= 3) found.add(value);
    return;
  }
  if (typeof value === 'number' || typeof value === 'boolean') {
    const text = String(value);
    if (text.length >= 3) found.add(text);
    return;
  }
  if (Array.isArray(value)) {
    for (const item of value) collectStrings(item, found);
    return;
  }
  if (isRecord(value)) {
    for (const item of Object.values(value)) collectStrings(item, found);
  }
}

function collectSecretValues(value: unknown, found: Set<string>): void {
  if (Array.isArray(value)) {
    for (const item of value) collectSecretValues(item, found);
    return;
  }
  if (!isRecord(value)) return;
  for (const [key, child] of Object.entries(value)) {
    if (SECRET_KEY_RE.test(key)) collectStrings(child, found);
    else collectSecretValues(child, found);
  }
}

function secretList(devices: readonly Device[]): string[] {
  const found = new Set<string>();
  for (const device of devices) collectSecretValues(device.config, found);
  return [...found].sort((a, b) => b.length - a.length);
}

function redact(value: unknown, secrets: readonly string[]): string {
  let text = value === undefined || value === null ? '' : String(value);
  for (const secret of secrets) {
    if (secret.length >= 3 && text.includes(secret)) {
      text = text.split(secret).join(REDACTION);
    }
  }
  text = text.replace(SECRET_ASSIGNED_RE, (_match, prefix: string) => `${prefix}${REDACTION}`);
  text = text.replace(SECRET_SPACED_RE, (_match, prefix: string) => `${prefix}${REDACTION}`);
  return text;
}

function escapeHtml(value: unknown, secrets: readonly string[]): string {
  return redact(value, secrets)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function display(value: unknown, fallback = EMPTY): string {
  if (value === undefined || value === null || value === '') return fallback;
  return String(value);
}

function numberText(value: number | undefined, suffix = ''): string {
  return typeof value === 'number' && Number.isFinite(value) ? `${value}${suffix}` : EMPTY;
}

function yesNo(value: boolean | undefined): string {
  return value ? 'Sí' : 'No';
}

function listText(values: readonly unknown[], fallback = EMPTY): string {
  const items = values
    .filter((value) => value !== undefined && value !== null && String(value) !== '')
    .map((value) => String(value));
  return items.length ? items.join('; ') : fallback;
}

function deviceLabel(device: Device): string {
  return DEVICE_META[device.type]?.short ?? device.type;
}

function findDevice(id: string, devices: readonly Device[]): Device | undefined {
  return devices.find((device) => device.id === id);
}

function nameForDevice(id: string, devices: readonly Device[]): string {
  return display(findDevice(id, devices)?.name ?? id);
}

function interfaceFor(
  deviceId: string,
  interfaceId: string,
  devices: readonly Device[],
): DeviceInterface | undefined {
  return findDevice(deviceId, devices)?.interfaces.find((iface) => iface.id === interfaceId);
}

function interfaceNameFor(
  deviceId: string,
  interfaceId: string | undefined,
  devices: readonly Device[],
): string {
  if (!interfaceId) return EMPTY;
  return display(interfaceFor(deviceId, interfaceId, devices)?.name ?? interfaceId);
}

function prefixText(mask: string | undefined): string {
  if (!mask) return EMPTY;
  const prefix = maskToPrefix(mask);
  return prefix === null ? EMPTY : String(prefix);
}

function formatTimestamp(value: number): string {
  if (!Number.isFinite(value)) return EMPTY;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return EMPTY;
  return date.toISOString().replace('T', ' ').replace('Z', ' UTC');
}

function renderTable(
  caption: string,
  headers: readonly string[],
  rows: readonly (readonly unknown[])[],
  esc: Escape,
): string {
  const head = headers.map((header) => `<th scope="col">${esc(header)}</th>`).join('');
  const body = rows.length
    ? rows
        .map((row) => `<tr>${row.map((value) => `<td>${esc(value)}</td>`).join('')}</tr>`)
        .join('')
    : `<tr><td class="empty" colspan="${headers.length}">${esc('Sin datos')}</td></tr>`;
  return `<table><caption>${esc(caption)}</caption><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table>`;
}

function renderMetrics(
  items: readonly (readonly [string, unknown])[],
  esc: Escape,
): string {
  return `<div class="metrics">${items
    .map(
      ([label, value]) =>
        `<div class="metric"><span>${esc(label)}</span><strong>${esc(value)}</strong></div>`,
    )
    .join('')}</div>`;
}

function renderSection(id: string, title: string, content: string, esc: Escape): string {
  return `<section class="section" id="${id}"><h2>${esc(title)}</h2>${content}</section>`;
}

function renderBurst(
  burst: PingBurstResult | null | undefined,
  devices: readonly Device[],
  esc: Escape,
): string {
  if (!burst) return `<p class="empty">${esc('Sin métricas de ping recientes.')}</p>`;
  const summary: unknown[][] = [
    ['Origen', nameForDevice(burst.sourceId, devices)],
    ['Destino', nameForDevice(burst.targetId, devices)],
    ['Enviados', numberText(burst.sent)],
    ['Recibidos', numberText(burst.received)],
    ['Perdidos', numberText(burst.lost)],
    ['Pérdida', numberText(burst.lossPercent, ' %')],
    ['Mínimo', numberText(burst.minMs, ' ms')],
    ['Máximo', numberText(burst.maxMs, ' ms')],
    ['Promedio', numberText(burst.avgMs, ' ms')],
    ['Muestras', String(burst.results.length)],
    ['Resumen', burst.summary],
  ];
  const samples: unknown[][] = burst.results.slice(0, 12).map((result, index) => [
    index + 1,
    nameForDevice(result.sourceId, devices),
    nameForDevice(result.targetId, devices),
    result.protocol,
    result.success ? 'Correcto' : 'Fallo',
    numberText(result.rttMs, ' ms'),
    result.failureCategory ?? EMPTY,
    result.statusLabel ?? EMPTY,
  ]);
  return `${renderTable('Resumen del último burst', ['Métrica', 'Valor'], summary, esc)}${renderTable(
    'Muestras del burst',
    ['#', 'Origen', 'Destino', 'Protocolo', 'Resultado', 'RTT', 'Categoría', 'Estado'],
    samples,
    esc,
  )}`;
}

function configRows(devices: readonly Device[]): unknown[][] {
  const rows: unknown[][] = [];
  const push = (device: Device, group: string, value: string): void => {
    rows.push([device.name, group, value]);
  };

  for (const device of devices) {
    const config = device.config;
    const services = config.services;

    push(
      device,
      'Identidad',
      `Hostname: ${display(config.hostname)}; Dominio: ${display(config.domain)}; SSH: ${yesNo(config.sshEnabled)}; Etiqueta: ${display(config.tag)}`,
    );
    if (config.enableSecret) push(device, 'Acceso', `Enable: ${REDACTION}`);
    push(
      device,
      'VLAN',
      listText(config.vlans.map((vlan) => `${vlan.id} ${vlan.name}`)),
    );
    push(
      device,
      'Rutas estáticas',
      listText(
        config.staticRoutes.map((route) => {
          const metric = route.metric === undefined ? '' : ` métrica ${route.metric}`;
          return `${route.destination}/${route.prefix} > ${display(route.nextHop)} vía ${interfaceNameFor(device.id, route.interfaceId, [device])}${metric}`;
        }),
      ),
    );
    push(
      device,
      'RIP',
      `Habilitado ${yesNo(config.rip.enabled)}; redes: ${listText(config.rip.networks)}`,
    );
    push(
      device,
      'OSPF',
      `Habilitado ${yesNo(config.ospf.enabled)}; proceso ${display(config.ospf.processId)}; área ${display(config.ospf.area)}; redes: ${listText(config.ospf.networks)}`,
    );

    const bgp = config.bgp;
    push(
      device,
      'BGP',
      `Habilitado ${yesNo(bgp.enabled)}; AS ${display(bgp.asn)}; router-id ${display(bgp.routerId)}; preferencia ${display(bgp.localPref)}; vecinos: ${listText(bgp.neighbors.map((neighbor) => `${neighbor.ip} AS${neighbor.remoteAs}`))}; redes: ${listText(bgp.networks)}; redistribución OSPF ${yesNo(bgp.redistribute.ospf)}, RIP ${yesNo(bgp.redistribute.rip)}`,
    );
    push(
      device,
      'Failover WAN',
      `Habilitado ${yesNo(config.wanFailover.enabled)}; primaria ${interfaceNameFor(device.id, config.wanFailover.primaryInterfaceId, [device])}; respaldo ${interfaceNameFor(device.id, config.wanFailover.backupInterfaceId, [device])}`,
    );
    push(
      device,
      'STP',
      `Habilitado ${yesNo(config.stp.enabled)}; prioridad ${display(config.stp.priority)}`,
    );

    const firewallRules = config.firewallRules.map(
      (rule) =>
        `${yesNo(rule.enabled)} ${rule.action} ${rule.protocol} ${rule.source} -> ${rule.destination}${rule.port ? `:${rule.port}` : ''}${rule.description ? ` (${rule.description})` : ''}`,
    );
    push(
      device,
      'Firewall',
      `Global ${yesNo(services.firewallEnabled)}; reglas: ${listText(firewallRules)}`,
    );
    push(
      device,
      'NAT',
      `Habilitado ${yesNo(services.nat.enabled)}; reglas: ${listText(services.nat.rules.map((rule) => `${rule.type} ${rule.insideLocal} -> ${rule.insideGlobal} [${yesNo(rule.enabled)}]`))}`,
    );
    push(
      device,
      'DHCP',
      `Habilitado ${yesNo(services.dhcp.enabled)}; pools: ${listText(services.dhcp.pools.map((pool) => `${pool.name} ${pool.network}/${prefixText(pool.mask)} gw ${pool.gateway} dns ${pool.dnsServer} rango ${pool.startIp}-${pool.endIp} reservas ${pool.reservations.length} [${yesNo(pool.enabled)}]`))}; concesiones: ${services.dhcp.leases.length}`,
    );
    push(
      device,
      'DNS',
      `Habilitado ${yesNo(services.dns.enabled)}; registros: ${listText(services.dns.records.map((record) => `${record.name} ${record.type} ${record.value} TTL ${record.ttl}`))}`,
    );

    const web = services.http;
    push(
      device,
      'HTTP',
      `Habilitado ${yesNo(web.enabled)}; puerto ${display(web.port)}; HTTPS ${yesNo(web.httpsEnabled)} (${display(web.httpsPort)}); título ${display(web.title)}; rutas ${web.routes?.length ?? 0}`,
    );

    const database = services.database;
    push(
      device,
      'Base de datos',
      `Habilitado ${yesNo(database.enabled)}; motor ${display(database.engine)}; puerto ${display(database.port)}; usuario ${display(database.username)}; Contraseña: ${REDACTION}; bases: ${listText(database.databases)}; IPs permitidas: ${listText(database.allowedIps)}`,
    );

    const mail = services.mail;
    push(
      device,
      'Correo',
      `Habilitado ${yesNo(mail.enabled)}; dominio ${display(mail.domain)}; SMTP ${display(mail.smtpPort)}, IMAP ${display(mail.imapPort)}, POP3 ${display(mail.pop3Port)}; cuentas: ${listText(mail.accounts.map((account) => `${account.address} (${account.name}) Contraseña: ${REDACTION}`))}; mensajes: ${mail.messages.length}`,
    );

    const fileServer = services.fileServer;
    push(
      device,
      'Archivos',
      `Habilitado ${yesNo(fileServer.enabled)}; protocolo ${display(fileServer.protocol)}; puerto ${display(fileServer.port)}; usuarios: ${listText(fileServer.users.map((user) => `${user.username} [${user.permission}] Contraseña: ${REDACTION}`))}; archivos: ${fileServer.files.length}`,
    );
    push(
      device,
      'PBX',
      `Habilitado ${yesNo(services.pbx.enabled)}; extensiones: ${listText(services.pbx.extensions.map((extension) => `${extension.number} ${extension.name} Contraseña: ${REDACTION}`))}`,
    );
    push(
      device,
      'Syslog',
      `Habilitado ${yesNo(services.syslog.enabled)}; entradas: ${services.syslog.entries.length}`,
    );

    if (services.isp) {
      push(
        device,
        'ISP',
        `DNS público ${display(services.isp.publicDns)}; relay ${display(services.isp.mailRelay)}; pool NAT ${display(services.isp.natPool)}; hosts web ${services.isp.publicWebHosts.length}`,
      );
    }
    if (config.notes) push(device, 'Notas', config.notes);
  }
  return rows;
}

export function buildReport(input: ReportInput): string {
  const devices = input.devices ?? [];
  const links = input.links ?? [];
  const zones = input.zones ?? [];
  const notes = input.notes ?? [];
  const packetLogs = input.packetLogs ?? [];
  const secrets = secretList(devices);
  const esc: Escape = (value) => escapeHtml(value, secrets);

  const interfaces = devices.flatMap((device) => device.interfaces);
  const addressedInterfaces = interfaces.filter((iface) => Boolean(iface.ip));
  const activeLinks = links.filter((link) => link.status === 'up').length;
  const conflicts = detectIpConflicts([...devices]);
  const healthyDevices = devices.filter((device) => device.status === 'ok').length;

  const typeCounts = new Map<string, number>();
  for (const device of devices) {
    const label = deviceLabel(device);
    typeCounts.set(label, (typeCounts.get(label) ?? 0) + 1);
  }
  const typeRows: unknown[][] = [...typeCounts.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .map(([label, count]) => [label, count]);

  const linkRows: unknown[][] = links.map((link) => [
    nameForDevice(link.source, devices),
    interfaceNameFor(link.source, link.sourceInterface, devices),
    nameForDevice(link.target, devices),
    interfaceNameFor(link.target, link.targetInterface, devices),
    display(link.media),
    display(link.status),
    numberText(link.lengthM, ' m'),
    numberText(link.latencyMs, ' ms'),
    numberText(link.bandwidthMbps, ' Mbps'),
    numberText(link.packetLossPercent, ' %'),
    display(link.label),
  ]);

  const deviceRows: unknown[][] = devices.flatMap((device) =>
    device.interfaces.length
      ? device.interfaces.map((iface) => [
          device.name,
          deviceLabel(device),
          display(device.status),
          device.rack ? `U${device.rack.position} (${device.rack.units}U)` : EMPTY,
          iface.name,
          iface.kind,
          display(iface.ip),
          display(iface.mask),
          display(iface.vlan),
          display(iface.mode),
          display(iface.mac),
          display(iface.speed),
          yesNo(iface.enabled),
          iface.dhcp ? 'DHCP' : display(iface.gateway),
          display(iface.description),
        ])
      : [
          [
            device.name,
            deviceLabel(device),
            display(device.status),
            device.rack ? `U${device.rack.position} (${device.rack.units}U)` : EMPTY,
            EMPTY,
            EMPTY,
            EMPTY,
            EMPTY,
            EMPTY,
            EMPTY,
            EMPTY,
            EMPTY,
            EMPTY,
            EMPTY,
            EMPTY,
          ],
        ],
  );

  const conflictIps = new Set(conflicts.map((conflict) => conflict.ip));
  const ipamRows: unknown[][] = [];
  for (const device of devices) {
    for (const iface of device.interfaces) {
      if (!iface.ip) continue;
      const ip = iface.ip;
      const prefix = iface.mask ? maskToPrefix(iface.mask) : null;
      const info = prefix === null ? null : getSubnetInfo(ip, prefix);
      const zone = zones.find((item) => ipInSubnet(ip, item.network, item.prefix));
      let status = iface.enabled ? 'Activa' : 'Deshabilitada';
      if (conflictIps.has(ip)) status = 'Conflicto';
      else if (ip.startsWith('169.254.')) status = 'APIPA';
      else if (zone?.gateway && ip === zone.gateway) status = 'Gateway';
      ipamRows.push([
        ip,
        display(iface.mask),
        info?.cidr ?? `${ip}/${prefix ?? '?'}`,
        device.name,
        iface.name,
        display(iface.vlan),
        display(zone?.name),
        display(iface.mac),
        status,
      ]);
    }
  }

  const zoneRows: unknown[][] = zones.map((zone) => {
    const info = getSubnetInfo(zone.network, zone.prefix);
    return [
      zone.name,
      `${zone.network}/${zone.prefix}`,
      display(info?.mask),
      display(info?.broadcast),
      numberText(info?.hostCount),
      display(zone.vlanId),
      display(zone.gateway),
      yesNo(zone.autoAssign),
      display(zone.color),
      `x: ${zone.x}, y: ${zone.y}`,
    ];
  });

  const noteRows: unknown[][] = notes.map((note) => [
    note.title,
    note.text,
    display(note.color),
    `x: ${note.x}, y: ${note.y}`,
    `${note.width} x ${note.height}`,
  ]);

  const logRows: unknown[][] = packetLogs.map((entry) => [
    formatTimestamp(entry.timestamp),
    entry.sourceName,
    entry.sourceIp,
    entry.sourceSubnet,
    entry.targetName,
    entry.targetIp,
    entry.targetSubnet,
    entry.protocolLabel,
    numberText(entry.hops),
    numberText(entry.latencyMs, ' ms'),
    entry.success ? 'Correcto' : 'Fallo',
    entry.statusLabel,
    display(entry.detail),
  ]);

  const summaryMetrics: readonly (readonly [string, unknown])[] = [
    ['Dispositivos', devices.length],
    ['Dispositivos OK', healthyDevices],
    ['Enlaces', links.length],
    ['Enlaces activos', activeLinks],
    ['Interfaces', interfaces.length],
    ['Interfaces con IP', addressedInterfaces.length],
    ['Zonas', zones.length],
    ['Notas', notes.length],
    ['Conflictos IP', conflicts.length],
    ['Eventos de tráfico', packetLogs.length],
  ];

  const summaryHtml = `${renderMetrics(summaryMetrics, esc)}${renderTable(
    'Dispositivos por tipo',
    ['Tipo', 'Cantidad'],
    typeRows,
    esc,
  )}${renderTable(
    'Enlaces',
    [
      'Origen',
      'Interfaz origen',
      'Destino',
      'Interfaz destino',
      'Medio',
      'Estado',
      'Longitud',
      'Latencia',
      'Ancho de banda',
      'Pérdida',
      'Etiqueta',
    ],
    linkRows,
    esc,
  )}`;

  const devicesHtml = renderTable(
    'Dispositivos e interfaces',
    [
      'Dispositivo',
      'Tipo',
      'Estado',
      'Rack',
      'Interfaz',
      'Medio',
      'IP',
      'Máscara',
      'VLAN',
      'Modo',
      'MAC',
      'Velocidad',
      'Activa',
      'Gateway / DHCP',
      'Descripción',
    ],
    deviceRows,
    esc,
  );

  const ipamHtml = renderTable(
    'IPAM derivada de interfaces',
    ['IP', 'Máscara', 'CIDR', 'Dispositivo', 'Interfaz', 'VLAN', 'Zona', 'MAC', 'Estado'],
    ipamRows,
    esc,
  );

  const zonesHtml = renderTable(
    'Zonas de subred',
    [
      'Zona',
      'Red',
      'Máscara',
      'Broadcast',
      'Hosts',
      'VLAN',
      'Gateway',
      'Autoasignación',
      'Color',
      'Posición',
    ],
    zoneRows,
    esc,
  );

  const notesHtml = renderTable(
    'Notas del lienzo',
    ['Título', 'Contenido', 'Color', 'Posición', 'Tamaño'],
    noteRows,
    esc,
  );

  const trafficHtml = `${renderBurst(input.lastBurst, devices, esc)}${renderTable(
    'Tráfico reciente',
    [
      'Fecha',
      'Origen',
      'IP origen',
      'Subred origen',
      'Destino',
      'IP destino',
      'Subred destino',
      'Protocolo',
      'Saltos',
      'Latencia',
      'Resultado',
      'Estado',
      'Detalle',
    ],
    logRows,
    esc,
  )}`;

  const configHtml = renderTable(
    'Configuración relevante',
    ['Dispositivo', 'Apartado', 'Valor'],
    configRows(devices),
    esc,
  );

  return [
    '<!doctype html>',
    '<html lang="es">',
    '<head>',
    '<meta charset="utf-8">',
    '<meta name="viewport" content="width=device-width, initial-scale=1">',
    `<title>${esc(display(input.workspaceName, 'Workspace sin nombre'))} | Informe de red</title>`,
    `<style>${CSS}</style>`,
    '</head>',
    '<body>',
    '<main class="report">',
    '<header class="hero">',
    '<span class="kicker">Documentación de red</span>',
    `<h1>${esc(display(input.workspaceName, 'Workspace sin nombre'))}</h1>`,
    '<p class="subtitle">Resumen ejecutivo de topología, direccionamiento, zonas, notas y actividad reciente.</p>',
    '</header>',
    renderSection('resumen', 'Resumen de topología', summaryHtml, esc),
    renderSection('dispositivos', 'Dispositivos e interfaces', devicesHtml, esc),
    renderSection('ipam', 'IPAM', ipamHtml, esc),
    renderSection('zonas', 'Zonas', zonesHtml, esc),
    renderSection('notas', 'Notas', notesHtml, esc),
    renderSection('trafico', 'Tráfico reciente', trafficHtml, esc),
    renderSection('configuracion', 'Configuración relevante', configHtml, esc),
    '<footer class="footer">Generado desde el estado actual del workspace. Las credenciales se muestran redactadas.</footer>',
    '</main>',
    '</body>',
    '</html>',
  ].join('\n');
}
