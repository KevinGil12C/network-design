import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { createDevice } from '../../../engine/deviceFactory';
import { useNetworkStore } from '../../../store/useNetworkStore';
import { PortSelectorModal } from '../PortSelectorModal';

afterEach(cleanup);

describe('PortSelectorModal', () => {
  it('crea un enlace inalámbrico al activar el toggle', () => {
    const source = createDevice('laptop', 0, 0, 'Laptop-Origen');
    const target = createDevice('laptop', 200, 0, 'Laptop-Destino');
    useNetworkStore.setState({
      devices: [source, target],
      links: [],
      zones: [],
      notes: [],
      connectionMedia: 'cat6',
      notifications: [],
      selectedDeviceId: null,
      selectedLinkId: null,
      selectedZoneId: null,
      selectedNoteId: null,
    });

    render(
      <PortSelectorModal
        pending={{ sourceId: source.id, targetId: target.id }}
        onClose={() => undefined}
      />,
    );

    fireEvent.click(screen.getByRole('switch'));
    fireEvent.click(screen.getByRole('button', { name: 'Crear enlace' }));

    const links = useNetworkStore.getState().links;
    expect(links).toHaveLength(1);
    expect(links[0].wireless).toBe(true);
  });
});
