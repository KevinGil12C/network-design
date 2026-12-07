import { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Circle,
  GraduationCap,
  RotateCcw,
  Search,
} from 'lucide-react';
import type { BuiltinDeviceType, DeviceType, MediaType } from '../../types/network';
import { MEDIA_META, getDeviceTypicalUse } from '../../engine/deviceFactory';
import {
  getDeviceMeta,
  isBuiltinDeviceType,
  listDevicePlugins,
  loadDevicePluginsFromJson,
} from '../../plugins/devicePlugins';
import { TUTORIALS } from '../../data/tutorials';
import { LAB_SCENARIOS } from '../../data/labs';
import { evaluateLab } from '../../engine/labEngine';
import { useNetworkStore } from '../../store/useNetworkStore';
import { DeviceIcon } from '../canvas/DeviceIcon';
import { Badge, Button, ProgressBar, cn } from '../ui/primitives';

type Tab = 'devices' | 'physical' | 'guides';

const DEVICE_GROUPS: Array<{ title: string; types: BuiltinDeviceType[] }> = [
  {
    title: 'Routing, WAN y GNS3',
    types: ['router', 'mikrotik', 'load-balancer', 'firewall', 'modem-ont', 'cloud'],
  },
  {
    title: 'Switching, Omada y Wi-Fi',
    types: [
      'switch-l2',
      'switch-l3',
      'switch-poe',
      'omada-controller',
      'omada-eap',
      'access-point',
      'wifi-repeater',
      'ptp-antenna',
    ],
  },
  {
    title: 'Servidores, Licencias y NAS',
    types: ['server', 'server-web', 'server-db', 'server-mail', 'server-virt', 'license-server', 'nas', 'backup-nas'],
  },
  {
    title: 'Telefonía y Conmutadores',
    types: ['pbx-panasonic', 'voip-phone', 'digital-phone', 'analog-phone'],
  },
  {
    title: 'Terminales y Oficina',
    types: ['pc', 'laptop', 'smartphone', 'printer', 'mfp-printer'],
  },
  {
    title: 'Seguridad, CCTV y Site',
    types: ['nvr', 'ip-camera', 'ptz-camera', 'alarm-panel', 'access-control', 'ups'],
  },
];

