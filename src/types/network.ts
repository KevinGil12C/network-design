/* ==========================================================================
 * Network Design — Modelos de dominio
 * Autor: Kevin Jesus Coyote Gil (KevinGil12C) — MIT License 2026
 * ========================================================================== */

export type BuiltinDeviceType =
  | 'router'
  | 'mikrotik'
  | 'load-balancer'
  | 'modem-ont'
  | 'switch-l2'
  | 'switch-l3'
  | 'switch-poe'
  | 'firewall'
  | 'omada-controller'
  | 'omada-eap'
  | 'wifi-repeater'
  | 'ptp-antenna'
  | 'pc'
  | 'laptop'
  | 'smartphone'
  | 'server'
  | 'server-web'
  | 'server-db'
  | 'server-mail'
  | 'server-virt'
  | 'license-server'
  | 'nas'
  | 'backup-nas'
  | 'access-point'
  | 'printer'
  | 'mfp-printer'
  | 'pbx-panasonic'
  | 'voip-phone'
  | 'analog-phone'
  | 'digital-phone'
  | 'ip-camera'
  | 'ptz-camera'
  | 'nvr'
  | 'alarm-panel'
  | 'access-control'
  | 'ups'
  | 'cloud'
  | 'patch-panel'
  | 'wall-jack';

export type DeviceType = BuiltinDeviceType | (string & Record<never, never>);

export type MediaType = 'auto' | 'cat6' | 'fiber' | 'serial' | 'console';

export type LinkStatus = 'up' | 'down';
export type DeviceStatus = 'ok' | 'warning' | 'error';

export type InterfaceKind = 'ethernet' | 'fiber' | 'serial' | 'console' | 'wifi';
export type SwitchportMode = 'access' | 'trunk' | 'routed';

export type ViewMode = 'logical' | 'rack' | 'ipam';
export type SimMode = 'realtime' | 'step';
export type ToolMode = 'select' | 'ping' | 'zone';

export interface DeviceInterface {
  id: string;
  name: string;
  kind: InterfaceKind;
  mac: string;
  ip?: string;
  mask?: string;
  gateway?: string;
  ipv6?: string;
  ipv6Prefix?: number;
  ipv6Gateway?: string;
  vlan?: number;
  mode?: SwitchportMode;
  dhcp?: boolean;
  dhcpHelper?: string;
  enabled: boolean;
  speed: string;
  description?: string;
}

export interface Vlan {
  id: number;
  name: string;
}

export interface StaticRoute {
  id: string;
  destination: string;
  prefix: number;
  nextHop: string;
  interfaceId?: string;
  metric?: number;
}

export interface RipRoute {
  destination: string;
  prefix: number;
  nextHop: string;
  interfaceId?: string;
  metric: number;
  viaDeviceId?: string;
}

export interface RipConfig {
  enabled: boolean;
  networks: string[];
}

export interface OspfRoute {
  destination: string;
  prefix: number;
  nextHop: string;
  interfaceId?: string;
  metric: number;
  cost: number;
  viaDeviceId?: string;
}

export interface OspfConfig {
  enabled: boolean;
  processId?: number;
  area: number;
  networks: string[];
}

export interface BgpNeighbor {
  ip: string;
  remoteAs: number;
}

export interface BgpRoute {
  destination: string;
  prefix: number;
  nextHop: string;
  interfaceId?: string;
  asPath: number[];
  localPref: number;
  origin: 'igp' | 'egp' | 'incomplete';
  viaDeviceId?: string;
}

export interface BgpConfig {
  enabled: boolean;
  asn: number;
  routerId?: string;
  localPref: number;
  neighbors: BgpNeighbor[];
  networks: string[];
  redistribute: { ospf: boolean; rip: boolean };
}

export interface WanFailoverConfig {
  enabled: boolean;
  primaryInterfaceId?: string;
  backupInterfaceId?: string;
}

