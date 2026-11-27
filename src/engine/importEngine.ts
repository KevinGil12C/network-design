import type {
  CanvasNote,
  Device,
  DeviceInterface,
  DeviceType,
  Link,
  MediaType,
  SubnetZone,
} from '../types/network';
import {
  createDevice,
  createInterface,
  getInterfaceByName,
  normalizeDevices,
  primaryInterface,
} from './deviceFactory';
import { getDevicePlugin, getPluginNameBase } from '../plugins/devicePlugins';
import { defaultLinkBandwidthMbps, defaultLinkLatencyMs } from './packetEngine';
import {
  getSubnetInfo,
  ipInSubnet,
  isValidIp,
  isValidPrefix,
  maskToPrefix,
  prefixToMask,
} from './subnetting';

export type ImportFormat = 'json' | 'yaml' | 'mermaid';

export interface ImportIssue {
  message: string;
  line?: number;
}

export interface ImportedTopology {
  name?: string;
  devices: Device[];
  links: Link[];
  zones: SubnetZone[];
  notes: CanvasNote[];
  format: ImportFormat;
  warnings: string[];
}

export type ParseImportResult =
  | { ok: true; data: ImportedTopology }
  | { ok: false; errors: ImportIssue[] };

interface RawDevice {
  line: number;
  id?: string;
  typeValue?: string;
  typeLine?: number;
  name?: string;
  address?: string;
  addressLine?: number;
  mask?: string;
  maskLine?: number;
  gateway?: string;
  gatewayLine?: number;
  interfaceName?: string;
  interfaceLine?: number;
}

interface RawLink {
  line: number;
  from?: string;
  fromLine?: number;
  to?: string;
  toLine?: number;
  media?: string;
  mediaLine?: number;
  sourceInterface?: string;
  targetInterface?: string;
  wireless?: boolean;
  lengthM?: number;
  latencyMs?: number;
  bandwidthMbps?: number;
  packetLossPercent?: number;
  label?: string;
}

interface RawZone {
  line: number;
  id?: string;
  name?: string;
  network?: string;
  networkLine?: number;
  cidr?: string;
  prefix?: string;
  prefixLine?: number;
  gateway?: string;
  vlanId?: string;
  color?: string;
  x?: string;
  y?: string;
  width?: string;
  height?: string;
}

interface RawNote {
  line: number;
  id?: string;
  title?: string;
  text?: string;
  color?: string;
  x?: string;
  y?: string;
  width?: string;
  height?: string;
}

interface RawTopology {
  name?: string;
  devices: RawDevice[];
  links: RawLink[];
  zones: RawZone[];
  notes: RawNote[];
  warnings: string[];
  errors: ImportIssue[];
}

interface YamlScalar {
  value: string;
  line: number;
}

interface YamlItem {
  line: number;
  fields: Record<string, YamlScalar>;
}

interface YamlSection {
  line: number;
  kind: 'list' | 'map' | 'unknown';
  items: YamlItem[];
  fields: Record<string, YamlScalar>;
}

interface YamlRoot {
  scalars: Record<string, YamlScalar>;
  sections: Record<string, YamlSection>;
}

interface MermaidNodeSpec {
  id: string;
  name: string;
  typeValue: string;
  address?: string;
  line: number;
}

interface AddressInfo {
  ip: string;
  prefix: number;
  mask: string;
}

const DEVICE_ALIASES: Record<string, DeviceType> = {
  rtr: 'router',
  router: 'router',
  enrutador: 'router',
  switch: 'switch-l2',
  l2: 'switch-l2',
  'l2-switch': 'switch-l2',
  access: 'switch-l2',
  'access-switch': 'switch-l2',
  l3: 'switch-l3',
  'l3-switch': 'switch-l3',
  core: 'switch-l3',
  poe: 'switch-poe',
  'poe-switch': 'switch-poe',
  fw: 'firewall',
  cortafuegos: 'firewall',
  cloud: 'cloud',
  internet: 'cloud',
  nube: 'cloud',
  isp: 'cloud',
  srv: 'server',
  servidor: 'server',
  host: 'server',
  web: 'server-web',
  db: 'server-db',
  database: 'server-db',
  bd: 'server-db',
  mail: 'server-mail',
  correo: 'server-mail',
  virt: 'server-virt',
  hypervisor: 'server-virt',
  proxmox: 'server-virt',
  pc: 'pc',
  computer: 'pc',
  ordenador: 'pc',
  workstation: 'pc',
  laptop: 'laptop',
  portatil: 'laptop',
  smartphone: 'smartphone',
  movil: 'smartphone',
  phone: 'smartphone',
  ap: 'access-point',
  'wifi-ap': 'access-point',
  eap: 'omada-eap',
  omada: 'omada-controller',
  ont: 'modem-ont',
  modem: 'modem-ont',
  lb: 'load-balancer',
  balanceador: 'load-balancer',
  mikrotik: 'mikrotik',
  impresora: 'printer',
  camara: 'ip-camera',
  camera: 'ip-camera',
};

const MEDIA_ALIASES: Record<string, MediaType> = {
  auto: 'auto',
  automatico: 'auto',
  cat6: 'cat6',
  utp: 'cat6',
  cobre: 'cat6',
  ethernet: 'cat6',
  fiber: 'fiber',
  fibra: 'fiber',
  serial: 'serial',
  console: 'console',
  consola: 'console',
};

