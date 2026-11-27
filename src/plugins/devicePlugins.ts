import type { DeviceInterface, DeviceMeta, DeviceType } from '../types/network';
import type {
  DeviceCapabilities,
  DeviceCapability,
  DevicePlugin,
  DevicePluginInterfaceSpec,
  PluginLoadResult,
  PluginValidationResult,
} from './types';

const BUILTIN_DEVICE_TYPES = new Set<DeviceType>([
  'router',
  'mikrotik',
  'load-balancer',
  'modem-ont',
  'switch-l2',
  'switch-l3',
  'switch-poe',
  'firewall',
  'omada-controller',
  'omada-eap',
  'wifi-repeater',
  'ptp-antenna',
  'pc',
  'laptop',
  'smartphone',
  'server',
  'server-web',
  'server-db',
  'server-mail',
  'server-virt',
  'license-server',
  'nas',
  'backup-nas',
  'access-point',
  'printer',
  'mfp-printer',
  'pbx-panasonic',
  'voip-phone',
  'analog-phone',
  'digital-phone',
  'ip-camera',
  'ptz-camera',
  'nvr',
  'alarm-panel',
  'access-control',
  'ups',
  'cloud',
  'patch-panel',
  'wall-jack',
]);

const CAPABILITY_KEYS: DeviceCapability[] = [
  'router',
  'switch',
  'server',
  'endpoint',
  'terminal',
  'wifi',
  'firewall',
  'wan',
];

const META_CATEGORIES = new Set<DeviceMeta['category']>([
  'routing',
  'switching',
  'endpoint',
  'wan',
  'physical',
]);

const META_TERMINALS = new Set<DeviceMeta['terminal']>(['cisco', 'windows', 'linux', 'none']);

const INTERFACE_KINDS = new Set<DeviceInterface['kind']>([
  'ethernet',
  'fiber',
  'serial',
  'console',
  'wifi',
]);

const INTERFACE_MODES = new Set<NonNullable<DeviceInterface['mode']>>(['access', 'trunk', 'routed']);

const plugins = new Map<DeviceType, DevicePlugin>();
const aliases = new Map<string, DeviceType>();

let interfaceSerial = 0;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function normalizeKey(value: string): string {
  return value.trim().toLowerCase().replace(/[\s_]+/g, '-');
}

