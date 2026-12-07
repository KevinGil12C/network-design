const FORBIDDEN_CONTAINER_TAGS =
  /<\s*(script|iframe|object|embed|applet|form|noscript)\b[^>]*>[\s\S]*?<\s*\/\s*\1\s*>/gi;
const FORBIDDEN_VOID_OR_UNCLOSED_TAGS =
  /<\s*\/?\s*(script|iframe|object|embed|applet|form|meta|base|link)\b[^>]*>/gi;
const EVENT_HANDLER_DOUBLE = /\s+on[a-z0-9_-]+\s*=\s*"[^"]*"/gi;
const EVENT_HANDLER_SINGLE = /\s+on[a-z0-9_-]+\s*=\s*'[^']*'/gi;
const EVENT_HANDLER_UNQUOTED = /\s+on[a-z0-9_-]+\s*=\s*[^\s>]+/gi;
const DANGEROUS_URL_ATTR =
  /(\s+(?:href|src|xlink:href|action|formaction)\s*=\s*)(["']?)\s*(?:javascript:|vbscript:|data\s*:\s*text\/html)[^"'>\s]*\2/gi;

/**
 * Sanitiza HTML de servidor web o contenido de lecciones antes de renderizarlo en `srcDoc` o DOM.
 */
export function sanitizeHtml(input: string): string {
  if (!input) return '';
  let out = input;
  for (let i = 0; i < 3; i += 1) {
    const prev = out;
    out = out
      .replace(FORBIDDEN_CONTAINER_TAGS, '')
      .replace(FORBIDDEN_VOID_OR_UNCLOSED_TAGS, '')
      .replace(EVENT_HANDLER_DOUBLE, '')
      .replace(EVENT_HANDLER_SINGLE, '')
      .replace(EVENT_HANDLER_UNQUOTED, '')
      .replace(DANGEROUS_URL_ATTR, '$1""');
    if (out === prev) break;
  }
  return out;
}
