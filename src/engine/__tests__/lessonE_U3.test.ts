import { describe, expect, it } from 'vitest';
import e41 from '../../../content/E/E4.1/lesson.json';
import e42 from '../../../content/E/E4.2/lesson.json';
import e43 from '../../../content/E/E4.3/lesson.json';
import e44 from '../../../content/E/E4.4/lesson.json';
import e45 from '../../../content/E/E4.5/lesson.json';
import e51 from '../../../content/E/E5.1/lesson.json';
import e52 from '../../../content/E/E5.2/lesson.json';
import e53 from '../../../content/E/E5.3/lesson.json';
import e54 from '../../../content/E/E5.4/lesson.json';
import e55 from '../../../content/E/E5.5/lesson.json';
import e56 from '../../../content/E/E5.6/lesson.json';
import { getLabScenario } from '../../data/labs';
import {
  evaluateGuidedActivity,
  evaluateLessonLab,
  type LessonDefinition,
} from '../lessonEngine';

const ALL_E_U3_LESSONS = [
  e41,
  e42,
  e43,
  e44,
  e45,
  e51,
  e52,
  e53,
  e54,
  e55,
  e56,
] as LessonDefinition[];

const LAB_IDS = [
  'lesson-e4-2',
  'lesson-e5-1',
  'lesson-e5-2',
  'lesson-e5-4',
];

describe('Fase 4 Unidad 3 — Lecciones E4.1 a E5.6', () => {
  it('todas las 11 lecciones tienen estructura completa y fuentes verificadas', () => {
    expect(ALL_E_U3_LESSONS).toHaveLength(11);
    for (const lesson of ALL_E_U3_LESSONS) {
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

  it('actividades guiadas y simulaciones didácticas (E4.1, E4.3–E4.5, E5.3, E5.5, E5.6) aprueban y reprueban correctamente', () => {
    const guidedLessons = [e41, e43, e44, e45, e53, e55, e56] as LessonDefinition[];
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
