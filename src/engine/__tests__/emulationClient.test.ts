import { afterEach, describe, expect, it, vi } from 'vitest';
import { EmulationClient } from '../emulationClient';

function mockFetch(payload: unknown, ok = true): void {
  vi.stubGlobal(
    'fetch',
    vi.fn().mockResolvedValue({
      ok,
      status: ok ? 200 : 500,
      json: () => Promise.resolve(payload),
    }),
  );
}

describe('emulationClient', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it('consulta la salud del agente Python', async () => {
    mockFetch({ ok: true, backend: 'docker', message: 'Docker disponible' });
    const client = new EmulationClient('http://emulator.test');
    const health = await client.health();
    expect(health.backend).toBe('docker');
    expect(fetch).toHaveBeenCalledWith('http://emulator.test/health', expect.any(Object));
  });

  it('envía la topología al iniciar emulación', async () => {
    mockFetch({ backend: 'docker', devices: {} });
    const client = new EmulationClient('http://emulator.test');
    await client.start([], []);
    const call = vi.mocked(fetch).mock.calls[0];
    expect(call[0]).toBe('http://emulator.test/api/topology/start');
    expect(JSON.parse(call[1]?.body as string)).toEqual({ devices: [], links: [] });
  });

  it('propaga errores del agente', async () => {
    mockFetch({ error: 'Docker no disponible' }, false);
    const client = new EmulationClient('http://emulator.test');
    await expect(client.health()).rejects.toThrow('Docker no disponible');
  });

  it('permite cancelar un comando con signal externo', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(
        (_url: string, init?: RequestInit) =>
          new Promise((_resolve, reject) => {
            init?.signal?.addEventListener('abort', () =>
              reject(new DOMException('Aborted', 'AbortError')),
            );
          }),
      ),
    );
    const client = new EmulationClient('http://emulator.test');
    const controller = new AbortController();
    const promise = client.exec('pc1', 'ping 8.8.8.8', { signal: controller.signal });
    controller.abort();
    await expect(promise).rejects.toThrow('Comando cancelado por el usuario.');
  });

  it('cancela automáticamente un comando que excede el timeout', async () => {
    vi.useFakeTimers();
    vi.stubGlobal(
      'fetch',
      vi.fn(
        (_url: string, init?: RequestInit) =>
          new Promise((_resolve, reject) => {
            init?.signal?.addEventListener('abort', () =>
              reject(new DOMException('Aborted', 'AbortError')),
            );
          }),
      ),
    );
    const client = new EmulationClient('http://emulator.test');
    const promise = client.exec('pc1', 'ping 8.8.8.8', { timeoutMs: 100 });
    vi.advanceTimersByTime(100);
    await expect(promise).rejects.toThrow('El comando tardó más de 0.1 s y se canceló.');
  });
});
