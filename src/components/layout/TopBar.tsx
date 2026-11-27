import { useEffect, useRef, useState } from 'react';
import {
  Activity,
  BookOpen,
  Calculator,
  Crosshair,
  Download,
  Github,
  HelpCircle,
  Info,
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
import { PROJECT } from '../../data/project';
import { useNetworkStore } from '../../store/useNetworkStore';
import { emulationClient } from '../../engine/emulationClient';
import { cn } from '../ui/primitives';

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
  onOpenWelcome,
}: {
  theme: 'dark' | 'light';
  onToggleTheme: () => void;
  onOpenCredits: () => void;
  onOpenVlsm: () => void;
  onOpenCheatsheet: () => void;
  onOpenWelcome: () => void;
}) {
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
        addNotification({ type: 'info', title: 'Emulación real detenida' });
      } else {
        await emulationClient.start(devices, links);
        setEmulatorState('running');
        setEmulatorRunning(true);
        addNotification({
          type: 'success',
          title: 'Emulación real iniciada',
          message: 'Contenedores FRR y hosts activos en el agente Python.',
        });
      }
    } catch (error) {
      setEmulatorState('offline');
      setEmulatorRunning(false);
      addNotification({
        type: 'error',
        title: 'Emulador no disponible',
        message: error instanceof Error ? error.message : String(error),
      });
    } finally {
      setEmulatorBusy(false);
    }
  };

  const views: Array<{ id: ViewMode; label: string; icon: typeof Network }> = [
    { id: 'logical', label: 'Topología', icon: Network },
    { id: 'rack', label: 'Rack 19"', icon: Server },
    { id: 'ipam', label: 'IPAM', icon: Table2 },
  ];

  const handleExport = () => {
    const safe =
      workspaceName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '') ||
      'network-design';
    downloadFile(`${safe}.network-design.json`, exportJson());
    addNotification({
      type: 'success',
      title: 'Proyecto exportado',
      message: `${safe}.network-design.json`,
    });
  };

  const handleImport = async (file: File | undefined) => {
    if (!file) return;
    const text = await file.text();
    importJson(text);
    if (fileRef.current) fileRef.current.value = '';
  };

  return (
    <header className="relative z-40 flex h-[42px] shrink-0 items-center justify-between gap-2 border-b border-ink-700 bg-ink-900 px-3">
      {/* Izquierda: Logo minimalista + Nombre + Selector de vista */}
      <div className="flex min-w-0 items-center gap-2.5">
        <div className="flex items-center gap-2">
          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded border border-ink-600 bg-ink-800 text-brand-500">
            <Network size={13} />
          </span>
          <span className="truncate text-xs font-semibold tracking-tight text-white">
            {PROJECT.name}
          </span>
        </div>

        <div className="h-4 w-px bg-ink-700" />

        <div className="flex items-center rounded border border-ink-700 bg-ink-950 p-0.5">
          {views.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setView(item.id)}
              className={cn(
                'flex h-6 items-center gap-1.5 rounded-sm px-2 text-[11px] font-medium transition',
                view === item.id
                  ? 'bg-ink-800 text-white'
                  : 'text-zinc-400 hover:text-zinc-200',
              )}
            >
              <item.icon size={12} className={view === item.id ? 'text-brand-500' : undefined} />
              <span className="hidden md:inline">{item.label}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Centro: Controles de simulación compactos */}
      <div className="flex items-center gap-1.5">
        <div className="hidden items-center rounded border border-ink-700 bg-ink-950 p-0.5 sm:flex">
          <button
            type="button"
            onClick={() => setSimMode('realtime')}
            className={cn(
              'flex h-6 items-center gap-1 rounded-sm px-2 text-[11px] font-medium transition',
              simMode === 'realtime'
                ? 'bg-ink-800 text-white'
                : 'text-zinc-400 hover:text-zinc-200',
            )}
            title="Simulación en tiempo real"
          >
            <Zap size={11} className={simMode === 'realtime' ? 'text-green-500' : undefined} />
            <span className="hidden lg:inline">Tiempo real</span>
          </button>
          <button
            type="button"
            onClick={() => setSimMode('step')}
            className={cn(
              'flex h-6 items-center gap-1 rounded-sm px-2 text-[11px] font-medium transition',
              simMode === 'step'
                ? 'bg-ink-800 text-white'
                : 'text-zinc-400 hover:text-zinc-200',
            )}
            title="Simulación paso a paso"
          >
            <ListOrdered size={11} className={simMode === 'step' ? 'text-yellow-500' : undefined} />
            <span className="hidden lg:inline">Paso a paso</span>
          </button>
        </div>

        <button
          type="button"
          onClick={handleEmulator}
          disabled={emulatorBusy}
          title={
            emulatorState === 'running'
              ? 'Detener emulación real (Python + Docker)'
              : 'Iniciar emulación real (Python + Docker)'
          }
          className={cn(
            'flex h-6 items-center gap-1 rounded border px-2 text-[11px] font-medium transition disabled:opacity-50',
            emulatorState === 'running'
              ? 'border-green-500/40 bg-green-500/10 text-green-300'
              : 'border-ink-700 bg-ink-950 text-zinc-400 hover:text-zinc-200',
          )}
        >
          <Server
            size={11}
            className={emulatorState === 'running' ? 'text-green-500' : undefined}
          />
          <span className="hidden lg:inline">
            {emulatorBusy
              ? 'Emulando…'
              : emulatorState === 'running'
                ? 'Detener emulación'
                : 'Emular'}
          </span>
        </button>

        <div className="flex items-center gap-0.5 rounded border border-ink-700 bg-ink-950 p-0.5">
          <button
            type="button"
            onClick={() => setTool('select')}
            className={cn(
              'flex h-6 w-6 items-center justify-center rounded-sm transition',
              tool === 'select'
                ? 'bg-ink-800 text-brand-500'
                : 'text-zinc-400 hover:text-zinc-200',
            )}
            title="Seleccionar (Esc)"
          >
            <MousePointer2 size={12} />
          </button>
          <button
            type="button"
            onClick={() => setTool(tool === 'ping' ? 'select' : 'ping')}
            className={cn(
              'flex h-6 items-center gap-1 rounded-sm px-2 text-[11px] font-medium transition',
              tool === 'ping'
                ? 'bg-brand-500 text-white'
                : 'text-zinc-300 hover:bg-ink-800 hover:text-white',
            )}
            title="Enviar Ping / PDU"
          >
            <Crosshair size={12} />
            <span>Ping / PDU</span>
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
            title="Crear zona de subred"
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
            title="Agregar nota / etiqueta al lienzo"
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
                title={`Ráfaga Ping ${n}x`}
              >
                {n}x
              </button>
            ))}
          </div>
        ) : null}

        <button
          type="button"
          onClick={() => setMonitorOpen(!monitorOpen)}
          className={cn(
            'hidden h-7 items-center gap-1.5 rounded border px-2 text-[11px] font-medium transition md:inline-flex',
            monitorOpen
              ? 'border-brand-500 bg-brand-500/10 text-brand-400'
              : 'border-ink-700 bg-ink-950 text-zinc-400 hover:text-zinc-200',
          )}
          title="Monitor de Paquetes y Ping"
        >
          <Activity size={12} />
          <span className="hidden xl:inline">Monitor</span>
          {packetLogsCount > 0 ? (
            <span className="font-mono text-[10px] text-zinc-300">{packetLogsCount}</span>
          ) : null}
        </button>
      </div>

      {/* Derecha: Herramientas, Tema Claro/Oscuro, GitHub y Autoría */}
      <div className="flex items-center gap-0.5">
        <button
          type="button"
          className="icon-btn hidden sm:inline-flex"
          onClick={undo}
          disabled={!canUndo}
          title="Deshacer (Ctrl+Z)"
        >
          <Undo2 size={13} />
        </button>
        <button
          type="button"
          className="icon-btn hidden sm:inline-flex"
          onClick={redo}
          disabled={!canRedo}
          title="Rehacer (Ctrl+Y)"
        >
          <Redo2 size={13} />
        </button>

        <div className="mx-1 hidden h-4 w-px bg-ink-700 sm:block" />

        <button
          type="button"
          className="flex h-7 items-center gap-1 rounded px-2 text-[11px] font-medium text-zinc-400 transition hover:bg-ink-800 hover:text-zinc-100"
          onClick={onOpenVlsm}
          title="Calculadora VLSM / CIDR"
        >
          <Calculator size={13} />
          <span className="hidden xl:inline">VLSM</span>
        </button>
        <button
          type="button"
          className="flex h-7 items-center gap-1 rounded px-2 text-[11px] font-medium text-zinc-400 transition hover:bg-ink-800 hover:text-zinc-100"
          onClick={onOpenCheatsheet}
          title="Cheatsheet"
        >
          <BookOpen size={13} />
          <span className="hidden xl:inline">Cheatsheet</span>
        </button>
        <button
          type="button"
          className="icon-btn"
          onClick={() => saveLocal()}
          title="Guardar en navegador"
        >
          <Save size={13} />
        </button>
        <button
          type="button"
          className="icon-btn"
          onClick={handleExport}
          title="Exportar proyecto JSON"
        >
          <Download size={13} />
        </button>
        <button
          type="button"
          className="icon-btn"
          onClick={() => fileRef.current?.click()}
          title="Importar proyecto JSON"
        >
          <Upload size={13} />
        </button>
        <input
          ref={fileRef}
          type="file"
          accept="application/json,.json"
          className="hidden"
          onChange={(event) => void handleImport(event.target.files?.[0])}
        />

        <div className="mx-1 h-4 w-px bg-ink-700" />

        <button
          type="button"
          className="icon-btn"
          onClick={onToggleTheme}
          title={theme === 'dark' ? 'Cambiar a Modo Claro (Papel Técnico)' : 'Cambiar a Modo Oscuro (Carbon)'}
          aria-label="Cambiar tema"
        >
          {theme === 'dark' ? <Sun size={13} /> : <Moon size={13} />}
        </button>

        <button
          type="button"
          className="icon-btn"
          onClick={onOpenWelcome}
          title="Plantillas e inicio rápido"
        >
          <HelpCircle size={13} />
        </button>

        <a
          href={PROJECT.repo}
          target="_blank"
          rel="noreferrer"
          className="hidden h-7 items-center gap-1.5 rounded px-2 text-[11px] text-zinc-500 transition hover:bg-ink-800 hover:text-zinc-200 2xl:inline-flex"
          title="Repositorio en GitHub"
        >
          <Github size={13} />
          <span className="font-mono text-[10px]">KevinGil12C/network-design</span>
        </a>
        <a
          href={PROJECT.repo}
          target="_blank"
          rel="noreferrer"
          className="icon-btn 2xl:hidden"
          title="GitHub · KevinGil12C/network-design"
        >
          <Github size={13} />
        </a>

        <button
          type="button"
          className="icon-btn"
          onClick={onOpenCredits}
          title="Información y autoría"
        >
          <Info size={13} />
        </button>
      </div>
    </header>
  );
}
