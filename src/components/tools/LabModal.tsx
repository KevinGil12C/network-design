import { useMemo, useState } from 'react';
import {
  Check,
  Circle,
  GraduationCap,
  Lightbulb,
  Play,
  RotateCcw,
  Trophy,
} from 'lucide-react';
import { LAB_SCENARIOS } from '../../data/labs';
import { evaluateLab } from '../../engine/labEngine';
import { useNetworkStore } from '../../store/useNetworkStore';
import { Badge, Button, Modal, ProgressBar, cn } from '../ui/primitives';

const DIFFICULTY_TONE = {
  Básico: 'ok',
  Intermedio: 'brand',
  Avanzado: 'warn',
} as const;

export function LabModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const devices = useNetworkStore((s) => s.devices);
  const links = useNetworkStore((s) => s.links);
  const zones = useNetworkStore((s) => s.zones);
  const activeLabId = useNetworkStore((s) => s.activeLabId);
  const loadLab = useNetworkStore((s) => s.loadLab);
  const loadLabSolution = useNetworkStore((s) => s.loadLabSolution);
  const resetLab = useNetworkStore((s) => s.resetLab);
  const setActiveLab = useNetworkStore((s) => s.setActiveLab);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [showHints, setShowHints] = useState(false);

  const scenario =
    LAB_SCENARIOS.find((item) => item.id === selectedId) ??
    LAB_SCENARIOS.find((item) => item.id === activeLabId) ??
    LAB_SCENARIOS[0];
  const result = useMemo(
    () => evaluateLab(scenario, devices, links, zones),
    [scenario, devices, links, zones],
  );
  const completed = new Set(result.completed);

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Laboratorios"
      subtitle="Objetivos verificables sobre la topología actual"
      icon={GraduationCap}
      size="lg"
      footer={
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="font-mono text-[10px] text-zinc-500">
            {result.completed.length}/{result.total} · {result.score}%
          </span>
          <div className="flex flex-wrap gap-1.5">
            <Button
              variant="ghost"
              onClick={() => {
                resetLab(scenario.id);
                setShowHints(false);
              }}
            >
              <RotateCcw size={12} />
              Reiniciar
            </Button>
            <Button variant="secondary" onClick={() => setShowHints(true)} disabled={showHints}>
              <Lightbulb size={12} />
              Ver pistas
            </Button>
            <Button variant="secondary" onClick={() => loadLab(scenario.id)}>
              <Play size={12} />
              Cargar laboratorio
            </Button>
            <Button
              variant="primary"
              onClick={() => {
                loadLabSolution();
                onClose();
              }}
              disabled={!showHints}
              title={showHints ? 'Cargar solución de referencia' : 'Primero abre las pistas'}
            >
              <Trophy size={12} />
              Cargar solución
            </Button>
          </div>
        </div>
      }
    >
      <div className="space-y-4 p-4">
        <div className="grid gap-1.5 sm:grid-cols-2 lg:grid-cols-3">
          {LAB_SCENARIOS.map((item) => {
            const isActive = item.id === scenario.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setSelectedId(item.id);
                  setActiveLab(item.id);
                  setShowHints(false);
                }}
                className={cn(
                  'rounded border px-2.5 py-2 text-left transition',
                  isActive
                    ? 'border-brand-500 bg-ink-800'
                    : 'border-ink-700 bg-ink-950 hover:bg-ink-800',
                )}
              >
                <span className="block truncate text-[11px] font-medium text-zinc-100">
                  {item.title}
                </span>
                <span className="mt-0.5 block truncate text-[10px] text-zinc-500">
                  {item.subtitle}
                </span>
              </button>
            );
          })}
        </div>

        <div className="rounded border border-ink-700 bg-ink-950 p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <h3 className="text-sm font-semibold text-white">{scenario.title}</h3>
              <Badge tone={DIFFICULTY_TONE[scenario.difficulty]}>{scenario.difficulty}</Badge>
              <Badge tone="neutral">{scenario.duration}</Badge>
            </div>
            {result.passed ? <Badge tone="ok">Completado</Badge> : null}
          </div>
          <p className="mt-1 text-[11px] text-zinc-500">{scenario.subtitle}</p>
          <div className="mt-3">
            <ProgressBar value={result.score} tone={result.passed ? 'ok' : 'brand'} />
          </div>
        </div>

        <ol className="space-y-2">
          {scenario.objectives.map((objective, index) => {
            const done = completed.has(objective.id);
            return (
              <li
                key={objective.id}
                className={cn(
                  'flex gap-2 rounded border px-3 py-2',
                  done ? 'border-green-500/30 bg-green-500/5' : 'border-ink-700 bg-ink-950',
                )}
              >
                <span
                  className={cn(
                    'mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border',
                    done
                      ? 'border-green-500 bg-green-500/15 text-green-500'
                      : 'border-ink-600 text-zinc-600',
                  )}
                >
                  {done ? <Check size={10} /> : <Circle size={7} />}
                </span>
                <div className="min-w-0">
                  <p
                    className={cn(
                      'text-[11px] font-medium',
                      done ? 'text-zinc-500 line-through' : 'text-zinc-100',
                    )}
                  >
                    {index + 1}. {objective.title}
                  </p>
                  <p className="mt-0.5 text-[10px] leading-snug text-zinc-500">
                    {objective.description}
                  </p>
                  {showHints && objective.hint ? (
                    <p className="mt-1 text-[10px] leading-snug text-yellow-500/80">
                      Pista: {objective.hint}
                    </p>
                  ) : null}
                </div>
              </li>
            );
          })}
        </ol>

        {showHints ? (
          <div className="rounded border border-yellow-500/25 bg-yellow-500/5 p-3">
            <p className="flex items-center gap-1.5 text-[11px] font-semibold text-yellow-500">
              <Lightbulb size={12} />
              Pistas del laboratorio
            </p>
            <ul className="mt-1.5 space-y-1 text-[10.5px] leading-snug text-zinc-400">
              {scenario.hints.map((hint) => (
                <li key={hint}>- {hint}</li>
              ))}
            </ul>
          </div>
        ) : null}
      </div>
    </Modal>
  );
}
