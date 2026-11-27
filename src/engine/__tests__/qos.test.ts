import { describe, expect, it } from 'vitest';
import { simulatePacket } from '../packetEngine';
import { connect, makePc, makeServer } from './fixtures';

describe('QoS en enlaces', () => {
  it('da prioridad a SIP/RTP y reduce la latencia de serialización', () => {
    const pc = makePc('PC1', '192.168.1.10', '255.255.255.0', '192.168.1.1');
    const server = makeServer('SRV1', '192.168.1.20');
    server.config.services.http.enabled = true;
    server.config.services.http.port = 8080;
    server.config.services.pbx.enabled = true;

    const link = connect(pc, 0, server, 0, {
      bandwidthMbps: 1,
      latencyMs: 10,
      qos: { enabled: true, voice: true, criticalPorts: [] },
    });
    const devices = [pc, server];

    const voice = simulatePacket(pc.id, server.id, devices, [link], {
      protocol: 'UDP',
      port: 5060,
      respectPacketLoss: false,
    });
    const normal = simulatePacket(pc.id, server.id, devices, [link], {
      protocol: 'TCP',
      port: 8080,
      respectPacketLoss: false,
    });

    expect(voice.success).toBe(true);
    expect(normal.success).toBe(true);
    expect(voice.rttMs).toBeLessThan(normal.rttMs ?? 0);
    expect(voice.steps.some((step) => step.detail.includes('QoS EF'))).toBe(true);
  });

  it('reduce la pérdida efectiva para puertos críticos', () => {
    const pc = makePc('PC1', '192.168.1.10');
    const server = makeServer('SRV1', '192.168.1.20');
    server.config.services.http.enabled = true;
    server.config.services.http.port = 8080;

    const link = connect(pc, 0, server, 0, {
      packetLossPercent: 50,
      qos: { enabled: true, voice: false, criticalPorts: [8080] },
    });

    const result = simulatePacket(pc.id, server.id, [pc, server], [link], {
      protocol: 'TCP',
      port: 8080,
      respectPacketLoss: false,
    });
    expect(result.steps.some((step) => step.detail.includes('loss 10.0%'))).toBe(true);
    expect(result.steps.some((step) => step.detail.includes('QoS EF'))).toBe(true);
  });
});
