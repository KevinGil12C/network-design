import { describe, expect, it } from 'vitest';
import type { PacketLogEntry, PacketResult, PingBurstResult, SimPacket } from '../../types/network';
import {
  buildPcapBinary,
  buildPcapCsv,
  buildPcapJson,
  buildPcapRows,
  filterPcapRows,
} from '../pcapEngine';

function resultado(success: boolean, rttMs: number): PacketResult {
  return {
    success,
    steps: [],
    pathDeviceIds: ['pc-1', 'pc-2'],
    pathLinkIds: [],
    protocol: 'ICMP',
    sourceId: 'pc-1',
    targetId: 'pc-2',
    sourceIp: '192.168.1.10',
    targetIp: '192.168.1.20',
    rttMs,
    statusLabel: success ? 'CONECTADO' : 'RECHAZADO',
  };
}

function rafaga(resultados: PacketResult[]): PingBurstResult {
  const recibidos = resultados.filter((item) => item.success).length;
  return {
    sourceId: 'pc-1',
    targetId: 'pc-2',
    sent: resultados.length,
    received: recibidos,
    lost: resultados.length - recibidos,
    lossPercent: Math.round(((resultados.length - recibidos) / resultados.length) * 100),
    minMs: 0,
    maxMs: 0,
    avgMs: 0,
    results: resultados,
    summary: 'Ráfaga de prueba',
  };
}

function registro(
  id: string,
  sourceIp: string,
  targetIp: string,
  protocolLabel: string,
  success: boolean,
  timestamp: number,
  detail?: string,
): PacketLogEntry {
  return {
    id,
    timestamp,
    sourceName: sourceIp,
    sourceIp,
    sourceSubnet: `${sourceIp}/24`,
    targetName: targetIp,
    targetIp,
    targetSubnet: `${targetIp}/24`,
    protocolLabel,
    hops: 1,
    success,
    statusLabel: success ? 'CONECTADO' : 'RECHAZADO',
    detail,
  };
}

