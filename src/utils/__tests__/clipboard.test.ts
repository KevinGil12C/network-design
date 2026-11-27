import { afterEach, describe, expect, it, vi } from 'vitest';
import { copyToClipboard, pasteFromClipboard } from '../clipboard';

function stubDocument(execCommandResult: boolean) {
  const area = {
    value: '',
    style: {} as CSSStyleDeclaration,
    setAttribute: vi.fn(),
    select: vi.fn(),
  };
  vi.stubGlobal('document', {
    createElement: vi.fn(() => area),
    body: {
      appendChild: vi.fn(),
      removeChild: vi.fn(),
    },
    execCommand: vi.fn(() => execCommandResult),
  });
  return area;
}

describe('clipboard', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('usa la API moderna cuando está disponible', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal('navigator', { clipboard: { writeText } });

    await expect(copyToClipboard('<h1>Hola</h1>')).resolves.toBe(true);
    expect(writeText).toHaveBeenCalledWith('<h1>Hola</h1>');
  });

  it('cae al textarea cuando la API moderna falla', async () => {
    const area = stubDocument(true);
    vi.stubGlobal('navigator', {
      clipboard: { writeText: vi.fn().mockRejectedValue(new Error('denied')) },
    });

    await expect(copyToClipboard('contenido')).resolves.toBe(true);
    expect(area.value).toBe('contenido');
    expect(area.select).toHaveBeenCalled();
  });

  it('devuelve cadena vacía si no hay API de lectura', async () => {
    vi.stubGlobal('navigator', {});
    await expect(pasteFromClipboard()).resolves.toBe('');
  });
});
