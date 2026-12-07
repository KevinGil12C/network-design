import { describe, expect, it } from 'vitest';
import b41 from '../../../content/B/B4.1/lesson.json';
import b42 from '../../../content/B/B4.2/lesson.json';
import b43 from '../../../content/B/B4.3/lesson.json';
import b44 from '../../../content/B/B4.4/lesson.json';
import b51 from '../../../content/B/B5.1/lesson.json';
import b52 from '../../../content/B/B5.2/lesson.json';
import b53 from '../../../content/B/B5.3/lesson.json';
import b54 from '../../../content/B/B5.4/lesson.json';
import b55 from '../../../content/B/B5.5/lesson.json';
import b56 from '../../../content/B/B5.6/lesson.json';
import { getLabScenario } from '../../data/labs';
import {
  evaluateGuidedActivity,
  evaluateLessonLab,
  type LessonDefinition,
} from '../lessonEngine';

const ALL_B_U3_LESSONS = [
  b41,
  b42,
  b43,
  b44,
  b51,
  b52,
  b53,
  b54,
  b55,
  b56,
] as LessonDefinition[];

const LAB_IDS = [
  'lesson-b4-1',
  'lesson-b4-3',
  'lesson-b4-4',
  'lesson-b5-1',
  'lesson-b5-3',
];

describe('Fase 3 Unidad 3 — Lecciones B4.1 a B5.6', () => {
  it('todas las 10 lecciones tienen estructura completa y fuentes verificadas', () => {
    expect(ALL_B_U3_LESSONS).toHaveLength(10);
    for (const lesson of ALL_B_U3_LESSONS) {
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

  it('actividades guiadas (B4.2, B5.2, B5.4, B5.5, B5.6) aprueban y reprueban correctamente', () => {
    const guidedLessons = [b42, b52, b54, b55, b56] as LessonDefinition[];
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
