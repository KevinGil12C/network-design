import { describe, expect, it } from 'vitest';
import { LAB_SCENARIOS, getLabScenario } from '../../data/labs';
import { evaluateLab, evaluateObjective, getLabContext, pingWorks } from '../labEngine';
import type { LabObjective, LabScenario, TemplateBundle } from '../../types/network';

function deepFreeze<T>(value: T): T {
  if (value && typeof value === 'object') {
    for (const item of Object.values(value as Record<string, unknown>)) deepFreeze(item);
    Object.freeze(value);
  }
  return value;
}

function snapshot(bundle: TemplateBundle): string {
  return JSON.stringify({
    devices: bundle.devices,
    links: bundle.links,
    zones: bundle.zones,
  });
}

describe('laboratorios de red', () => {
  it('registra seis escenarios con identificadores únicos', () => {
    expect(LAB_SCENARIOS).toHaveLength(6);
    expect(new Set(LAB_SCENARIOS.map((scenario) => scenario.id)).size).toBe(6);
    expect(getLabScenario(LAB_SCENARIOS[0].id)).toBe(LAB_SCENARIOS[0]);
  });

  for (const scenario of LAB_SCENARIOS) {
    it(`${scenario.id}: la solución completa todos los objetivos`, () => {
      const bundle = scenario.solution;
      const result = evaluateLab(scenario, bundle.devices, bundle.links, bundle.zones);
      expect(result.completed).toEqual(scenario.objectives.map((objective) => objective.id));
      expect(result.total).toBe(scenario.objectives.length);
      expect(result.score).toBe(100);
      expect(result.passed).toBe(true);
    });

    it(`${scenario.id}: la topología inicial no está completa`, () => {
      const bundle = scenario.initialTopology;
      const result = evaluateLab(scenario, bundle.devices, bundle.links, bundle.zones);
      expect(result.passed).toBe(false);
      expect(result.completed.length).toBeLessThan(result.total);
      expect(result.score).toBeLessThan(100);
    });
  }

  it('no muta la topología ni el escenario y es determinista', () => {
    const scenario = deepFreeze(LAB_SCENARIOS[0]);
    const bundle = scenario.solution;
    const before = snapshot(bundle);
    const first = evaluateLab(scenario, bundle.devices, bundle.links, bundle.zones);
    const second = evaluateLab(scenario, bundle.devices, bundle.links, bundle.zones);
    expect(snapshot(bundle)).toBe(before);
    expect(second).toEqual(first);
  });

  it('un validador que lanza errores se considera fallido sin propagar la excepción', () => {
    const ctx = getLabContext(
      LAB_SCENARIOS[0].solution.devices,
      LAB_SCENARIOS[0].solution.links,
      LAB_SCENARIOS[0].solution.zones,
    );
    const broken = {
      id: 'objetivo-roto',
      title: 'Roto',
      description: 'Lanza una excepción',
      validate: () => {
        throw new Error('fallo interno');
      },
    } satisfies LabObjective;
    const missing = {
      id: 'objetivo-invalido',
      title: 'Inválido',
      description: 'Sin función de validación',
      validate: undefined,
    } as unknown as LabObjective;
    expect(evaluateObjective(broken, ctx)).toBe(false);
    expect(evaluateObjective(missing, ctx)).toBe(false);

    const scenario = {
      ...LAB_SCENARIOS[0],
      objectives: [missing, broken, LAB_SCENARIOS[0].objectives[5]],
    } as LabScenario;
    const result = evaluateLab(
      scenario,
      LAB_SCENARIOS[0].solution.devices,
      LAB_SCENARIOS[0].solution.links,
      LAB_SCENARIOS[0].solution.zones,
    );
    expect(result.completed).toEqual(['lab1-ping']);
    expect(result.score).toBe(33);
    expect(result.passed).toBe(false);
  });

  it('el helper de ping funciona fuera de React', () => {
    const bundle = LAB_SCENARIOS[0].solution;
    const ctx = getLabContext(bundle.devices, bundle.links, bundle.zones);
    expect(pingWorks(ctx, 'lab1-pc1', 'lab1-srv1')).toBe(true);
  });
});
