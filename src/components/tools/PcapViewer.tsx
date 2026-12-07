import { useMemo, useState } from 'react';
import { Download, Network, Radio, Search, Trash2 } from 'lucide-react';
import { emulationClient } from '../../engine/emulationClient';
import type { CapturedPcapPacket, PcapSource } from '../../engine/pcapEngine';
import {
  PCAP_COLUMNS,
  buildPcapBinary,
  buildPcapCsv,
  buildPcapJson,
  buildPcapRows,
  filterPcapRows,
  followStream,
  groupPcapStreams,
} from '../../engine/pcapEngine';
import { useNetworkStore } from '../../store/useNetworkStore';
import { downloadBinary, downloadText } from '../../utils/download';
import { Badge, Button, Input, Modal, Select, cn } from '../ui/primitives';

export function PcapViewer({
  open,
  onClose,
  source,
}: {
  open: boolean;
  onClose: () => void;
  source: PcapSource;
}) {
  const emulatorRunning = useNetworkStore((s) => s.emulatorRunning);
  const devices = useNetworkStore((s) => s.devices);
  const [text, setText] = useState('');
  const [ip, setIp] = useState('');
  const [protocol, setProtocol] = useState('all');
  const [status, setStatus] = useState('all');
  const [selectedStreamId, setSelectedStreamId] = useState<string | null>(null);
  const [selectedNo, setSelectedNo] = useState<number | null>(null);
  const [capturedPackets, setCapturedPackets] = useState<CapturedPcapPacket[]>([]);
  const [captureDeviceId, setCaptureDeviceId] = useState('');
  const [capturing, setCapturing] = useState(false);
  const [captureError, setCaptureError] = useState<string | null>(null);

  const capturableDevices = useMemo(
    () => devices.filter((device) => !device.type.startsWith('switch')),
    [devices],
  );
  const activeCaptureDeviceId =
    captureDeviceId && capturableDevices.some((device) => device.id === captureDeviceId)
      ? captureDeviceId
      : (capturableDevices[0]?.id ?? '');

  const handleDockerCapture = async () => {
    if (!activeCaptureDeviceId || capturing) return;
    setCapturing(true);
    setCaptureError(null);
    try {
      const result = await emulationClient.capture(activeCaptureDeviceId, { durationSec: 3 });
      setCapturedPackets((prev) => [...prev, ...result.packets]);
    } catch (error) {
      setCaptureError(error instanceof Error ? error.message : 'Error capturando en Docker');
    } finally {
      setCapturing(false);
    }
  };

  const rows = useMemo(
    () =>
      buildPcapRows({
        logs: source.logs,
        packets: source.packets,
        bursts: source.bursts,
        captured: [...(source.captured ?? []), ...capturedPackets],
        baseTime: source.baseTime,
      }),
    [source.logs, source.packets, source.bursts, source.captured, capturedPackets, source.baseTime],
  );
  const streams = useMemo(() => groupPcapStreams(rows), [rows]);
  const protocols = useMemo(
    () => Array.from(new Set(rows.map((row) => row.protocol))).sort(),
    [rows],
  );
  const filtered = useMemo(
    () =>
      filterPcapRows(rows, {
        text,
        ip,
        protocol,
        status,
        streamId: selectedStreamId ?? undefined,
      }),
    [rows, text, ip, protocol, status, selectedStreamId],
  );
  const streamPackets = useMemo(
    () => (selectedStreamId ? followStream(rows, selectedStreamId) : []),
    [rows, selectedStreamId],
  );
  const selectedRow = rows.find((row) => row.no === selectedNo) ?? null;
  const selectedStream = streams.find((stream) => stream.streamId === selectedStreamId) ?? null;
  const filteredBytes = filtered.reduce((total, row) => total + row.length, 0);

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Visor PCAP"
      subtitle="Captura simulada · inspección de streams y exportación"
      icon={Network}
      size="full"
      footer={
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="font-mono text-[10px] text-zinc-500">
            {filtered.length}/{rows.length} paquetes · {streams.length} streams · {filteredBytes} bytes
          </span>
          <div className="flex flex-wrap items-center gap-1.5">
            <Button
              variant="secondary"
              onClick={() => downloadText('captura.csv', buildPcapCsv(filtered), 'text/csv;charset=utf-8')}
            >
              <Download size={12} />
              CSV
            </Button>
            <Button
              variant="secondary"
              onClick={() => downloadText('captura.json', buildPcapJson(filtered), 'application/json')}
            >
              <Download size={12} />
              JSON
            </Button>
            <Button
              variant="primary"
              onClick={() =>
                downloadBinary('captura.pcap', buildPcapBinary(filtered), 'application/vnd.tcpdump.pcap')
              }
            >
              <Download size={12} />
              PCAP
            </Button>
          </div>
        </div>
      }
    >
      <div className="flex flex-col gap-3 p-4">
        <div className="flex flex-wrap items-center gap-2 rounded border border-ink-700 bg-ink-950/70 p-2">
          <Search size={13} className="text-zinc-500" />
          <Input
            value={text}
            onChange={(event) => setText(event.target.value)}
            placeholder="Buscar en paquetes"
            className="h-7 w-44 text-[11px]"
            aria-label="Buscar en paquetes"
          />
          <Input
            value={ip}
            onChange={(event) => setIp(event.target.value)}
            placeholder="IP o CIDR (192.168.1.0/24)"
            className="h-7 w-56 text-[11px]"
            aria-label="Filtrar por IP o CIDR"
          />
          <Select
            value={protocol}
            onChange={(event) => setProtocol(event.target.value)}
            className="h-7 w-32 text-[11px]"
            aria-label="Filtrar por protocolo"
          >
            <option value="all">Todos los protocolos</option>
            {protocols.map((item) => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
          </Select>
          <Select
            value={status}
            onChange={(event) => setStatus(event.target.value)}
            className="h-7 w-32 text-[11px]"
            aria-label="Filtrar por estado"
          >
            <option value="all">Todos los estados</option>
            <option value="ok">Conectados</option>
            <option value="fail">Fallidos</option>
          </Select>
          {selectedStreamId ? (
            <Button
              variant="ghost"
              className="h-7 px-2 text-[11px]"
              onClick={() => setSelectedStreamId(null)}
            >
              Quitar stream
            </Button>
          ) : null}
        </div>

        {emulatorRunning && capturableDevices.length > 0 ? (
          <div className="flex flex-wrap items-center gap-2 rounded border border-emerald-500/30 bg-emerald-500/5 px-2.5 py-1.5">
            <Radio size={13} className={capturing ? 'animate-pulse text-emerald-400' : 'text-emerald-400'} />
            <span className="text-[11px] font-medium text-emerald-200">Captura real Docker</span>
            <Select
              value={activeCaptureDeviceId}
              onChange={(event) => setCaptureDeviceId(event.target.value)}
              className="h-7 w-40 text-[11px]"
              aria-label="Dispositivo para captura Docker"
            >
              {capturableDevices.map((device) => (
                <option key={device.id} value={device.id}>
                  {device.name}
                </option>
              ))}
            </Select>
            <Button
              variant="primary"
              className="h-7 px-2.5 text-[11px]"
              onClick={() => void handleDockerCapture()}
              disabled={capturing}
            >
              {capturing ? 'Capturando (3 s)...' : 'Capturar 3 s'}
            </Button>
            {capturedPackets.length > 0 ? (
              <Button
                variant="ghost"
                className="h-7 px-2 text-[11px]"
                onClick={() => setCapturedPackets([])}
              >
                <Trash2 size={12} />
                Limpiar ({capturedPackets.length})
              </Button>
            ) : null}
            {captureError ? (
              <span className="text-[11px] text-red-400">{captureError}</span>
            ) : null}
          </div>
        ) : null}

        <div className="grid min-h-[420px] grid-cols-1 gap-3 lg:grid-cols-[220px_minmax(0,1fr)_250px]">
          <aside className="flex max-h-[62vh] flex-col overflow-hidden rounded border border-ink-700 bg-ink-950/40">
            <div className="shrink-0 border-b border-ink-700 px-2 py-1.5 text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
              Streams ({streams.length})
            </div>
            <div className="min-h-0 flex-1 space-y-1 overflow-auto p-1.5">
              {streams.length === 0 ? (
                <p className="px-1 py-3 text-center text-[10px] text-zinc-600">Sin streams</p>
              ) : (
                streams.map((stream) => (
                  <button
                    key={stream.streamId}
                    type="button"
                    onClick={() => {
                      setSelectedStreamId(stream.streamId);
                      setSelectedNo(null);
                    }}
                    className={cn(
                      'w-full rounded border px-2 py-1.5 text-left transition',
                      selectedStreamId === stream.streamId
                        ? 'border-brand-500/60 bg-brand-500/10'
                        : 'border-ink-700 bg-ink-900/60 hover:border-ink-600',
                    )}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="truncate font-mono text-[10px] font-semibold text-white">
                        {stream.protocol}
                      </span>
                      <Badge
                        tone={
                          stream.status === 'fail'
                            ? 'danger'
                            : stream.status === 'mixed'
                              ? 'warn'
                              : 'ok'
                        }
                      >
                        {stream.packets}
                      </Badge>
                    </div>
                    <p className="truncate font-mono text-[9px] text-brand-300">
                      {stream.endpointA} ↔ {stream.endpointB}
                    </p>
                    <p className="font-mono text-[9px] text-zinc-500">
                      {stream.bytes} B · {stream.firstTimeRelativeMs.toFixed(1)}–{stream.lastTimeRelativeMs.toFixed(1)} ms
                    </p>
                  </button>
                ))
              )}
            </div>
          </aside>

          <div className="max-h-[62vh] overflow-auto rounded border border-ink-700 bg-ink-950/40">
            <table className="w-full border-collapse text-left font-mono text-[10px]">
              <thead className="sticky top-0 z-10 bg-ink-900 text-[9px] uppercase tracking-wider text-zinc-500">
                <tr className="border-b border-ink-700">
                  {PCAP_COLUMNS.map((column) => (
                    <th key={column} className="whitespace-nowrap px-2 py-2">
                      {column}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {filtered.map((row) => (
                  <tr
                    key={row.no}
                    onClick={() => setSelectedNo(row.no)}
                    className={cn(
                      'cursor-pointer border-b border-ink-800/70 transition hover:bg-ink-800/60',
                      selectedNo === row.no && 'bg-brand-500/10',
                      row.status === 'fail' && 'bg-red-500/[0.03]',
                    )}
                  >
                    <td className="whitespace-nowrap px-2 py-1 text-zinc-500">{row.no}</td>
                    <td className="whitespace-nowrap px-2 py-1 text-brand-300">{row.time}</td>
                    <td className="whitespace-nowrap px-2 py-1 text-slate-200">{row.source}</td>
                    <td className="whitespace-nowrap px-2 py-1 text-slate-200">{row.destination}</td>
                    <td className="whitespace-nowrap px-2 py-1">
                      <Badge tone={row.status === 'ok' ? 'brand' : 'danger'}>{row.protocol}</Badge>
                    </td>
                    <td className="whitespace-nowrap px-2 py-1 text-slate-400">{row.length}</td>
                    <td className="max-w-[420px] truncate px-2 py-1 text-zinc-400" title={row.info}>
                      {row.info}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {filtered.length === 0 ? (
              <div className="px-3 py-10 text-center text-[11px] text-zinc-500">
                No hay paquetes que coincidan con los filtros.
              </div>
            ) : null}
          </div>

          <aside className="max-h-[62vh] overflow-auto rounded border border-ink-700 bg-ink-950/40 p-2.5 font-mono text-[10px]">
            <div className="mb-2 text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
              Detalle
            </div>
            {selectedRow ? (
              <dl className="space-y-1.5">
                {[
                  ['No.', selectedRow.no],
                  ['Time', selectedRow.time],
                  ['Source', selectedRow.source],
                  ['Destination', selectedRow.destination],
                  ['Protocol', selectedRow.protocol],
                  ['Length', selectedRow.length],
                  ['Info', selectedRow.info],
                  ['Stream', selectedRow.streamId],
                  ['Estado', selectedRow.status],
                  ['TTL', selectedRow.ttl],
                  ['Secuencia', selectedRow.sequence ?? '—'],
                  ['Latencia', selectedRow.latencyMs !== undefined ? `${selectedRow.latencyMs} ms` : '—'],
                  ['Origen', selectedRow.origin],
                ].map(([label, value]) => (
                  <div key={String(label)} className="break-words">
                    <dt className="text-zinc-600">{label}</dt>
                    <dd className="text-slate-200">{value}</dd>
                  </div>
                ))}
              </dl>
            ) : selectedStream ? (
              <div className="space-y-2">
                <p className="break-all text-brand-300">{selectedStream.streamId}</p>
                <p className="text-zinc-500">
                  {selectedStream.packets} paquetes · {selectedStream.bytes} bytes · {selectedStream.successful} ok /{' '}
                  {selectedStream.failed} fallidos
                </p>
                <div className="space-y-1">
                  {streamPackets.slice(0, 24).map((row) => (
                    <button
                      key={row.no}
                      type="button"
                      onClick={() => setSelectedNo(row.no)}
                      className="block w-full truncate rounded bg-ink-900/80 px-1.5 py-1 text-left text-zinc-400 hover:text-white"
                    >
                      #{row.no} {row.time} · {row.source} → {row.destination} · {row.info}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <p className="leading-relaxed text-zinc-500">
                Selecciona un paquete o un stream para inspeccionar sus campos.
              </p>
            )}
          </aside>
        </div>
      </div>
    </Modal>
  );
}