function addError(errors: ImportIssue[], message: string, line?: number): void {
  if (line === undefined) errors.push({ message });
  else errors.push({ message, line });
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function asString(value: unknown): string | undefined {
  if (typeof value === 'string') return value.trim();
  if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  return undefined;
}

function parseNumberValue(
  value: string | undefined,
  errors: ImportIssue[],
  line: number,
  label: string,
): number | undefined {
  if (value === undefined || value.trim() === '') return undefined;
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed < 0) {
    addError(errors, `${label} inválido: ${value}`, line);
    return undefined;
  }
  return parsed;
}

function parseBooleanValue(value: string | undefined): boolean | undefined {
  if (value === undefined) return undefined;
  const normalized = value.trim().toLowerCase();
  if (['true', 'yes', 'si', 'sí', '1'].includes(normalized)) return true;
  if (['false', 'no', '0'].includes(normalized)) return false;
  return undefined;
}

function slug(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '') || 'import';
}

function normalizeDeviceType(value: string | undefined): DeviceType | undefined {
  if (!value) return undefined;
  const key = value.trim().toLowerCase().replace(/[\s_]+/g, '-');
  if (DEVICE_ALIASES[key]) return DEVICE_ALIASES[key];
  const plugin = getDevicePlugin(key);
  return plugin ? plugin.type : undefined;
}

function resolveDeviceType(
  value: string | undefined,
  errors: ImportIssue[],
  line: number,
): DeviceType | undefined {
  const type = normalizeDeviceType(value);
  if (!type || !getDevicePlugin(type)) {
    addError(errors, `Tipo de dispositivo desconocido: ${value ?? '(vacío)'}`, line);
    return undefined;
  }
  return type;
}

function parseMask(
  value: string | undefined,
  errors: ImportIssue[],
  line: number,
): number | undefined {
  if (value === undefined || value.trim() === '') return undefined;
  const text = value.trim();
  const numeric = Number(text);
  if (Number.isInteger(numeric) && isValidPrefix(numeric)) return numeric;
  const fromMask = maskToPrefix(text);
  if (fromMask !== null && isValidPrefix(fromMask)) return fromMask;
  addError(errors, `Máscara inválida: ${text}`, line);
  return undefined;
}

function resolveAddress(
  address: string | undefined,
  mask: string | undefined,
  errors: ImportIssue[],
  warnings: string[],
  line: number,
  maskLine: number,
): AddressInfo | undefined {
  if (address === undefined || address.trim() === '') return undefined;
  const value = address.trim();
  if (/^(dhcp|auto|none|sin-ip)$/i.test(value)) return undefined;

  const slash = value.indexOf('/');
  const ip = slash >= 0 ? value.slice(0, slash).trim() : value;
  let prefix: number | undefined;

  if (slash >= 0) {
    prefix = parseMask(value.slice(slash + 1), errors, line);
    if (mask !== undefined) {
      const extra = parseMask(mask, errors, maskLine);
      if (extra !== undefined && prefix !== undefined && extra !== prefix) {
        warnings.push(
          `Línea ${line}: se ignoró la máscara ${mask} porque la IP ya incluía /${prefix}`,
        );
      }
    }
  } else if (mask !== undefined) {
    prefix = parseMask(mask, errors, maskLine);
  } else {
    prefix = 24;
    warnings.push(`Línea ${line}: IP sin máscara; se aplicó /24`);
  }

  if (!isValidIp(ip)) {
    addError(errors, `IP inválida: ${ip}`, line);
    return undefined;
  }
  if (prefix === undefined || !isValidPrefix(prefix)) return undefined;
  return { ip, prefix, mask: prefixToMask(prefix) };
}

function resolveGateway(
  value: string | undefined,
  errors: ImportIssue[],
  line: number,
): string | undefined {
  if (value === undefined || value.trim() === '') return undefined;
  const gateway = value.trim();
  if (!isValidIp(gateway)) {
    addError(errors, `Gateway inválido: ${gateway}`, line);
    return undefined;
  }
  return gateway;
}

function resolveMedia(
  value: string | undefined,
  forcedWireless: boolean,
  errors: ImportIssue[],
  line: number,
): { media: MediaType; wireless: boolean } {
  if (value === undefined || value.trim() === '') return { media: 'auto', wireless: forcedWireless };
  const key = value.trim().toLowerCase().replace(/[\s_]+/g, '-');
  if (key === 'wifi' || key === 'wireless' || key === 'inalambrico') {
    return { media: 'auto', wireless: true };
  }
  const media = MEDIA_ALIASES[key];
  if (!media) {
    addError(errors, `Medio de enlace desconocido: ${value}`, line);
    return { media: 'auto', wireless: forcedWireless };
  }
  return { media, wireless: forcedWireless };
}

function getOrCreateInterface(
  device: Device,
  name: string | undefined,
  kind: DeviceInterface['kind'],
): DeviceInterface | undefined {
  if (!name || name.trim() === '') return undefined;
  const existing = getInterfaceByName(device, name.trim());
  if (existing) return existing;
  const created = createInterface(name.trim(), kind);
  device.interfaces.push(created);
  return created;
}