export interface LinkQos {
  enabled: boolean;
  voice: boolean;
  criticalPorts: number[];
}

export interface StpConfig {
  enabled: boolean;
  priority: number;
}

export type FirewallProtocol = 'any' | 'icmp' | 'tcp' | 'udp';
export type FirewallAction = 'allow' | 'deny';

export interface FirewallRule {
  id: string;
  action: FirewallAction;
  protocol: FirewallProtocol;
  source: string;
  destination: string;
  port?: string;
  enabled: boolean;
  description?: string;
}

export interface NatRule {
  id: string;
  type: 'static' | 'pat';
  insideLocal: string;
  insideGlobal: string;
  enabled: boolean;
}

export interface DhcpReservation {
  mac: string;
  ip: string;
  hostname: string;
}

export interface DhcpPool {
  id: string;
  name: string;
  network: string;
  mask: string;
  gateway: string;
  dnsServer: string;
  startIp: string;
  endIp: string;
  reservations: DhcpReservation[];
  enabled: boolean;
}

export interface DhcpLease {
  id: string;
  mac: string;
  ip: string;
  hostname: string;
  poolId: string;
  expiresAt: number;
}

export type DnsRecordType = 'A' | 'CNAME' | 'MX';

export interface DnsRecord {
  id: string;
  name: string;
  type: DnsRecordType;
  value: string;
  ttl: number;
}

export interface VirtualHostRoute {
  id: string;
  path: string;
  host?: string;
  contentType: 'text/html' | 'application/json' | 'text/plain';
  statusCode: 200 | 403 | 502 | 503;
  body: string;
  reverseProxyTarget?: string;
  enabled: boolean;
}

export interface WebConfig {
  enabled: boolean;
  port: number;
  httpsEnabled?: boolean;
  httpsPort?: number;
  title: string;
  html: string;
  routes?: VirtualHostRoute[];
}

export type DatabaseEngine = 'mysql' | 'postgresql' | 'sqlserver';

export interface DatabaseServiceConfig {
  enabled: boolean;
  engine: DatabaseEngine;
  port: number;
  username: string;
  password: string;
  databases: string[];
  allowedIps: string[];
}

export interface MailAccount {
  id: string;
  address: string;
  name: string;
  password: string;
}

export interface MailMessage {
  id: string;
  from: string;
  to: string;
  subject: string;
  body: string;
  timestamp: number;
  read: boolean;
}

export interface MailServiceConfig {
  enabled: boolean;
  domain: string;
  smtpPort: number;
  imapPort: number;
  pop3Port: number;
  accounts: MailAccount[];
  messages: MailMessage[];
}

export type FileServerProtocol = 'ftp' | 'sftp' | 'smb';
export type FilePermission = 'read' | 'read-write' | 'admin';

export interface FileServerUser {
  id: string;
  username: string;
  password: string;
  permission: FilePermission;
}

export interface SharedFile {
  id: string;
  name: string;
  sizeKb: number;
  updatedAt: number;
  owner: string;
  content: string;
}

export interface FileServiceConfig {
  enabled: boolean;
  protocol: FileServerProtocol;
  port: number;
  users: FileServerUser[];
  files: SharedFile[];
}

export type SyslogSeverity = 'info' | 'warning' | 'error';

export interface SyslogEntry {
  id: string;
  timestamp: number;
  severity: SyslogSeverity;
  source: string;
  message: string;
}

export interface SipExtension {
  id: string;
  number: string;
  name: string;
  password: string;
}

export interface DeviceServices {
  dhcp: {
    enabled: boolean;
    pools: DhcpPool[];
    leases: DhcpLease[];
  };
  dns: {
    enabled: boolean;
    records: DnsRecord[];
  };
  http: WebConfig;
  database: DatabaseServiceConfig;
  mail: MailServiceConfig;
  fileServer: FileServiceConfig;
  syslog: {
    enabled: boolean;
    entries: SyslogEntry[];
  };
  pbx: {
    enabled: boolean;
    extensions: SipExtension[];
  };
  firewallEnabled: boolean;
  nat: {
    enabled: boolean;
    rules: NatRule[];
  };
  isp?: IspProfile;
}