export function LeftToolbox({ onOpenLabs }: { onOpenLabs: () => void }) {
  const [tab, setTab] = useState<Tab>('devices');
  const [query, setQuery] = useState('');
  const [hoveredType, setHoveredType] = useState<DeviceType | null>(null);
  const [pluginRevision, setPluginRevision] = useState(0);
  const addDevice = useNetworkStore((s) => s.addDevice);
  const connectionMedia = useNetworkStore((s) => s.connectionMedia);
  const setConnectionMedia = useNetworkStore((s) => s.setConnectionMedia);
  const tutorialProgress = useNetworkStore((s) => s.tutorialProgress);
  const activeTutorialId = useNetworkStore((s) => s.activeTutorialId);
  const setActiveTutorial = useNetworkStore((s) => s.setActiveTutorial);
  const resetTutorial = useNetworkStore((s) => s.resetTutorial);
  const setView = useNetworkStore((s) => s.setView);
  const devices = useNetworkStore((s) => s.devices);
  const links = useNetworkStore((s) => s.links);
  const zones = useNetworkStore((s) => s.zones);
  const activeLabId = useNetworkStore((s) => s.activeLabId);

  useEffect(() => {
    let cancelled = false;
    if (typeof fetch !== 'function') return;
    void (async () => {
      try {
        const response = await fetch('./plugins/router-vendor-x.json');
        if (!response.ok) return;
        const manifest: unknown = await response.json();
        if (cancelled) return;
        const result = loadDevicePluginsFromJson(manifest);
        if (result.registered.length > 0) setPluginRevision((value) => value + 1);
      } catch {
        return;
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const deviceGroups = useMemo(() => {
    const groups: Array<{ title: string; types: DeviceType[] }> = DEVICE_GROUPS.map((group) => ({
      title: group.title,
      types: [...group.types],
    }));
    const byTitle = new Map<string, DeviceType[]>();
    for (const plugin of listDevicePlugins()) {
      if (isBuiltinDeviceType(plugin.type)) continue;
      const title = plugin.toolboxGroup || 'Plugins';
      const entries = byTitle.get(title) ?? [];
      entries.push(plugin.type);
      byTitle.set(title, entries);
    }
    for (const [title, types] of byTitle) groups.push({ title, types });
    return groups;
  }, [pluginRevision]);

  const activeTutorial = TUTORIALS.find((t) => t.id === activeTutorialId) ?? TUTORIALS[0];
  const completed = tutorialProgress[activeTutorial.id] ?? [];
  const percent = (completed.length / activeTutorial.steps.length) * 100;
  const activeLab = LAB_SCENARIOS.find((item) => item.id === activeLabId) ?? LAB_SCENARIOS[0];
  const labResult = evaluateLab(activeLab, devices, links, zones);

  return (
    <aside className="flex w-[252px] shrink-0 flex-col border-r border-ink-700 bg-ink-900">
      {/* Pestañas subrayadas estilo IDE */}
      <div role="tablist" aria-label="Panel lateral" className="flex h-9 shrink-0 items-stretch border-b border-ink-700 px-2">
        {(
          [
            { id: 'devices' as Tab, label: 'Equipos' },
            { id: 'physical' as Tab, label: 'Físico' },
            { id: 'guides' as Tab, label: 'Guías' },
          ] as const
        ).map((item) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={tab === item.id}
            onClick={() => setTab(item.id)}
            className={cn(
              'relative flex-1 border-b-2 text-[11px] font-medium transition',
              tab === item.id
                ? 'border-brand-500 text-white'
                : 'border-transparent text-slate-400 hover:text-slate-200',
            )}
          >
            {item.label}
          </button>
        ))}
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto p-3">
        {tab === 'devices' ? (
          <div className="space-y-3.5">
            <div className="relative">
              <Search size={12} className="pointer-events-none absolute left-2 top-1/2 -translate-y-1/2 text-zinc-500" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Buscar: panasonic, nas, alarma..."
                className="h-7 w-full rounded border border-ink-600 bg-ink-800 pl-7 pr-2 text-[11px] text-zinc-100 outline-none placeholder:text-zinc-500 focus:border-brand-500"
              />
            </div>

            {deviceGroups.map((group) => {
              const q = query.trim().toLowerCase();
              const visibleTypes = q
                ? group.types.filter((type) => {
                    const m = getDeviceMeta(type);
                    return (
                      m.short.toLowerCase().includes(q) ||
                      m.label.toLowerCase().includes(q) ||
                      m.description.toLowerCase().includes(q) ||
                      type.toLowerCase().includes(q)
                    );
                  })
                : group.types;
              if (visibleTypes.length === 0) return null;
              return (
                <section key={group.title} className="space-y-1.5">
                  <h3 className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
                    {group.title}
                  </h3>
                  <div className="grid grid-cols-2 gap-1.5">
                    {visibleTypes.map((type) => {
                      const meta = getDeviceMeta(type);
                      return (
                        <button
                          key={type}
                          type="button"
                          onClick={() => addDevice(type)}
                          onMouseEnter={() => setHoveredType(type)}
                          onFocus={() => setHoveredType(type)}
                          className="group flex items-center gap-2 rounded border border-[#282d37] bg-[#1a1e24] px-2 py-1.5 text-left text-xs transition hover:border-ink-500 hover:bg-[#232830]"
                          title={`${meta.label} — ${getDeviceTypicalUse(type)}`}
                        >
                          <DeviceIcon
                            type={type}
                            size={17}
                            className="shrink-0 text-zinc-300 transition group-hover:text-white"
                          />
                          <span className="min-w-0 truncate text-[11px] font-medium text-zinc-200 group-hover:text-white">
                            {meta.short}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </section>
              );
            })}
          </div>
        ) : null}

        {tab === 'physical' ? (
          <div className="space-y-4">
            <section className="space-y-1.5">
              <h3 className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
                Medio de conexión
              </h3>
              <div className="space-y-1">
                {(Object.keys(MEDIA_META) as MediaType[]).map((media) => {
                  const meta = MEDIA_META[media];
                  const active = connectionMedia === media;
                  return (
                    <button
                      key={media}
                      type="button"
                      onClick={() => setConnectionMedia(media)}
                      className={cn(
                        'flex w-full items-center gap-2 rounded border px-2 py-1.5 text-left transition',
                        active
                          ? 'border-brand-500 bg-ink-800 text-white'
                          : 'border-[#282d37] bg-[#1a1e24] text-zinc-300 hover:bg-[#232830]',
                      )}
                    >
                      <span
                        className="h-1.5 w-5 shrink-0 rounded-sm"
                        style={{ backgroundColor: meta.color }}
                      />
                      <span className="min-w-0 flex-1 truncate text-[11px] font-medium">
                        {meta.label}
                      </span>
                      <span className="font-mono text-[9.5px] text-zinc-500">
                        {meta.maxLength >= 1000 ? `${meta.maxLength / 1000}km` : `${meta.maxLength}m`}
                      </span>
                      {active ? <Check size={11} className="shrink-0 text-brand-500" /> : null}
                    </button>
                  );
                })}
              </div>
            </section>

            <section className="space-y-1.5">
              <h3 className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
                Planta física
              </h3>
              <div className="grid grid-cols-2 gap-1.5">
                {(['patch-panel', 'wall-jack'] as DeviceType[]).map((type) => {
                  const meta = getDeviceMeta(type);
                  return (
                    <button
                      key={type}
                      type="button"
                      onClick={() => addDevice(type)}
                      className="flex items-center gap-2 rounded border border-[#282d37] bg-[#1a1e24] px-2 py-1.5 text-left text-xs transition hover:bg-[#232830]"
                    >
                      <DeviceIcon type={type} size={14} className="shrink-0 text-zinc-400" />
                      <span className="truncate text-[11px] font-medium text-zinc-200">
                        {meta.short}
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>

            <div className="border-t border-ink-700 pt-3">
              <button
                type="button"
                onClick={() => setView('rack')}
                className="text-[11px] font-medium text-brand-400 hover:underline"
              >
                Abrir vista Rack 19" →
              </button>
            </div>
          </div>
        ) : null}

        {tab === 'guides' ? (
          <div className="space-y-3">
            <div className="space-y-1">
              {TUTORIALS.map((tutorial) => {
                const done = (tutorialProgress[tutorial.id] ?? []).length;
                const isActive = tutorial.id === activeTutorial.id;
                return (
                  <button
                    key={tutorial.id}
                    type="button"
                    onClick={() => setActiveTutorial(tutorial.id)}
                    className={cn(
                      'w-full rounded border px-2.5 py-2 text-left transition',
                      isActive
                        ? 'border-brand-500 bg-ink-800'
                        : 'border-[#282d37] bg-[#1a1e24] hover:bg-[#232830]',
                    )}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-[11px] font-medium text-slate-100">
                        {tutorial.title}
                      </span>
                      <span className="font-mono text-[10px] text-slate-300">
                        {done}/{tutorial.steps.length}
                      </span>
                    </div>
                    <div className="mt-1.5">
                      <ProgressBar
                        value={(done / tutorial.steps.length) * 100}
                        tone={done === tutorial.steps.length ? 'ok' : 'brand'}
                      />
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="rounded border border-ink-700 bg-ink-950 p-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-300">
                  <GraduationCap size={11} className="text-brand-500" />
                  Laboratorio activo
                </span>
                <span className="font-mono text-[10px] text-slate-300">{labResult.score}%</span>
              </div>
              <p className="mt-1 truncate text-[11px] font-medium text-white">
                {activeLab.title}
              </p>
              <div className="mt-1.5">
                <ProgressBar
                  value={labResult.score}
                  tone={labResult.passed ? 'ok' : 'brand'}
                />
              </div>
              <div className="mt-2 flex items-center justify-between gap-2">
                <span className="font-mono text-[9.5px] text-slate-300">
                  {labResult.completed.length}/{labResult.total} objetivos
                </span>
                <Button variant="ghost" onClick={onOpenLabs}>
                  <GraduationCap size={11} />
                  Abrir labs
                </Button>
              </div>
            </div>

            <div className="border-t border-ink-700 pt-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-xs font-semibold text-white">{activeTutorial.title}</h3>
                <Badge
                  tone={
                    activeTutorial.difficulty === 'Básico'
                      ? 'ok'
                      : activeTutorial.difficulty === 'Intermedio'
                        ? 'brand'
                        : 'warn'
                  }
                >
                  {activeTutorial.difficulty}
                </Badge>
              </div>
              <p className="mt-1 text-[10.5px] leading-snug text-slate-300">
                {activeTutorial.subtitle}
              </p>

              <ol className="mt-3 space-y-2">
                {activeTutorial.steps.map((step, index) => {
                  const isDone = completed.includes(step.id);
                  return (
                    <li key={step.id} className="flex gap-2">
                      <span
                        className={cn(
                          'mt-0.5 flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-full border',
                          isDone
                            ? 'border-green-500 bg-green-500/15 text-green-400'
                            : 'border-slate-500 text-slate-400',
                        )}
                      >
                        {isDone ? <Check size={9} /> : <Circle size={6} />}
                      </span>
                      <div className="min-w-0">
                        <p
                          className={cn(
                            'text-[11px] font-medium leading-snug',
                            isDone ? 'text-slate-400 line-through' : 'text-slate-100',
                          )}
                        >
                          {index + 1}. {step.title}
                        </p>
                        {!isDone ? (
                          <p className="mt-0.5 text-[10px] leading-snug text-slate-300">
                            {step.description}
                          </p>
                        ) : null}
                      </div>
                    </li>
                  );
                })}
              </ol>

              <div className="mt-3 flex items-center justify-between border-t border-ink-700 pt-2">
                <Button variant="ghost" onClick={() => resetTutorial(activeTutorial.id)}>
                  <RotateCcw size={11} />
                  Reiniciar
                </Button>
                <span className="font-mono text-[10px] text-slate-300">
                  {Math.round(percent)}%
                </span>
              </div>
            </div>
          </div>
        ) : null}
      </div>

      {/* Guía contextual fija al pasar el cursor por un equipo */}
      {tab === 'devices' ? (
        <div className="shrink-0 border-t border-ink-700 bg-ink-950/70 px-3 py-2">
          {hoveredType ? (
            <>
              <p className="truncate text-[10.5px] font-semibold text-white">
                {getDeviceMeta(hoveredType).label}
              </p>
              <p className="mt-0.5 line-clamp-3 text-[10px] leading-snug text-zinc-400">
                <span className="font-medium text-brand-400">Dónde se usa: </span>
                {getDeviceTypicalUse(hoveredType)}
              </p>
            </>
          ) : (
            <p className="text-[10px] leading-snug text-zinc-500">
              Pasa el cursor sobre cualquier equipo para ver dónde se usa normalmente en una red real.
            </p>
          )}
        </div>
      ) : null}
    </aside>
  );
}
