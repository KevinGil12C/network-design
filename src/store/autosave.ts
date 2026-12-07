/* ==========================================================================
 * Autosave de la topología — Network Design
 * Guarda en localStorage con debounce y restaura la última sesión al iniciar.
 * ========================================================================== */

import { useNetworkStore } from './useNetworkStore';

export const AUTOSAVE_KEY = 'network-design:workspace:v1';

function serialize(state: ReturnType<typeof useNetworkStore.getState>): string {
  return JSON.stringify({
    app: 'Network Design',
    version: '1.0.0',
    exportedAt: new Date().toISOString(),
    workspace: {
      name: state.workspaceName,
      devices: state.devices,
      links: state.links,
      zones: state.zones,
      notes: state.notes,
    },
  });
}

export function setupAutosave(): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let lastSaved = '';

  const flush = () => {
    if (timer) {
      clearTimeout(timer);
      timer = undefined;
    }
    try {
      const payload = serialize(useNetworkStore.getState());
      if (payload === lastSaved) return;
      localStorage.setItem(AUTOSAVE_KEY, payload);
      lastSaved = payload;
    } catch {
      // Ignorar errores de cuota/almacenamiento.
    }
  };

  try {
    const raw = localStorage.getItem(AUTOSAVE_KEY);
    if (raw) {
      const restored = useNetworkStore.getState().importJson(raw, true);
      if (restored) {
        lastSaved = raw;
        useNetworkStore.getState().refreshTutorials();
        useNetworkStore.getState().refreshLabs();
      }
    }
  } catch {
    // El almacenamiento puede estar deshabilitado (modo privado).
  }

  const unsubscribe = useNetworkStore.subscribe((state, previous) => {
    const changed =
      state.devices !== previous.devices ||
      state.links !== previous.links ||
      state.zones !== previous.zones ||
      state.notes !== previous.notes ||
      state.workspaceName !== previous.workspaceName;
    if (!changed) return;

    if (timer) clearTimeout(timer);
    timer = setTimeout(flush, 700);
  });

  const handleVisibility = () => {
    if (typeof document !== 'undefined' && document.visibilityState === 'hidden') {
      flush();
    }
  };

  if (typeof window !== 'undefined') {
    window.addEventListener('beforeunload', flush);
    window.addEventListener('pagehide', flush);
  }
  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', handleVisibility);
  }

  return () => {
    flush();
    if (typeof window !== 'undefined') {
      window.removeEventListener('beforeunload', flush);
      window.removeEventListener('pagehide', flush);
    }
    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', handleVisibility);
    }
    unsubscribe();
  };
}
