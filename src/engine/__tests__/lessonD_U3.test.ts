import { describe, expect, it } from 'vitest';
import d511 from '../../../content/D/D5.1.1/lesson.json';
import d512 from '../../../content/D/D5.1.2/lesson.json';
import d513 from '../../../content/D/D5.1.3/lesson.json';
import d514 from '../../../content/D/D5.1.4/lesson.json';
import d515 from '../../../content/D/D5.1.5/lesson.json';
import d521 from '../../../content/D/D5.2.1/lesson.json';
import d522 from '../../../content/D/D5.2.2/lesson.json';
import d523 from '../../../content/D/D5.2.3/lesson.json';
import d53 from '../../../content/D/D5.3/lesson.json';
import d61 from '../../../content/D/D6.1/lesson.json';
import d621 from '../../../content/D/D6.2.1/lesson.json';
import d622 from '../../../content/D/D6.2.2/lesson.json';
import d623 from '../../../content/D/D6.2.3/lesson.json';
import { getLabScenario } from '../../data/labs';
import {
  evaluateGuidedActivity,
  evaluateLessonLab,
  type LessonDefinition,
} from '../lessonEngine';
import {
  canAccessDocument,
  checkWebFilterPolicy,
  correlateFailedLogins,
  evaluateEmailAuth,
  evaluateIdpsEvent,
  evaluateMdmCompliance,
  quarantineSample,
  selectiveWipeCorporateApp,
} from '../securityDefenseEngine';

const ALL_D_U3_LESSONS = [
  d511,
  d512,
  d513,
  d514,
  d515,
  d521,
  d522,
  d523,
  d53,
  d61,
  d621,
  d622,
  d623,
] as LessonDefinition[];

const LAB_IDS = ['lesson-d5-1-1', 'lesson-d5-1-3', 'lesson-d6-2-2'];

describe('Fase 6 Unidad 3 — Lecciones D5.1.1 a D6.2.3 y securityDefenseEngine', () => {
  it('todas las 13 lecciones tienen estructura completa y fuentes verificadas', () => {
    expect(ALL_D_U3_LESSONS).toHaveLength(13);
    for (const lesson of ALL_D_U3_LESSONS) {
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

  it('actividades evaluables (D5.1.2, D5.1.4–D5.3, D6.1, D6.2.1, D6.2.3) aprueban y reprueban', () => {
    const guidedLessons = [d512, d514, d515, d521, d522, d523, d53, d61, d621, d623] as LessonDefinition[];
    for (const lesson of guidedLessons) {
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
    }
  });

  it('D5.1.2 IDS/IPS: IDS solo alerta y IPS alerta + bloquea', () => {
    expect(evaluateIdpsEvent('ids', true)).toEqual({ action: 'alert', alerted: true, blocked: false });
    expect(evaluateIdpsEvent('ips', true)).toEqual({ action: 'block', alerted: true, blocked: true });
  });

  it('D5.1.3 Antivirus: envía muestra inofensiva a cuarentena y aísla equipo', () => {
    const res = quarantineSample('eicar-test.txt', []);
    expect(res.quarantined).toBe(true);
    expect(res.hostIsolated).toBe(true);
    expect(res.files).toContain('eicar-test.txt');
  });

  it('D5.1.4 Filtrado web por rol: bloquea malware a todos y redes sociales a estudiantes', () => {
    expect(checkWebFilterPolicy('estudiante', 'educativo').allowed).toBe(true);
    expect(checkWebFilterPolicy('estudiante', 'redes-sociales').allowed).toBe(false);
    expect(checkWebFilterPolicy('docente', 'redes-sociales').allowed).toBe(true);
    expect(checkWebFilterPolicy('admin', 'malware').allowed).toBe(false);
  });

  it('D5.1.5 Antispam SPF/DKIM/DMARC: rechaza o envía a cuarentena según política', () => {
    expect(evaluateEmailAuth('pass', 'fail', 'reject').disposition).toBe('deliver');
    expect(evaluateEmailAuth('fail', 'fail', 'reject').disposition).toBe('reject');
    expect(evaluateEmailAuth('fail', 'fail', 'quarantine').disposition).toBe('quarantine');
  });

  it('D5.2.1–D5.2.3 MDM, MCM y MAM: cumplimiento móvil, acceso por rol y borrado selectivo', () => {
    expect(evaluateMdmCompliance({ passcodeEnabled: true, diskEncrypted: true, osPatched: true, rootedOrJailbroken: false }).compliant).toBe(true);
    expect(evaluateMdmCompliance({ passcodeEnabled: true, diskEncrypted: false, osPatched: true, rootedOrJailbroken: true }).networkAccess).toBe(false);

    expect(canAccessDocument('finanzas', 'confidencial-finanzas')).toBe(true);
    expect(canAccessDocument('invitado', 'confidencial-finanzas')).toBe(false);

    const remaining = selectiveWipeCorporateApp([
      { id: 'correo-corp', corporate: true, data: 'work' },
      { id: 'fotos', corporate: false, data: 'personal' },
    ]);
    expect(remaining).toEqual([{ id: 'fotos', corporate: false, data: 'personal' }]);
  });

  it('D5.3 SIEM: dispara alerta al superar umbral de fallos en ventana de 60 s', () => {
    const res = correlateFailedLogins(
      [
        { sourceIp: '198.51.100.77', success: false, timestampSec: 10 },
        { sourceIp: '198.51.100.77', success: false, timestampSec: 18 },
        { sourceIp: '198.51.100.77', success: false, timestampSec: 25 },
        { sourceIp: '198.51.100.77', success: false, timestampSec: 33 },
        { sourceIp: '198.51.100.77', success: false, timestampSec: 42 },
        { sourceIp: '10.0.0.5', success: false, timestampSec: 20 },
      ],
      5,
      60,
    );
    expect(res.find((r) => r.sourceIp === '198.51.100.77')?.alertTriggered).toBe(true);
    expect(res.find((r) => r.sourceIp === '10.0.0.5')?.alertTriggered).toBe(false);
  });
});
