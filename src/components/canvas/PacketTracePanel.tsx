import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeftRight,
  ArrowRight,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  X,
  XCircle,
} from 'lucide-react';
import type { PacketResult, TraceLayer } from '../../types/network';
import { Button, cn } from '../ui/primitives';

const LAYER_COLOR: Record<TraceLayer, string> = {
  L1: '#38bdf8',
  L2: '#a855f7',
  L3: '#06b6d4',
  L4: '#f59e0b',
};

const LAYER_LABEL: Record<TraceLayer, string> = {
  L1: 'Física',
  L2: 'Enlace',
  L3: 'Red',
  L4: 'Transporte',
};

export function PacketTracePanel({
  result,
  onClose,
  stepMode,
}: {
  result: PacketResult;
  onClose: () => void;
  stepMode: boolean;
}) {
  const [index, setIndex] = useState(stepMode ? 0 : result.steps.length - 1);

  useEffect(() => {
    setIndex(stepMode ? 0 : result.steps.length - 1);
  }, [result, stepMode]);

  const visible = useMemo(
    () => (stepMode ? result.steps.slice(0, index + 1) : result.steps),
    [result.steps, index, stepMode],
  );
  const progress = result.steps.length
    ? ((visible.length / result.steps.length) * 100).toFixed(0)
    : '0';

  return (
    <div className="pointer-events-auto w-[410px] max-w-[calc(100vw-2rem)] overflow-hidden rounded-md border border-ink-700 bg-ink-900 shadow-panel animate-floatIn">
      <div className="flex items-center gap-2 border-b border-ink-700 bg-ink-900 px-3 py-2">
        {result.success ? (
          <CheckCircle2 size={15} className="text-green-500" />
        ) : (
          <XCircle size={15} className="text-red-500" />
        )}
        <div className="min-w-0 flex-1">
          <p className="text-xs font-semibold text-white">
            {result.success ? 'PDU entregada correctamente' : 'PDU descartada'}
          </p>
          <p className="truncate font-mono text-[10px] text-zinc-500">
            {result.protocol} · {result.steps.length} eventos · RTT {result.rttMs ?? '—'} ms
          </p>
        </div>
        {result.natTranslations?.length ? (
          <span className="shrink-0 rounded bg-cyan-500/15 px-1.5 py-0.5 font-mono text-[9px] font-bold text-cyan-300">
            NAT
          </span>
        ) : null}
        <button className="icon-btn" onClick={onClose} aria-label="Cerrar traza">
          <X size={14} />
        </button>
      </div>

      {!result.success && result.diagnosis ? (
        <div className="border-b border-red-500/20 bg-red-500/5 px-4 py-2.5">
          <p className="flex items-start gap-1.5 text-[11px] leading-snug text-red-300">
            <AlertTriangle size={13} className="mt-0.5 shrink-0" />
            <span>{result.diagnosis}</span>
          </p>
        </div>
      ) : null}

      {result.natTranslations?.length ? (
        <div className="border-b border-cyan-500/20 bg-cyan-500/5 px-3 py-2">
          <div className="mb-1.5 flex items-center gap-1.5">
            <ArrowLeftRight size={12} className="shrink-0 text-cyan-400" />
            <span className="text-[10px] font-semibold uppercase tracking-wide text-cyan-300">
              Traducciones NAT / PAT
            </span>
            <span className="ml-auto font-mono text-[9px] text-slate-500">
              {result.natTranslations.length}
            </span>
          </div>
          <div className="space-y-1">
            {result.natTranslations.map((nat, natIndex) => (
              <div
                key={`${nat.deviceId}-${natIndex}`}
                className="flex items-center gap-2 rounded border border-cyan-500/15 bg-ink-900/70 px-2 py-1.5 font-mono text-[10px]"
              >
                <span className="shrink-0 rounded bg-cyan-500/15 px-1 py-0.5 text-[8px] font-bold text-cyan-300">
                  {nat.direction === 'snat' ? 'SNAT' : 'DNAT'}
                  {nat.ruleType === 'pat' ? '+PAT' : ''}
                </span>
                <span className="min-w-0 truncate text-slate-500" title={nat.deviceName}>
                  {nat.deviceName}
                </span>
                <span className="ml-auto flex shrink-0 items-center gap-1 whitespace-nowrap text-slate-300">
                  <span>
                    {nat.originalIp}
                    {nat.originalPort ? `:${nat.originalPort}` : ''}
                  </span>
                  <ArrowRight size={10} className="text-cyan-500" />
                  <span className="text-cyan-300">
                    {nat.translatedIp}
                    {nat.translatedPort ? `:${nat.translatedPort}` : ''}
                  </span>
                </span>
              </div>
            ))}
          </div>
        </div>
      ) : null}

      <div className="h-1 w-full bg-ink-800">
        <div
          className={cn('h-full transition-all', result.success ? 'bg-emerald-500' : 'bg-red-500')}
          style={{ width: `${progress}%` }}
        />
      </div>

      <div className="max-h-[42vh] space-y-1.5 overflow-y-auto p-3">
        {visible.map((step, stepIndex) => (
          <div
            key={step.id}
            className={cn(
              'rounded-lg border px-2.5 py-2',
              step.status === 'drop'
                ? 'border-red-500/30 bg-red-500/5'
                : step.status === 'warn'
                  ? 'border-amber-500/25 bg-amber-500/5'
                  : 'border-ink-700/70 bg-ink-900/60',
            )}
          >
            <div className="flex items-center gap-2">
              <span
                className="rounded px-1.5 py-0.5 text-[9px] font-bold"
                style={{ backgroundColor: `${LAYER_COLOR[step.layer]}22`, color: LAYER_COLOR[step.layer] }}
              >
                {step.layer} · {LAYER_LABEL[step.layer]}
              </span>
              <span className="min-w-0 flex-1 truncate text-[11px] font-semibold text-slate-200">
                {step.title}
              </span>
              <span className="text-[9px] text-slate-600">#{stepIndex + 1}</span>
              {step.status === 'drop' ? <XCircle size={12} className="text-red-400" /> : null}
              {step.status === 'warn' ? <AlertTriangle size={12} className="text-amber-400" /> : null}
            </div>
            <p className="mt-1 text-[10.5px] leading-snug text-slate-400">{step.detail}</p>
          </div>
        ))}
      </div>

      {stepMode ? (
        <div className="flex items-center justify-between gap-2 border-t border-ink-700/70 px-3 py-2">
          <Button
            variant="ghost"
            disabled={index === 0}
            onClick={() => setIndex((value) => Math.max(0, value - 1))}
          >
            <ChevronLeft size={14} />
            Anterior
          </Button>
          <span className="font-mono text-[10px] text-slate-500">
            {index + 1} / {result.steps.length}
          </span>
          <Button
            variant="primary"
            disabled={index >= result.steps.length - 1}
            onClick={() => setIndex((value) => Math.min(result.steps.length - 1, value + 1))}
          >
            Siguiente
            <ChevronRight size={14} />
          </Button>
        </div>
      ) : (
        <div className="flex items-center justify-between border-t border-ink-700/70 px-3 py-2">
          <span className="text-[10px] text-slate-500">
            Ruta: {result.pathDeviceIds.length} equipos · {result.pathLinkIds.length} enlaces
          </span>
          <Button variant="ghost" onClick={onClose}>
            Cerrar
          </Button>
        </div>
      )}
    </div>
  );
}