function selectLinkInterface(
  device: Device,
  name: string | undefined,
  kind: DeviceInterface['kind'],
  used: Set<string>,
  errors: ImportIssue[],
  line: number,
): DeviceInterface | undefined {
  if (name) {
    const iface = getOrCreateInterface(device, name, kind);
    if (!iface) {
      addError(errors, `Nombre de interfaz inválido: ${name}`, line);
      return undefined;
    }
    if (used.has(iface.id)) {
      addError(errors, `La interfaz ${iface.name} de ${device.name} ya está ocupada`, line);
      return undefined;
    }
    used.add(iface.id);
    return iface;
  }

  const free = device.interfaces.filter((iface) => iface.enabled && !used.has(iface.id));
  const iface =
    free.find((item) => item.kind === kind) ??
    free.find((item) => item.ip) ??
    free[0] ??
    createInterface(kind === 'fiber' ? 'sfp-import' : 'eth-import', kind);
  if (!device.interfaces.includes(iface)) device.interfaces.push(iface);
  used.add(iface.id);
  return iface;
}

function stripYamlComment(input: string): string {
  let quote: string | undefined;
  for (let index = 0; index < input.length; index += 1) {
    const char = input[index];
    if (quote) {
      if (char === '\\') index += 1;
      else if (char === quote) quote = undefined;
      continue;
    }
    if (char === '"' || char === "'") {
      quote = char;
      continue;
    }
    if (char === '#' && (index === 0 || /\s/.test(input[index - 1]))) {
      return input.slice(0, index);
    }
  }
  return input;
}

