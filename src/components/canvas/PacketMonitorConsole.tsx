import { useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Filter,
  Layers,
  Network,
  ScrollText,
  Trash2,
  XCircle,
} from 'lucide-react';
import { useI18n } from '../../i18n';
import { useNetworkStore } from '../../store/useNetworkStore';
import { PcapViewer } from '../tools/PcapViewer';
import { PduSimulationModal } from '../tools/PduSimulationModal';
import { Badge, cn } from '../ui/primitives';

type MonitorTab = 'packets' | 'syslog' | 'alerts';
type SeverityFilter = 'all' | 'info' | 'warning' | 'error';

function formatClock(ts: number): string {
  return new Date(ts).toLocaleTimeString('es-ES', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

const SEVERITY_TONE = {
  info: 'brand',
  warning: 'warn',
  error: 'danger',
} as const;

const SEVERITY_LABEL_KEY = {
  info: 'monitor.severityLabel.info',
  warning: 'monitor.severityLabel.warning',
  error: 'monitor.severityLabel.error',
} as const;

export function PacketMonitorConsole() {
  const { t } = useI18n();
  const monitorOpen = useNetworkStore((s) => s.monitorOpen);
  const setMonitorOpen = useNetworkStore((s) => s.setMonitorOpen);
  const packetLogs = useNetworkStore((s) => s.packetLogs);
  const lastBurst = useNetworkStore((s) => s.lastBurst);
  const simPackets = useNetworkStore((s) => s.simPackets);
  const clearPacketLogs = useNetworkStore((s) => s.clearPacketLogs);
  const syslogEvents = useNetworkStore((s) => s.syslogEvents);
  const clearSyslogEvents = useNetworkStore((s) => s.clearSyslogEvents);
  const refreshAlerts = useNetworkStore((s) => s.refreshAlerts);
  const [tab, setTab] = useState<MonitorTab>('packets');
  const [filter, setFilter] = useState<'all' | 'ok' | 'fail'>('all');
  const [severity, setSeverity] = useState<SeverityFilter>('all');
  const [source, setSource] = useState('all');
  const [query, setQuery] = useState('');
  const [pcapOpen, setPcapOpen] = useState(false);
  const [pduOpen, setPduOpen] = useState(false);

  const bursts = useMemo(() => (lastBurst ? [lastBurst] : []), [lastBurst]);

  const filteredPackets = useMemo(() => {
    if (filter === 'ok') return packetLogs.filter((entry) => entry.success);
    if (filter === 'fail') return packetLogs.filter((entry) => !entry.success);
    return packetLogs;
  }, [packetLogs, filter]);

  const syslogSources = useMemo(
    () => Array.from(new Set(syslogEvents.map((entry) => entry.source))).sort(),
    [syslogEvents],
  );

  const filteredEvents = useMemo(() => {
    const term = query.trim().toLowerCase();
    return syslogEvents.filter((entry) => {
      if (tab === 'alerts' && entry.severity === 'info') return false;
      if (severity !== 'all' && entry.severity !== severity) return false;
      if (source !== 'all' && entry.source !== source) return false;
      if (!term) return true;
      return `${entry.source} ${entry.message}`.toLowerCase().includes(term);
    });
  }, [syslogEvents, tab, severity, source, query]);

  const okCount = packetLogs.filter((entry) => entry.success).length;
  const failCount = packetLogs.length - okCount;
  const alertCount = syslogEvents.filter((entry) => entry.severity !== 'info').length;
  const currentCount = tab === 'packets' ? packetLogs.length : filteredEvents.length;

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
          {t('monitor.title')}
          {monitorOpen ? <ChevronDown size={12} /> : <ChevronUp size={12} />}
        </button>

        {monitorOpen ? (
          <div className="flex items-center gap-0.5 rounded border border-ink-700 bg-ink-950 p-0.5 text-[10px]">
            {(
              [
                {
                  id: 'packets' as MonitorTab,
                  label: t('monitor.tab.packets'),
                  icon: Activity,
                },
                {
                  id: 'syslog' as MonitorTab,
                  label: t('monitor.tab.syslog'),
                  icon: ScrollText,
                },
                {
                  id: 'alerts' as MonitorTab,
                  label: t('monitor.tab.alerts'),
                  icon: AlertTriangle,
                },
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={cn(
                  'flex items-center gap-1 rounded-sm px-1.5 py-0.5 font-medium transition',
                  tab === item.id ? 'bg-ink-800 text-white' : 'text-zinc-500 hover:text-zinc-300',
                )}
              >
                <item.icon size={10} />
                {item.label}
              </button>
            ))}
          </div>
        ) : null}

        <span className="rounded border border-ink-700 bg-ink-800 px-1.5 py-0.5 font-mono text-[9px] text-zinc-400">
          {currentCount}
        </span>
        {tab === 'packets' && okCount > 0 ? (
          <span className="hidden font-mono text-[10px] text-green-500 sm:inline">✓ {okCount}</span>
        ) : null}
        {tab === 'packets' && failCount > 0 ? (
          <span className="hidden font-mono text-[10px] text-red-500 sm:inline">✗ {failCount}</span>
        ) : null}
        {tab === 'alerts' && alertCount > 0 ? (
          <span className="hidden font-mono text-[10px] text-yellow-500 sm:inline">
            ! {alertCount}
          </span>
        ) : null}

        {tab === 'packets' && lastBurst ? (
          <span className="hidden truncate font-mono text-[10px] text-zinc-400 lg:inline">
            · {lastBurst.summary}
          </span>
        ) : null}

        {monitorOpen ? (
          <div className="ml-auto flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setPduOpen(true)}
              className="flex items-center gap-1 rounded border border-ink-700 bg-ink-800 px-2 py-0.5 text-[10px] text-zinc-400 hover:text-white"
              title="Simulación PDU paso a paso e inspector OSI"
            >
              <Layers size={10} />
              PDU
            </button>
            <button
              type="button"
              onClick={() => setPcapOpen(true)}
              className="flex items-center gap-1 rounded border border-ink-700 bg-ink-800 px-2 py-0.5 text-[10px] text-zinc-400 hover:text-white"
              title={t('monitor.pcap.title')}
            >
              <Network size={10} />
              PCAP
            </button>
            {tab === 'packets' ? (
              <div className="flex items-center gap-0.5 rounded border border-ink-700 bg-ink-950 p-0.5 text-[10px]">
                <Filter size={10} className="mx-1 text-zinc-500" />
                {(['all', 'ok', 'fail'] as const).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setFilter(mode)}
                    className={cn(
                      'rounded-sm px-1.5 py-0.5 font-medium transition',
                      filter === mode ? 'bg-ink-800 text-white' : 'text-zinc-500 hover:text-zinc-300',
                    )}
                  >
                    {mode === 'all'
                      ? t('monitor.filter.all')
                      : mode === 'ok'
                        ? t('monitor.filter.connected')
                        : t('monitor.filter.failed')}
                  </button>
                ))}
              </div>
            ) : (
              <>
                <select
                  value={severity}
                  onChange={(event) => setSeverity(event.target.value as SeverityFilter)}
                  className="h-5 rounded border border-ink-700 bg-ink-950 px-1 text-[10px] text-zinc-300"
                  aria-label={t('monitor.severity.aria')}
                >
                  <option value="all">{t('monitor.severity.all')}</option>
                  <option value="error">{t('monitor.severity.error')}</option>
                  <option value="warning">{t('monitor.severity.warning')}</option>
                  <option value="info">{t('monitor.severity.info')}</option>
                </select>
                <select
                  value={source}
                  onChange={(event) => setSource(event.target.value)}
                  className="h-5 max-w-[140px] rounded border border-ink-700 bg-ink-950 px-1 text-[10px] text-zinc-300"
                  aria-label={t('monitor.source.aria')}
                >
                  <option value="all">{t('monitor.source.all')}</option>
                  {syslogSources.map((item) => (
                    <option key={item} value={item}>
                      {item}
                    </option>
                  ))}
                </select>
                <input
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder={t('monitor.search')}
                  className="h-5 w-32 rounded border border-ink-700 bg-ink-950 px-2 text-[10px] text-zinc-300 placeholder:text-zinc-600"
                />
                <button
                  type="button"
                  onClick={() => {
                    refreshAlerts();
                  }}
                  className="rounded border border-ink-700 bg-ink-800 px-2 py-0.5 text-[10px] text-zinc-400 hover:text-white"
                >
                  {t('monitor.refresh')}
                </button>
              </>
            )}
            <button
              type="button"
              onClick={() => {
                if (tab === 'packets') clearPacketLogs();
                else clearSyslogEvents();
              }}
              disabled={tab === 'packets' ? packetLogs.length === 0 : syslogEvents.length === 0}
              className="flex items-center gap-1 rounded border border-ink-700 bg-ink-800 px-2 py-0.5 text-[10px] text-zinc-400 hover:text-white disabled:opacity-40"
              title={t('monitor.clear.title')}
            >
              <Trash2 size={10} />
              {t('monitor.clear')}
            </button>
          </div>
        ) : null}
      </div>

      {monitorOpen ? (
        <div className="min-h-0 flex-1 overflow-auto font-mono text-[10px]">
          {tab === 'packets' ? (
            filteredPackets.length === 0 ? (
              <div className="flex h-full items-center justify-center text-slate-500">
                {t('monitor.empty.packets')}
              </div>
            ) : (
              <table className="w-full border-collapse text-left">
                <thead className="sticky top-0 bg-ink-900/95 text-[9px] uppercase tracking-wider text-slate-500">
                  <tr className="border-b border-ink-800">
                    <th className="px-3 py-1.5">{t('monitor.column.time')}</th>
                    <th className="px-2 py-1.5">{t('monitor.column.sourceFull')}</th>
                    <th className="px-2 py-1.5">{t('monitor.column.destination')}</th>
                    <th className="px-2 py-1.5">{t('monitor.column.protocol')}</th>
                    <th className="px-2 py-1.5">{t('monitor.column.hops')}</th>
                    <th className="px-2 py-1.5">{t('monitor.column.latency')}</th>
                    <th className="px-3 py-1.5">{t('monitor.column.status')}</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredPackets.map((entry) => (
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
            )
          ) : filteredEvents.length === 0 ? (
            <div className="flex h-full items-center justify-center text-slate-500">
              {tab === 'alerts' ? t('monitor.empty.alerts') : t('monitor.empty.syslog')}
            </div>
          ) : (
            <table className="w-full border-collapse text-left">
              <thead className="sticky top-0 bg-ink-900/95 text-[9px] uppercase tracking-wider text-slate-500">
                <tr className="border-b border-ink-800">
                  <th className="px-3 py-1.5">{t('monitor.column.time')}</th>
                  <th className="px-2 py-1.5">{t('monitor.column.severity')}</th>
                  <th className="px-2 py-1.5">{t('monitor.column.source')}</th>
                  <th className="px-3 py-1.5">{t('monitor.column.message')}</th>
                </tr>
              </thead>
              <tbody>
                {filteredEvents.map((entry) => (
                  <tr
                    key={entry.id}
                    className={cn(
                      'border-b border-ink-800/60 transition hover:bg-ink-900/60',
                      entry.severity === 'error' && 'bg-red-500/[0.03]',
                      entry.severity === 'warning' && 'bg-yellow-500/[0.02]',
                    )}
                  >
                    <td className="whitespace-nowrap px-3 py-1 text-slate-500">
                      {formatClock(entry.timestamp)}
                    </td>
                    <td className="px-2 py-1">
                      <Badge tone={SEVERITY_TONE[entry.severity]}>
                        {t(SEVERITY_LABEL_KEY[entry.severity])}
                      </Badge>
                    </td>
                    <td className="whitespace-nowrap px-2 py-1 text-brand-200">{entry.source}</td>
                    <td className="px-3 py-1 text-slate-300">{entry.message}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      ) : null}
      <PcapViewer
        open={pcapOpen}
        onClose={() => setPcapOpen(false)}
        source={{ logs: packetLogs, packets: simPackets, bursts }}
      />
      <PduSimulationModal open={pduOpen} onClose={() => setPduOpen(false)} />
    </section>
  );
}
