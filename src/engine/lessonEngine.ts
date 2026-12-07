import type {
  Device,
  LabResult,
  LabScenario,
  Link,
  SubnetZone,
} from '../types/network';
import { evaluateLab, evaluateObjective, getLabContext } from './labEngine';

export type LessonSubject = 'A' | 'B' | 'C' | 'D' | 'E';

export type LessonSupport = 'S' | 'N' | 'G';

export type ImplementationLevel =
  | 'real-emulation'
  | 'simulation'
  | 'didactic-simulation'
  | 'guided-activity';

export interface LessonTheorySection {
  title: string;
  level: 'basico' | 'intermedio' | 'avanzado';
  body: string;
  keyPoints?: string[];
}

export interface LessonWorkedExample {
  title: string;
  statement: string;
  steps: {
    step: string;
    detail: string;
    result?: string;
  }[];
  conclusion: string;
}

export interface LessonDiagram {
  title: string;
  caption?: string;
  kind: 'svg' | 'mermaid';
  code: string;
}

export interface LessonMistake {
  mistake: string;
  why: string;
  fix: string;
}

export interface LessonReviewQuestion {
  id: string;
  prompt: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

export interface LessonGlossaryItem {
  term: string;
  definition: string;
}

export interface LessonSource {
  title: string;
  reference: string;
  url: string;
  verified: boolean;
}

export interface GuidedActivityTask {
  id: string;
  prompt: string;
  kind: 'number' | 'text' | 'choice';
  expectedNumber?: number;
  tolerance?: number;
  expectedText?: string;
  choices?: string[];
  expectedChoiceIndex?: number;
  unit?: string;
  hint: string;
  feedbackOk: string;
  feedbackError: string;
}

export interface LessonDefinition {
  id: string;
  subject: LessonSubject;
  title: string;
  subtitle: string;
  support: LessonSupport;
  implementationLevel: ImplementationLevel;
  implementationLabel: string;
  labScenarioId?: string;
  objectives: string[];
  prerequisites: string[];
  theory: LessonTheorySection[];
  workedExample: LessonWorkedExample;
  diagrams: LessonDiagram[];
  lab?: {
    scenarioSummary: string;
    challenge: string;
    hints: string[];
    solutionSummary: string;
  };
  guidedActivity?: {
    instructions: string;
    tasks: GuidedActivityTask[];
  };
  commonMistakes: LessonMistake[];
  reviewQuestions: LessonReviewQuestion[];
  glossary: LessonGlossaryItem[];
  sources: LessonSource[];
}

export interface LessonObjectiveFeedback {
  id: string;
  title: string;
  passed: boolean;
  feedback: string;
}

export interface LessonLabEvaluation extends LabResult {
  objectiveFeedback: LessonObjectiveFeedback[];
}

export interface GuidedTaskResult {
  id: string;
  passed: boolean;
  feedback: string;
}

export interface GuidedActivityEvaluation {
  score: number;
  total: number;
  passed: boolean;
  results: GuidedTaskResult[];
}

export interface ReviewEvaluation {
  score: number;
  total: number;
  results: {
    id: string;
    passed: boolean;
    explanation: string;
  }[];
}

export interface SubjectMeta {
  id: LessonSubject;
  title: string;
  shortTitle: string;
  description: string;
}

export const SUBJECT_METADATA: SubjectMeta[] = [
  {
    id: 'C',
    title: 'C. Redes y protocolos',
    shortTitle: 'Redes y protocolos',
    description: 'Modelos OSI/TCP-IP, Ethernet, Wi-Fi, subredes, IPv6, enrutamiento y servicios.',
  },
  {
    id: 'B',
    title: 'B. Análisis y diseño de redes',
    shortTitle: 'Diseño de redes',
    description: 'Metodología Top-Down, VLSM, diseño lógico/físico, seguridad perimetral y propuestas.',
  },
  {
    id: 'E',
    title: 'E. Redes de área amplia',
    shortTitle: 'Redes WAN',
    description: 'Acceso xDSL/FTTH, conmutación, MPLS, enlaces inalámbricos, VPN, SD-WAN y VoIP.',
  },
  {
    id: 'A',
    title: 'A. Administración (FCAPS, TMN, SNMP, IoT)',
    shortTitle: 'Administración',
    description: 'Planificación, operación FCAPS, arquitectura TMN, SNMP/MIB/Traps y gestión IoT.',
  },
  {
    id: 'D',
    title: 'D. Seguridad de la información',
    shortTitle: 'Seguridad',
    description: 'CIA, análisis de riesgos, criptografía, defensa perimetral, SIEM y hardening.',
  },
];

export function evaluateLessonLab(
  scenario: LabScenario,
  devices: Device[],
  links: Link[],
  zones: SubnetZone[],
): LessonLabEvaluation {
  const base = evaluateLab(scenario, devices, links, zones);
  const ctx = getLabContext(devices, links, zones);
  const completedSet = new Set(base.completed);
  const objectiveFeedback: LessonObjectiveFeedback[] = scenario.objectives.map((objective) => {
    const passed = completedSet.has(objective.id) && evaluateObjective(objective, ctx);
    let feedback = passed
      ? 'Objetivo cumplido correctamente.'
      : objective.description;
    if (!passed && typeof objective.diagnose === 'function') {
      try {
        const diagnosed = objective.diagnose(ctx);
        if (diagnosed) feedback = diagnosed;
      } catch {
        feedback = objective.description;
      }
    }
    return {
      id: objective.id,
      title: objective.title,
      passed,
      feedback,
    };
  });

  return {
    ...base,
    objectiveFeedback,
  };
}

export function evaluateGuidedActivity(
  tasks: GuidedActivityTask[],
  answers: Record<string, string | number>,
): GuidedActivityEvaluation {
  const results: GuidedTaskResult[] = tasks.map((task) => {
    const raw = answers[task.id];
    if (raw === undefined || raw === '') {
      return {
        id: task.id,
        passed: false,
        feedback: `Sin respuesta. ${task.hint}`,
      };
    }

    if (task.kind === 'number') {
      const numeric = typeof raw === 'number' ? raw : Number(String(raw).replace(',', '.').trim());
      const expected = task.expectedNumber ?? 0;
      const tolerance = task.tolerance ?? 0.05;
      const passed = Number.isFinite(numeric) && Math.abs(numeric - expected) <= tolerance;
      return {
        id: task.id,
        passed,
        feedback: passed ? task.feedbackOk : task.feedbackError,
      };
    }

    if (task.kind === 'choice') {
      const idx = typeof raw === 'number' ? raw : Number(raw);
      const passed = idx === task.expectedChoiceIndex;
      return {
        id: task.id,
        passed,
        feedback: passed ? task.feedbackOk : task.feedbackError,
      };
    }

    const normalized = String(raw).trim().toLowerCase();
    const expected = (task.expectedText ?? '').trim().toLowerCase();
    const passed = expected.length > 0 && normalized === expected;
    return {
      id: task.id,
      passed,
      feedback: passed ? task.feedbackOk : task.feedbackError,
    };
  });

  const total = tasks.length;
  const passedCount = results.filter((item) => item.passed).length;
  const score = total === 0 ? 100 : Math.round((passedCount / total) * 100);
  return {
    score,
    total,
    passed: total === 0 || passedCount === total,
    results,
  };
}

export function evaluateReviewQuestions(
  questions: LessonReviewQuestion[],
  answers: Record<string, number>,
): ReviewEvaluation {
  const results = questions.map((q) => {
    const selected = answers[q.id];
    const passed = selected === q.correctIndex;
    return {
      id: q.id,
      passed,
      explanation: q.explanation,
    };
  });
  const total = questions.length;
  const score =
    total === 0
      ? 100
      : Math.round((results.filter((r) => r.passed).length / total) * 100);
  return { score, total, results };
}
