import { createRequire } from 'node:module';
import { act, createElement, type ReactElement } from 'react';
import type { Root } from 'react-dom/client';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { LocaleProvider, useI18n } from '../LocaleContext';
import { LOCALE_STORAGE_KEY, dictionaries } from '../dictionaries';

const requireModule = createRequire(import.meta.url);
const { JSDOM } = requireModule('jsdom') as {
  JSDOM: new (
    html: string,
    options?: { url?: string },
  ) => { window: Window & typeof globalThis };
};
const dom = new JSDOM('<!doctype html><html lang="es"><body></body></html>', {
  url: 'http://localhost/',
});

vi.stubGlobal('window', dom.window);
vi.stubGlobal('document', dom.window.document);
vi.stubGlobal('localStorage', dom.window.localStorage);
vi.stubGlobal('navigator', dom.window.navigator);
vi.stubGlobal('HTMLElement', dom.window.HTMLElement);
vi.stubGlobal('Node', dom.window.Node);
vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);

let createRoot: (container: Element) => Root;

beforeAll(async () => {
  const client = await import('react-dom/client');
  createRoot = client.createRoot;
});

let container: HTMLDivElement;
let root: Root;

function render(element: ReactElement): void {
  container = dom.window.document.createElement('div');
  dom.window.document.body.appendChild(container);
  root = createRoot(container);
  act(() => {
    root.render(element);
  });
}

function value(id: string): string | undefined {
  return container.querySelector(`[data-testid="${id}"]`)?.textContent ?? undefined;
}

function clickToggle(): void {
  const button = container.querySelector('[data-testid="toggle"]') as HTMLButtonElement;
  act(() => {
    button.click();
  });
}

function Probe() {
  const { locale, t, toggleLocale } = useI18n();
  return createElement(
    'div',
    null,
    createElement('span', { 'data-testid': 'locale' }, locale),
    createElement('span', { 'data-testid': 'ready' }, t('status.ready')),
    createElement('span', { 'data-testid': 'devices' }, t('status.devices', { count: 3 })),
    createElement('span', { 'data-testid': 'startBlank' }, t('welcome.startBlank')),
    createElement(
      'button',
      { 'data-testid': 'toggle', onClick: toggleLocale },
      'toggle',
    ),
  );
}

function withProvider() {
  return createElement(LocaleProvider, null, createElement(Probe));
}

describe('i18n', () => {
  beforeEach(() => {
    dom.window.localStorage.clear();
    dom.window.document.documentElement.lang = 'es';
  });

  afterEach(() => {
    if (root) {
      act(() => {
        root.unmount();
      });
    }
    if (container) container.remove();
  });

  it('falls back to Spanish when no provider is mounted', () => {
    render(createElement(Probe));
    expect(value('locale')).toBe('es');
    expect(value('ready')).toBe('Listo');
    expect(value('devices')).toBe('3 equipos');
    clickToggle();
    expect(value('locale')).toBe('es');
    expect(dom.window.localStorage.getItem(LOCALE_STORAGE_KEY)).toBeNull();
  });

  it('keeps Spanish and English dictionaries in sync', () => {
    expect(Object.keys(dictionaries.en).sort()).toEqual(Object.keys(dictionaries.es).sort());
    expect(dictionaries.es['topbar.welcome']).toBe('Plantillas e inicio rápido');
    expect(dictionaries.es['topbar.tool.ping']).toBe('Enviar Ping / PDU');
    expect(dictionaries.es['monitor.column.status']).toBe('Estado');
  });

  it('starts in Spanish and synchronizes document language', () => {
    render(withProvider());
    expect(value('locale')).toBe('es');
    expect(value('ready')).toBe('Listo');
    expect(dom.window.document.documentElement.lang).toBe('es');
  });

  it('switches to English and translates labels', () => {
    render(withProvider());
    clickToggle();
    expect(value('locale')).toBe('en');
    expect(value('ready')).toBe('Ready');
    expect(value('devices')).toBe('3 devices');
    expect(value('startBlank')).toBe('Start from scratch');
    expect(dom.window.document.documentElement.lang).toBe('en');
  });

  it('persists the preference and restores it in a new provider', () => {
    render(withProvider());
    clickToggle();
    expect(dom.window.localStorage.getItem(LOCALE_STORAGE_KEY)).toBe('en');
    act(() => {
      root.unmount();
    });
    render(withProvider());
    expect(value('locale')).toBe('en');
    expect(value('ready')).toBe('Ready');
  });

  it('falls back to Spanish for an invalid stored locale', () => {
    dom.window.localStorage.setItem(LOCALE_STORAGE_KEY, 'fr');
    render(withProvider());
    expect(value('locale')).toBe('es');
    expect(value('ready')).toBe('Listo');
  });

  it('restores Spanish when toggled twice', () => {
    render(withProvider());
    clickToggle();
    clickToggle();
    expect(value('locale')).toBe('es');
    expect(value('ready')).toBe('Listo');
    expect(dom.window.document.documentElement.lang).toBe('es');
    expect(dom.window.localStorage.getItem(LOCALE_STORAGE_KEY)).toBe('es');
  });

  it('interpolates parameters without altering unknown tokens', () => {
    render(createElement(Probe));
    expect(value('devices')).toBe('3 equipos');
    expect(dictionaries.es['status.devices']).toBe('{count} equipos');
    expect(dictionaries.en['status.devices']).toBe('{count} devices');
  });
});
