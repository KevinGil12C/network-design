import { describe, expect, it } from 'vitest';
import {
  simulatePacketAsync,
  simulatePingBurstAsync,
} from '../simulationClient';
import { connect, makePc } from './fixtures';

describe('simulationClient', () => {
  it('cae al modo síncrono cuando no hay Web Worker', async () => {
    const pc1 = makePc('PC1', '192.168.1.10');
    const pc2 = makePc('PC2', '192.168.1.20');
    const links = [connect(pc1, 0, pc2, 0)];
    const result = await simulatePacketAsync(pc1.id, pc2.id, [pc1, pc2], links);
    expect(result.success).toBe(true);
  });

  it('ejecuta ráfagas de ping con fallback síncrono', async () => {
    const pc1 = makePc('PC1', '192.168.1.10');
    const pc2 = makePc('PC2', '192.168.1.20');
    const links = [connect(pc1, 0, pc2, 0)];
    const burst = await simulatePingBurstAsync(pc1.id, pc2.id, [pc1, pc2], links, 3);
    expect(burst.received).toBe(3);
    expect(burst.sent).toBe(3);
  });
});
