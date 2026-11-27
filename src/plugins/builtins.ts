import type { BuiltinDeviceType, DeviceType } from '../types/network';
import { DEVICE_META, NAME_BASE, buildInterfaces as buildBuiltinInterfaces } from '../engine/deviceFactory';
import { registerBuiltinDevicePlugins } from './devicePlugins';
import type { DevicePlugin } from './types';

const SWITCH_TYPES = new Set<DeviceType>(['switch-l2', 'switch-l3', 'switch-poe']);

const ROUTER_TYPES = new Set<DeviceType>([
  'router',
  'mikrotik',
  'load-balancer',
  'modem-ont',
  'switch-l3',
  'firewall',
]);

const SERVER_TYPES = new Set<DeviceType>([
  'server',
  'server-web',
  'server-db',
  'server-mail',
  'server-virt',
  'license-server',
  'nas',
  'backup-nas',
  'omada-controller',
  'pbx-panasonic',
]);

const ENDPOINT_TYPES = new Set<DeviceType>([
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
  'omada-controller',
  'pbx-panasonic',
  'printer',
  'mfp-printer',
  'voip-phone',
  'analog-phone',
  'digital-phone',
  'ip-camera',
  'ptz-camera',
  'nvr',
  'alarm-panel',
  'access-control',
  'ups',
]);

const WIFI_TYPES = new Set<DeviceType>([
  'access-point',
  'omada-eap',
  'wifi-repeater',
  'ptp-antenna',
  'laptop',
  'smartphone',
]);

function builtinCapabilities(type: BuiltinDeviceType) {
  const meta = DEVICE_META[type];
  return {
    router: ROUTER_TYPES.has(type),
    switch: SWITCH_TYPES.has(type),
    server: SERVER_TYPES.has(type),
    endpoint: ENDPOINT_TYPES.has(type),
    terminal: meta.terminal !== 'none',
    wifi: WIFI_TYPES.has(type),
    firewall: type === 'firewall',
    wan: meta.category === 'wan',
  };
}

export function createBuiltinDevicePlugins(): DevicePlugin[] {
  return (Object.keys(DEVICE_META) as BuiltinDeviceType[]).map((type) => ({
    type,
    meta: { ...DEVICE_META[type] },
    nameBase: NAME_BASE[type],
    toolboxGroup: 'Integrados',
    capabilities: builtinCapabilities(type),
    iconKey: type,
    emulatorKind: DEVICE_META[type].terminal,
    buildInterfaces: () => buildBuiltinInterfaces(type),
  }));
}

export function registerBuiltins(): void {
  registerBuiltinDevicePlugins(createBuiltinDevicePlugins());
}
