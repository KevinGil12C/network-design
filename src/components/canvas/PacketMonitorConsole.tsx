import { useMemo, useState } from 'react';
import {
  Activity,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Filter,
  Trash2,
  XCircle,
} from 'lucide-react';
import { useNetworkStore } from '../../store/useNetworkStore';
import { cn } from '../ui/primitives';

function formatClock(ts: number): string {
  return new Date(ts).toLocaleTimeString('es-ES', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

export function PacketMonitorConsole() {
  const monitorOpen = useNetworkStore((s) => s.monitorOpen);
  const setMonitorOpen = useNetworkStore((s) => s.setMonitorOpen);
  const packetLogs = useNetworkStore((s) => s.packetLogs);
  const lastBurst = useNetworkStore((s) => s.lastBurst);
  const clearPacketLogs = useNetworkStore((s) => s.clearPacketLogs);
  const [filter, setFilter] = useState<'all' | 'ok' | 'fail'>('all');

  const filtered = useMemo(() => {
    if (filter === 'ok') return packetLogs.filter((e) => e.success);
    if (filter === 'fail') return packetLogs.filter((e) => !e.success);
    return packetLogs;
  }, [packetLogs, filter]);

  const okCount = packetLogs.filter((e) => e.success).length;
  const failCount = packetLogs.length - okCount;

  return (
    <section
      className={cn(
        'z-20 flex shrink-0 flex-col border-t border-ink-700 bg-ink-900 transition-all',
        monitorOpen ? 'h-52' : 'h-7',
      )}
    >
      <div className="flex h-7 shrink-0 items-center gap-2 border-b border-ink-700 px-3">
        <button
          type="button"
          onClick={() => setMonitorOpen(!monitorOpen)}
          className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-zinc-300 hover:text-white"
        >
          <Activity size={12} className="text-brand-500" />
          Monitor de Paquetes y Ping
          {monitorOpen ? <ChevronDown size={12} /> : <ChevronUp size={12} />}
        </button>

        <span className="rounded border border-ink-700 bg-ink-800 px-1.5 py-0.5 font-mono text-[9px] text-zinc-400">
          {packetLogs.length}
        </span>
        {okCount > 0 ? (
          <span className="hidden font-mono text-[10px] text-green-500 sm:inline">
            ✓ {okCount}
          </span>
        ) : null}
        {failCount > 0 ? (
          <span className="hidden font-mono text-[10px] text-red-500 sm:inline">
            ✗ {failCount}
          </span>
        ) : null}

        {lastBurst ? (
          <span className="hidden truncate font-mono text-[10px] text-zinc-400 lg:inline">
            · {lastBurst.summary}
          </span>
        ) : null}

        {monitorOpen ? (
          <div className="ml-auto flex items-center gap-1.5">
            <div className="flex items-center gap-0.5 rounded border border-ink-700 bg-ink-950 p-0.5 text-[10px]">
              <Filter size={10} className="mx-1 text-zinc-500" />
              {(['all', 'ok', 'fail'] as const).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setFilter(mode)}
                  className={cn(
                    'rounded-sm px-1.5 py-0.5 font-medium transition',
                    filter === mode
                      ? 'bg-ink-800 text-white'
                      : 'text-zinc-500 hover:text-zinc-300',
                  )}
                >
                  {mode === 'all' ? 'Todos' : mode === 'ok' ? 'Conectados' : 'Fallidos'}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={clearPacketLogs}
              disabled={packetLogs.length === 0}
              className="flex items-center gap-1 rounded border border-ink-700 bg-ink-800 px-2 py-0.5 text-[10px] text-zinc-400 hover:text-white disabled:opacity-40"
              title="Limpiar registro"
            >
              <Trash2 size={10} />
              Limpiar
            </button>
          </div>
        ) : null}
      </div>

      {monitorOpen ? (
        <div className="min-h-0 flex-1 overflow-auto font-mono text-[10px]">
          {filtered.length === 0 ? (
            <div className="flex h-full items-center justify-center text-slate-500">
              Sin tráfico registrado aún. Ejecuta un Ping, consulta SQL, correo SMTP/IMAP, FTP o Navegador Web.
            </div>
          ) : (
            <table className="w-full border-collapse text-left">
              <thead className="sticky top-0 bg-ink-900/95 text-[9px] uppercase tracking-wider text-slate-500">
                <tr className="border-b border-ink-800">
                  <th className="px-3 py-1.5">Hora</th>
                  <th className="px-2 py-1.5">Origen (IP / Subred)</th>
                  <th className="px-2 py-1.5">Destino (IP / Subred)</th>
                  <th className="px-2 py-1.5">Protocolo / Puerto</th>
                  <th className="px-2 py-1.5">Saltos</th>
                  <th className="px-2 py-1.5">Latencia</th>
                  <th className="px-3 py-1.5">Estado</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((entry) => (
                  <tr
                    key={entry.id}
                    className={cn(
                      'border-b border-ink-800/60 transition hover:bg-ink-900/60',
                      !entry.success && 'bg-red-500/[0.03]',
                    )}
                    title={entry.detail}
                  >
                    <td className="whitespace-nowrap px-3 py-1 text-slate-500">
                      {formatClock(entry.timestamp)}
                    </td>
                    <td className="whitespace-nowrap px-2 py-1 text-slate-300">
                      <span className="font-semibold text-white">{entry.sourceName}</span>{' '}
                      <span className="text-brand-300">{entry.sourceIp}</span>{' '}
                      <span className="text-slate-500">({entry.sourceSubnet})</span>
                    </td>
                    <td className="whitespace-nowrap px-2 py-1 text-slate-300">
                      <span className="font-semibold text-white">{entry.targetName}</span>{' '}
                      <span className="text-brand-300">{entry.targetIp}</span>{' '}
                      <span className="text-slate-500">({entry.targetSubnet})</span>
                    </td>
                    <td className="whitespace-nowrap px-2 py-1">
                      <span className="rounded border border-ink-700 bg-ink-900 px-1.5 py-0.5 text-brand-200">
                        {entry.protocolLabel}
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-2 py-1 text-slate-400">{entry.hops}</td>
                    <td className="whitespace-nowrap px-2 py-1 text-slate-300">
                      {entry.latencyMs !== undefined ? `${entry.latencyMs} ms` : '—'}
                    </td>
                    <td className="px-3 py-1">
                      <span
                        className={cn(
                          'inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[9.5px] font-bold',
                          entry.success
                            ? 'bg-emerald-500/15 text-emerald-300'
                            : 'bg-red-500/15 text-red-300',
                        )}
                      >
                        {entry.success ? <CheckCircle2 size={10} /> : <XCircle size={10} />}
                        {entry.statusLabel}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      ) : null}
    </section>
  );
}
