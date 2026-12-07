import { describe, expect, it } from 'vitest';
import c61 from '../../../content/C/C6.1/lesson.json';
import c62 from '../../../content/C/C6.2/lesson.json';
import c63a from '../../../content/C/C6.3a/lesson.json';
import c63b from '../../../content/C/C6.3b/lesson.json';
import c64 from '../../../content/C/C6.4/lesson.json';
import c65 from '../../../content/C/C6.5/lesson.json';
import c66 from '../../../content/C/C6.6/lesson.json';
import c71 from '../../../content/C/C7.1/lesson.json';
import c72 from '../../../content/C/C7.2/lesson.json';
import { getLabScenario } from '../../data/labs';
import {
  evaluateGuidedActivity,
  evaluateLessonLab,
  type LessonDefinition,
} from '../lessonEngine';

const ALL_U3_LESSONS = [
  c61,
  c62,
  c63a,
  c63b,
  c64,
  c65,
  c66,
  c71,
  c72,
] as LessonDefinition[];

const LAB_IDS = [
  'lesson-c6-1',
  'lesson-c6-2',
  'lesson-c6-3a',
  'lesson-c6-4',
  'lesson-c6-5',
  'lesson-c7-1',
];

describe('Fase 2 Unidad 3 — Lecciones C6.1 a C7.2', () => {
  it('todas las 9 lecciones tienen estructura completa y fuentes verificadas', () => {
    expect(ALL_U3_LESSONS).toHaveLength(9);
    for (const lesson of ALL_U3_LESSONS) {
      expect(lesson.subject).toBe('C');
      expect(lesson.objectives.length).toBeGreaterThan(0);
      expect(lesson.prerequisites.length).toBeGreaterThan(0);
      expect(lesson.theory.length).toBeGreaterThanOrEqual(3);
      expect(lesson.workedExample.steps.length).toBeGreaterThanOrEqual(2);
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

  it('actividades guiadas (C6.3b, C6.6, C7.2) aprueban y reprueban correctamente', () => {
    const guidedLessons = [c63b, c66, c72] as LessonDefinition[];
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
          wrongAnswers[task.id] = (task.expectedNumber ?? 0) + 99;
        } else {
          correctAnswers[task.id] = task.expectedText!;
          wrongAnswers[task.id] = 'INCORRECTO';
        }
      }

      const passRes = evaluateGuidedActivity(tasks, correctAnswers);
      expect(passRes.passed).toBe(true);
      expect(passRes.score).toBe(100);

      const failRes = evaluateGuidedActivity(tasks, wrongAnswers);
      expect(failRes.passed).toBe(false);
      expect(failRes.score).toBe(0);
    }
  });
});
