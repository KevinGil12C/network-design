import { describe, expect, it } from 'vitest';
import d41 from '../../../content/D/D4.1/lesson.json';
import d42 from '../../../content/D/D4.2/lesson.json';
import d43 from '../../../content/D/D4.3/lesson.json';
import d44 from '../../../content/D/D4.4/lesson.json';
import d451 from '../../../content/D/D4.5.1/lesson.json';
import d452 from '../../../content/D/D4.5.2/lesson.json';
import d453 from '../../../content/D/D4.5.3/lesson.json';
import d454 from '../../../content/D/D4.5.4/lesson.json';
import {
  buildBlockchain,
  decryptAesGcm,
  embedLsbText,
  encryptAesGcm,
  extractLsbText,
  generateSigningKeyPair,
  signMessage,
  simulateBb84,
  validateX509Chain,
  verifyBlockchain,
  verifyMessage,
} from '../cryptoLabEngine';
import { evaluateGuidedActivity, type LessonDefinition } from '../lessonEngine';

const ALL_D_U2_LESSONS = [
  d41,
  d42,
  d43,
  d44,
  d451,
  d452,
  d453,
  d454,
] as LessonDefinition[];

describe('Fase 6 Unidad 2 — Lecciones D4.1 a D4.5.4 y cryptoLabEngine', () => {
  it('todas las 8 lecciones tienen estructura completa y fuentes verificadas', () => {
    expect(ALL_D_U2_LESSONS).toHaveLength(8);
    for (const lesson of ALL_D_U2_LESSONS) {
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

  it('actividades evaluables (D4.1–D4.5.4) aprueban y reprueban correctamente', () => {
    for (const lesson of ALL_D_U2_LESSONS) {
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

  it('D4.1 AES-GCM: descifra íntegro y rechaza 1 byte alterado', async () => {
    const key = new Uint8Array(32).fill(7);
    const payload = await encryptAesGcm(key, 'Secreto aislado del laboratorio');
    const ok = await decryptAesGcm(key, payload);
    expect(ok.ok).toBe(true);
    expect(ok.plaintext).toBe('Secreto aislado del laboratorio');

    const tampered = {
      iv: payload.iv,
      ciphertext: new Uint8Array(payload.ciphertext),
    };
    tampered.ciphertext[0] ^= 0xff;
    const fail = await decryptAesGcm(key, tampered);
    expect(fail.ok).toBe(false);
  });

  it('D4.2 / D4.5.2 Firma digital ECDSA: verifica mensaje íntegro y rechaza mensaje alterado', async () => {
    const kp = await generateSigningKeyPair();
    const sig = await signMessage(kp.privateKey, 'Aprobado presupuesto Q3');
    expect(await verifyMessage(kp.publicKey, 'Aprobado presupuesto Q3', sig)).toBe(true);
    expect(await verifyMessage(kp.publicKey, 'Aprobado presupuesto Q4', sig)).toBe(false);
  });

  it('D4.4 BB84: canal limpio tiene 0 % error y presencia de Eva dispara QBER > 11 %', () => {
    const clean = simulateBb84(256, false, 123);
    expect(clean.qberPercent).toBe(0);
    expect(clean.eavesdropperDetected).toBe(false);

    const spied = simulateBb84(256, true, 123);
    expect(spied.qberPercent).toBeGreaterThan(11);
    expect(spied.eavesdropperDetected).toBe(true);
  });

  it('D4.5.1 X.509: aprueba cadena vigente y rechaza certificado vencido', () => {
    const validChain = [
      { subject: 'web.lab', issuer: 'CA-Intermedia', notBefore: '2025-01-01', notAfter: '2027-12-31', isCa: false },
      { subject: 'CA-Intermedia', issuer: 'Root-CA', notBefore: '2024-01-01', notAfter: '2030-12-31', isCa: true },
      { subject: 'Root-CA', issuer: 'Root-CA', notBefore: '2020-01-01', notAfter: '2035-12-31', isCa: true },
    ];
    expect(validateX509Chain(validChain, '2026-06-01').valid).toBe(true);

    const expiredChain = [
      { ...validChain[0], notAfter: '2025-12-31' },
      validChain[1],
      validChain[2],
    ];
    expect(validateX509Chain(expiredChain, '2026-06-01').valid).toBe(false);
  });

  it('D4.5.3 Esteganografía LSB: oculta y recupera texto íntegro', () => {
    const container = new Uint8Array(128).fill(180);
    const stego = embedLsbText(container, 'RED-SEGURA');
    expect(extractLsbText(stego)).toBe('RED-SEGURA');
  });

  it('D4.5.4 Blockchain: valida cadena íntegra e invalida al alterar un bloque', async () => {
    const chain = await buildBlockchain(['Genesis', 'Tx1: $100', 'Tx2: $200']);
    expect((await verifyBlockchain(chain)).valid).toBe(true);

    chain[1].data = 'Tx1: $9999';
    const check = await verifyBlockchain(chain);
    expect(check.valid).toBe(false);
    expect(check.brokenAtIndex).toBe(1);
  });
});
