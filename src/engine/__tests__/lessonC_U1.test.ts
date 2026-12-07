import { describe, expect, it } from 'vitest';
import c11 from '../../../content/C/C1.1/lesson.json';
import c12 from '../../../content/C/C1.2/lesson.json';
import c13 from '../../../content/C/C1.3/lesson.json';
import c21 from '../../../content/C/C2.1/lesson.json';
import c22 from '../../../content/C/C2.2/lesson.json';
import c23 from '../../../content/C/C2.3/lesson.json';
import c24a from '../../../content/C/C2.4a/lesson.json';
import c24b from '../../../content/C/C2.4b/lesson.json';
import c24c from '../../../content/C/C2.4c/lesson.json';
import c31 from '../../../content/C/C3.1/lesson.json';
import c32 from '../../../content/C/C3.2/lesson.json';
import c33 from '../../../content/C/C3.3/lesson.json';
import c34 from '../../../content/C/C3.4/lesson.json';
import { getLabScenario } from '../../data/labs';
import {
  evaluateGuidedActivity,
  evaluateLessonLab,
  type LessonDefinition,
} from '../lessonEngine';

const ALL_U1_LESSONS = [
  c11,
  c12,
  c13,
  c21,
  c22,
  c23,
  c24a,
  c24b,
  c24c,
  c31,
  c32,
  c33,
  c34,
] as LessonDefinition[];

const LAB_IDS = [
  'lesson-c1-1',
  'lesson-c1-3',
  'lesson-c2-1',
  'lesson-c2-2',
  'lesson-c2-4b',
  'lesson-c2-4c',
  'lesson-c3-3',
  'lesson-c3-4',
];

describe('Fase 2 Unidad 1 — Lecciones C1.1 a C3.4', () => {
  it('todas las 13 lecciones tienen estructura completa y fuentes verificadas', () => {
    expect(ALL_U1_LESSONS).toHaveLength(13);
    for (const lesson of ALL_U1_LESSONS) {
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

  it('actividades guiadas (C1.2, C2.3, C2.4a, C3.1, C3.2) aprueban con respuestas correctas y reprueban con erróneas', () => {
    const guidedLessons = [c12, c23, c24a, c31, c32] as LessonDefinition[];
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
