import { useEffect, useMemo, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Layers,
  Pause,
  Play,
  RotateCcw,
} from 'lucide-react';
import { buildPduTimeline } from '../../engine/pduStepEngine';
import { useNetworkStore } from '../../store/useNetworkStore';
import { Badge, Button, Modal, Select, cn } from '../ui/primitives';

export function PduSimulationModal({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const simPackets = useNetworkStore((s) => s.simPackets);
  const devices = useNetworkStore((s) => s.devices);
  const links = useNetworkStore((s) => s.links);

  const packetsWithTrace = useMemo(
    () => simPackets.filter((packet) => Boolean(packet.result && packet.result.steps.length > 0)),
    [simPackets],
  );
  const [selectedPacketId, setSelectedPacketId] = useState('');
  const [stepIndex, setStepIndex] = useState(0);
  const [playing, setPlaying] = useState(false);

  const activePacket = useMemo(() => {
    if (packetsWithTrace.length === 0) return null;
    return (
      packetsWithTrace.find((packet) => packet.id === selectedPacketId) ??
      packetsWithTrace[packetsWithTrace.length - 1]
    );
  }, [packetsWithTrace, selectedPacketId]);

  const events = useMemo(
    () => (activePacket ? buildPduTimeline(activePacket, devices, links) : []),
    [activePacket, devices, links],
  );

  const boundedIndex = events.length > 0 ? Math.min(stepIndex, events.length - 1) : 0;
  const activeEvent = events[boundedIndex] ?? null;

  useEffect(() => {
    setStepIndex(0);
    setPlaying(false);
  }, [activePacket?.id]);

  useEffect(() => {
    if (!playing || events.length === 0) return;
    if (boundedIndex >= events.length - 1) {
      setPlaying(false);
      return;
    }
    const timer = setTimeout(() => {
      setStepIndex((prev) => Math.min(events.length - 1, prev + 1));
    }, 850);
    return () => clearTimeout(timer);
  }, [playing, boundedIndex, events.length]);

  const deviceName = (id: string) => devices.find((d) => d.id === id)?.name ?? id;

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Simulación PDU paso a paso"
      subtitle="Event List e Inspector de capas OSI (L1–L4) por cada salto"
      icon={Layers}
      size="full"
      footer={
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="font-mono text-[10px] text-zinc-500">
            {events.length > 0
              ? `Evento ${boundedIndex + 1} de ${events.length} · ${activeEvent?.deviceName ?? ''}`
              : 'Sin paquetes simulados todavía'}
          </span>
          <div className="flex items-center gap-1.5">
            <Button
              variant="secondary"
              onClick={() => {
                setPlaying(false);
                setStepIndex(0);
              }}
              disabled={events.length === 0 || boundedIndex === 0}
            >
              <RotateCcw size={12} />
              Reiniciar
            </Button>
            <Button
              variant="secondary"
              onClick={() => {
                setPlaying(false);
                setStepIndex((prev) => Math.max(0, prev - 1));
              }}
              disabled={events.length === 0 || boundedIndex === 0}
            >
              <ChevronLeft size={12} />
              Anterior
            </Button>
            <Button
              variant="secondary"
              onClick={() => setPlaying((prev) => !prev)}
              disabled={events.length <= 1}
            >
              {playing ? <Pause size={12} /> : <Play size={12} />}
              {playing ? 'Pausar' : 'Auto'}
            </Button>
            <Button
              variant="primary"
              onClick={() => {
                setPlaying(false);
                setStepIndex((prev) => Math.min(events.length - 1, prev + 1));
              }}
              disabled={events.length === 0 || boundedIndex >= events.length - 1}
            >
              Capture / Forward
              <ChevronRight size={12} />
            </Button>
          </div>
        </div>
      }
    >
      <div className="flex flex-col gap-3 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2 rounded border border-ink-700 bg-ink-950/70 p-2">
          <div className="flex items-center gap-2">
            <span className="text-[11px] font-medium text-zinc-300">PDU simulado:</span>
            <Select
              value={activePacket?.id ?? ''}
              onChange={(event) => setSelectedPacketId(event.target.value)}
              className="h-7 w-80 text-[11px]"
              aria-label="Seleccionar paquete simulado"
            >
              {packetsWithTrace.length === 0 ? (
                <option value="">Sin paquetes disponibles</option>
              ) : (
                packetsWithTrace.map((packet) => (
                  <option key={packet.id} value={packet.id}>
                    {deviceName(packet.sourceId)} → {deviceName(packet.targetId)} ({packet.label})
                  </option>
                ))
              )}
            </Select>
          </div>
          {activePacket?.result ? (
            <Badge tone={activePacket.result.success ? 'ok' : 'danger'}>
              {activePacket.result.success ? 'Entregado' : 'Descartado'}
              {activePacket.result.rttMs !== undefined ? ` · ${activePacket.result.rttMs} ms` : ''}
            </Badge>
          ) : null}
        </div>

        {events.length === 0 ? (
          <div className="flex min-h-[320px] items-center justify-center rounded border border-ink-700 bg-ink-950/40 p-6 text-center text-xs text-zinc-500">
            Envía un paquete o ejecuta un <code className="mx-1 text-zinc-300">ping</code> en el simulador para inspeccionar su Event List y capas OSI paso a paso.
          </div>
        ) : (
          <div className="grid min-h-[420px] grid-cols-1 gap-3 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
            <div className="flex max-h-[60vh] flex-col overflow-hidden rounded border border-ink-700 bg-ink-950/40">
              <div className="shrink-0 border-b border-ink-700 px-3 py-1.5 text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                Event List ({events.length} eventos)
              </div>
              <div className="min-h-0 flex-1 overflow-auto font-mono text-[11px]">
                <table className="w-full border-collapse text-left">
                  <thead className="sticky top-0 bg-ink-900 text-[9px] uppercase tracking-wider text-zinc-500">
                    <tr className="border-b border-ink-800">
                      <th className="px-2 py-1.5">Tiempo</th>
                      <th className="px-2 py-1.5">Equipo</th>
                      <th className="px-2 py-1.5">Capa</th>
                      <th className="px-2 py-1.5">Evento</th>
                      <th className="px-2 py-1.5">Estado</th>
                    </tr>
                  </thead>
                  <tbody>
                    {events.map((item) => (
                      <tr
                        key={`${item.index}-${item.layer}-${item.deviceName}`}
                        onClick={() => {
                          setPlaying(false);
                          setStepIndex(item.index);
                        }}
                        className={cn(
                          'cursor-pointer border-b border-ink-800/60 transition hover:bg-ink-900/70',
                          boundedIndex === item.index && 'bg-brand-500/15',
                        )}
                      >
                        <td className="whitespace-nowrap px-2 py-1.5 text-zinc-500">
                          {item.timeMs.toFixed(2)} ms
                        </td>
                        <td className="whitespace-nowrap px-2 py-1.5 text-sky-300">
                          {item.deviceName}
                        </td>
                        <td className="whitespace-nowrap px-2 py-1.5 text-zinc-300">
                          {item.layer}
                        </td>
                        <td className="px-2 py-1.5 text-zinc-200">{item.title}</td>
                        <td className="px-2 py-1.5">
                          <Badge
                            tone={
                              item.status === 'ok'
                                ? 'ok'
                                : item.status === 'warn'
                                  ? 'warn'
                                  : 'danger'
                            }
                          >
                            {item.status.toUpperCase()}
                          </Badge>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <aside className="flex max-h-[60vh] flex-col overflow-hidden rounded border border-ink-700 bg-ink-950/40">
              <div className="shrink-0 border-b border-ink-700 px-3 py-1.5 text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                Inspector OSI · {activeEvent?.deviceName}
              </div>
              {activeEvent ? (
                <div className="min-h-0 flex-1 space-y-2.5 overflow-auto p-3 text-[11px]">
                  <div className="rounded border border-ink-700 bg-ink-900/70 p-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-zinc-100">{activeEvent.title}</span>
                      <Badge
                        tone={
                          activeEvent.status === 'ok'
                            ? 'ok'
                            : activeEvent.status === 'warn'
                              ? 'warn'
                              : 'danger'
                        }
                      >
                        {activeEvent.layer}
                      </Badge>
                    </div>
                    <p className="mt-1 text-zinc-400">{activeEvent.detail}</p>
                  </div>

                  <div className="space-y-1.5">
                    {activeEvent.osiLayers.map((layer) => (
                      <div
                        key={layer.layer}
                        className={cn(
                          'rounded border p-2 transition',
                          layer.active
                            ? 'border-brand-500/60 bg-brand-500/10'
                            : 'border-ink-800 bg-ink-900/40 opacity-75',
                        )}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-zinc-200">{layer.name}</span>
                          <span className="font-mono text-[10px] text-zinc-400">{layer.summary}</span>
                        </div>
                        <div className="mt-1.5 grid grid-cols-2 gap-1 font-mono text-[10px]">
                          {layer.fields.map((field) => (
                            <div key={field.label} className="truncate text-zinc-400">
                              <span className="text-zinc-500">{field.label}: </span>
                              <span className="text-zinc-200">{field.value}</span>
                            </div>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ) : null}
            </aside>
          </div>
        )}
      </div>
    </Modal>
  );
}