function unquoteYaml(value: string): string {
  const text = value.trim();
  if (text.length >= 2 && text[0] === text[text.length - 1] && (text[0] === '"' || text[0] === "'")) {
    const inner = text.slice(1, -1);
    return text[0] === "'" ? inner.replace(/''/g, "'") : inner.replace(/\\"/g, '"');
  }
  return text;
}

function splitYamlKeyValue(input: string, line: number, errors: ImportIssue[]) {
  let quote: string | undefined;
  let colon = -1;
  for (let index = 0; index < input.length; index += 1) {
    const char = input[index];
    if (quote) {
      if (char === '\\') index += 1;
      else if (char === quote) quote = undefined;
      continue;
    }
    if (char === '"' || char === "'") {
      quote = char;
      continue;
    }
    if (char === ':') {
      colon = index;
      break;
    }
  }
  if (colon < 0) {
    addError(errors, `Línea YAML mal formada: ${input.trim()}`, line);
    return undefined;
  }
  const key = input.slice(0, colon).trim();
  if (!key) {
    addError(errors, `Clave YAML vacía en la línea ${line}`, line);
    return undefined;
  }
  return { key, value: unquoteYaml(stripYamlComment(input.slice(colon + 1))) };
}

function parseYamlDocument(text: string, errors: ImportIssue[]): YamlRoot {
  const scalars: Record<string, YamlScalar> = {};
  const sections: Record<string, YamlSection> = {};
  let currentSection: YamlSection | undefined;
  let currentItem: YamlItem | undefined;
  let currentItemIndent = 0;

  text.split(/\r?\n/).forEach((raw, index) => {
    const line = index + 1;
    const cleaned = stripYamlComment(raw);
    if (!cleaned.trim()) return;
    const leading = /^[\t ]*/.exec(cleaned)?.[0] ?? '';
    if (leading.includes('\t')) {
      addError(errors, 'La indentación con tabuladores no es soportada; usa espacios', line);
      return;
    }
    const indent = leading.length;
    const body = cleaned.slice(indent).trim();
    if (!body || body === '---' || body === '...') return;

    if (indent === 0) {
      currentItem = undefined;
      currentSection = undefined;
      if (body.startsWith('-')) {
        addError(errors, 'Un elemento de lista debe estar dentro de una sección', line);
        return;
      }
      const pair = splitYamlKeyValue(body, line, errors);
      if (!pair) return;
      if (scalars[pair.key] || sections[pair.key]) {
        addError(errors, `Clave duplicada: ${pair.key}`, line);
        return;
      }
      if (pair.value === '' || pair.value === '[]' || pair.value === '{}') {
        sections[pair.key] = { line, kind: 'unknown', items: [], fields: {} };
        currentSection = sections[pair.key];
      } else {
        scalars[pair.key] = { value: pair.value, line };
      }
      return;
    }

    if (!currentSection) {
      addError(errors, 'Línea indentada sin una sección padre', line);
      return;
    }

    if (body.startsWith('-')) {
      if (currentSection.kind === 'map') {
        addError(errors, `La sección ${body} no puede mezclar mapas y listas`, line);
        return;
      }
      currentSection.kind = 'list';
      const item: YamlItem = { line, fields: {} };
      const rest = body.slice(1).trim();
      if (rest) {
        const pair = splitYamlKeyValue(rest, line, errors);
        if (pair) item.fields[pair.key] = { value: pair.value, line };
        else item.fields.value = { value: unquoteYaml(rest), line };
      }
      currentSection.items.push(item);
      currentItem = item;
      currentItemIndent = indent;
      return;
    }

    const pair = splitYamlKeyValue(body, line, errors);
    if (!pair) return;
    if (currentSection.kind === 'list' && currentItem && indent > currentItemIndent) {
      if (currentItem.fields[pair.key]) {
        addError(errors, `Campo duplicado dentro de un elemento: ${pair.key}`, line);
        return;
      }
      currentItem.fields[pair.key] = { value: pair.value, line };
      return;
    }
    if (currentSection.kind === 'list') {
      addError(errors, `Campo fuera de un elemento de la lista: ${pair.key}`, line);
      return;
    }
    currentSection.kind = 'map';
    currentItem = undefined;
    if (currentSection.fields[pair.key]) {
      addError(errors, `Campo duplicado: ${pair.key}`, line);
      return;
    }
    currentSection.fields[pair.key] = { value: pair.value, line };
  });

  return { scalars, sections };
}

function pickField(item: YamlItem, keys: string[]): YamlScalar | undefined {
  for (const key of keys) {
    const field = item.fields[key];
    if (field) return field;
  }
  return undefined;
}

function fieldText(item: YamlItem, keys: string[]): string | undefined {
  return pickField(item, keys)?.value;
}

function sectionItems(
  root: YamlRoot,
  key: string,
  errors: ImportIssue[],
): YamlItem[] {
  const section = root.sections[key];
  if (!section) return [];
  if (section.kind === 'map') {
    addError(errors, `La sección ${key} debe ser una lista`, section.line);
    return [];
  }
  return section.items;
}

function rawFromYaml(
  root: YamlRoot,
  errors: ImportIssue[],
  warnings: string[],
): RawTopology {
  const name = root.scalars.name?.value;
  const known = new Set(['name', 'devices', 'links', 'zones', 'notes']);
  Object.keys(root.scalars).forEach((key) => {
    if (!known.has(key)) warnings.push(`Clave superior ignorada: ${key}`);
  });
  Object.keys(root.sections).forEach((key) => {
    if (!known.has(key)) warnings.push(`Sección superior ignorada: ${key}`);
  });

  const devices = sectionItems(root, 'devices', errors).map((item) => {
    const type = pickField(item, ['type', 'kind', 'device', 'tip', 'tipo']);
    const address = pickField(item, ['ip', 'cidr', 'address', 'ipAddress', 'direccion']);
    const mask = pickField(item, ['mask', 'mascara', 'prefix', 'prefixLength']);
    const gateway = pickField(item, ['gateway', 'gw', 'gatewayIp', 'puerta']);
    const iface = pickField(item, ['interface', 'iface', 'if', 'port', 'interfaz']);
    return {
      line: item.line,
      id: fieldText(item, ['id', 'nameId']),
      typeValue: type?.value,
      typeLine: type?.line,
      name: fieldText(item, ['name', 'hostname', 'nombre']),
      address: address?.value,
      addressLine: address?.line,
      mask: mask?.value,
      maskLine: mask?.line,
      gateway: gateway?.value,
      gatewayLine: gateway?.line,
      interfaceName: iface?.value,
      interfaceLine: iface?.line,
    };
  });

  const links = sectionItems(root, 'links', errors).map((item) => {
    const from = pickField(item, ['from', 'source', 'src', 'origen', 'a']);
    const to = pickField(item, ['to', 'target', 'dst', 'destino', 'b']);
    const media = pickField(item, ['media', 'linkType', 'medio', 'cable']);
    const wireless = parseBooleanValue(fieldText(item, ['wireless', 'wifi', 'inalambrico']));
    return {
      line: item.line,
      from: from?.value,
      fromLine: from?.line,
      to: to?.value,
      toLine: to?.line,
      media: media?.value,
      mediaLine: media?.line,
      sourceInterface: fieldText(item, ['sourceInterface', 'fromInterface', 'srcIf', 'sourceIface']),
      targetInterface: fieldText(item, ['targetInterface', 'toInterface', 'dstIf', 'targetIface']),
      wireless,
      lengthM: parseNumberValue(fieldText(item, ['lengthM', 'length', 'distancia']), errors, item.line, 'Longitud'),
      latencyMs: parseNumberValue(fieldText(item, ['latencyMs', 'latency', 'latencia']), errors, item.line, 'Latencia'),
      bandwidthMbps: parseNumberValue(fieldText(item, ['bandwidthMbps', 'bandwidth', 'anchoBanda']), errors, item.line, 'Ancho de banda'),
      packetLossPercent: parseNumberValue(fieldText(item, ['packetLossPercent', 'loss', 'perdida']), errors, item.line, 'Pérdida de paquetes'),
      label: fieldText(item, ['label', 'etiqueta']),
    };
  });

  const zones = sectionItems(root, 'zones', errors).map((item) => {
    const network = pickField(item, ['network', 'subnet', 'red']);
    const prefix = pickField(item, ['prefix', 'prefixLength', 'mascara']);
    return {
      line: item.line,
      id: fieldText(item, ['id']),
      name: fieldText(item, ['name', 'nombre']),
      network: network?.value,
      networkLine: network?.line,
      cidr: fieldText(item, ['cidr']),
      prefix: prefix?.value,
      prefixLine: prefix?.line,
      gateway: fieldText(item, ['gateway', 'gw']),
      vlanId: fieldText(item, ['vlanId', 'vlan']),
      color: fieldText(item, ['color']),
      x: fieldText(item, ['x']),
      y: fieldText(item, ['y']),
      width: fieldText(item, ['width', 'ancho']),
      height: fieldText(item, ['height', 'alto']),
    };
  });

  const notes = sectionItems(root, 'notes', errors).map((item) => ({
    line: item.line,
    id: fieldText(item, ['id']),
    title: fieldText(item, ['title', 'titulo']),
    text: fieldText(item, ['text', 'texto', 'body'])?.replace(/\\n/g, '\n'),
    color: fieldText(item, ['color']),
    x: fieldText(item, ['x']),
    y: fieldText(item, ['y']),
    width: fieldText(item, ['width', 'ancho']),
    height: fieldText(item, ['height', 'alto']),
  }));

  return { name, devices, links, zones, notes, warnings, errors };
}

function decodeMermaidLabel(value: string): string {
  return value.replace(/&#124;/g, '|').replace(/#quot;/g, '"').replace(/&amp;/g, '&');
}

function escapeMermaidLabel(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/"/g, '#quot;')
    .replace(/\|/g, '&#124;')
    .replace(/\r?\n/g, ' ');
}

function inferMermaidType(label: string): string {
  const direct = normalizeDeviceType(label);
  if (direct) return direct;
  const value = label.toLowerCase();
  const patterns: Array<[RegExp, DeviceType]> = [
    [/\b(router|rtr|enrutador|gateway)\b/, 'router'],
    [/\b(switch|sw|conmutador)\b/, 'switch-l2'],
    [/\b(firewall|fw|cortafuegos)\b/, 'firewall'],
    [/\b(server|srv|servidor)\b/, 'server'],
    [/\b(pc|computer|ordenador|endpoint)\w*\b/, 'pc'],
    [/\b(laptop|portatil)\b/, 'laptop'],
    [/\b(phone|movil|smartphone)\b/, 'smartphone'],
    [/\b(cloud|internet|nube)\b/, 'cloud'],
    [/\b(ap|wifi|wireless)\b/, 'access-point'],
    [/\b(printer|impresora)\b/, 'printer'],
    [/\b(nvr|camara|camera)\b/, 'nvr'],
  ];
  for (const [pattern, type] of patterns) {
    if (pattern.test(value)) return type;
  }
  return 'router';
}

function parseMermaidShape(shape: string): string | undefined {
  const text = shape.trim();
  if (text.length < 2) return undefined;
  if (!((text.startsWith('[') && text.endsWith(']')) || (text.startsWith('(') && text.endsWith(')')))) {
    return undefined;
  }
  let inner = text.slice(1, -1).trim();
  if (inner.startsWith('"') && inner.endsWith('"')) inner = inner.slice(1, -1);
  return decodeMermaidLabel(inner.trim());
}

function registerMermaidNode(
  id: string,
  label: string,
  line: number,
  nodes: Map<string, MermaidNodeSpec>,
  order: string[],
  warnings: string[],
): void {
  const parts = label.split('|').map((part) => part.trim());
  const name = parts[0] || id;
  let typeValue: string | undefined;
  let address: string | undefined;

  if (parts.length >= 3) {
    typeValue = parts[1];
    address = parts.slice(2).join('|');
  } else if (parts.length === 2) {
    if (parts[1].includes('/') || /^\d+\.\d+/.test(parts[1])) address = parts[1];
    else typeValue = parts[1];
  }
  if (!typeValue) typeValue = inferMermaidType(name);
  if (address === '') address = undefined;

  const existing = nodes.get(id);
  if (existing) {
    const changed =
      existing.name !== name || existing.typeValue !== typeValue || existing.address !== address;
    if (changed) warnings.push(`Línea ${line}: definición duplicada del nodo ${id}; se conservó la primera`);
    if (!existing.address && address) existing.address = address;
    return;
  }
  nodes.set(id, { id, name, typeValue, address, line });
  order.push(id);
}

function parseMermaidToken(
  token: string,
  line: number,
  nodes: Map<string, MermaidNodeSpec>,
  order: string[],
  errors: ImportIssue[],
  warnings: string[],
): string | undefined {
  const match = /^([A-Za-z_][A-Za-z0-9_-]*)(.*)$/.exec(token.trim());
  if (!match) {
    addError(errors, `Identificador Mermaid inválido: ${token.trim()}`, line);
    return undefined;
  }
  const id = match[1];
  const rest = match[2].trim();
  if (rest) {
    const label = parseMermaidShape(rest);
    if (label === undefined) {
      addError(errors, `Etiqueta Mermaid no reconocida: ${rest}`, line);
      return id;
    }
    registerMermaidNode(id, label, line, nodes, order, warnings);
    return id;
  }
  if (!nodes.has(id)) registerMermaidNode(id, id, line, nodes, order, warnings);
  return id;
}

function buildTopology(raw: RawTopology, format: ImportFormat): ParseImportResult {
  const errors = [...raw.errors];
  const warnings = [...raw.warnings];
  const devices: Device[] = [];
  const links: Link[] = [];
  const zones: SubnetZone[] = [];
  const notes: CanvasNote[] = [];
  const deviceById = new Map<string, Device>();
  const usedInterfaces = new Map<string, Set<string>>();
  const assignedIpInterfaces = new Map<string, Set<string>>();

  raw.devices.forEach((spec, index) => {
    const type = resolveDeviceType(spec.typeValue, errors, spec.typeLine ?? spec.line);
    if (!type) return;
    const id = spec.id?.trim() || `dev-import-${index + 1}`;
    if (deviceById.has(id)) {
      addError(errors, `ID de dispositivo duplicado: ${id}`, spec.line);
      return;
    }
    const name = spec.name?.trim() || getPluginNameBase(type);
    const device = createDevice(type, 80 + (index % 4) * 220, 80 + Math.floor(index / 4) * 170, name, id);
    device.config.hostname = name.toLowerCase().replace(/\s+/g, '-').replace(/[^a-z0-9-]/g, '-');
    usedInterfaces.set(id, new Set());
    assignedIpInterfaces.set(id, new Set());

    const address = resolveAddress(
      spec.address,
      spec.mask,
      errors,
      warnings,
      spec.addressLine ?? spec.line,
      spec.maskLine ?? spec.line,
    );
    const gateway = resolveGateway(spec.gateway, errors, spec.gatewayLine ?? spec.line);
    if (address || gateway) {
      let iface: DeviceInterface | undefined;
      if (spec.interfaceName) {
        iface = getOrCreateInterface(device, spec.interfaceName, 'ethernet');
        if (!iface) addError(errors, `Nombre de interfaz inválido: ${spec.interfaceName}`, spec.interfaceLine ?? spec.line);
      } else {
        const assigned = assignedIpInterfaces.get(id)!;
        iface = device.interfaces.find((item) => !assigned.has(item.id)) ?? device.interfaces[0];
      }
      if (iface) {
        if (address) {
          iface.ip = address.ip;
          iface.mask = address.mask;
          iface.dhcp = false;
          assignedIpInterfaces.get(id)!.add(iface.id);
        }
        if (gateway) iface.gateway = gateway;
        iface.enabled = true;
      }
    }

    devices.push(device);
    deviceById.set(id, device);
  });

  raw.links.forEach((spec, index) => {
    const from = spec.from?.trim();
    const to = spec.to?.trim();
    if (!from) addError(errors, 'Enlace sin dispositivo de origen', spec.fromLine ?? spec.line);
    if (!to) addError(errors, 'Enlace sin dispositivo de destino', spec.toLine ?? spec.line);
    if (!from || !to) return;
    if (from === to) {
      addError(errors, `No se permiten autoenlaces: ${from}`, spec.line);
      return;
    }
    const source = deviceById.get(from);
    const target = deviceById.get(to);
    if (!source) addError(errors, `Enlace con dispositivo de origen inexistente: ${from}`, spec.fromLine ?? spec.line);
    if (!target) addError(errors, `Enlace con dispositivo de destino inexistente: ${to}`, spec.toLine ?? spec.line);
    if (!source || !target) return;

    const mediaInfo = resolveMedia(spec.media, Boolean(spec.wireless), errors, spec.mediaLine ?? spec.line);
    const kind: DeviceInterface['kind'] = mediaInfo.wireless
      ? 'wifi'
      : mediaInfo.media === 'fiber'
        ? 'fiber'
        : 'ethernet';
    const sourceIface = selectLinkInterface(
      source,
      spec.sourceInterface,
      kind,
      usedInterfaces.get(source.id)!,
      errors,
      spec.line,
    );
    const targetIface = selectLinkInterface(
      target,
      spec.targetInterface,
      kind,
      usedInterfaces.get(target.id)!,
      errors,
      spec.line,
    );
    if (!sourceIface || !targetIface) return;

    const link: Link = {
      id: `link-import-${index + 1}-${slug(source.id)}-${slug(target.id)}`,
      source: source.id,
      sourceInterface: sourceIface.id,
      target: target.id,
      targetInterface: targetIface.id,
      media: mediaInfo.media,
      lengthM: spec.lengthM ?? 10,
      wireless: mediaInfo.wireless,
      status: 'up',
      latencyMs: spec.latencyMs,
      bandwidthMbps: spec.bandwidthMbps,
      packetLossPercent: spec.packetLossPercent,
      label: spec.label,
    };
    link.latencyMs = defaultLinkLatencyMs(link, devices);
    link.bandwidthMbps = defaultLinkBandwidthMbps(link);
    links.push(link);
  });

  raw.zones.forEach((spec, index) => {
    const cidr = spec.cidr?.trim() || spec.network?.trim();
    if (!cidr) {
      addError(errors, 'Zona sin red', spec.line);
      return;
    }
    const slash = cidr.indexOf('/');
    const networkPart = slash >= 0 ? cidr.slice(0, slash).trim() : cidr;
    let prefix: number | undefined;
    if (slash >= 0) prefix = parseMask(cidr.slice(slash + 1), errors, spec.networkLine ?? spec.line);
    else if (spec.prefix !== undefined) prefix = parseMask(spec.prefix, errors, spec.prefixLine ?? spec.line);
    else prefix = 24;

    if (!isValidIp(networkPart)) {
      addError(errors, `Red de zona inválida: ${networkPart}`, spec.networkLine ?? spec.line);
      return;
    }
    if (prefix === undefined || !isValidPrefix(prefix)) return;
    const info = getSubnetInfo(networkPart, prefix);
    if (!info) {
      addError(errors, `No se pudo calcular la zona ${networkPart}/${prefix}`, spec.line);
      return;
    }

    let gateway: string | undefined;
    if (spec.gateway && spec.gateway.trim() !== '') {
      gateway = resolveGateway(spec.gateway, errors, spec.line);
      if (gateway && !ipInSubnet(gateway, info.network, info.prefix)) {
        warnings.push(`Línea ${spec.line}: el gateway ${gateway} está fuera de ${info.cidr}`);
      }
    } else {
      gateway = info.firstHost;
    }

    let vlanId: number | undefined;
    if (spec.vlanId !== undefined && spec.vlanId.trim() !== '') {
      const vlan = Number(spec.vlanId);
      if (!Number.isInteger(vlan) || vlan < 1 || vlan > 4094) {
        addError(errors, `VLAN inválida: ${spec.vlanId}`, spec.line);
        return;
      }
      vlanId = vlan;
    }

    const name = spec.name?.trim() || `Zona ${index + 1}`;
    zones.push({
      id: spec.id?.trim() || `zone-${slug(name)}-${index + 1}`,
      name,
      network: info.network,
      prefix: info.prefix,
      vlanId,
      color: spec.color?.trim() || '#3b82f6',
      x: parseNumberValue(spec.x, errors, spec.line, 'Posición X de zona') ?? 60 + index * 30,
      y: parseNumberValue(spec.y, errors, spec.line, 'Posición Y de zona') ?? 60 + index * 30,
      width: parseNumberValue(spec.width, errors, spec.line, 'Ancho de zona') ?? 520,
      height: parseNumberValue(spec.height, errors, spec.line, 'Alto de zona') ?? 420,
      gateway,
      autoAssign: false,
    });
  });

  raw.notes.forEach((spec, index) => {
    notes.push({
      id: spec.id?.trim() || `note-import-${index + 1}`,
      title: spec.title?.trim() || `Nota ${index + 1}`,
      text: spec.text ?? '',
      color: spec.color?.trim() || '#eab308',
      x: parseNumberValue(spec.x, errors, spec.line, 'Posición X de nota') ?? 100 + index * 30,
      y: parseNumberValue(spec.y, errors, spec.line, 'Posición Y de nota') ?? 100 + index * 30,
      width: parseNumberValue(spec.width, errors, spec.line, 'Ancho de nota') ?? 260,
      height: parseNumberValue(spec.height, errors, spec.line, 'Alto de nota') ?? 130,
    });
  });

  if (errors.length > 0) return { ok: false, errors };
  return {
    ok: true,
    data: {
      name: raw.name?.trim() || undefined,
      devices: normalizeDevices(devices),
      links,
      zones,
      notes,
      format,
      warnings,
    },
  };
}

function parseJsonImport(text: string): ParseImportResult {
  const errors: ImportIssue[] = [];
  const warnings: string[] = [];
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    const position = /position (\d+)/.exec(message);
    const line = position ? text.slice(0, Number(position[1])).split('\n').length : undefined;
    addError(errors, `JSON inválido: ${message}`, line);
    return { ok: false, errors };
  }

  if (!isRecord(parsed)) {
    addError(errors, 'El JSON debe contener un objeto', 1);
    return { ok: false, errors };
  }
  const workspaceValue = parsed.workspace;
  const workspace = isRecord(workspaceValue) ? workspaceValue : parsed;
  const devicesRaw = workspace.devices;
  const linksRaw = workspace.links;
  const zonesRaw = workspace.zones;
  const notesRaw = workspace.notes;

  if (!Array.isArray(devicesRaw)) addError(errors, 'El JSON debe contener devices como arreglo', 1);
  if (!Array.isArray(linksRaw)) addError(errors, 'El JSON debe contener links como arreglo', 1);
  if (zonesRaw !== undefined && !Array.isArray(zonesRaw)) addError(errors, 'El JSON debe contener zones como arreglo', 1);
  if (notesRaw !== undefined && !Array.isArray(notesRaw)) addError(errors, 'El JSON debe contener notes como arreglo', 1);

  const devices: Device[] = [];
  if (Array.isArray(devicesRaw)) {
    devicesRaw.forEach((value, index) => {
      if (
        !isRecord(value) ||
        typeof value.id !== 'string' ||
        typeof value.name !== 'string' ||
        typeof value.type !== 'string' ||
        !Array.isArray(value.interfaces) ||
        !isRecord(value.config)
      ) {
        addError(errors, `Dispositivo ${index + 1} incompleto`, 1);
        return;
      }
      const type = normalizeDeviceType(value.type as string);
      if (!type) {
        addError(errors, `Tipo de dispositivo desconocido: ${value.type}`, 1);
        return;
      }
      devices.push({ ...(value as unknown as Device), type });
    });
  }

  const links: Link[] = [];
  if (Array.isArray(linksRaw)) {
    linksRaw.forEach((value, index) => {
      if (!isRecord(value) || typeof value.source !== 'string' || typeof value.target !== 'string') {
        addError(errors, `Enlace ${index + 1} incompleto`, 1);
        return;
      }
      links.push(value as unknown as Link);
    });
  }

  const deviceIds = new Set(devices.map((device) => device.id));
  links.forEach((link, index) => {
    if (!deviceIds.has(link.source) || !deviceIds.has(link.target)) {
      addError(errors, `Enlace ${index + 1} apunta a un dispositivo inexistente`, 1);
    }
  });

  if (zonesRaw === undefined) warnings.push('El JSON no incluye zonas; se importó una lista vacía');
  if (notesRaw === undefined) warnings.push('El JSON no incluye notas; se importó una lista vacía');
  if (errors.length > 0) return { ok: false, errors };

  return {
    ok: true,
    data: {
      name: asString(workspace.name),
      devices: normalizeDevices(devices),
      links,
      zones: (zonesRaw ?? []) as SubnetZone[],
      notes: (notesRaw ?? []) as CanvasNote[],
      format: 'json',
      warnings,
    },
  };
}

function detectImportFormat(text: string): ImportFormat {
  const trimmed = text.trim();
  if (trimmed.startsWith('{') || trimmed.startsWith('[')) return 'json';
  if (/^(flowchart|graph)\b/i.test(trimmed)) return 'mermaid';
  return 'yaml';
}

export function parseImport(text: string, format?: ImportFormat): ParseImportResult {
  const source = typeof text === 'string' ? text : '';
  const selected = format ?? detectImportFormat(source);
  if (selected === 'json') return parseJsonImport(source);
  if (selected === 'mermaid') return parseMermaid(source);
  return parseYaml(source);
}

export function parseYaml(text: string): ParseImportResult {
  const errors: ImportIssue[] = [];
  const warnings: string[] = [];
  const root = parseYamlDocument(text, errors);
  const raw = rawFromYaml(root, errors, warnings);
  return buildTopology(raw, 'yaml');
}

export function parseMermaid(text: string): ParseImportResult {
  const errors: ImportIssue[] = [];
  const warnings: string[] = [];
  const nodes = new Map<string, MermaidNodeSpec>();
  const order: string[] = [];
  const links: RawLink[] = [];
  let headerSeen = false;

  text.split(/\r?\n/).forEach((raw, index) => {
    const line = index + 1;
    const clean = raw.replace(/%%.*$/, '').trim();
    if (!clean) return;

    if (!headerSeen) {
      headerSeen = true;
      const header = /^(flowchart|graph)\b(?:\s*(TD|LR|TB|BT|RL))?$/i.exec(clean);
      if (!header) addError(errors, `Encabezado Mermaid inválido: ${clean}`, line);
      else if (header[2] && !/^(TD|LR)$/i.test(header[2])) {
        warnings.push(`Línea ${line}: dirección ${header[2]} tratada como alternativa de TD/LR`);
      }
      return;
    }

    const edge = /^(.+?)\s*(-\.->|-->|---)\s*(.+)$/.exec(clean);
    if (edge) {
      const right = edge[3].trim().replace(/^\|[^|]*\|\s*/, '');
      const from = parseMermaidToken(edge[1], line, nodes, order, errors, warnings);
      const to = parseMermaidToken(right, line, nodes, order, errors, warnings);
      if (!from || !to) return;
      links.push({
        line,
        from,
        fromLine: line,
        to,
        toLine: line,
        media: 'auto',
        mediaLine: line,
        wireless: edge[2] === '-.->',
        label: undefined,
      });
      return;
    }

    const node = /^([A-Za-z_][A-Za-z0-9_-]*)(.*)$/.exec(clean);
    if (!node) {
      addError(errors, `Sentencia Mermaid no reconocida: ${clean}`, line);
      return;
    }
    const label = parseMermaidShape(node[2]);
    if (label === undefined) {
      addError(errors, `Nodo Mermaid no reconocido: ${clean}`, line);
      return;
    }
    registerMermaidNode(node[1], label, line, nodes, order, warnings);
  });

  if (!headerSeen) addError(errors, 'Falta el encabezado flowchart o graph', 1);

  const devices: RawDevice[] = order.map((id) => {
    const node = nodes.get(id)!;
    return {
      line: node.line,
      id,
      typeValue: node.typeValue,
      typeLine: node.line,
      name: node.name,
      address: node.address,
      addressLine: node.line,
    };
  });

  return buildTopology({ name: undefined, devices, links, zones: [], notes: [], warnings, errors }, 'mermaid');
}

export function exportMermaid(devices: Device[], links: Link[]): string {
  const ids = new Map<string, string>();
  const used = new Set<string>();

  devices.forEach((device) => {
    const base = slug(device.id).replace(/^[^a-z]/, 'n');
    let id = base || `n${ids.size + 1}`;
    let counter = 2;
    while (used.has(id)) {
      id = `${base}-${counter}`;
      counter += 1;
    }
    used.add(id);
    ids.set(device.id, id);
  });

  const lines = ['flowchart LR'];
  devices.forEach((device) => {
    const parts = [escapeMermaidLabel(device.name || device.id), escapeMermaidLabel(device.type)];
    const iface = primaryInterface(device);
    if (iface?.ip && isValidIp(iface.ip)) {
      const prefix = iface.mask ? maskToPrefix(iface.mask) ?? 24 : 24;
      parts.push(escapeMermaidLabel(`${iface.ip}/${prefix}`));
    }
    lines.push(`  ${ids.get(device.id)}["${parts.join('|')}"]`);
  });

  links.forEach((link) => {
    const source = ids.get(link.source);
    const target = ids.get(link.target);
    if (!source || !target) return;
    lines.push(`  ${source} ${link.wireless ? '-.->' : '-->'} ${target}`);
  });

  return lines.join('\n');
}
