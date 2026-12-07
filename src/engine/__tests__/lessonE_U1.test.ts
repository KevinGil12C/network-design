import { describe, expect, it } from 'vitest';
import e11 from '../../../content/E/E1.1/lesson.json';
import e12 from '../../../content/E/E1.2/lesson.json';
import e13 from '../../../content/E/E1.3/lesson.json';
import e14 from '../../../content/E/E1.4/lesson.json';
import e15 from '../../../content/E/E1.5/lesson.json';
import e21 from '../../../content/E/E2.1/lesson.json';
import e22 from '../../../content/E/E2.2/lesson.json';
import e23 from '../../../content/E/E2.3/lesson.json';
import e24 from '../../../content/E/E2.4/lesson.json';
import { getLabScenario } from '../../data/labs';
import {
  evaluateGuidedActivity,
  evaluateLessonLab,
  type LessonDefinition,
} from '../lessonEngine';

const ALL_E_U1_LESSONS = [
  e11,
  e12,
  e13,
  e14,
  e15,
  e21,
  e22,
  e23,
  e24,
] as LessonDefinition[];

const LAB_IDS = [
  'lesson-e1-1',
  'lesson-e1-2',
  'lesson-e1-3',
  'lesson-e1-4',
];

describe('Fase 4 Unidad 1 — Lecciones E1.1 a E2.4', () => {
  it('todas las 9 lecciones tienen estructura completa y fuentes verificadas', () => {
    expect(ALL_E_U1_LESSONS).toHaveLength(9);
    for (const lesson of ALL_E_U1_LESSONS) {
      expect(lesson.subject).toBe('E');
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

  it('actividades guiadas y simulaciones didácticas (E1.5, E2.1–E2.4) aprueban y reprueban correctamente', () => {
    const guidedLessons = [e15, e21, e22, e23, e24] as LessonDefinition[];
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
