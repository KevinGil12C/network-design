import { describe, expect, it, vi } from 'vitest';

vi.mock('@xterm/addon-fit', () => ({ FitAddon: class {} }));
vi.mock('@xterm/xterm', () => ({ Terminal: class {} }));

import { createDevice } from '../../../engine/deviceFactory';
import { desktopAppsFor, serviceTabsFor } from '../DeviceDesktopModal';

describe('DeviceDesktopModal helpers', () => {
  it('no ofrece Omada en el escritorio de un PC', () => {
    const pc = createDevice('pc', 0, 0, 'PC-Prueba');

    expect(desktopAppsFor(pc, 'windows')).not.toContain('omada');
  });

  it('limita las pestañas de servicios de un servidor web a HTTP y DNS', () => {
    const server = createDevice('server-web', 0, 0, 'WEB-Prueba');

    expect([...serviceTabsFor(server)].sort()).toEqual(['dns', 'http']);
  });
});