function humanize(value: string): string {
  return value
    .replace(/[-_]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function randomMac(): string {
  interfaceSerial += 1;
  const hex = (value: number) => (value & 255).toString(16).padStart(2, '0').toUpperCase();
  return [
    '02',
    hex(interfaceSerial * 37 + 26),
    hex(Math.floor(Math.random() * 256)),
    hex(Math.floor(Math.random() * 256)),
    hex(Math.floor(Math.random() * 256)),
    '01',
  ].join(':');
}

function buildInterfaceFromSpec(spec: DevicePluginInterfaceSpec): DeviceInterface {
  const kind = spec.kind ?? 'ethernet';
  return {
    id: `if-${spec.name.replace(/[^a-zA-Z0-9]/g, '-').toLowerCase()}-${Math.random()
      .toString(36)
      .slice(2, 7)}`,
    name: spec.name,
    kind,
    mac: randomMac(),
    enabled: spec.enabled ?? true,
    speed: spec.speed ?? (kind === 'serial' ? '1.5 Mbps' : kind === 'fiber' ? '10 Gbps' : '1 Gbps'),
    description: spec.description,
    vlan: spec.vlan,
    mode: spec.mode,
  };
}

function collectAliases(plugin: DevicePlugin): string[] {
  return (plugin.aliases ?? [])
    .map((alias) => normalizeKey(String(alias)))
    .filter((alias) => alias.length > 0 && alias !== normalizeKey(plugin.type));
}

function insertPlugin(plugin: DevicePlugin): void {
  plugins.set(plugin.type, plugin);
  for (const alias of collectAliases(plugin)) aliases.set(alias, plugin.type);
}

function removeAliases(plugin: DevicePlugin): void {
  for (const alias of collectAliases(plugin)) {
    if (aliases.get(alias) === plugin.type) aliases.delete(alias);
  }
}

export function isBuiltinDeviceType(type: DeviceType): boolean {
  return BUILTIN_DEVICE_TYPES.has(type);
}

export function registerBuiltinDevicePlugins(entries: DevicePlugin[]): void {
  for (const entry of entries) insertPlugin(entry);
}

export function registerDevicePlugin(plugin: DevicePlugin): string[] {
  const errors: string[] = [];
  if (!plugin || typeof plugin !== 'object') {
    errors.push('El plugin debe ser un objeto');
    return errors;
  }
  const result = validatePluginManifest(plugin);
  if (!result.ok || !result.plugin) return [...errors, ...result.errors];
  const candidate = result.plugin;
  const key = normalizeKey(candidate.type);

  if (BUILTIN_DEVICE_TYPES.has(candidate.type) || BUILTIN_DEVICE_TYPES.has(key as DeviceType)) {
    errors.push(`El tipo ${candidate.type} está reservado por un dispositivo integrado`);
    return errors;
  }
  if (plugins.has(candidate.type)) {
    errors.push(`El tipo ${candidate.type} ya está registrado`);
    return errors;
  }
  for (const alias of collectAliases(candidate)) {
    if (BUILTIN_DEVICE_TYPES.has(alias as DeviceType) || aliases.has(alias)) {
      errors.push(`El alias ${alias} ya está registrado o es reservado`);
    }
  }
  if (errors.length > 0) return errors;

  insertPlugin(candidate);
  return [];
}

export function unregisterDevicePlugin(typeOrAlias: string): string[] {
  const key = normalizeKey(typeOrAlias);
  if (BUILTIN_DEVICE_TYPES.has(key as DeviceType)) {
    return [`El tipo ${typeOrAlias} es integrado y no se puede desregistrar`];
  }
  const type = plugins.has(key as DeviceType) ? (key as DeviceType) : aliases.get(key);
  if (!type) return [`El plugin ${typeOrAlias} no está registrado`];
  const plugin = plugins.get(type);
  if (!plugin) return [`El plugin ${typeOrAlias} no está registrado`];
  removeAliases(plugin);
  plugins.delete(type);
  return [];
}

export function getDevicePlugin(typeOrAlias: string | undefined): DevicePlugin | undefined {
  if (!typeOrAlias) return undefined;
  const key = normalizeKey(typeOrAlias);
  const direct = plugins.get(key as DeviceType);
  if (direct) return direct;
  const alias = aliases.get(key);
  return alias ? plugins.get(alias) : undefined;
}

export function listDevicePlugins(): DevicePlugin[] {
  return Array.from(plugins.values());
}

export function getDeviceMeta(type: DeviceType): DeviceMeta {
  const plugin = getDevicePlugin(type);
  if (plugin) return { ...plugin.meta, type: plugin.type };
  const label = humanize(String(type)) || 'Dispositivo';
  return {
    type,
    label,
    short: label,
    category: 'endpoint',
    accent: '#64748b',
    rackUnits: 1,
    terminal: 'none',
    description: 'Dispositivo personalizado sin metadatos registrados.',
  };
}

export function getPluginNameBase(type: DeviceType): string {
  const plugin = getDevicePlugin(type);
  if (plugin?.nameBase) return plugin.nameBase;
  const meta = getDeviceMeta(type);
  const short = meta.short.replace(/\s+/g, '');
  return short || String(type) || 'Dispositivo';
}

export function pluginCapabilities(type: DeviceType): DeviceCapabilities {
  const meta = getDeviceMeta(type);
  const base: DeviceCapabilities = {
    router: false,
    switch: false,
    server: false,
    endpoint: meta.category === 'endpoint',
    terminal: meta.terminal !== 'none',
    wifi: false,
    firewall: false,
    wan: meta.category === 'wan',
  };
  const custom = getDevicePlugin(type)?.capabilities ?? {};
  const result = { ...base };
  for (const key of CAPABILITY_KEYS) {
    if (typeof custom[key] === 'boolean') result[key] = custom[key];
  }
  return result;
}

export function validatePluginManifest(value: unknown): PluginValidationResult {
  const errors: string[] = [];
  if (!isRecord(value)) {
    errors.push('El manifiesto debe ser un objeto');
    return { ok: false, errors };
  }

  const rawType = value.type;
  if (typeof rawType !== 'string' || rawType.trim() === '') {
    errors.push('El campo type debe ser una cadena no vacía');
    return { ok: false, errors };
  }
  const type = normalizeKey(rawType) as DeviceType;

  const rawMeta = value.meta;
  if (!isRecord(rawMeta)) {
    errors.push('El campo meta debe ser un objeto');
    return { ok: false, errors };
  }
  if (typeof rawMeta.label !== 'string' || rawMeta.label.trim() === '') errors.push('meta.label es obligatorio');
  if (typeof rawMeta.short !== 'string' || rawMeta.short.trim() === '') errors.push('meta.short es obligatorio');
  if (typeof rawMeta.category !== 'string' || !META_CATEGORIES.has(rawMeta.category as DeviceMeta['category'])) {
    errors.push('meta.category no es válido');
  }
  if (typeof rawMeta.accent !== 'string' || rawMeta.accent.trim() === '') errors.push('meta.accent es obligatorio');
  if (typeof rawMeta.rackUnits !== 'number' || !Number.isFinite(rawMeta.rackUnits) || rawMeta.rackUnits < 0) {
    errors.push('meta.rackUnits debe ser un número >= 0');
  }
  if (typeof rawMeta.terminal !== 'string' || !META_TERMINALS.has(rawMeta.terminal as DeviceMeta['terminal'])) {
    errors.push('meta.terminal no es válido');
  }
  if (typeof rawMeta.description !== 'string' || rawMeta.description.trim() === '') {
    errors.push('meta.description es obligatoria');
  }
  if (
    typeof rawMeta.type === 'string' &&
    normalizeKey(rawMeta.type) !== normalizeKey(type)
  ) {
    errors.push('meta.type debe coincidir con type');
  }
  if (rawMeta.typicalUse !== undefined && typeof rawMeta.typicalUse !== 'string') {
    errors.push('meta.typicalUse debe ser una cadena');
  }

  const optionalStrings = ['nameBase', 'toolboxGroup', 'iconKey', 'emulatorKind'];
  for (const key of optionalStrings) {
    if (value[key] !== undefined && typeof value[key] !== 'string') {
      errors.push(`${key} debe ser una cadena`);
    }
  }

  const rawAliases = value.aliases;
  if (rawAliases !== undefined) {
    if (!Array.isArray(rawAliases)) errors.push('aliases debe ser un arreglo');
    else {
      rawAliases.forEach((alias, index) => {
        if (typeof alias !== 'string' || alias.trim() === '') errors.push(`aliases[${index}] no es válido`);
      });
    }
  }

  const rawCapabilities = value.capabilities;
  if (rawCapabilities !== undefined) {
    if (!isRecord(rawCapabilities)) errors.push('capabilities debe ser un objeto');
    else {
      for (const [key, capability] of Object.entries(rawCapabilities)) {
        if (!CAPABILITY_KEYS.includes(key as DeviceCapability)) errors.push(`Capacidad desconocida: ${key}`);
        else if (typeof capability !== 'boolean') errors.push(`capabilities.${key} debe ser booleano`);
      }
    }
  }

  let buildInterfaces: DevicePlugin['buildInterfaces'];
  if (typeof value.buildInterfaces === 'function') {
    buildInterfaces = value.buildInterfaces as DevicePlugin['buildInterfaces'];
  } else if (Array.isArray(value.interfaces)) {
    const specs: DevicePluginInterfaceSpec[] = [];
    value.interfaces.forEach((entry, index) => {
      if (!isRecord(entry) || typeof entry.name !== 'string' || entry.name.trim() === '') {
        errors.push(`interfaces[${index}] debe tener un name válido`);
        return;
      }
      if (entry.kind !== undefined && !INTERFACE_KINDS.has(entry.kind as DeviceInterface['kind'])) {
        errors.push(`interfaces[${index}].kind no es válido`);
        return;
      }
      if (entry.mode !== undefined && !INTERFACE_MODES.has(entry.mode as NonNullable<DeviceInterface['mode']>)) {
        errors.push(`interfaces[${index}].mode no es válido`);
        return;
      }
      if (entry.speed !== undefined && typeof entry.speed !== 'string') errors.push(`interfaces[${index}].speed debe ser cadena`);
      if (entry.description !== undefined && typeof entry.description !== 'string') {
        errors.push(`interfaces[${index}].description debe ser cadena`);
      }
      if (entry.vlan !== undefined && (typeof entry.vlan !== 'number' || !Number.isInteger(entry.vlan))) {
        errors.push(`interfaces[${index}].vlan debe ser entero`);
      }
      if (entry.enabled !== undefined && typeof entry.enabled !== 'boolean') {
        errors.push(`interfaces[${index}].enabled debe ser booleano`);
      }
      specs.push({
        name: entry.name,
        kind: entry.kind as DeviceInterface['kind'] | undefined,
        speed: entry.speed as string | undefined,
        description: entry.description as string | undefined,
        vlan: entry.vlan as number | undefined,
        mode: entry.mode as NonNullable<DeviceInterface['mode']> | undefined,
        enabled: entry.enabled as boolean | undefined,
      });
    });
    buildInterfaces = () => specs.map((spec) => buildInterfaceFromSpec(spec));
  } else {
    errors.push('El plugin debe incluir buildInterfaces o un arreglo interfaces');
  }

  if (value.createServices !== undefined && typeof value.createServices !== 'function') {
    errors.push('createServices debe ser una función');
  }
  if (value.createConfig !== undefined && typeof value.createConfig !== 'function') {
    errors.push('createConfig debe ser una función');
  }
  if (errors.length > 0) return { ok: false, errors };

  const meta: DeviceMeta = {
    type,
    label: rawMeta.label as string,
    short: rawMeta.short as string,
    category: rawMeta.category as DeviceMeta['category'],
    accent: rawMeta.accent as string,
    rackUnits: rawMeta.rackUnits as number,
    terminal: rawMeta.terminal as DeviceMeta['terminal'],
    description: rawMeta.description as string,
    typicalUse: rawMeta.typicalUse as string | undefined,
  };

  const plugin: DevicePlugin = {
    type,
    meta,
    buildInterfaces: buildInterfaces!,
    nameBase: value.nameBase as string | undefined,
    toolboxGroup: value.toolboxGroup as string | undefined,
    aliases: value.aliases as string[] | undefined,
    capabilities: value.capabilities as Partial<DeviceCapabilities> | undefined,
    createServices: value.createServices as DevicePlugin['createServices'],
    createConfig: value.createConfig as DevicePlugin['createConfig'],
    iconKey: value.iconKey as string | undefined,
    emulatorKind: value.emulatorKind as string | undefined,
  };

  return { ok: true, errors: [], plugin };
}

export function loadDevicePluginsFromJson(source: string | unknown): PluginLoadResult {
  const registered: string[] = [];
  const errors: string[] = [];
  let parsed: unknown = source;

  if (typeof source === 'string') {
    try {
      parsed = JSON.parse(source) as unknown;
    } catch (error) {
      errors.push(`JSON inválido: ${error instanceof Error ? error.message : String(error)}`);
      return { registered, errors };
    }
  }

  let manifests: unknown[] = [];
  if (Array.isArray(parsed)) manifests = parsed;
  else if (isRecord(parsed) && Array.isArray(parsed.plugins)) manifests = parsed.plugins;
  else if (isRecord(parsed) && typeof parsed.type === 'string') manifests = [parsed];
  else errors.push('El JSON debe contener un plugin, un arreglo de plugins o la clave plugins');

  for (const manifest of manifests) {
    const result = validatePluginManifest(manifest);
    if (!result.ok || !result.plugin) {
      errors.push(...result.errors);
      continue;
    }
    const registrationErrors = registerDevicePlugin(result.plugin);
    if (registrationErrors.length > 0) errors.push(...registrationErrors);
    else registered.push(result.plugin.type);
  }

  return { registered, errors };
}