export interface RackInfo {
  position: number;
  units: number;
}

export interface SnmpConfig {
  enabled: boolean;
  community: string;
  trapsEnabled?: boolean;
  trapTarget?: string;
  pollIntervalSeconds?: number;
}

export interface DeviceConfig {
  hostname: string;
  enableSecret?: string;
  domain?: string;
  sshEnabled?: boolean;
  vlans: Vlan[];
  staticRoutes: StaticRoute[];
  rip: RipConfig;
  ospf: OspfConfig;
  bgp: BgpConfig;
  wanFailover: WanFailoverConfig;
  stp: StpConfig;
  snmp?: SnmpConfig;
  firewallRules: FirewallRule[];
  services: DeviceServices;
  notes?: string;
  tag?: string;
  color?: string;
}

export interface Device {
  id: string;
  type: DeviceType;
  name: string;
  x: number;
  y: number;
  interfaces: DeviceInterface[];
  config: DeviceConfig;
  status: DeviceStatus;
  rack?: RackInfo;
}

export interface Link {
  id: string;
  source: string;
  sourceInterface: string;
  target: string;
  targetInterface: string;
  media: MediaType;
  lengthM: number;
  wireless?: boolean;
  status: LinkStatus;
  label?: string;
  packetLossPercent?: number;
  latencyMs?: number;
  bandwidthMbps?: number;
  qos?: LinkQos;
}

export interface SubnetZone {
  id: string;
  name: string;
  network: string;
  prefix: number;
  vlanId?: number;
  color: string;
  x: number;
  y: number;
  width: number;
  height: number;
  gateway?: string;
  autoAssign?: boolean;
}

