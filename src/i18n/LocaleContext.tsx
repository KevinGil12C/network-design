import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import {
  DEFAULT_LOCALE,
  LOCALE_STORAGE_KEY,
  dictionaries,
  type Locale,
  type TranslationKey,
} from './dictionaries';
import { translateLegacyText } from './legacyText';

export type TranslationParams = Record<string, string | number>;
export type Translate = (key: TranslationKey, params?: TranslationParams) => string;

export type LocaleContextValue = {
  locale: Locale;
  t: Translate;
  setLocale: (locale: Locale) => void;
  toggleLocale: () => void;
};

function translate(locale: Locale, key: TranslationKey, params?: TranslationParams): string {
  const text = dictionaries[locale][key] ?? dictionaries[DEFAULT_LOCALE][key] ?? key;
  if (!params) return text;
  return text.replace(/\{(\w+)\}/g, (match, name: string) =>
    Object.prototype.hasOwnProperty.call(params, name) ? String(params[name]) : match,
  );
}

const TRANSLATABLE_ATTRIBUTES = ['title', 'placeholder', 'aria-label', 'alt'] as const;
const textOriginals = new WeakMap<Text, string>();
const attributeOriginals = new WeakMap<Element, Map<string, string>>();

const documentTexts: Record<Locale, { title: string; description: string }> = {
  es: {
    title: 'Network Design — Simulador y diseñador de redes',
    description:
      'Network Design — Simulador, diseñador y emulador de redes open-source. Topología lógica, rack 19", VLSM/IPAM, CLI multi-vendor y simulación de paquetes.',
  },
  en: {
    title: 'Network Design — Network simulator and designer',
    description:
      'Network Design — Open-source network simulator, designer and emulator. Logical topology, 19" rack, VLSM/IPAM, multi-vendor CLI and packet simulation.',
  },
};

function applyDocumentTexts(locale: Locale): void {
  document.title = documentTexts[locale].title;
  const description = document.querySelector('meta[name="description"]');
  description?.setAttribute('content', documentTexts[locale].description);
}

function applyLegacyTranslations(root: Element | Document, locale: Locale): void {
  const walker = document.createTreeWalker(root, 4);
  let node: Node | null = walker.nextNode();

  while (node) {
    if (node.nodeType === 3) {
      const textNode = node as Text;
      const parent = textNode.parentElement;
      if (parent && (parent.tagName === 'SCRIPT' || parent.tagName === 'STYLE')) {
        node = walker.nextNode();
        continue;
      }
      const current = textNode.nodeValue ?? '';
      const original = textOriginals.get(textNode);
      if (locale === 'es') {
        if (original !== undefined && current !== original) textNode.nodeValue = original;
      } else if (original === undefined) {
        const translated = translateLegacyText(current, locale);
        if (translated !== current) {
          textOriginals.set(textNode, current);
          textNode.nodeValue = translated;
        }
      } else {
        const translated = translateLegacyText(original, locale);
        if (current !== translated) textNode.nodeValue = translated;
      }
    }
    node = walker.nextNode();
  }

  for (const element of root.querySelectorAll('*')) {
    let originals = attributeOriginals.get(element);
    for (const attribute of TRANSLATABLE_ATTRIBUTES) {
      const current = element.getAttribute(attribute);
      if (current === null) continue;
      if (locale === 'es') {
        const original = originals?.get(attribute);
        if (original !== undefined && current !== original) element.setAttribute(attribute, original);
        continue;
      }
      if (!originals) {
        originals = new Map<string, string>();
        attributeOriginals.set(element, originals);
      }
      const original = originals.get(attribute);
      if (original === undefined) {
        const translated = translateLegacyText(current, locale);
        if (translated !== current) {
          originals.set(attribute, current);
          element.setAttribute(attribute, translated);
        }
      } else {
        const translated = translateLegacyText(original, locale);
        if (current !== translated) element.setAttribute(attribute, translated);
      }
    }
  }
}

function readStoredLocale(): Locale {
  try {
    return localStorage.getItem(LOCALE_STORAGE_KEY) === 'en' ? 'en' : DEFAULT_LOCALE;
  } catch {
    return DEFAULT_LOCALE;
  }
}

const fallbackValue: LocaleContextValue = {
  locale: DEFAULT_LOCALE,
  t: (key, params) => translate(DEFAULT_LOCALE, key, params),
  setLocale: () => undefined,
  toggleLocale: () => undefined,
};

const LocaleContext = createContext<LocaleContextValue | null>(null);

export function LocaleProvider({ children }: { children: ReactNode }) {
  const [locale, setLocale] = useState<Locale>(readStoredLocale);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    document.documentElement.lang = locale;
    applyDocumentTexts(locale);
  }, [locale]);

  useEffect(() => {
    try {
      localStorage.setItem(LOCALE_STORAGE_KEY, locale);
    } catch {
      return;
    }
  }, [locale]);

  useEffect(() => {
    if (typeof document === 'undefined' || typeof MutationObserver === 'undefined') return;
    const root = document.getElementById('root') ?? document.body;
    let applying = false;
    const apply = () => {
      applying = true;
      applyLegacyTranslations(root, locale);
      applying = false;
    };
    apply();
    const observer = new MutationObserver(() => {
      if (!applying) apply();
    });
    observer.observe(root, {
      childList: true,
      characterData: true,
      subtree: true,
      attributes: true,
      attributeFilter: [...TRANSLATABLE_ATTRIBUTES],
    });
    return () => observer.disconnect();
  }, [locale]);

  const t = useCallback<Translate>(
    (key, params) => translate(locale, key, params),
    [locale],
  );

  const toggleLocale = useCallback(() => {
    setLocale((current) => (current === DEFAULT_LOCALE ? 'en' : DEFAULT_LOCALE));
  }, []);

  const value = useMemo<LocaleContextValue>(
    () => ({ locale, t, setLocale, toggleLocale }),
    [locale, t, toggleLocale],
  );

  return <LocaleContext.Provider value={value}>{children}</LocaleContext.Provider>;
}

export function useI18n(): LocaleContextValue {
  return useContext(LocaleContext) ?? fallbackValue;
}
