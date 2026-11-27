import { describe, expect, it } from 'vitest';
import type {
  CanvasNote,
  PacketLogEntry,
  PingBurstResult,
  SubnetZone,
} from '../../types/network';
import { buildReport, type ReportInput } from '../reportEngine';
import { connect, makePc, makeRouter } from './fixtures';

function makeInput(): ReportInput {
  const router = makeRouter('RTR-1', '10.0.0.1');
  const pc = makePc('PC-<script>alert(1)</script>', '10.0.0.10');
  pc.interfaces[0].description = '<img src=x onerror=alert(1)>';

  router.config.enableSecret = 'EnableMe123!';
  router.config.services.database.password = 'SuperSecret123!';
  router.config.services.mail.accounts.push({
    id: 'mail-1',
    address: 'admin@example.local',
    name: 'Admin',
    password: 'MailPass456!',
  });
  router.config.services.fileServer.users.push({
    id: 'file-1',
    username: 'ops',
    password: 'FilePass789!',
    permission: 'admin',
  });
  router.config.services.pbx.extensions.push({
    id: 'sip-1',
    number: '101',
    name: 'Recepcion',
    password: 'SipPass000!',
  });
  router.config.notes = 'clave: ClaveInyectada123';

  const zone: SubnetZone = {
    id: 'zone-lan',
    name: 'LAN <b>principal</b>',
    network: '10.0.0.0',
    prefix: 24,
    vlanId: 10,
    color: '#3b82f6',
    x: 0,
    y: 0,
    width: 200,
    height: 140,
    gateway: '10.0.0.1',
    autoAssign: true,
  };

  const note: CanvasNote = {
    id: 'note-1',
    title: 'Nota <script>',
    text: 'Revisar enlace <b>WAN</b>',
    color: '#f59e0b',
    x: 10,
    y: 10,
    width: 180,
    height: 90,
  };

  const log: PacketLogEntry = {
    id: 'log-1',
    timestamp: 1764200000000,
    sourceName: pc.name,
    sourceIp: '10.0.0.10',
    sourceSubnet: '10.0.0.0/24',
    targetName: router.name,
    targetIp: '10.0.0.1',
    targetSubnet: '10.0.0.0/24',
    protocolLabel: 'ICMP',
    hops: 1,
    latencyMs: 2,
    success: true,
    statusLabel: 'Entregado',
    detail: 'token=TokenValue123; <b>ok</b>',
  };

  const burst: PingBurstResult = {
    sourceId: pc.id,
    targetId: router.id,
    sent: 4,
    received: 4,
    lost: 0,
    lossPercent: 0,
    minMs: 1,
    maxMs: 3,
    avgMs: 2,
    results: [],
    summary: 'Ping correcto',
  };

  return {
    workspaceName: 'Lab <script>alert(1)</script> & "QA" O\'Brien',
    devices: [router, pc],
    links: [connect(router, 0, pc, 0)],
    zones: [zone],
    notes: [note],
    packetLogs: [log],
    lastBurst: burst,
  };
}

describe('reportEngine', () => {
  it('genera un informe HTML autocontenido, escapado y sin secretos', () => {
    const input = makeInput();
    const html = buildReport(input);

    expect(html).toContain('Lab &lt;script&gt;alert(1)&lt;/script&gt; &amp; &quot;QA&quot; O&#39;Brien');
    expect(html).toContain('&lt;img src=x onerror=alert(1)&gt;');
    expect(html).toContain('&lt;b&gt;WAN&lt;/b&gt;');
    expect(html).not.toContain('<script');
    expect(html).not.toContain('<link');

    expect(html).toContain('Resumen de topología');
    expect(html).toContain('IPAM derivada de interfaces');
    expect(html).toContain('Zonas');
    expect(html).toContain('Notas');
    expect(html).toContain('Tráfico reciente');
    expect(html).toContain('Configuración relevante');
    expect((html.match(/<table/g) ?? []).length).toBeGreaterThanOrEqual(7);

    expect(html).toContain('<style>');
    expect(html).toContain('@media print');
    expect(html).toContain('print-color-adjust');
    expect(html).toContain('break-inside');

    expect(html).toContain('••••');
    for (const secret of [
      'EnableMe123!',
      'SuperSecret123!',
      'MailPass456!',
      'FilePass789!',
      'SipPass000!',
      'ClaveInyectada123',
      'TokenValue123',
    ]) {
      expect(html).not.toContain(secret);
    }
  });

  it('es puro y no modifica la entrada', () => {
    const input = makeInput();
    const snapshot = JSON.stringify(input.devices);

    expect(buildReport(input)).toBe(buildReport(input));
    expect(JSON.stringify(input.devices)).toBe(snapshot);
  });
});