export interface CanvasNote {
  id: string;
  title: string;
  text: string;
  color: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

export type TraceLayer = 'L1' | 'L2' | 'L3' | 'L4';

export interface TraceStep {
  id: string;
  layer: TraceLayer;
  title: string;
  detail: string;
  deviceId?: string;
  linkId?: string;
  status: 'ok' | 'warn' | 'drop';
}

export type PacketFailureCategory =
  | 'segment-no-gateway'
  | 'invalid-gateway'
  | 'no-route'
  | 'vlan-isolated'
  | 'firewall'
  | 'port-closed'
  | 'packet-loss'
  | 'link-down'
  | 'ip-config'
  | 'other';

export interface NatTranslationTrace {
  deviceId: string;
  deviceName: string;
  direction: 'snat' | 'dnat';
  ruleType: 'static' | 'pat';
  originalIp: string;
  translatedIp: string;
  originalPort?: number;
  translatedPort?: number;
}

export interface PacketResult {
  success: boolean;
  steps: TraceStep[];
  natTranslations?: NatTranslationTrace[];
  diagnosis?: string;
  rttMs?: number;
  pathDeviceIds: string[];
  pathLinkIds: string[];
  protocol: 'ICMP' | 'TCP' | 'UDP';
  port?: number;
  serviceLabel?: string;
  sourceId: string;
  targetId: string;
  sourceIp?: string;
  sourceCidr?: string;
  targetIp?: string;
  targetCidr?: string;
  dropDeviceId?: string;
  dropLinkId?: string;
  failureCategory?: PacketFailureCategory;
  statusLabel?: string;
  icmpUnreachableFrom?: string;
}

export interface PingBurstResult {
  sourceId: string;
  targetId: string;
  sent: number;
  received: number;
  lost: number;
  lossPercent: number;
  minMs: number;
  maxMs: number;
  avgMs: number;
  results: PacketResult[];
  summary: string;
}

export interface PacketLogEntry {
  id: string;
  timestamp: number;
  sourceName: string;
  sourceIp: string;
  sourceSubnet: string;
  targetName: string;
  targetIp: string;
  targetSubnet: string;
  protocolLabel: string;
  hops: number;
  latencyMs?: number;
  success: boolean;
  statusLabel: string;
  detail?: string;
}

export interface SimPacket {
  id: string;
  sourceId: string;
  targetId: string;
  label: string;
  createdAt: number;
  result?: PacketResult;
}

export interface Notification {
  id: string;
  type: 'info' | 'success' | 'warning' | 'error';
  title: string;
  message?: string;
}

export interface IpConflict {
  ip: string;
  deviceIds: string[];
  interfaceIds: string[];
}

export interface IpamRow {
  ip: string;
  mask: string;
  prefix: number;
  deviceId?: string;
  deviceName?: string;
  interfaceName?: string;
  vlan?: number;
  zoneName?: string;
  status: 'active' | 'conflict' | 'apipa' | 'free' | 'reserved' | 'gateway' | 'network' | 'broadcast';
  mac?: string;
  note?: string;
}

export interface VlsmRequest {
  name: string;
  hosts: number;
}

export interface VlsmAllocation {
  name: string;
  hostsRequested: number;
  network: string;
  prefix: number;
  mask: string;
  wildcard: string;
  firstHost: string;
  lastHost: string;
  broadcast: string;
  usableHosts: number;
  utilization: number;
}

export interface TutorialContext {
  devices: Device[];
  links: Link[];
  zones: SubnetZone[];
}

export interface TutorialStep {
  id: string;
  title: string;
  description: string;
  hint?: string;
  validate: (ctx: TutorialContext) => boolean;
}

export interface Tutorial {
  id: string;
  title: string;
  subtitle: string;
  difficulty: 'Básico' | 'Intermedio' | 'Avanzado';
  duration: string;
  icon: string;
  steps: TutorialStep[];
}

export interface TemplateBundle {
  id: string;
  name: string;
  description: string;
  devices: Device[];
  links: Link[];
  zones: SubnetZone[];
  notes?: CanvasNote[];
}

export interface CliOutputLine {
  text: string;
  tone?: 'normal' | 'success' | 'error' | 'warn' | 'dim' | 'header';
}

export interface DeviceMeta {
  type: DeviceType;
  label: string;
  short: string;
  category: 'routing' | 'switching' | 'endpoint' | 'wan' | 'physical';
  accent: string;
  rackUnits: number;
  terminal: 'cisco' | 'windows' | 'linux' | 'none';
  description: string;
  typicalUse?: string;
}

export type LabDifficulty = 'Básico' | 'Intermedio' | 'Avanzado';

export interface LabObjective {
  id: string;
  title: string;
  description: string;
  hint?: string;
  validate: (ctx: TutorialContext) => boolean;
  diagnose?: (ctx: TutorialContext) => string;
}

export interface LabScenario {
  id: string;
  title: string;
  subtitle: string;
  difficulty: LabDifficulty;
  duration: string;
  hints: string[];
  initialTopology: TemplateBundle;
  solution: TemplateBundle;
  objectives: LabObjective[];
}

export interface LabResult {
  completed: string[];
  total: number;
  score: number;
  passed: boolean;
}

export interface IspProfile {
  publicDns: string;
  publicWebHosts: DnsRecord[];
  mailRelay: string;
  natPool: string;
}

export interface NamedSnapshot {
  id: string;
  name: string;
  createdAt: string;
  json: string;
}

export type SnapshotDiffKind = 'added' | 'removed' | 'changed';
export type SnapshotDiffEntity = 'device' | 'link' | 'zone' | 'note';

export interface SnapshotDiffEntry {
  kind: SnapshotDiffKind;
  entity: SnapshotDiffEntity;
  id: string;
  label: string;
  detail?: string;
}
