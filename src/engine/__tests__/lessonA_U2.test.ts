import { describe, expect, it } from 'vitest';
import a31 from '../../../content/A/A3.1/lesson.json';
import a32 from '../../../content/A/A3.2/lesson.json';
import a33 from '../../../content/A/A3.3/lesson.json';
import a34 from '../../../content/A/A3.4/lesson.json';
import a35 from '../../../content/A/A3.5/lesson.json';
import a41 from '../../../content/A/A4.1/lesson.json';
import a42 from '../../../content/A/A4.2/lesson.json';
import a43 from '../../../content/A/A4.3/lesson.json';
import a44 from '../../../content/A/A4.4/lesson.json';
import a45 from '../../../content/A/A4.5/lesson.json';
import { getLabScenario } from '../../data/labs';
import {
  evaluateGuidedActivity,
  evaluateLessonLab,
  type LessonDefinition,
} from '../lessonEngine';
import { emitLinkDownTrap, pollSnmpDevices, snmpGet } from '../snmpEngine';

const ALL_A_U2_LESSONS = [
  a31,
  a32,
  a33,
  a34,
  a35,
  a41,
  a42,
  a43,
  a44,
  a45,
] as LessonDefinition[];

const LAB_IDS = [
  'lesson-a3-1',
  'lesson-a3-2',
  'lesson-a3-3',
  'lesson-a3-4',
  'lesson-a4-1',
  'lesson-a4-2',
  'lesson-a4-3',
  'lesson-a4-4',
];

describe('Fase 5 Unidad 2 — Lecciones A3.1 a A4.5 (TMN y SNMP)', () => {
  it('todas las 10 lecciones tienen estructura completa y fuentes verificadas', () => {
    expect(ALL_A_U2_LESSONS).toHaveLength(10);
    for (const lesson of ALL_A_U2_LESSONS) {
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

  it('actividades guiadas (A3.5, A4.5) aprueban y reprueban correctamente', () => {
    const guidedLessons = [a35, a45] as LessonDefinition[];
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

  it('snmpEngine: rechaza comunidad incorrecta, lee OIDs, detecta caída en polling y emite linkDown', () => {
    const s42 = getLabScenario('lesson-a4-2')!;
    const r42 = s42.solution.devices.find((d) => d.id === 'a42-r1')!;
    expect(snmpGet(r42, 'wrong', '1.3.6.1.2.1.1.5.0', s42.solution.links).ok).toBe(false);
    expect(snmpGet(r42, 'mib-ro', '1.3.6.1.2.1.1.5.0', s42.solution.links).value).toBe('R-MIB-01');
    expect(snmpGet(r42, 'mib-ro', '1.3.6.1.2.1.2.2.1.8.1', s42.solution.links).value).toBe(1);

    const s43 = getLabScenario('lesson-a4-3')!;
    const samples = pollSnmpDevices(s43.solution.devices, s43.solution.links, 'poll-ro', 60, 60);
    expect(samples[0]?.downInterfaces.some((i) => i.name === 'Gi0/1')).toBe(true);

    const s44 = getLabScenario('lesson-a4-4')!;
    const r44 = s44.solution.devices.find((d) => d.id === 'a44-r1')!;
    const trap = emitLinkDownTrap(r44, 2, 12345);
    expect(trap?.trapType).toBe('linkDown');
    expect(trap?.oid).toBe('1.3.6.1.6.3.1.1.5.3');
  });
});
