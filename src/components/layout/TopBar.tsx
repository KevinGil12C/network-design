import { useEffect, useRef, useState } from 'react';
import {
  Activity,
  Archive,
  BookOpen,
  Calculator,
  Crosshair,
  Download,
  FileText,
  Github,
  GraduationCap,
  HelpCircle,
  Info,
  Library,
  ListOrdered,
  Moon,
  MousePointer2,
  Network,
  Redo2,
  Save,
  ScanLine,
  Server,
  StickyNote,
  Sun,
  Table2,
  Undo2,
  Upload,
  Zap,
} from 'lucide-react';
import type { ViewMode } from '../../types/network';
import { useI18n } from '../../i18n';
import { PROJECT } from '../../data/project';
import { useNetworkStore } from '../../store/useNetworkStore';
import { emulationClient } from '../../engine/emulationClient';
import { exportMermaid, parseImport, type ImportFormat } from '../../engine/importEngine';
import { cn } from '../ui/primitives';
import { LanguageButton } from './LanguageButton';

function detectImportFormat(filename: string, text: string): ImportFormat {
  const extension = filename.toLowerCase().split('.').pop();
  if (extension === 'json') return 'json';
  if (extension === 'yaml' || extension === 'yml') return 'yaml';
  if (extension === 'mmd' || extension === 'mermaid') return 'mermaid';
  const trimmed = text.trim();
  if (trimmed.startsWith('{') || trimmed.startsWith('[')) return 'json';
  if (/^\s*(flowchart|graph)\b/im.test(text)) return 'mermaid';
  return 'yaml';
}

