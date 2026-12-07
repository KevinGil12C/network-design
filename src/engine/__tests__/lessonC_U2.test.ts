import { describe, expect, it } from 'vitest';
import c42a from '../../../content/C/C4.2a/lesson.json';
import c42b from '../../../content/C/C4.2b/lesson.json';
import c42c from '../../../content/C/C4.2c/lesson.json';
import c43a from '../../../content/C/C4.3a/lesson.json';
import c43b from '../../../content/C/C4.3b/lesson.json';
import c44 from '../../../content/C/C4.4/lesson.json';
import c45 from '../../../content/C/C4.5/lesson.json';
import c51 from '../../../content/C/C5.1/lesson.json';
import c52 from '../../../content/C/C5.2/lesson.json';
import c53 from '../../../content/C/C5.3/lesson.json';
import { getLabScenario } from '../../data/labs';
import {
  evaluateGuidedActivity,
  evaluateLessonLab,
  type LessonDefinition,
} from '../lessonEngine';
import { expandIpv6, ipv6SamePrefix, isValidIpv6 } from '../subnetting';

const ALL_U2_LESSONS = [
  c42a,
  c42b,
  c42c,
  c43a,
  c43b,
  c44,
  c45,
  c51,
  c52,
  c53,
] as LessonDefinition[];

const LAB_IDS = ['lesson-c4-2a', 'lesson-c4-3a', 'lesson-c4-4', 'lesson-c4-5'];

describe('Fase 2 Unidad 2 — Lecciones C4.2a a C5.3 e IPv6', () => {
  it('todas las 10 lecciones tienen estructura completa y fuentes verificadas', () => {
    expect(ALL_U2_LESSONS).toHaveLength(10);
    for (const lesson of ALL_U2_LESSONS) {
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

  it('utilidades IPv6 expanden, validan y comparan prefijos correctamente', () => {
    expect(isValidIpv6('2001:db8:1::10')).toBe(true);
    expect(isValidIpv6('2001::db8::1')).toBe(false);
    expect(expandIpv6('2001:db8:1::10')).toEqual([
      '2001',
      '0db8',
      '0001',
      '0000',
      '0000',
      '0000',
      '0000',
      '0010',
    ]);
    expect(ipv6SamePrefix('2001:db8:1::10', '2001:db8:1::1', 64)).toBe(true);
    expect(ipv6SamePrefix('2001:db8:1::10', '2001:db8:2::10', 64)).toBe(false);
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

  it('actividades guiadas de Unidad 2 aprueban y reprueban correctamente', () => {
    const guidedLessons = [c42b, c42c, c43b, c51, c52, c53] as LessonDefinition[];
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
        } else {
          correctAnswers[task.id] = task.expectedText!;
          wrongAnswers[task.id] = 'INCORRECTO';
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
