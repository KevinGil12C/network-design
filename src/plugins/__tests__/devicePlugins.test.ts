import { afterEach, describe, expect, it } from 'vitest';
import {
  getDeviceMeta,
  getDevicePlugin,
  getPluginNameBase,
  listDevicePlugins,
  loadDevicePluginsFromJson,
  pluginCapabilities,
  registerDevicePlugin,
  unregisterDevicePlugin,
  validatePluginManifest,
} from '../devicePlugins';
import type { DevicePlugin } from '../types';
import {
  createDevice,
  isRouterLike,
  isTerminalDevice,
  nextDeviceName,
} from '../../engine/deviceFactory';
import { parseYaml } from '../../engine/importEngine';

const manifest = {
  type: 'router-test-x',
  meta: {
    type: 'router-test-x',
    label: 'Router Test X',
    short: 'Test X',
    category: 'routing',
    accent: '#a855f7',
    rackUnits: 1,
    terminal: 'cisco',
    description: 'Router de prueba para el registro de plugins.',
  },
  nameBase: 'RouterTestX',
  toolboxGroup: 'Plugins',
  aliases: ['rtx', 'router-test'],
  capabilities: { router: true, terminal: true },
  interfaces: [
    { name: 'GigabitEthernet0/0', kind: 'ethernet', description: 'WAN' },
    { name: 'GigabitEthernet0/1', kind: 'ethernet', description: 'LAN' },
  ],
};

afterEach(() => {
  unregisterDevicePlugin('router-test-x');
});

describe('registro de plugins de dispositivo', () => {
  it('registra y desregistra un plugin con todas sus opciones', () => {
    const plugin: DevicePlugin = {
      type: 'plugin-temporal',
      meta: {
        type: 'plugin-temporal',
        label: 'Plugin Temporal',
        short: 'Temporal',
        category: 'endpoint',
        accent: '#22c55e',
        rackUnits: 1,
        terminal: 'none',
        description: 'Plugin de prueba.',
      },
      buildInterfaces: () => [],
      nameBase: 'Temporal',
      aliases: ['tmp-plugin'],
      capabilities: { endpoint: true },
    };

    expect(registerDevicePlugin(plugin)).toEqual([]);
    expect(getDevicePlugin('plugin-temporal')).toBeDefined();
    expect(getDevicePlugin('tmp-plugin')?.type).toBe('plugin-temporal');
    expect(listDevicePlugins().some((entry) => entry.type === 'plugin-temporal')).toBe(true);
    expect(unregisterDevicePlugin('tmp-plugin')).toEqual([]);
    expect(getDevicePlugin('plugin-temporal')).toBeUndefined();
  });

  it('rechaza colisiones con tipos integrados y duplicados', () => {
    const builtinCollision = validatePluginManifest({
      ...manifest,
      type: 'router',
      meta: { ...manifest.meta, type: 'router' },
    });
    expect(builtinCollision.ok).toBe(true);
    if (builtinCollision.plugin) {
      expect(registerDevicePlugin(builtinCollision.plugin).length).toBeGreaterThan(0);
    }

    expect(registerDevicePlugin({ ...manifest, buildInterfaces: () => [] } as DevicePlugin)).toEqual([]);
    const duplicated = validatePluginManifest(manifest);
    if (duplicated.plugin) {
      expect(registerDevicePlugin(duplicated.plugin).length).toBeGreaterThan(0);
    }
  });

  it('valida manifiestos sin lanzar excepciones', () => {
    const invalid = validatePluginManifest({ type: 'sin-meta' });
    expect(invalid.ok).toBe(false);
    expect(Array.isArray(invalid.errors)).toBe(true);
    expect(invalid.errors.length).toBeGreaterThan(0);
    expect(validatePluginManifest(manifest).ok).toBe(true);
    const loaded = loadDevicePluginsFromJson('{ json roto');
    expect(loaded.registered).toEqual([]);
    expect(loaded.errors.length).toBeGreaterThan(0);
  });

  it('devuelve metadatos seguros para tipos desconocidos', () => {
    const meta = getDeviceMeta('dispositivo-inexistente');
    expect(meta.type).toBe('dispositivo-inexistente');
    expect(meta.terminal).toBe('none');
    expect(meta.short).toBe('Dispositivo Inexistente');
  });

  it('usa capacidades del plugin para el comportamiento de router', () => {
    const result = loadDevicePluginsFromJson(manifest);
    expect(result.errors).toEqual([]);
    expect(result.registered).toContain('router-test-x');
    expect(pluginCapabilities('router-test-x').router).toBe(true);
    expect(getPluginNameBase('router-test-x')).toBe('RouterTestX');

    const device = createDevice('rtx', 10, 20);
    expect(device.type).toBe('router-test-x');
    expect(device.name).toBe('RouterTestX');
    expect(device.interfaces.map((iface) => iface.name)).toEqual([
      'GigabitEthernet0/0',
      'GigabitEthernet0/1',
    ]);
    expect(isRouterLike(device)).toBe(true);
    expect(isTerminalDevice(device)).toBe(true);
    expect(nextDeviceName('router-test-x', [device])).toBe('RouterTestX1');
  });

  it('acepta el tipo y alias del plugin en importaciones', () => {
    loadDevicePluginsFromJson(manifest);
    const yaml = `name: Import plugin
devices:
  - id: rtx1
    type: rtx
    name: RTX1
    ip: 10.10.10.1/24
links: []
`;
    const result = parseYaml(yaml);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data.devices[0].type).toBe('router-test-x');
  });
});
