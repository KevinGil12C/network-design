import { describe, expect, it } from 'vitest';
import a11 from '../../../content/A/A1.1/lesson.json';
import a12 from '../../../content/A/A1.2/lesson.json';
import a13 from '../../../content/A/A1.3/lesson.json';
import a14 from '../../../content/A/A1.4/lesson.json';
import a15 from '../../../content/A/A1.5/lesson.json';
import a16 from '../../../content/A/A1.6/lesson.json';
import a17 from '../../../content/A/A1.7/lesson.json';
import a21 from '../../../content/A/A2.1/lesson.json';
import a22 from '../../../content/A/A2.2/lesson.json';
import a23 from '../../../content/A/A2.3/lesson.json';
import a24 from '../../../content/A/A2.4/lesson.json';
import a25 from '../../../content/A/A2.5/lesson.json';
import { getLabScenario } from '../../data/labs';
import {
  evaluateGuidedActivity,
  evaluateLessonLab,
  type LessonDefinition,
} from '../lessonEngine';

const ALL_A_U1_LESSONS = [
  a11,
  a12,
  a13,
  a14,
  a15,
  a16,
  a17,
  a21,
  a22,
  a23,
  a24,
  a25,
] as LessonDefinition[];

const LAB_IDS = [
  'lesson-a1-2',
  'lesson-a1-4',
  'lesson-a1-6',
  'lesson-a1-7',
  'lesson-a2-1',
  'lesson-a2-3',
  'lesson-a2-5',
];

describe('Fase 5 Unidad 1 — Lecciones A1.1 a A2.5', () => {
  it('todas las 12 lecciones tienen estructura completa y fuentes verificadas', () => {
    expect(ALL_A_U1_LESSONS).toHaveLength(12);
    for (const lesson of ALL_A_U1_LESSONS) {
      expect(lesson.subject).toBe('A');
      expect(lesson.objectives.length).toBeGreaterThan(0);
      expect(lesson.prerequisites.length).toBeGreaterThan(0);
      expect(lesson.theory.length).toBeGreaterThanOrEqual(3);
      expect(lesson.workedExample.steps.length).toBeGreaterThanOrEqual(1);
      expect(lesson.diagrams.length).toBeGreaterThanOrEqual(1);
      expect(lesson.commonMistakes.length).toBeGreaterThanOrEqual(1);
      expect(lesson.reviewQuestions.length).toBeGreaterThanOrEqual(1);
      expect(lesson.glossary.length).toBeGreaterThanOrEqual(1);
      expect(lesson.sources.every((s) => s.verified && s.url.startsWith('https://'))).toBe(true);
    }
  });

  for (const labId of LAB_IDS) {
    it(`${labId}: solución correcta aprueba y topología inicial reprueba`, () => {
      const scenario = getLabScenario(labId);
      expect(scenario).toBeDefined();

      const ok = evaluateLessonLab(
        scenario!,
        scenario!.solution.devices,
        scenario!.solution.links,
        scenario!.solution.zones,
      );
      expect(ok.passed).toBe(true);
      expect(ok.score).toBe(100);

      const fail = evaluateLessonLab(
        scenario!,
        scenario!.initialTopology.devices,
        scenario!.initialTopology.links,
        scenario!.initialTopology.zones,
      );
      expect(fail.passed).toBe(false);
      expect(fail.score).toBeLessThan(100);
      expect(fail.objectiveFeedback.some((f) => !f.passed && f.feedback.length > 0)).toBe(true);
    });
  }

  it('actividades guiadas (A1.1, A1.3, A1.5, A2.2, A2.4) aprueban y reprueban correctamente', () => {
    const guidedLessons = [a11, a13, a15, a22, a24] as LessonDefinition[];
    for (const lesson of guidedLessons) {
      const tasks = lesson.guidedActivity?.tasks ?? [];
      expect(tasks.length).toBeGreaterThan(0);

      const correctAnswers: Record<string, string | number> = {};
      const wrongAnswers: Record<string, string | number> = {};
      for (const task of tasks) {
        if (task.kind === 'choice') {
          correctAnswers[task.id] = task.expectedChoiceIndex!;
          wrongAnswers[task.id] = (task.expectedChoiceIndex! + 1) % (task.choices?.length ?? 2);
        } else if (task.kind === 'number') {
          correctAnswers[task.id] = task.expectedNumber!;
          wrongAnswers[task.id] = task.expectedNumber! + 9999;
        } else if (task.kind === 'text') {
          correctAnswers[task.id] = task.expectedText!;
          wrongAnswers[task.id] = 'respuesta-incorrecta-xyz';
        }
      }

      const ok = evaluateGuidedActivity(tasks, correctAnswers);
      expect(ok.passed).toBe(true);
      expect(ok.score).toBe(100);

      const fail = evaluateGuidedActivity(tasks, wrongAnswers);
      expect(fail.passed).toBe(false);
      expect(fail.score).toBe(0);
    }
  });
});
