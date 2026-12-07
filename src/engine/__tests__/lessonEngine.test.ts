import { describe, expect, it } from 'vitest';
import b113Json from '../../../content/B/B1.1.3/lesson.json';
import c41Json from '../../../content/C/C4.1/lesson.json';
import { getLabScenario } from '../../data/labs';
import {
  evaluateGuidedActivity,
  evaluateLessonLab,
  evaluateReviewQuestions,
  type LessonDefinition,
} from '../lessonEngine';

describe('motor de lecciones y plantilla de subredes', () => {
  it('B1.1.3 (VLSM): la solución correcta aprueba al 100%', () => {
    const scenario = getLabScenario('lesson-b1-1-3');
    expect(scenario).toBeDefined();
    const res = evaluateLessonLab(
      scenario!,
      scenario!.solution.devices,
      scenario!.solution.links,
      scenario!.solution.zones,
    );
    expect(res.passed).toBe(true);
    expect(res.score).toBe(100);
    expect(res.objectiveFeedback.every((o) => o.passed)).toBe(true);
  });

  it('B1.1.3 (VLSM): la topología inicial incorrecta reprueba con diagnóstico específico', () => {
    const scenario = getLabScenario('lesson-b1-1-3')!;
    const res = evaluateLessonLab(
      scenario,
      scenario.initialTopology.devices,
      scenario.initialTopology.links,
      scenario.initialTopology.zones,
    );
    expect(res.passed).toBe(false);
    expect(res.score).toBeLessThan(100);
    const masksFeedback = res.objectiveFeedback.find((o) => o.id === 'b113-masks');
    expect(masksFeedback?.passed).toBe(false);
    expect(masksFeedback?.feedback).toContain('/26');
  });

  it('C4.1 (Sumarización): la solución /22 aprueba al 100%', () => {
    const scenario = getLabScenario('lesson-c4-1');
    expect(scenario).toBeDefined();
    const res = evaluateLessonLab(
      scenario!,
      scenario!.solution.devices,
      scenario!.solution.links,
      scenario!.solution.zones,
    );
    expect(res.passed).toBe(true);
    expect(res.score).toBe(100);
  });

  it('C4.1 (Sumarización): la ruta /23 inicial reprueba explicando el error', () => {
    const scenario = getLabScenario('lesson-c4-1')!;
    const res = evaluateLessonLab(
      scenario,
      scenario.initialTopology.devices,
      scenario.initialTopology.links,
      scenario.initialTopology.zones,
    );
    expect(res.passed).toBe(false);
    const sumFeedback = res.objectiveFeedback.find((o) => o.id === 'c41-summary-route');
    expect(sumFeedback?.passed).toBe(false);
    expect(sumFeedback?.feedback).toContain('/23');
    expect(sumFeedback?.feedback).toContain('/22');
  });

  it('evalúa actividades guiadas numéricas, de texto y opción múltiple', () => {
    const evalRes = evaluateGuidedActivity(
      [
        {
          id: 't1',
          prompt: 'Disponibilidad (%)',
          kind: 'number',
          expectedNumber: 99.45,
          tolerance: 0.05,
          hint: 'MTBF / (MTBF + MTTR)',
          feedbackOk: 'Correcto',
          feedbackError: 'Revisa la fórmula',
        },
        {
          id: 't2',
          prompt: 'Resumen',
          kind: 'text',
          expectedText: '192.168.0.0/22',
          hint: 'Cuenta bits comunes',
          feedbackOk: 'Correcto',
          feedbackError: 'Prefijo incorrecto',
        },
      ],
      { t1: '99.45', t2: '192.168.0.0/23' },
    );
    expect(evalRes.passed).toBe(false);
    expect(evalRes.score).toBe(50);
    expect(evalRes.results[0].passed).toBe(true);
    expect(evalRes.results[1].passed).toBe(false);
  });

  it('las lecciones B1.1.3 y C4.1 cumplen la estructura completa requerida', () => {
    for (const raw of [b113Json, c41Json]) {
      const lesson = raw as LessonDefinition;
      expect(lesson.objectives.length).toBeGreaterThan(0);
      expect(lesson.prerequisites.length).toBeGreaterThan(0);
      expect(lesson.theory.length).toBeGreaterThanOrEqual(3);
      expect(lesson.workedExample.steps.length).toBeGreaterThanOrEqual(3);
      expect(lesson.diagrams.length).toBeGreaterThanOrEqual(1);
      expect(lesson.commonMistakes.length).toBeGreaterThanOrEqual(2);
      expect(lesson.reviewQuestions.length).toBeGreaterThanOrEqual(2);
      expect(lesson.glossary.length).toBeGreaterThanOrEqual(2);
      expect(lesson.sources.every((s) => s.verified && s.url.startsWith('https://'))).toBe(true);

      const review = evaluateReviewQuestions(lesson.reviewQuestions, {
        [lesson.reviewQuestions[0].id]: lesson.reviewQuestions[0].correctIndex,
        [lesson.reviewQuestions[1].id]: lesson.reviewQuestions[1].correctIndex,
      });
      expect(review.score).toBe(100);
    }
  });
});