function downloadFile(filename: string, content: string, mime = 'application/json'): void {
  const blob = new Blob([content], { type: `${mime};charset=utf-8` });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

export function TopBar({
  theme,
  onToggleTheme,
  onOpenCredits,
  onOpenVlsm,
  onOpenCheatsheet,
  onOpenLabs,
  onOpenLessons,
  onOpenReport,
  onOpenSnapshots,
  onOpenWelcome,
}: {
  theme: 'dark' | 'light';
  onToggleTheme: () => void;
  onOpenCredits: () => void;
  onOpenVlsm: () => void;
  onOpenCheatsheet: () => void;
  onOpenLabs: () => void;
  onOpenLessons: () => void;
  onOpenReport: () => void;
  onOpenSnapshots: () => void;
  onOpenWelcome: () => void;
}) {
  const { t } = useI18n();
  const view = useNetworkStore((s) => s.view);
  const setView = useNetworkStore((s) => s.setView);
  const simMode = useNetworkStore((s) => s.simMode);
  const setSimMode = useNetworkStore((s) => s.setSimMode);
  const tool = useNetworkStore((s) => s.tool);
  const setTool = useNetworkStore((s) => s.setTool);
  const addNote = useNetworkStore((s) => s.addNote);
  const notesCount = useNetworkStore((s) => s.notes.length);
  const monitorOpen = useNetworkStore((s) => s.monitorOpen);
  const setMonitorOpen = useNetworkStore((s) => s.setMonitorOpen);
  const packetLogsCount = useNetworkStore((s) => s.packetLogs.length);
  const pingBurstCount = useNetworkStore((s) => s.pingBurstCount);
  const setPingBurstCount = useNetworkStore((s) => s.setPingBurstCount);
  const undo = useNetworkStore((s) => s.undo);
  const redo = useNetworkStore((s) => s.redo);
  const canUndo = useNetworkStore((s) => s.history.length > 0);
  const canRedo = useNetworkStore((s) => s.future.length > 0);
  const exportJson = useNetworkStore((s) => s.exportJson);
  const importJson = useNetworkStore((s) => s.importJson);
  const saveLocal = useNetworkStore((s) => s.saveLocal);
  const workspaceName = useNetworkStore((s) => s.workspaceName);
  const addNotification = useNetworkStore((s) => s.addNotification);
  const setEmulatorRunning = useNetworkStore((s) => s.setEmulatorRunning);
  const devices = useNetworkStore((s) => s.devices);
  const links = useNetworkStore((s) => s.links);
  const fileRef = useRef<HTMLInputElement>(null);
  const [emulatorState, setEmulatorState] = useState<'offline' | 'online' | 'running'>('offline');
  const [emulatorBusy, setEmulatorBusy] = useState(false);

  useEffect(() => {
    let active = true;
    emulationClient
      .health()
      .then((health) => {
        if (active) {
          setEmulatorState(health.ok ? 'online' : 'offline');
          setEmulatorRunning(false);
        }
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  const handleEmulator = async () => {
    setEmulatorBusy(true);
    try {
      if (emulatorState === 'running') {
        await emulationClient.stop();
        setEmulatorState('online');
        setEmulatorRunning(false);
        addNotification({ type: 'info', title: t('topbar.emulator.stopped') });
      } else {
        await emulationClient.start(devices, links);
        setEmulatorState('running');
        setEmulatorRunning(true);
        addNotification({
          type: 'success',
          title: t('topbar.emulator.started'),
          message: t('topbar.emulator.started.message'),
        });
      }
    } catch (error) {
      setEmulatorState('offline');
      setEmulatorRunning(false);
      addNotification({
        type: 'error',
        title: t('topbar.emulator.unavailable'),
        message: error instanceof Error ? error.message : String(error),
      });
    } finally {
      setEmulatorBusy(false);
    }
  };

  const views: Array<{ id: ViewMode; label: string; icon: typeof Network }> = [
    { id: 'logical', label: t('view.logical'), icon: Network },
    { id: 'rack', label: t('view.rack'), icon: Server },
    { id: 'ipam', label: t('view.ipam'), icon: Table2 },
  ];

  const handleExport = () => {
    const safe =
      workspaceName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '') ||
      'network-design';
    downloadFile(`${safe}.network-design.json`, exportJson());
    addNotification({
      type: 'success',
      title: t('topbar.exported'),
      message: `${safe}.network-design.json`,
    });
  };

  const handleExportMermaid = () => {
    const safe =
      workspaceName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '') ||
      'network-design';
    downloadFile(`${safe}.mmd`, exportMermaid(devices, links), 'text/plain');
    addNotification({
      type: 'success',
      title: t('topbar.mermaid.exported'),
      message: `${safe}.mmd`,
    });
  };

  const handleImport = async (file: File | undefined) => {
    if (!file) return;
    try {
      const text = await file.text();
      const formato = detectImportFormat(file.name, text);
      const resultado = parseImport(text, formato);
      if (!resultado.ok) {
        addNotification({
          type: 'error',
          title: t('topbar.import.invalid'),
          message: resultado.errors
            .slice(0, 3)
            .map((issue) =>
              issue.line
                ? t('topbar.import.line', { line: issue.line, message: issue.message })
                : issue.message,
            )
            .join(' · '),
        });
        return;
      }

      const { name, devices: importedDevices, links: importedLinks, zones, notes, warnings } = resultado.data;
      const envelope = {
        workspace: {
          name: name ?? file.name.replace(/\.[^.]+$/, ''),
          devices: importedDevices,
          links: importedLinks,
          zones,
          notes,
        },
      };
      const aceptado = importJson(JSON.stringify(envelope), true);
      if (!aceptado) {
        addNotification({
          type: 'error',
          title: t('topbar.import.invalid'),
          message: t('topbar.import.validation'),
        });
        return;
      }

      addNotification({
        type: 'success',
        title: t('topbar.import.completed'),
        message: `${t('topbar.import.summary', {
          devices: importedDevices.length,
          links: importedLinks.length,
          zones: zones.length,
        })}${warnings.length > 0 ? t('topbar.import.warnings', { count: warnings.length }) : ''}`,
      });
    } catch (error) {
      addNotification({
        type: 'error',
        title: t('topbar.import.invalid'),
        message: error instanceof Error ? error.message : String(error),
      });
    } finally {
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  return (
    <header className="relative z-40 flex h-[44px] shrink-0 items-center justify-between gap-2 overflow-x-auto border-b border-ink-700 bg-ink-900 px-3">
      {/* Izquierda: Logo minimalista + Nombre + Selector de vista */}
      <div className="flex shrink-0 items-center gap-2.5">
        <div className="flex shrink-0 items-center gap-2">
          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded border border-ink-600 bg-ink-800 text-brand-500">
            <Network size={13} />
          </span>
          <span className="whitespace-nowrap text-xs font-semibold tracking-tight text-white">
            {PROJECT.name}
          </span>
        </div>

        <div className="h-4 w-px shrink-0 bg-ink-700" />

        <div
          role="group"
          aria-label="Vistas del espacio de trabajo"
          className="flex shrink-0 items-center rounded border border-ink-700 bg-ink-950 p-0.5"
        >
          {views.map((item) => (
            <button
              key={item.id}
              type="button"
              aria-pressed={view === item.id}
              onClick={() => setView(item.id)}
              className={cn(
                'flex h-6 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-sm px-2 text-[11px] font-medium transition',
                view === item.id
                  ? 'bg-ink-800 text-white'
                  : 'text-slate-300 hover:text-white',
              )}
            >
              <item.icon size={12} className={view === item.id ? 'text-brand-500' : undefined} />
              <span className="hidden md:inline">{item.label}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Centro: Controles de simulación compactos */}
      <div className="flex shrink-0 items-center gap-1.5">
        <div
          role="group"
          aria-label="Modo de simulación"
          className="hidden shrink-0 items-center rounded border border-ink-700 bg-ink-950 p-0.5 sm:flex"
        >
          <button
            type="button"
            aria-pressed={simMode === 'realtime'}
            onClick={() => setSimMode('realtime')}
            className={cn(
              'flex h-6 shrink-0 items-center gap-1 whitespace-nowrap rounded-sm px-2 text-[11px] font-medium transition',
              simMode === 'realtime'
                ? 'bg-ink-800 text-white'
                : 'text-slate-300 hover:text-white',
            )}
            title={t('topbar.sim.realtime.title')}
          >
            <Zap size={11} className={simMode === 'realtime' ? 'text-green-500' : undefined} />
            <span className="hidden lg:inline">{t('status.realtime')}</span>
          </button>
          <button
            type="button"
            aria-pressed={simMode === 'step'}
            onClick={() => setSimMode('step')}
            className={cn(
              'flex h-6 shrink-0 items-center gap-1 whitespace-nowrap rounded-sm px-2 text-[11px] font-medium transition',
              simMode === 'step'
                ? 'bg-ink-800 text-white'
                : 'text-slate-300 hover:text-white',
            )}
            title={t('topbar.sim.step.title')}
          >
            <ListOrdered size={11} className={simMode === 'step' ? 'text-yellow-500' : undefined} />
            <span className="hidden lg:inline">{t('status.step')}</span>
          </button>
        </div>

        <button
          type="button"
          aria-pressed={emulatorState === 'running'}
          onClick={handleEmulator}
          disabled={emulatorBusy}
          title={
            emulatorState === 'running'
              ? t('topbar.emulator.stop.title')
              : t('topbar.emulator.start.title')
          }
          className={cn(
            'flex h-6 shrink-0 items-center gap-1 whitespace-nowrap rounded border px-2 text-[11px] font-medium transition disabled:opacity-50',
            emulatorState === 'running'
              ? 'border-green-500/40 bg-green-500/10 text-green-300'
              : 'border-ink-700 bg-ink-950 text-slate-300 hover:text-white',
          )}
        >
          <Server
            size={11}
            className={emulatorState === 'running' ? 'text-green-500' : undefined}
          />
          <span className="hidden lg:inline">
            {emulatorBusy
              ? t('topbar.emulator.busy')
              : emulatorState === 'running'
                ? t('topbar.emulator.stop')
                : t('topbar.emulator.start')}
          </span>
        </button>

        <div className="flex shrink-0 items-center gap-0.5 rounded border border-ink-700 bg-ink-950 p-0.5">
          <button
            type="button"
            aria-pressed={tool === 'select'}
            aria-label={t('topbar.tool.select')}
            onClick={() => setTool('select')}
            className={cn(
              'flex h-6 w-6 shrink-0 items-center justify-center rounded-sm transition',
              tool === 'select'
                ? 'bg-ink-800 text-brand-500'
                : 'text-slate-300 hover:text-white',
            )}
            title={t('topbar.tool.select')}
          >
            <MousePointer2 size={12} />
          </button>
          <button
            type="button"
            aria-pressed={tool === 'ping'}
            onClick={() => setTool(tool === 'ping' ? 'select' : 'ping')}
            className={cn(
              'flex h-6 shrink-0 items-center gap-1 whitespace-nowrap rounded-sm px-2 text-[11px] font-medium transition',
              tool === 'ping'
                ? 'bg-brand-500 text-white'
                : 'text-slate-200 hover:bg-ink-800 hover:text-white',
            )}
            title={t('topbar.tool.ping')}
          >
            <Crosshair size={12} />
            <span>{t('topbar.tool.ping.label')}</span>
          </button>
          <button
            type="button"
            onClick={() => setTool(tool === 'zone' ? 'select' : 'zone')}
            className={cn(
              'flex h-6 w-6 items-center justify-center rounded-sm transition',
              tool === 'zone'
                ? 'bg-ink-800 text-brand-500'
                : 'text-zinc-400 hover:text-zinc-200',
            )}
            title={t('topbar.tool.zone')}
          >
            <ScanLine size={12} />
          </button>
          <button
            type="button"
            onClick={() =>
              addNote({
                title: `Nota ${notesCount + 1}`,
                text: 'Escribe aquí IPs, contraseñas o detalles del site.',
                color: '#eab308',
                x: 120 + (notesCount % 4) * 40,
                y: 80 + (notesCount % 4) * 35,
                width: 230,
                height: 120,
              })
            }
            className="flex h-6 w-6 items-center justify-center rounded-sm text-zinc-400 transition hover:bg-ink-800 hover:text-yellow-400"
            title={t('topbar.tool.note')}
          >
            <StickyNote size={12} />
          </button>
        </div>

        {tool === 'ping' ? (
          <div className="hidden items-center gap-0.5 rounded border border-ink-700 bg-ink-950 p-0.5 md:flex">
            {[1, 4, 10].map((n) => (
              <button
                key={n}
                type="button"
                onClick={() => setPingBurstCount(n)}
                className={cn(
                  'h-6 rounded-sm px-1.5 font-mono text-[10px] font-medium transition',
                  pingBurstCount === n
                    ? 'bg-brand-500 text-white'
                    : 'text-zinc-400 hover:text-zinc-200',
                )}
                title={t('topbar.ping.burst', { count: n })}
              >
                {n}x
              </button>
            ))}
          </div>
        ) : null}

        <button
          type="button"
          aria-pressed={monitorOpen}
          onClick={() => setMonitorOpen(!monitorOpen)}
          className={cn(
            'hidden h-7 shrink-0 items-center gap-1.5 whitespace-nowrap rounded border px-2 text-[11px] font-medium transition md:inline-flex',
            monitorOpen
              ? 'border-brand-500 bg-brand-500/10 text-brand-400'
              : 'border-ink-700 bg-ink-950 text-slate-300 hover:text-white',
          )}
          title={t('topbar.monitor.title')}
        >
          <Activity size={12} />
          <span className="hidden xl:inline">{t('monitor.title')}</span>
          {packetLogsCount > 0 ? (
            <span className="font-mono text-[10px] text-zinc-300">{packetLogsCount}</span>
          ) : null}
        </button>
      </div>

      {/* Derecha: Herramientas, Tema Claro/Oscuro, GitHub y Autoría */}
      <div className="flex shrink-0 items-center gap-0.5">
        <button
          type="button"
          className="icon-btn hidden sm:inline-flex"
          onClick={undo}
          disabled={!canUndo}
          title={t('topbar.undo.title')}
        >
          <Undo2 size={13} />
        </button>
        <button
          type="button"
          className="icon-btn hidden sm:inline-flex"
          onClick={redo}
          disabled={!canRedo}
          title={t('topbar.redo.title')}
        >
          <Redo2 size={13} />
        </button>

        <div className="mx-1 hidden h-4 w-px bg-ink-700 sm:block" />

        <button
          type="button"
          className="flex h-7 items-center gap-1 rounded px-2 text-[11px] font-medium text-zinc-400 transition hover:bg-ink-800 hover:text-zinc-100"
          onClick={onOpenVlsm}
          title={t('topbar.vlsm.title')}
        >
          <Calculator size={13} />
          <span className="hidden xl:inline">{t('topbar.vlsm.label')}</span>
        </button>
        <button
          type="button"
          className="flex h-7 items-center gap-1 rounded px-2 text-[11px] font-medium text-zinc-400 transition hover:bg-ink-800 hover:text-zinc-100"
          onClick={onOpenCheatsheet}
          title={t('topbar.cheatsheet')}
        >
          <BookOpen size={13} />
          <span className="hidden xl:inline">{t('topbar.cheatsheet')}</span>
        </button>
        <button
          type="button"
          className="flex h-7 items-center gap-1 rounded px-2 text-[11px] font-medium text-zinc-400 transition hover:bg-ink-800 hover:text-zinc-100"
          onClick={onOpenLabs}
          title={t('topbar.labs.title')}
        >
          <GraduationCap size={13} />
          <span className="hidden xl:inline">{t('topbar.labs.label')}</span>
        </button>
        <button
          type="button"
          className="flex h-7 items-center gap-1 rounded px-2 text-[11px] font-medium text-zinc-400 transition hover:bg-ink-800 hover:text-zinc-100"
          onClick={onOpenLessons}
          title="Lecciones y minilaboratorios por materia"
        >
          <Library size={13} />
          <span className="hidden xl:inline">Lecciones</span>
        </button>
        <button
          type="button"
          className="flex h-7 items-center gap-1 rounded px-2 text-[11px] font-medium text-zinc-400 transition hover:bg-ink-800 hover:text-zinc-100"
          onClick={onOpenReport}
          title={t('topbar.report.title')}
        >
          <FileText size={13} />
          <span className="hidden xl:inline">{t('topbar.report.label')}</span>
        </button>
        <button
          type="button"
          className="flex h-7 items-center gap-1 rounded px-2 text-[11px] font-medium text-zinc-400 transition hover:bg-ink-800 hover:text-zinc-100"
          onClick={onOpenSnapshots}
          title={t('topbar.snapshots.title')}
        >
          <Archive size={13} />
          <span className="hidden xl:inline">{t('topbar.snapshots.label')}</span>
        </button>
        <button
          type="button"
          className="icon-btn"
          onClick={() => saveLocal()}
          title={t('topbar.save')}
        >
          <Save size={13} />
        </button>
        <button
          type="button"
          className="icon-btn"
          onClick={handleExport}
          title={t('topbar.export')}
        >
          <Download size={13} />
        </button>
        <button
          type="button"
          className="flex h-7 items-center gap-1 rounded px-2 text-[11px] font-medium text-zinc-400 transition hover:bg-ink-800 hover:text-zinc-100"
          onClick={handleExportMermaid}
          title={t('topbar.export.mermaid')}
          aria-label={t('topbar.export.mermaid')}
        >
          <Download size={13} />
          <span className="hidden xl:inline">Mermaid</span>
        </button>
        <button
          type="button"
          className="icon-btn"
          onClick={() => fileRef.current?.click()}
          title={t('topbar.import')}
        >
          <Upload size={13} />
        </button>
        <input
          ref={fileRef}
          type="file"
          accept=".json,.yaml,.yml,.mmd,.mermaid,.txt,application/json,text/yaml,text/plain"
          className="hidden"
          onChange={(event) => void handleImport(event.target.files?.[0])}
        />

        <div className="mx-1 h-4 w-px bg-ink-700" />

        <button
          type="button"
          className="icon-btn"
          onClick={onToggleTheme}
          title={theme === 'dark' ? t('topbar.theme.light') : t('topbar.theme.dark')}
          aria-label={t('topbar.theme.aria')}
        >
          {theme === 'dark' ? <Sun size={13} /> : <Moon size={13} />}
        </button>
        <LanguageButton />

        <button
          type="button"
          className="icon-btn"
          onClick={onOpenWelcome}
          title={t('topbar.welcome')}
        >
          <HelpCircle size={13} />
        </button>

        <a
          href={PROJECT.repo}
          target="_blank"
          rel="noreferrer"
          className="hidden h-7 shrink-0 items-center gap-1.5 whitespace-nowrap rounded px-2 text-[11px] text-slate-400 transition hover:bg-ink-800 hover:text-zinc-200 2xl:inline-flex"
          title={t('topbar.github')}
        >
          <Github size={13} />
          <span className="font-mono text-[10px]">GitHub</span>
        </a>
        <a
          href={PROJECT.repo}
          target="_blank"
          rel="noreferrer"
          className="icon-btn 2xl:hidden"
          title={t('topbar.github.short')}
        >
          <Github size={13} />
        </a>

        <button
          type="button"
          className="icon-btn"
          onClick={onOpenCredits}
          title={t('topbar.credits')}
        >
          <Info size={13} />
        </button>
      </div>
    </header>
  );
}
