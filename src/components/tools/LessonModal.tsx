import { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  CheckCircle2,
  ExternalLink,
  HelpCircle,
  Layers,
  Lightbulb,
  Play,
  RotateCcw,
  Trophy,
  XCircle,
} from 'lucide-react';
import { getLabScenario } from '../../data/labs';
import { loadLessonsBySubject } from '../../data/lessonsLoader';
import {
  SUBJECT_METADATA,
  evaluateGuidedActivity,
  evaluateLessonLab,
  evaluateReviewQuestions,
  type LessonDefinition,
  type LessonSubject,
} from '../../engine/lessonEngine';
import { useNetworkStore } from '../../store/useNetworkStore';
import { sanitizeHtml } from '../../utils/sanitizeHtml';
import { Badge, Button, Modal, ProgressBar, cn } from '../ui/primitives';

type LessonTab = 'theory' | 'lab' | 'review';

const IMPLEMENTATION_TONE = {
  'real-emulation': 'ok',
  simulation: 'brand',
  'didactic-simulation': 'warn',
  'guided-activity': 'neutral',
} as const;

export function LessonModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const devices = useNetworkStore((s) => s.devices);
  const links = useNetworkStore((s) => s.links);
  const zones = useNetworkStore((s) => s.zones);
  const loadLab = useNetworkStore((s) => s.loadLab);
  const loadLabSolution = useNetworkStore((s) => s.loadLabSolution);
  const resetLab = useNetworkStore((s) => s.resetLab);

  const [subject, setSubject] = useState<LessonSubject>('B');
  const [lessons, setLessons] = useState<LessonDefinition[]>([]);
  const [loading, setLoading] = useState(false);
  const [selectedLessonId, setSelectedLessonId] = useState<string | null>(null);
  const [tab, setTab] = useState<LessonTab>('theory');
  const [showHints, setShowHints] = useState(false);

  const [guidedAnswers, setGuidedAnswers] = useState<Record<string, string | number>>({});
  const [guidedChecked, setGuidedChecked] = useState(false);
  const [reviewAnswers, setReviewAnswers] = useState<Record<string, number>>({});
  const [reviewChecked, setReviewChecked] = useState(false);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setLoading(true);
    loadLessonsBySubject(subject)
      .then((items) => {
        if (cancelled) return;
        setLessons(items);
        setSelectedLessonId((prev) =>
          prev && items.some((l) => l.id === prev) ? prev : (items[0]?.id ?? null),
        );
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open, subject]);

  const lesson = useMemo(
    () => lessons.find((item) => item.id === selectedLessonId) ?? lessons[0] ?? null,
    [lessons, selectedLessonId],
  );

  const scenario = useMemo(
    () => (lesson?.labScenarioId ? getLabScenario(lesson.labScenarioId) : undefined),
    [lesson],
  );

  const labEvaluation = useMemo(() => {
    if (!scenario) return null;
    return evaluateLessonLab(scenario, devices, links, zones);
  }, [scenario, devices, links, zones]);

  const guidedEvaluation = useMemo(() => {
    if (!lesson?.guidedActivity || !guidedChecked) return null;
    return evaluateGuidedActivity(lesson.guidedActivity.tasks, guidedAnswers);
  }, [lesson, guidedAnswers, guidedChecked]);

  const reviewEvaluation = useMemo(() => {
    if (!lesson || !reviewChecked) return null;
    return evaluateReviewQuestions(lesson.reviewQuestions, reviewAnswers);
  }, [lesson, reviewAnswers, reviewChecked]);

  const handleSelectLesson = (id: string) => {
    setSelectedLessonId(id);
    setShowHints(false);
    setGuidedAnswers({});
    setGuidedChecked(false);
    setReviewAnswers({});
    setReviewChecked(false);
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Lecciones y minilaboratorios"
      subtitle="Teoría, ejemplos paso a paso, diagramas y evaluación automática por materia"
      icon={BookOpen}
      size="xl"
    >
      <div className="space-y-4 p-4">
        <div
          role="tablist"
          aria-label="Materias del laboratorio"
          className="flex flex-wrap gap-1.5 border-b border-ink-800 pb-3"
        >
          {SUBJECT_METADATA.map((meta) => (
            <button
              key={meta.id}
              type="button"
              role="tab"
              aria-selected={subject === meta.id}
              onClick={() => {
                setSubject(meta.id);
                setShowHints(false);
              }}
              className={cn(
                'rounded border px-2.5 py-1.5 text-left text-[11px] font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500',
                subject === meta.id
                  ? 'border-brand-500 bg-ink-800 text-zinc-100'
                  : 'border-ink-700 bg-ink-950 text-zinc-400 hover:bg-ink-800 hover:text-zinc-200',
              )}
            >
              {meta.title}
            </button>
          ))}
        </div>

        {loading ? (
          <div role="status" aria-live="polite" className="rounded border border-ink-800 bg-ink-950 p-6 text-center text-xs text-zinc-400">
            Cargando lecciones de la materia {subject}...
          </div>
        ) : lessons.length === 0 ? (
          <div className="rounded border border-ink-800 bg-ink-950 p-6 text-center text-xs text-zinc-400">
            Aún no hay lecciones publicadas en esta materia. Consulta la matriz de cobertura para el plan de fases.
          </div>
        ) : (
          <div className="grid gap-4 lg:grid-cols-[240px_1fr]">
            <aside aria-label="Lista de lecciones" className="space-y-1.5">
              {lessons.map((item) => {
                const active = item.id === lesson?.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    aria-current={active ? 'page' : undefined}
                    onClick={() => handleSelectLesson(item.id)}
                    className={cn(
                      'w-full rounded border px-2.5 py-2 text-left transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500',
                      active
                        ? 'border-brand-500 bg-ink-800'
                        : 'border-ink-700 bg-ink-950 hover:bg-ink-800',
                    )}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="font-mono text-[10px] font-semibold text-brand-400">
                        {item.id}
                      </span>
                      <Badge tone={IMPLEMENTATION_TONE[item.implementationLevel]}>
                        {item.support}
                      </Badge>
                    </div>
                    <span className="mt-0.5 block text-[11px] font-medium text-zinc-100">
                      {item.title}
                    </span>
                    <span className="mt-0.5 block truncate text-[10px] text-zinc-500">
                      {item.implementationLabel}
                    </span>
                  </button>
                );
              })}
            </aside>

            {lesson ? (
              <div className="space-y-4">
                <div className="rounded border border-ink-700 bg-ink-950 p-3">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs font-semibold text-brand-400">
                          {lesson.id}
                        </span>
                        <h3 className="text-sm font-semibold text-zinc-100">{lesson.title}</h3>
                      </div>
                      <p className="mt-0.5 text-[11px] text-zinc-400">{lesson.subtitle}</p>
                    </div>
                    <Badge tone={IMPLEMENTATION_TONE[lesson.implementationLevel]}>
                      {lesson.implementationLabel}
                    </Badge>
                  </div>

                  <div role="tablist" aria-label="Secciones de la lección" className="mt-3 flex flex-wrap gap-1.5">
                    {(
                      [
                        ['theory', 'Teoría, ejemplo y diagrama'],
                        ['lab', 'Minilaboratorio evaluable'],
                        ['review', 'Errores, repaso y fuentes'],
                      ] as const
                    ).map(([key, label]) => (
                      <button
                        key={key}
                        type="button"
                        role="tab"
                        aria-selected={tab === key}
                        onClick={() => setTab(key)}
                        className={cn(
                          'rounded px-2.5 py-1 text-[11px] font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500',
                          tab === key
                            ? 'bg-brand-600 text-white'
                            : 'bg-ink-800 text-zinc-400 hover:text-zinc-100',
                        )}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>

                {tab === 'theory' ? (
                  <div className="space-y-4">
                    <div className="grid gap-3 md:grid-cols-2">
                      <div className="rounded border border-ink-800 bg-ink-950 p-3">
                        <h4 className="text-[11px] font-semibold uppercase tracking-wide text-zinc-300">
                          Objetivos
                        </h4>
                        <ul className="mt-1.5 list-disc space-y-1 pl-4 text-[11px] text-zinc-300">
                          {lesson.objectives.map((obj) => (
                            <li key={obj}>{obj}</li>
                          ))}
                        </ul>
                      </div>
                      <div className="rounded border border-ink-800 bg-ink-950 p-3">
                        <h4 className="text-[11px] font-semibold uppercase tracking-wide text-zinc-300">
                          Conocimientos previos
                        </h4>
                        <ul className="mt-1.5 list-disc space-y-1 pl-4 text-[11px] text-zinc-400">
                          {lesson.prerequisites.map((pre) => (
                            <li key={pre}>{pre}</li>
                          ))}
                        </ul>
                      </div>
                    </div>

                    <div className="space-y-2.5">
                      {lesson.theory.map((section) => (
                        <div
                          key={section.title}
                          className="rounded border border-ink-800 bg-ink-950 p-3"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <h4 className="text-xs font-semibold text-zinc-100">{section.title}</h4>
                            <Badge tone="neutral">{section.level}</Badge>
                          </div>
                          <p className="mt-1.5 text-[11px] leading-relaxed text-zinc-300">
                            {section.body}
                          </p>
                          {section.keyPoints && section.keyPoints.length > 0 ? (
                            <ul className="mt-2 list-disc space-y-0.5 pl-4 text-[11px] text-zinc-400">
                              {section.keyPoints.map((kp) => (
                                <li key={kp}>{kp}</li>
                              ))}
                            </ul>
                          ) : null}
                        </div>
                      ))}
                    </div>

                    <div className="rounded border border-ink-700 bg-ink-950 p-3">
                      <div className="flex items-center gap-1.5 text-xs font-semibold text-zinc-100">
                        <Layers size={14} className="text-brand-400" />
                        Ejemplo resuelto: {lesson.workedExample.title}
                      </div>
                      <p className="mt-1 text-[11px] text-zinc-400">
                        {lesson.workedExample.statement}
                      </p>
                      <div className="mt-2.5 space-y-2">
                        {lesson.workedExample.steps.map((st) => (
                          <div
                            key={st.step}
                            className="rounded border border-ink-800 bg-ink-900/60 p-2"
                          >
                            <p className="text-[11px] font-medium text-zinc-200">{st.step}</p>
                            <p className="mt-0.5 text-[11px] text-zinc-400">{st.detail}</p>
                            {st.result ? (
                              <p className="mt-1 font-mono text-[10px] text-emerald-400">
                                {st.result}
                              </p>
                            ) : null}
                          </div>
                        ))}
                      </div>
                      <p className="mt-2 text-[11px] font-medium text-zinc-200">
                        Conclusión: {lesson.workedExample.conclusion}
                      </p>
                    </div>

                    {lesson.diagrams.map((diagram) => (
                      <div
                        key={diagram.title}
                        className="rounded border border-ink-800 bg-ink-950 p-3"
                      >
                        <h4 className="text-xs font-semibold text-zinc-100">{diagram.title}</h4>
                        {diagram.caption ? (
                          <p className="mt-0.5 text-[10px] text-zinc-500">{diagram.caption}</p>
                        ) : null}
                        {diagram.kind === 'svg' ? (
                          <div
                            className="mt-2 overflow-x-auto rounded border border-ink-800 bg-slate-950 p-2"
                            dangerouslySetInnerHTML={{ __html: sanitizeHtml(diagram.code) }}
                          />
                        ) : (
                          <pre className="mt-2 overflow-x-auto rounded border border-ink-800 bg-ink-900 p-2 font-mono text-[10px] text-zinc-300">
                            {diagram.code}
                          </pre>
                        )}
                      </div>
                    ))}
                  </div>
                ) : null}

                {tab === 'lab' ? (
                  <div className="space-y-3">
                    {lesson.lab && scenario && labEvaluation ? (
                      <>
                        <div className="rounded border border-ink-800 bg-ink-950 p-3">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-xs font-semibold text-zinc-100">
                              Reto práctico en el simulador
                            </span>
                            <Badge tone={labEvaluation.passed ? 'ok' : 'warn'}>
                              {labEvaluation.completed.length}/{labEvaluation.total} ·{' '}
                              {labEvaluation.score}%
                            </Badge>
                          </div>
                          <p className="mt-1.5 text-[11px] text-zinc-300">
                            {lesson.lab.scenarioSummary}
                          </p>
                          <p className="mt-1.5 text-[11px] font-medium text-brand-300">
                            Reto: {lesson.lab.challenge}
                          </p>
                          <div className="mt-2">
                            <ProgressBar
                              value={labEvaluation.score}
                              tone={labEvaluation.passed ? 'ok' : 'brand'}
                            />
                          </div>

                          <div className="mt-3 flex flex-wrap gap-1.5">
                            <Button
                              variant="primary"
                              onClick={() => {
                                loadLab(scenario.id);
                                onClose();
                              }}
                            >
                              <Play size={12} />
                              Cargar en lienzo
                            </Button>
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
                            <Button
                              variant="secondary"
                              onClick={() => setShowHints((v) => !v)}
                            >
                              <Lightbulb size={12} />
                              {showHints ? 'Ocultar pistas' : 'Ver pistas'}
                            </Button>
                            <Button
                              variant="secondary"
                              disabled={!showHints}
                              onClick={() => {
                                loadLab(scenario.id);
                                loadLabSolution();
                              }}
                              title={
                                showHints
                                  ? 'Cargar solución de referencia'
                                  : 'Primero revisa las pistas'
                              }
                            >
                              <Trophy size={12} />
                              Cargar solución
                            </Button>
                          </div>
                        </div>

                        {showHints ? (
                          <div className="rounded border border-amber-500/30 bg-amber-500/5 p-3">
                            <h4 className="text-[11px] font-semibold text-amber-300">Pistas</h4>
                            <ul className="mt-1 list-disc space-y-1 pl-4 text-[11px] text-zinc-300">
                              {lesson.lab.hints.map((hint) => (
                                <li key={hint}>{hint}</li>
                              ))}
                            </ul>
                          </div>
                        ) : null}

                        <div className="space-y-1.5">
                          {labEvaluation.objectiveFeedback.map((obj) => (
                            <div
                              key={obj.id}
                              className={cn(
                                'rounded border p-2.5',
                                obj.passed
                                  ? 'border-emerald-500/30 bg-emerald-500/5'
                                  : 'border-red-500/30 bg-red-500/5',
                              )}
                            >
                              <div className="flex items-center gap-2">
                                {obj.passed ? (
                                  <CheckCircle2 size={14} className="shrink-0 text-emerald-400" />
                                ) : (
                                  <XCircle size={14} className="shrink-0 text-red-400" />
                                )}
                                <span className="text-[11px] font-semibold text-zinc-100">
                                  {obj.title}
                                </span>
                              </div>
                              <p className="mt-1 pl-5 text-[11px] text-zinc-300">{obj.feedback}</p>
                            </div>
                          ))}
                        </div>
                      </>
                    ) : null}

                    {lesson.guidedActivity ? (
                      <div className="space-y-3 rounded border border-ink-800 bg-ink-950 p-3">
                        <h4 className="text-xs font-semibold text-zinc-100">Actividad guiada</h4>
                        <p className="text-[11px] text-zinc-400">
                          {lesson.guidedActivity.instructions}
                        </p>
                        {lesson.guidedActivity.tasks.map((task) => {
                          const taskResult = guidedEvaluation?.results.find(
                            (r) => r.id === task.id,
                          );
                          return (
                            <div
                              key={task.id}
                              className="space-y-1.5 rounded border border-ink-800 bg-ink-900/50 p-2.5"
                            >
                              <p className="text-[11px] font-medium text-zinc-200">
                                {task.prompt}
                              </p>
                              {task.kind === 'choice' && task.choices ? (
                                <div className="space-y-1">
                                  {task.choices.map((choice, idx) => (
                                    <label
                                      key={choice}
                                      className="flex cursor-pointer items-center gap-2 text-[11px] text-zinc-300"
                                    >
                                      <input
                                        type="radio"
                                        name={task.id}
                                        checked={guidedAnswers[task.id] === idx}
                                        onChange={() =>
                                          setGuidedAnswers((prev) => ({
                                            ...prev,
                                            [task.id]: idx,
                                          }))
                                        }
                                      />
                                      {choice}
                                    </label>
                                  ))}
                                </div>
                              ) : (
                                <div className="flex items-center gap-2">
                                  <input
                                    type={task.kind === 'number' ? 'number' : 'text'}
                                    step="any"
                                    value={guidedAnswers[task.id] ?? ''}
                                    onChange={(e) =>
                                      setGuidedAnswers((prev) => ({
                                        ...prev,
                                        [task.id]: e.target.value,
                                      }))
                                    }
                                    className="w-48 rounded border border-ink-700 bg-ink-950 px-2 py-1 text-xs text-zinc-100"
                                    placeholder="Tu respuesta..."
                                  />
                                  {task.unit ? (
                                    <span className="text-[11px] text-zinc-500">{task.unit}</span>
                                  ) : null}
                                </div>
                              )}
                              {taskResult ? (
                                <p
                                  className={cn(
                                    'text-[11px]',
                                    taskResult.passed ? 'text-emerald-400' : 'text-red-400',
                                  )}
                                >
                                  {taskResult.feedback}
                                </p>
                              ) : null}
                            </div>
                          );
                        })}
                        <div className="flex items-center justify-between">
                          <Button variant="primary" onClick={() => setGuidedChecked(true)}>
                            Evaluar actividad
                          </Button>
                          {guidedEvaluation ? (
                            <Badge tone={guidedEvaluation.passed ? 'ok' : 'warn'}>
                              Puntaje: {guidedEvaluation.score}%
                            </Badge>
                          ) : null}
                        </div>
                      </div>
                    ) : null}
                  </div>
                ) : null}

                {tab === 'review' ? (
                  <div className="space-y-4">
                    <div className="rounded border border-ink-800 bg-ink-950 p-3">
                      <div className="flex items-center gap-1.5 text-xs font-semibold text-zinc-100">
                        <AlertCircle size={14} className="text-amber-400" />
                        Errores comunes
                      </div>
                      <div className="mt-2 space-y-2">
                        {lesson.commonMistakes.map((err) => (
                          <div
                            key={err.mistake}
                            className="rounded border border-ink-800 bg-ink-900/50 p-2"
                          >
                            <p className="text-[11px] font-medium text-amber-300">{err.mistake}</p>
                            <p className="mt-0.5 text-[11px] text-zinc-400">Por qué: {err.why}</p>
                            <p className="mt-0.5 text-[11px] text-emerald-400">
                              Solución: {err.fix}
                            </p>
                          </div>
                        ))}
                      </div>
                    </div>

                    <div className="rounded border border-ink-800 bg-ink-950 p-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="flex items-center gap-1.5 text-xs font-semibold text-zinc-100">
                          <HelpCircle size={14} className="text-brand-400" />
                          Preguntas de repaso
                        </span>
                        {reviewEvaluation ? (
                          <Badge tone={reviewEvaluation.score === 100 ? 'ok' : 'warn'}>
                            {reviewEvaluation.score}%
                          </Badge>
                        ) : null}
                      </div>
                      <div className="mt-2 space-y-3">
                        {lesson.reviewQuestions.map((q) => {
                          const res = reviewEvaluation?.results.find((r) => r.id === q.id);
                          return (
                            <div
                              key={q.id}
                              className="rounded border border-ink-800 bg-ink-900/50 p-2.5"
                            >
                              <p className="text-[11px] font-medium text-zinc-200">{q.prompt}</p>
                              <div className="mt-1.5 space-y-1">
                                {q.options.map((opt, idx) => (
                                  <label
                                    key={opt}
                                    className="flex cursor-pointer items-center gap-2 text-[11px] text-zinc-300"
                                  >
                                    <input
                                      type="radio"
                                      name={q.id}
                                      checked={reviewAnswers[q.id] === idx}
                                      onChange={() =>
                                        setReviewAnswers((prev) => ({ ...prev, [q.id]: idx }))
                                      }
                                    />
                                    {opt}
                                  </label>
                                ))}
                              </div>
                              {res ? (
                                <p
                                  className={cn(
                                    'mt-1.5 text-[11px]',
                                    res.passed ? 'text-emerald-400' : 'text-red-400',
                                  )}
                                >
                                  {res.passed ? 'Correcto: ' : 'Incorrecto: '}
                                  {res.explanation}
                                </p>
                              ) : null}
                            </div>
                          );
                        })}
                      </div>
                      <div className="mt-3">
                        <Button variant="secondary" onClick={() => setReviewChecked(true)}>
                          Comprobar respuestas
                        </Button>
                      </div>
                    </div>

                    <div className="grid gap-3 md:grid-cols-2">
                      <div className="rounded border border-ink-800 bg-ink-950 p-3">
                        <h4 className="text-xs font-semibold text-zinc-100">Glosario</h4>
                        <dl className="mt-2 space-y-1.5 text-[11px]">
                          {lesson.glossary.map((g) => (
                            <div key={g.term}>
                              <dt className="font-semibold text-zinc-200">{g.term}</dt>
                              <dd className="text-zinc-400">{g.definition}</dd>
                            </div>
                          ))}
                        </dl>
                      </div>
                      <div className="rounded border border-ink-800 bg-ink-950 p-3">
                        <h4 className="text-xs font-semibold text-zinc-100">
                          Fuentes primarias (RFC / estándares)
                        </h4>
                        <ul className="mt-2 space-y-1.5 text-[11px]">
                          {lesson.sources.map((src) => (
                            <li key={src.url} className="flex items-start justify-between gap-2">
                              <div>
                                <p className="font-medium text-zinc-200">{src.title}</p>
                                <p className="text-[10px] text-zinc-500">
                                  {src.reference} ·{' '}
                                  {src.verified ? 'Enlace verificado' : 'Pendiente de verificar'}
                                </p>
                              </div>
                              <a
                                href={src.url}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center gap-1 text-brand-400 hover:underline"
                              >
                                Abrir <ExternalLink size={11} />
                              </a>
                            </li>
                          ))}
                        </ul>
                      </div>
                    </div>
                  </div>
                ) : null}
              </div>
            ) : null}
          </div>
        )}
      </div>
    </Modal>
  );
}
