import { describe, expect, it } from 'vitest';
import d11 from '../../../content/D/D1.1/lesson.json';
import d12 from '../../../content/D/D1.2/lesson.json';
import d13 from '../../../content/D/D1.3/lesson.json';
import d21 from '../../../content/D/D2.1/lesson.json';
import d22 from '../../../content/D/D2.2/lesson.json';
import d23 from '../../../content/D/D2.3/lesson.json';
import d24 from '../../../content/D/D2.4/lesson.json';
import d25 from '../../../content/D/D2.5/lesson.json';
import d31 from '../../../content/D/D3.1/lesson.json';
import d32 from '../../../content/D/D3.2/lesson.json';
import d33 from '../../../content/D/D3.3/lesson.json';
import d34 from '../../../content/D/D3.4/lesson.json';
import d35 from '../../../content/D/D3.5/lesson.json';
import { getLabScenario } from '../../data/labs';
import {
  evaluateGuidedActivity,
  evaluateLessonLab,
  type LessonDefinition,
} from '../lessonEngine';

const ALL_D_U1_LESSONS = [
  d11,
  d12,
  d13,
  d21,
  d22,
  d23,
  d24,
  d25,
  d31,
  d32,
  d33,
  d34,
  d35,
] as LessonDefinition[];

const LAB_IDS = [
  'lesson-d1-2',
  'lesson-d2-1',
  'lesson-d2-3',
  'lesson-d2-5',
];

describe('Fase 6 Unidad 1 — Lecciones D1.1 a D3.5', () => {
  it('todas las 13 lecciones tienen estructura completa y fuentes verificadas', () => {
    expect(ALL_D_U1_LESSONS).toHaveLength(13);
    for (const lesson of ALL_D_U1_LESSONS) {
      expect(lesson.subject).toBe('D');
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

  it('actividades guiadas (D1.1, D1.3, D2.2, D2.4, D3.1–D3.5) aprueban y reprueban correctamente', () => {
    const guidedLessons = [d11, d13, d22, d24, d31, d32, d33, d34, d35] as LessonDefinition[];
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
