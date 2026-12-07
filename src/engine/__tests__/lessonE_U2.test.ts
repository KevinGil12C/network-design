import { describe, expect, it } from 'vitest';
import e31 from '../../../content/E/E3.1/lesson.json';
import e32 from '../../../content/E/E3.2/lesson.json';
import e33 from '../../../content/E/E3.3/lesson.json';
import e34 from '../../../content/E/E3.4/lesson.json';
import e35 from '../../../content/E/E3.5/lesson.json';
import e36 from '../../../content/E/E3.6/lesson.json';
import e37 from '../../../content/E/E3.7/lesson.json';
import {
  evaluateGuidedActivity,
  type LessonDefinition,
} from '../lessonEngine';

const ALL_E_U2_LESSONS = [
  e31,
  e32,
  e33,
  e34,
  e35,
  e36,
  e37,
] as LessonDefinition[];

describe('Fase 4 Unidad 2 — Lecciones E3.1 a E3.7', () => {
  it('todas las 7 lecciones tienen estructura completa y fuentes verificadas', () => {
    expect(ALL_E_U2_LESSONS).toHaveLength(7);
    for (const lesson of ALL_E_U2_LESSONS) {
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

  it('actividades guiadas y simulaciones didácticas (E3.1–E3.7) aprueban y reprueban correctamente', () => {
    for (const lesson of ALL_E_U2_LESSONS) {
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