describe('pcapEngine — visor PCAP', () => {
  it('genera exactamente cuatro filas ICMP a partir de una ráfaga de cuatro pings', () => {
    const filas = buildPcapRows({
      bursts: [rafaga([resultado(true, 1.2), resultado(true, 1.4), resultado(false, 0), resultado(true, 1.1)])],
      baseTime: 5000,
    });

    expect(filas).toHaveLength(4);
    expect(filas.map((fila) => fila.protocol)).toEqual(['ICMP', 'ICMP', 'ICMP', 'ICMP']);
    expect(filas.map((fila) => fila.no)).toEqual([1, 2, 3, 4]);
    expect(filas.map((fila) => fila.timeRelativeMs)).toEqual([0, 1000, 2000, 3000]);
    expect(filas.map((fila) => fila.time)).toEqual(['0.000000', '1.000000', '2.000000', '3.000000']);
  });

  it('evita duplicar el mismo evento cuando llega desde logs, paquetes y ráfagas', () => {
    const resultados = [resultado(true, 1), resultado(true, 2), resultado(true, 3), resultado(true, 4)];
    const burst = rafaga(resultados);
    const logs = resultados.map((item, indice) =>
      registro(`log-${indice}`, item.sourceIp!, item.targetIp!, 'ICMP', true, 1000 + indice * 1000),
    );
    const packets: SimPacket[] = resultados.map((item, indice) => ({
      id: `pkt-${indice}`,
      sourceId: item.sourceId,
      targetId: item.targetId,
      label: 'ICMP',
      createdAt: 1000 + indice * 1000,
      result: item,
    }));

    const filas = buildPcapRows({ logs, packets, bursts: [burst], baseTime: 1000 });

    expect(filas).toHaveLength(4);
    expect(filas.every((fila) => fila.origin === 'log')).toBe(true);
  });

  it('calcula un streamId simétrico y determinista al invertir origen y destino', () => {
    const directo = registro('a', '10.0.0.1', '10.0.0.2', 'TCP:443 HTTPS', true, 1000);
    const inverso = registro('b', '10.0.0.2', '10.0.0.1', 'TCP:443 HTTPS', true, 2000);
    const filas = buildPcapRows({ logs: [directo, inverso] });

    expect(filas).toHaveLength(2);
    expect(filas[0].streamId).toBe(filas[1].streamId);
    expect(filas[0].streamId).toBe('TCP:10.0.0.1:10.0.0.2:0-443');
    expect(buildPcapRows({ logs: [inverso, directo] })[0].streamId).toBe(filas[0].streamId);
  });

  it('filtra por IP literal, CIDR, protocolo, estado, texto y stream', () => {
    const filas = buildPcapRows({
      logs: [
        registro('a', '192.168.1.10', '192.168.1.20', 'TCP:443 HTTPS', true, 1000, 'Conexión TLS'),
        registro('b', '10.0.0.1', '10.0.0.2', 'UDP:53 DNS', false, 2000, 'Puerto cerrado'),
      ],
    });

    expect(filterPcapRows(filas, { ip: '192.168.1.10' })).toHaveLength(1);
    expect(filterPcapRows(filas, { ip: '192.168.1.0/24' })).toHaveLength(1);
    expect(filterPcapRows(filas, { ip: '10.0.0.' })).toHaveLength(1);
    expect(filterPcapRows(filas, { protocol: 'tcp' })).toHaveLength(1);
    expect(filterPcapRows(filas, { status: 'fail' })).toHaveLength(1);
    expect(filterPcapRows(filas, { text: 'puerto cerrado' })).toHaveLength(1);
    expect(filterPcapRows(filas, { streamId: filas[1].streamId })).toHaveLength(1);
    expect(filterPcapRows(filas, { status: 'all' })).toHaveLength(2);
  });

  it('genera un CSV con BOM UTF-8 y la cabecera exacta', () => {
    const filas = buildPcapRows({ bursts: [rafaga([resultado(true, 1)])], baseTime: 1000 });
    const csv = buildPcapCsv(filas);

    expect(csv.startsWith('\uFEFFNo.,Time,Source,Destination,Protocol,Length,Info')).toBe(true);
    expect(csv.split('\r\n')).toHaveLength(3);
    expect(csv).toContain('192.168.1.10');
  });

  it('serializa un JSON legible con columnas, streams y paquetes', () => {
    const filas = buildPcapRows({ bursts: [rafaga([resultado(true, 1), resultado(true, 2)])] });
    const documento = JSON.parse(buildPcapJson(filas));

    expect(documento.columns).toEqual(['No.', 'Time', 'Source', 'Destination', 'Protocol', 'Length', 'Info']);
    expect(documento.packets).toHaveLength(2);
    expect(documento.streams).toHaveLength(1);
    expect(documento.streams[0].packets).toBe(2);
  });

  it('serializa un binario PCAP con magic d4 c3 b2 a1 y registros Ethernet/IPv4/ICMP', () => {
    const filas = buildPcapRows({
      bursts: [rafaga([resultado(true, 1), resultado(true, 2), resultado(true, 3), resultado(true, 4)])],
    });
    const bytes = buildPcapBinary(filas);
    const vista = new DataView(bytes.buffer);

    expect(Array.from(bytes.slice(0, 4))).toEqual([0xd4, 0xc3, 0xb2, 0xa1]);
    expect(vista.getUint16(4, true)).toBe(2);
    expect(vista.getUint16(6, true)).toBe(4);
    expect(vista.getUint32(20, true)).toBe(1);

    let desplazamiento = 24;
    let registros = 0;
    while (desplazamiento + 16 <= bytes.length) {
      const longitud = vista.getUint32(desplazamiento + 8, true);
      expect(vista.getUint16(desplazamiento + 16 + 12, true)).toBe(0x0800);
      expect(bytes[desplazamiento + 16 + 23]).toBe(1);
      desplazamiento += 16 + longitud;
      registros += 1;
    }
    expect(registros).toBe(4);
    expect(desplazamiento).toBe(bytes.length);
  });
});
