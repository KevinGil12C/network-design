import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createDevice } from '../../../engine/deviceFactory';
import { useNetworkStore } from '../../../store/useNetworkStore';
import { RightInspector } from '../RightInspector';

afterEach(cleanup);

describe('RightInspector', () => {
  beforeEach(() => {
    const pc = createDevice('pc', 0, 0, 'PC-Inspector');
    useNetworkStore.setState({
      devices: [pc],
      links: [],
      zones: [],
      notes: [],
      selectedDeviceId: pc.id,
      selectedLinkId: null,
      selectedZoneId: null,
      selectedNoteId: null,
    });
  });

  it('no muestra el botón Servicios para un PC seleccionado', () => {
    render(<RightInspector />);

    expect(screen.getByRole('button', { name: 'Configuración' })).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Servicios' })).toBeNull();
  });
});
