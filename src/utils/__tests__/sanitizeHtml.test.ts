import { describe, expect, it } from 'vitest';
import { sanitizeHtml } from '../sanitizeHtml';

describe('sanitizeHtml', () => {
  it('elimina etiquetas peligrosas y manejadores de eventos', () => {
    const dirty =
      '<h1>Hola</h1><script>alert(1)</script><img src="x" onerror="alert(2)"><a href="javascript:alert(3)">clic</a><iframe src="https://evil.test"></iframe>';
    const clean = sanitizeHtml(dirty);
    expect(clean).toContain('<h1>Hola</h1>');
    expect(clean).not.toContain('<script');
    expect(clean).not.toContain('onerror');
    expect(clean).not.toContain('javascript:');
    expect(clean).not.toContain('<iframe');
  });

  it('conserva SVG propio seguro para diagramas de lecciones', () => {
    const svg =
      '<svg viewBox="0 0 100 50" xmlns="http://www.w3.org/2000/svg"><rect x="0" y="0" width="100" height="50"/><text x="10" y="25">VLSM</text></svg>';
    expect(sanitizeHtml(svg)).toBe(svg);
  });
});
