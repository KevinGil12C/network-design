import type {
  DeviceConfig,
  DeviceInterface,
  DeviceMeta,
  DeviceServices,
  DeviceType,
  InterfaceKind,
  SwitchportMode,
} from '../types/network';

export type DeviceCapability =
  | 'router'
  | 'switch'
  | 'server'
  | 'endpoint'
  | 'terminal'
  | 'wifi'
  | 'firewall'
  | 'wan';

export type DeviceCapabilities = Record<DeviceCapability, boolean>;

export interface DevicePluginInterfaceSpec {
  name: string;
  kind?: InterfaceKind;
  speed?: string;
  description?: string;
  vlan?: number;
  mode?: SwitchportMode;
  enabled?: boolean;
}

export interface DevicePlugin {
  type: DeviceType;
  meta: DeviceMeta;
  buildInterfaces: () => DeviceInterface[];
  nameBase?: string;
  toolboxGroup?: string;
  aliases?: string[];
  capabilities?: Partial<DeviceCapabilities>;
  createServices?: () => DeviceServices;
  createConfig?: (config: DeviceConfig) => DeviceConfig;
  iconKey?: string;
  emulatorKind?: string;
}

export interface DevicePluginManifest {
  type: string;
  meta: DeviceMeta;
  interfaces: DevicePluginInterfaceSpec[];
  nameBase?: string;
  toolboxGroup?: string;
  aliases?: string[];
  capabilities?: Partial<DeviceCapabilities>;
  iconKey?: string;
  emulatorKind?: string;
}

export interface PluginValidationResult {
  ok: boolean;
  errors: string[];
  plugin?: DevicePlugin;
}

export interface PluginLoadResult {
  registered: string[];
  errors: string[];
}
