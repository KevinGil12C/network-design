import { describe, expect, it } from 'vitest';
import a51 from '../../../content/A/A5.1/lesson.json';
import a52 from '../../../content/A/A5.2/lesson.json';
import a53 from '../../../content/A/A5.3/lesson.json';
import { getLabScenario } from '../../data/labs';
import {
  evaluateGuidedActivity,
  evaluateLessonLab,
  type LessonDefinition,
} from '../lessonEngine';

const ALL_A_U3_LESSONS = [a51, a52, a53] as LessonDefinition[];

const LAB_IDS = ['lesson-a5-2', 'lesson-a5-3'];

describe('Fase 5 Unidad 3 — Lecciones A5.1 a A5.3 (IoT)', () => {
  it('todas las 3 lecciones tienen estructura completa y fuentes verificadas', () => {
    expect(ALL_A_U3_LESSONS).toHaveLength(3);
    for (const lesson of ALL_A_U3_LESSONS) {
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

  it('actividad guiada A5.1 aprueba y reprueba correctamente', () => {
    const lesson = a51 as LessonDefinition;
    const tasks = lesson.guidedActivity?.tasks ?? [];
    expect(tasks.length).toBeGreaterThan(0);

    const correctAnswers: Record<string, string | number> = {};
    const wrongAnswers: Record<string, string | number> = {};
    for (const task of tasks) {
      if (task.kind === 'choice') {
        correctAnswers[task.id] = task.expectedChoiceIndex!;
        wrongAnswers[task.id] = (task.expectedChoiceIndex! + 1) % (task.choices?.length ?? 2);
      }
    }

    const ok = evaluateGuidedActivity(tasks, correctAnswers);
    expect(ok.passed).toBe(true);
    expect(ok.score).toBe(100);

    const fail = evaluateGuidedActivity(tasks, wrongAnswers);
    expect(fail.passed).toBe(false);
    expect(fail.score).toBe(0);
  });
});
