import {
  ArrowRight,
  BookOpen,
  Cable,
  Calculator,
  Github,
  Globe2,
  Layers,
  MousePointerClick,
  Network,
  Play,
  Server,
  ShieldCheck,
  Sparkles,
  Wand2,
  Zap,
} from 'lucide-react';
import { useI18n } from '../../i18n';
import { TEMPLATES } from '../../data/templates';
import { TUTORIALS } from '../../data/tutorials';
import { PROJECT } from '../../data/project';
import { useNetworkStore } from '../../store/useNetworkStore';
import { Badge, Button, Modal, ProgressBar, cn } from '../ui/primitives';

const TEMPLATE_ICONS = [Network, Layers, Server, ShieldCheck] as const;

const TUTORIAL_ICONS = {
  Network,
  Layers,
  Calculator,
  Server,
} as const;

export function WelcomeModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { t } = useI18n();
  const devices = useNetworkStore((s) => s.devices);
  const links = useNetworkStore((s) => s.links);
  const tutorialProgress = useNetworkStore((s) => s.tutorialProgress);
  const loadTemplate = useNetworkStore((s) => s.loadTemplate);
  const loadBlank = useNetworkStore((s) => s.loadBlank);
  const setActiveTutorial = useNetworkStore((s) => s.setActiveTutorial);
  const setView = useNetworkStore((s) => s.setView);

  const startTemplate = (id: string) => {
    loadTemplate(id);
    setView('logical');
    onClose();
  };

  const startTutorial = (id: string) => {
    setActiveTutorial(id);
    setView('logical');
    onClose();
  };

  const startBlank = () => {
    loadBlank();
    setView('logical');
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="xl"
      icon={Sparkles}
      title={t('welcome.title')}
      subtitle={PROJECT.tagline}
      accent="brand"
      footer={
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 text-[11px] text-slate-500">
            <span className="flex items-center gap-1.5">
              <Github size={13} />
              <a
                className="font-semibold text-slate-400 hover:text-brand-300"
                href={PROJECT.repo}
                target="_blank"
                rel="noreferrer"
              >
                {PROJECT.handle}/network-design
              </a>
            </span>
            <span className="hidden h-3 w-px bg-ink-700 sm:block" />
            <span className="hidden sm:inline">
              {PROJECT.license} · {PROJECT.year}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <Button variant="ghost" onClick={startBlank}>
              {t('welcome.startBlank')}
            </Button>
            <Button variant="primary" onClick={onClose}>
              {t('welcome.explore')}
              <ArrowRight size={14} />
            </Button>
          </div>
        </div>
      }
    >
      <div className="space-y-6 p-5">
        <section className="relative overflow-hidden rounded-2xl border border-brand-500/25 bg-gradient-to-br from-brand-500/12 via-ink-900 to-emerald-500/5 p-5">
          <div className="pointer-events-none absolute -right-10 -top-16 h-48 w-48 rounded-full bg-brand-500/10 blur-3xl" />
          <div className="relative flex flex-col gap-4 sm:flex-row sm:items-center">
            <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border border-brand-500/40 bg-ink-950/70 text-brand-300 shadow-glow">
              <Network size={28} />
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone="brand">{t('welcome.openSource')}</Badge>
                <Badge tone="ok">{t('welcome.noBackend')}</Badge>
                <Badge tone="violet">v{PROJECT.version}</Badge>
              </div>
              <h3 className="mt-2 text-lg font-black tracking-tight text-white">
                {t('welcome.headline')}
              </h3>
              <p className="mt-1 max-w-2xl text-xs leading-relaxed text-slate-400">
                {t('welcome.description')}
              </p>
            </div>
            <div className="grid shrink-0 grid-cols-3 gap-2 text-center sm:grid-cols-1">
              <div className="rounded-xl border border-ink-700/70 bg-ink-950/60 px-3 py-2">
                <p className="font-mono text-lg font-bold text-brand-300">{devices.length}</p>
                <p className="text-[9px] uppercase tracking-wide text-slate-500">
                  {t('welcome.label.devices')}
                </p>
              </div>
              <div className="rounded-xl border border-ink-700/70 bg-ink-950/60 px-3 py-2">
                <p className="font-mono text-lg font-bold text-emerald-300">{links.length}</p>
                <p className="text-[9px] uppercase tracking-wide text-slate-500">
                  {t('welcome.label.links')}
                </p>
              </div>
              <div className="rounded-xl border border-ink-700/70 bg-ink-950/60 px-3 py-2">
                <p className="font-mono text-lg font-bold text-violet-300">{TEMPLATES.length}</p>
                <p className="text-[9px] uppercase tracking-wide text-slate-500">
                  {t('welcome.label.templates')}
                </p>
              </div>
            </div>
          </div>
        </section>

        <section className="space-y-2.5">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold text-white">{t('welcome.templates.title')}</h3>
              <p className="text-[11px] text-slate-500">{t('welcome.templates.subtitle')}</p>
            </div>
            <Badge tone="neutral">
              {t('welcome.templates.count', { count: TEMPLATES.length })}
            </Badge>
          </div>
          <div className="grid gap-2.5 sm:grid-cols-2">
            {TEMPLATES.map((template, index) => {
              const Icon = TEMPLATE_ICONS[index % TEMPLATE_ICONS.length];
              return (
                <button
                  key={template.id}
                  type="button"
                  onClick={() => startTemplate(template.id)}
                  className="group flex flex-col rounded-xl border border-ink-700/70 bg-ink-900/60 p-3 text-left transition hover:border-brand-500/50 hover:bg-ink-850"
                >
                  <div className="flex items-start gap-2.5">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-brand-500/25 bg-brand-500/10 text-brand-300">
                      <Icon size={17} />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-bold text-slate-100 group-hover:text-white">
                        {template.name}
                      </p>
                      <p className="mt-0.5 line-clamp-2 text-[10.5px] leading-snug text-slate-500">
                        {template.description}
                      </p>
                    </div>
                  </div>
                  <div className="mt-2.5 flex items-center gap-3 text-[9.5px] text-slate-500">
                    <span className="flex items-center gap-1">
                      <Network size={10} />{' '}
                      {t('welcome.count.devices', { count: template.devices.length })}
                    </span>
                    <span className="flex items-center gap-1">
                      <Cable size={10} />{' '}
                      {t('welcome.count.links', { count: template.links.length })}
                    </span>
                    <span className="flex items-center gap-1">
                      <Layers size={10} />{' '}
                      {t('status.zones', { count: template.zones.length })}
                    </span>
                    <ArrowRight
                      size={12}
                      className="ml-auto text-slate-600 transition group-hover:translate-x-0.5 group-hover:text-brand-300"
                    />
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        <section className="space-y-2.5">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold text-white">{t('welcome.academy.title')}</h3>
              <p className="text-[11px] text-slate-500">{t('welcome.academy.subtitle')}</p>
            </div>
            <Badge tone="violet">
              <BookOpen size={10} />
              {t('welcome.academy.count', { count: TUTORIALS.length })}
            </Badge>
          </div>
          <div className="grid gap-2 sm:grid-cols-2">
            {TUTORIALS.map((tutorial) => {
              const done = (tutorialProgress[tutorial.id] ?? []).length;
              const percent = (done / tutorial.steps.length) * 100;
              const Icon = TUTORIAL_ICONS[tutorial.icon as keyof typeof TUTORIAL_ICONS] ?? BookOpen;
              return (
                <button
                  key={tutorial.id}
                  type="button"
                  onClick={() => startTutorial(tutorial.id)}
                  className="rounded-xl border border-ink-700/70 bg-ink-900/60 p-3 text-left transition hover:border-violet-500/40 hover:bg-ink-850"
                >
                  <div className="flex items-center gap-2">
                    <Icon size={15} className="text-violet-300" />
                    <span className="min-w-0 flex-1 truncate text-xs font-bold text-slate-100">
                      {tutorial.title}
                    </span>
                    <Badge
                      tone={
                        tutorial.difficulty === 'Básico'
                          ? 'ok'
                          : tutorial.difficulty === 'Intermedio'
                            ? 'brand'
                            : 'warn'
                      }
                    >
                      {tutorial.difficulty}
                    </Badge>
                  </div>
                  <p className="mt-1 text-[10.5px] leading-snug text-slate-500">{tutorial.subtitle}</p>
                  <div className="mt-2 flex items-center gap-2">
                    <ProgressBar value={percent} tone={percent === 100 ? 'ok' : 'brand'} />
                    <span className="shrink-0 font-mono text-[9px] text-slate-500">
                      {done}/{tutorial.steps.length}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        <section className="grid gap-2.5 sm:grid-cols-3">
          {[
            {
              key: 'build',
              icon: MousePointerClick,
              title: t('welcome.step1.title'),
              text: t('welcome.step1.text'),
            },
            {
              key: 'configure',
              icon: Zap,
              title: t('welcome.step2.title'),
              text: t('welcome.step2.text'),
            },
            {
              key: 'simulate',
              icon: Wand2,
              title: t('welcome.step3.title'),
              text: t('welcome.step3.text'),
            },
          ].map((item) => (
            <div
              key={item.key}
              className={cn(
                'rounded-xl border border-ink-700/70 bg-ink-900/50 p-3',
                item.key === 'simulate' && 'border-brand-500/25 bg-brand-500/5',
              )}
            >
              <div className="flex items-center gap-2">
                <item.icon size={14} className="text-brand-300" />
                <p className="text-xs font-bold text-slate-100">{item.title}</p>
              </div>
              <p className="mt-1 text-[10.5px] leading-snug text-slate-500">{item.text}</p>
            </div>
          ))}
        </section>

        <div className="flex flex-wrap items-center gap-3 rounded-xl border border-ink-700/60 bg-ink-950/50 px-3 py-2 text-[10px] text-slate-500">
          <span className="flex items-center gap-1.5 font-semibold text-slate-400">
            <Play size={11} className="text-emerald-400" />
            {t('welcome.shortcuts')}
          </span>
          <span>{t('welcome.shortcut.undo')}</span>
          <span>{t('welcome.shortcut.redo')}</span>
          <span>{t('welcome.shortcut.delete')}</span>
          <span>{t('welcome.shortcut.cancel')}</span>
          <span className="ml-auto flex items-center gap-1.5">
            <Globe2 size={11} />
            <a
              className="hover:text-brand-300"
              href={PROJECT.homepage}
              target="_blank"
              rel="noreferrer"
            >
              kevscl.com
            </a>
          </span>
        </div>
      </div>
    </Modal>
  );
}
