import { describe, expect, it } from 'vitest';
import b21 from '../../../content/B/B2.1/lesson.json';
import b22 from '../../../content/B/B2.2/lesson.json';
import b23 from '../../../content/B/B2.3/lesson.json';
import b24 from '../../../content/B/B2.4/lesson.json';
import b311 from '../../../content/B/B3.1.1/lesson.json';
import b312 from '../../../content/B/B3.1.2/lesson.json';
import b313 from '../../../content/B/B3.1.3/lesson.json';
import b314 from '../../../content/B/B3.1.4/lesson.json';
import b32 from '../../../content/B/B3.2/lesson.json';
import b33 from '../../../content/B/B3.3/lesson.json';
import b33b from '../../../content/B/B3.3b/lesson.json';
import { getLabScenario } from '../../data/labs';
import {
  evaluateGuidedActivity,
  evaluateLessonLab,
  type LessonDefinition,
} from '../lessonEngine';

const ALL_B_U2_LESSONS = [
  b21,
  b22,
  b23,
  b24,
  b311,
  b312,
  b313,
  b314,
  b32,
  b33,
  b33b,
] as LessonDefinition[];

const LAB_IDS = [
  'lesson-b2-3',
  'lesson-b3-1-1',
  'lesson-b3-1-2',
  'lesson-b3-1-3',
  'lesson-b3-1-4',
  'lesson-b3-2',
  'lesson-b3-3',
  'lesson-b3-3b',
];

describe('Fase 3 Unidad 2 — Lecciones B2.1 a B3.3b', () => {
  it('todas las 11 lecciones tienen estructura completa y fuentes verificadas', () => {
    expect(ALL_B_U2_LESSONS).toHaveLength(11);
    for (const lesson of ALL_B_U2_LESSONS) {
      expect(lesson.subject).toBe('B');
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

  it('actividades guiadas (B2.1, B2.2, B2.4) aprueban y reprueban correctamente', () => {
    const guidedLessons = [b21, b22, b24] as LessonDefinition[];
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
