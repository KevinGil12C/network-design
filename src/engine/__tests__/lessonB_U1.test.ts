import { describe, expect, it } from 'vitest';
import b11 from '../../../content/B/B1.1/lesson.json';
import b111 from '../../../content/B/B1.1.1/lesson.json';
import b112 from '../../../content/B/B1.1.2/lesson.json';
import b114 from '../../../content/B/B1.1.4/lesson.json';
import b115 from '../../../content/B/B1.1.5/lesson.json';
import b116 from '../../../content/B/B1.1.6/lesson.json';
import b117 from '../../../content/B/B1.1.7/lesson.json';
import b121 from '../../../content/B/B1.2.1/lesson.json';
import b122 from '../../../content/B/B1.2.2/lesson.json';
import b123 from '../../../content/B/B1.2.3/lesson.json';
import b124 from '../../../content/B/B1.2.4/lesson.json';
import b125 from '../../../content/B/B1.2.5/lesson.json';
import { getLabScenario } from '../../data/labs';
import {
  evaluateGuidedActivity,
  evaluateLessonLab,
  type LessonDefinition,
} from '../lessonEngine';

const ALL_B_U1_LESSONS = [
  b11,
  b111,
  b112,
  b114,
  b115,
  b116,
  b117,
  b121,
  b122,
  b123,
  b124,
  b125,
] as LessonDefinition[];

const LAB_IDS = [
  'lesson-b1-1-1',
  'lesson-b1-1-4',
  'lesson-b1-1-5',
  'lesson-b1-1-6',
  'lesson-b1-1-7',
  'lesson-b1-2-2',
  'lesson-b1-2-3',
  'lesson-b1-2-4',
  'lesson-b1-2-5',
];

describe('Fase 3 Unidad 1 — Lecciones B1.1 a B1.2.5', () => {
  it('todas las 12 lecciones nuevas tienen estructura completa y fuentes verificadas', () => {
    expect(ALL_B_U1_LESSONS).toHaveLength(12);
    for (const lesson of ALL_B_U1_LESSONS) {
      expect(lesson.subject).toBe('B');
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

  it('actividades guiadas (B1.1, B1.1.2, B1.2.1) aprueban y reprueban correctamente', () => {
    const guidedLessons = [b11, b112, b121] as LessonDefinition[];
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
