import { useMemo } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Cable,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  EthernetPort,
  LayoutGrid,
  Monitor,
  Network,
  Server,
  Wand2,
} from 'lucide-react';
import type { Device, Link } from '../../types/network';
import {
  DEVICE_META,
  MEDIA_META,
  primaryInterface,
} from '../../engine/deviceFactory';
import { maskToPrefix } from '../../engine/subnetting';
import { useNetworkStore } from '../../store/useNetworkStore';
import { DeviceIcon } from '../DeviceIcon';
import { Badge, Button, EmptyState, cn } from '../ui/primitives';

const RACK_UNITS = 42;
const UNIT_HEIGHT = 22;

const RACKABLE_TYPES = new Set<Device['type']>([
  'router',
  'switch-l2',
  'switch-l3',
  'switch-poe',
  'firewall',
  'server',
  'patch-panel',
]);

interface RackSlot {
  position: number;
  units: number;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function deviceIp(device: Device): string {
  const iface = primaryInterface(device);
  if (!iface?.ip) return 'sin IP';
  const prefix = iface.mask ? maskToPrefix(iface.mask) : null;
  return `${iface.ip}${prefix !== null ? `/${prefix}` : ''}`;
}

function statusTone(status: Device['status']): 'ok' | 'warn' | 'danger' {
  return status === 'ok' ? 'ok' : status === 'warning' ? 'warn' : 'danger';
}

export function RackView() {
  const devices = useNetworkStore((s) => s.devices);
  const links = useNetworkStore((s) => s.links);
  const selectedDeviceId = useNetworkStore((s) => s.selectedDeviceId);
  const selectDevice = useNetworkStore((s) => s.selectDevice);
  const updateDevice = useNetworkStore((s) => s.updateDevice);
  const setDevices = useNetworkStore((s) => s.setDevices);
  const setView = useNetworkStore((s) => s.setView);
  const openDesktop = useNetworkStore((s) => s.openDesktop);

  const rackable = useMemo(
    () => devices.filter((device) => RACKABLE_TYPES.has(device.type)),
    [devices],
  );

  const layout = useMemo(() => {
    const map = new Map<string, RackSlot>();
    const occupied = new Set<number>();
    const sorted = [...rackable].sort((a, b) => {
      const posA = a.rack?.position ?? 0;
      const posB = b.rack?.position ?? 0;
      return posA - posB || a.name.localeCompare(b.name);
    });

    const fits = (start: number, units: number) => {
      for (let unit = start; unit < start + units; unit += 1) {
        if (occupied.has(unit)) return false;
      }
      return true;
    };

    for (const device of sorted) {
      const meta = DEVICE_META[device.type];
      const units = clamp(device.rack?.units ?? meta.rackUnits, 1, 12);
      const maxStart = RACK_UNITS - units + 1;
      let start = clamp(device.rack?.position && device.rack.position > 0 ? device.rack.position : 1, 1, maxStart);
      if (!fits(start, units)) {
        start = 1;
        while (start <= maxStart && !fits(start, units)) start += 1;
      }
      if (start > maxStart) start = 1;
      for (let unit = start; unit < start + units; unit += 1) occupied.add(unit);
      map.set(device.id, { position: start, units });
    }

    return map;
  }, [rackable]);

  const selected = selectedDeviceId
    ? devices.find((device) => device.id === selectedDeviceId) ?? null
    : null;
  const selectedSlot = selected ? layout.get(selected.id) : undefined;

  const usedUnits = useMemo(
    () => Array.from(layout.values()).reduce((sum, slot) => sum + slot.units, 0),
    [layout],
  );
  const freeUnits = RACK_UNITS - usedUnits;

  const rackLinks = useMemo(
    () =>
      links.filter((link) => {
        const source = devices.find((device) => device.id === link.source);
        const target = devices.find((device) => device.id === link.target);
        return Boolean(source && target && layout.has(source.id) && layout.has(target.id));
      }),
    [links, devices, layout],
  );

  const autoOrganize = () => {
    setDevices((current) =>
      current.map((device) => {
        const slot = layout.get(device.id);
        if (!slot) return device;
        return {
          ...device,
          rack: { position: slot.position, units: slot.units },
        };
      }),
    );
  };

  const moveDevice = (device: Device, delta: number) => {
    const slot = layout.get(device.id);
    if (!slot) return;
    const units = slot.units;
    const position = clamp(slot.position + delta, 1, RACK_UNITS - units + 1);
    updateDevice(device.id, (current) => ({
      ...current,
      rack: {
        position,
        units: current.rack?.units ?? units,
      },
    }));
  };

  const selectedLinks = selected
    ? links.filter((link) => link.source === selected.id || link.target === selected.id)
    : [];

  return (
    <div className="flex h-full min-h-0 overflow-hidden">
      <div className="min-w-0 flex-1 overflow-y-auto p-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-brand-500/30 bg-brand-500/10 text-brand-300">
              <Server size={19} />
            </span>
            <div>
              <h1 className="text-sm font-black tracking-tight text-white">Rack 19" · 42U</h1>
              <p className="mt-0.5 text-[11px] text-slate-500">
                Documenta la planta física, la altura de cada equipo y el cableado entre bastidores.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Button variant="secondary" onClick={() => setView('logical')}>
              <ArrowLeft size={13} />
              Topología
            </Button>
            <Button variant="primary" onClick={autoOrganize} disabled={rackable.length === 0}>
              <Wand2 size={13} />
              Auto-organizar
            </Button>
          </div>
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-2 text-[10px] text-slate-500">
          <span className="flex items-center gap-1.5 rounded-lg border border-ink-700/70 bg-ink-900/60 px-2 py-1">
            <Server size={11} className="text-brand-400" />
            {rackable.length} equipos en rack
          </span>
          <span className="flex items-center gap-1.5 rounded-lg border border-ink-700/70 bg-ink-900/60 px-2 py-1">
            <LayoutGrid size={11} className="text-emerald-400" />
            {usedUnits}U ocupadas · {freeUnits}U libres
          </span>
          <span className="flex items-center gap-1.5 rounded-lg border border-ink-700/70 bg-ink-900/60 px-2 py-1">
            <Cable size={11} className="text-violet-400" />
            {rackLinks.length} patch cords
          </span>
        </div>

        {rackable.length === 0 ? (
          <div className="mt-4">
            <EmptyState
              icon={Server}
              title="Rack vacío"
              description="Agrega routers, switches, firewalls, servidores o patch panels desde la topología lógica para montarlos en el rack."
              action={
                <Button variant="primary" onClick={() => setView('logical')}>
                  <Network size={13} />
                  Ir a la topología
                </Button>
              }
            />
          </div>
        ) : (
          <div className="mx-auto mt-4 w-full max-w-3xl">
            <div className="rounded-2xl border border-ink-700/80 bg-ink-900/70 p-3 shadow-panel">
              <div className="mb-2 flex items-center justify-between px-1">
                <div className="flex items-center gap-2">
                  <span className="h-2 w-2 rounded-full bg-emerald-400 shadow-[0_0_8px_#34d399]" />
                  <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-slate-400">
                    Rack principal · 42U · 19"
                  </span>
                </div>
                <span className="font-mono text-[9px] text-slate-600">600 × 1000 mm</span>
              </div>

              <div
                className="relative overflow-hidden rounded-xl border border-ink-600 bg-ink-950/90"
                style={{ height: RACK_UNITS * UNIT_HEIGHT + 8 }}
              >
                <div className="pointer-events-none absolute inset-y-0 left-0 z-0 w-10 border-r border-ink-700/60 bg-ink-900/60" />
                <div className="pointer-events-none absolute inset-y-0 right-0 z-0 w-10 border-l border-ink-700/60 bg-ink-900/60" />

                {Array.from({ length: RACK_UNITS }, (_, index) => {
                  const unit = RACK_UNITS - index;
                  return (
                    <div
                      key={unit}
                      className={cn(
                        'absolute left-0 right-0 flex items-center border-b border-ink-700/25',
                        index % 2 === 0 ? 'bg-ink-950/30' : 'bg-ink-900/20',
                      )}
                      style={{ top: index * UNIT_HEIGHT, height: UNIT_HEIGHT }}
                    >
                      <span className="w-10 text-center font-mono text-[8px] text-slate-600">
                        U{unit}
                      </span>
                      <div className="flex flex-1 items-center justify-between px-1">
                        <span className="h-1 w-1 rounded-full bg-ink-600" />
                        <span className="h-1 w-1 rounded-full bg-ink-600" />
                      </div>
                      <span className="w-10 text-center font-mono text-[8px] text-slate-600">
                        U{unit}
                      </span>
                    </div>
                  );
                })}

                {rackable.map((device) => {
                  const slot = layout.get(device.id);
                  if (!slot) return null;
                  const meta = DEVICE_META[device.type];
                  const isSelected = selectedDeviceId === device.id;
                  const isDown = device.status === 'error';
                  return (
                    <button
                      key={device.id}
                      type="button"
                      onClick={() => selectDevice(device.id)}
                      className={cn(
                        'absolute left-11 right-11 z-10 flex items-center gap-2 overflow-hidden rounded-md border px-2 text-left transition',
                        isSelected
                          ? 'border-brand-400/80 bg-brand-500/15 shadow-[0_0_0_1px_rgba(6,182,212,0.35)]'
                          : 'border-ink-600/80 bg-ink-850/95 hover:border-brand-500/40 hover:bg-ink-800',
                      )}
                      style={{
                        top: (slot.position - 1) * UNIT_HEIGHT + 1,
                        height: slot.units * UNIT_HEIGHT - 2,
                        borderLeftColor: meta.accent,
                        borderLeftWidth: 3,
                      }}
                      title={`${device.name} · U${slot.position}–U${slot.position + slot.units - 1}`}
                    >
                      <span
                        className="flex h-6 w-6 shrink-0 items-center justify-center rounded border"
                        style={{
                          color: meta.accent,
                          backgroundColor: `${meta.accent}14`,
                          borderColor: `${meta.accent}40`,
                        }}
                      >
                        <DeviceIcon type={device.type} size={13} />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center gap-1.5">
                          <span className="truncate text-[10.5px] font-bold text-slate-100">
                            {device.name}
                          </span>
                          <span className="shrink-0 font-mono text-[8px] text-slate-500">
                            {meta.short}
                          </span>
                        </span>
                        <span className="block truncate font-mono text-[8.5px] text-slate-500">
                          {deviceIp(device)} · U{slot.position}
                          {slot.units > 1 ? `–U${slot.position + slot.units - 1}` : ''}
                        </span>
                      </span>
                      <span className="hidden shrink-0 items-center gap-1 sm:flex">
                        {device.type === 'patch-panel' ? (
                          <Badge tone="neutral">24P</Badge>
                        ) : null}
                        <span
                          className={cn(
                            'h-2 w-2 rounded-full',
                            isDown
                              ? 'bg-red-400 shadow-[0_0_6px_#f87171]'
                              : device.status === 'warning'
                                ? 'bg-amber-400 shadow-[0_0_6px_#fbbf24]'
                                : 'bg-emerald-400 shadow-[0_0_6px_#34d399]',
                          )}
                        />
                      </span>
                    </button>
                  );
                })}
              </div>

              <div className="mt-2 flex items-center justify-between px-1 text-[9px] text-slate-600">
                <span>Frontal · unidades U1–U42</span>
                <span className="flex items-center gap-2">
                  <span className="flex items-center gap-1">
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" /> OK
                  </span>
                  <span className="flex items-center gap-1">
                    <span className="h-1.5 w-1.5 rounded-full bg-amber-400" /> Warn
                  </span>
                  <span className="flex items-center gap-1">
                    <span className="h-1.5 w-1.5 rounded-full bg-red-400" /> Error
                  </span>
                </span>
              </div>
            </div>
          </div>
        )}
      </div>

      <aside className="flex w-[350px] shrink-0 flex-col overflow-y-auto border-l border-ink-700/70 bg-ink-950/60 p-3">
        {selected ? (
          <div className="space-y-3">
            <div className="rounded-xl border border-ink-700/70 bg-ink-900/70 p-3">
              <div className="flex items-start gap-2.5">
                <span
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border"
                  style={{
                    color: DEVICE_META[selected.type].accent,
                    backgroundColor: `${DEVICE_META[selected.type].accent}14`,
                    borderColor: `${DEVICE_META[selected.type].accent}40`,
                  }}
                >
                  <DeviceIcon type={selected.type} size={19} />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-bold text-white">{selected.name}</p>
                  <p className="truncate text-[10px] text-slate-500">
                    {DEVICE_META[selected.type].label}
                  </p>
                  <div className="mt-1 flex flex-wrap items-center gap-1.5">
                    <Badge tone={statusTone(selected.status)}>
                      {selected.status === 'ok'
                        ? 'Operativo'
                        : selected.status === 'warning'
                          ? 'Advertencia'
                          : 'Error'}
                    </Badge>
                    {selectedSlot ? (
                      <Badge tone="brand">
                        U{selectedSlot.position}
                        {selectedSlot.units > 1
                          ? `–U${selectedSlot.position + selectedSlot.units - 1}`
                          : ''}
                      </Badge>
                    ) : (
                      <Badge tone="warn">Fuera de rack</Badge>
                    )}
                  </div>
                </div>
              </div>

              <div className="mt-2 grid grid-cols-2 gap-1.5">
                <Button variant="secondary" onClick={() => openDesktop(selected.id)}>
                  <Monitor size={12} />
                  Escritorio
                </Button>
                <Button
                  variant="ghost"
                  onClick={() => {
                    selectDevice(selected.id);
                    setView('logical');
                  }}
                >
                  <Network size={12} />
                  Topología
                </Button>
              </div>

              {selectedSlot ? (
                <div className="mt-2 flex items-center gap-1.5">
                  <Button
                    variant="ghost"
                    className="flex-1"
                    onClick={() => moveDevice(selected, 1)}
                    disabled={selectedSlot.position + selectedSlot.units - 1 >= RACK_UNITS}
                  >
                    <ChevronUp size={13} />
                    Subir 1U
                  </Button>
                  <Button
                    variant="ghost"
                    className="flex-1"
                    onClick={() => moveDevice(selected, -1)}
                    disabled={selectedSlot.position <= 1}
                  >
                    <ChevronDown size={13} />
                    Bajar 1U
                  </Button>
                </div>
              ) : null}
            </div>

            <div className="rounded-xl border border-ink-700/70 bg-ink-900/60 p-3">
              <p className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.14em] text-slate-400">
                <EthernetPort size={12} className="text-brand-400" />
                Interfaces e IPs
              </p>
              <div className="mt-2 space-y-1">
                {selected.interfaces.map((iface) => (
                  <div
                    key={iface.id}
                    className="flex items-center gap-2 rounded-lg border border-ink-700/50 bg-ink-950/50 px-2 py-1.5"
                  >
                    <span
                      className={cn(
                        'h-1.5 w-1.5 shrink-0 rounded-full',
                        iface.enabled ? 'bg-emerald-400' : 'bg-slate-600',
                      )}
                    />
                    <span className="min-w-0 flex-1 truncate font-mono text-[9.5px] text-slate-300">
                      {iface.name}
                    </span>
                    <span className="truncate font-mono text-[9px] text-slate-500">
                      {iface.ip ?? 'sin IP'}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {selected.type === 'patch-panel' ? (
              <div className="rounded-xl border border-ink-700/70 bg-ink-900/60 p-3">
                <p className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.14em] text-slate-400">
                  <LayoutGrid size={12} className="text-violet-400" />
                  Puertos del patch panel
                </p>
                <div className="mt-2 grid grid-cols-12 gap-1">
                  {selected.interfaces.map((iface) => {
                    const used = selectedLinks.some(
                      (link) =>
                        link.sourceInterface === iface.id || link.targetInterface === iface.id,
                    );
                    return (
                      <span
                        key={iface.id}
                        title={`${iface.name}${used ? ' · conectado' : ' · libre'}`}
                        className={cn(
                          'flex h-5 items-center justify-center rounded border font-mono text-[7.5px]',
                          used
                            ? 'border-brand-500/50 bg-brand-500/20 text-brand-200'
                            : 'border-ink-700 bg-ink-950/60 text-slate-600',
                        )}
                      >
                        {iface.name.replace('Fa0/', '')}
                      </span>
                    );
                  })}
                </div>
                <p className="mt-1.5 text-[9px] text-slate-500">
                  {selectedLinks.length} puertos conectados de {selected.interfaces.length}.
                </p>
              </div>
            ) : null}

            <div className="rounded-xl border border-ink-700/70 bg-ink-900/60 p-3">
              <p className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.14em] text-slate-400">
                <Cable size={12} className="text-violet-400" />
                Enlaces del equipo
              </p>
              {selectedLinks.length === 0 ? (
                <p className="mt-2 text-[10px] text-slate-500">Sin cables conectados.</p>
              ) : (
                <div className="mt-2 space-y-1.5">
                  {selectedLinks.map((link) => {
                    const otherId = link.source === selected.id ? link.target : link.source;
                    const other = devices.find((device) => device.id === otherId);
                    return (
                      <div
                        key={link.id}
                        className="rounded-lg border border-ink-700/50 bg-ink-950/50 px-2 py-1.5"
                      >
                        <div className="flex items-center gap-1.5">
                          <span
                            className="h-1.5 w-1.5 rounded-full"
                            style={{ backgroundColor: MEDIA_META[link.media].color }}
                          />
                          <span className="min-w-0 flex-1 truncate text-[10px] text-slate-300">
                            {other?.name ?? '?'}
                          </span>
                          <span className="font-mono text-[8.5px] text-slate-500">
                            {MEDIA_META[link.media].short} · {link.lengthM} m
                          </span>
                        </div>
                        <div className="mt-1 flex items-center gap-1">
                          <span className="h-0.5 flex-1 rounded-full" style={{ backgroundColor: MEDIA_META[link.media].color }} />
                          <Cable size={9} style={{ color: MEDIA_META[link.media].color }} />
                          <span className="h-0.5 flex-1 rounded-full" style={{ backgroundColor: MEDIA_META[link.media].color }} />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            <div className="rounded-xl border border-brand-500/25 bg-brand-500/5 p-3">
              <p className="flex items-center gap-1.5 text-[11px] font-bold text-brand-200">
                <Server size={13} />
                Planta física
              </p>
              <p className="mt-1 text-[10px] leading-snug text-slate-400">
                Selecciona un equipo del rack para ver su posición, interfaces y patch cords. Usa
                <strong> Auto-organizar</strong> para distribuir los equipos desde U1.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-2">
              {[
                { label: 'Equipos', value: rackable.length, icon: Server },
                { label: 'Ocupadas', value: `${usedUnits}U`, icon: LayoutGrid },
                { label: 'Libres', value: `${freeUnits}U`, icon: CheckCircle2 },
                { label: 'Cables', value: rackLinks.length, icon: Cable },
              ].map((item) => (
                <div
                  key={item.label}
                  className="rounded-xl border border-ink-700/70 bg-ink-900/60 px-2.5 py-2"
                >
                  <div className="flex items-center gap-1.5 text-slate-500">
                    <item.icon size={11} />
                    <span className="text-[9px] uppercase tracking-wide">{item.label}</span>
                  </div>
                  <p className="mt-1 font-mono text-base font-bold text-slate-200">{item.value}</p>
                </div>
              ))}
            </div>

            <div className="rounded-xl border border-ink-700/70 bg-ink-900/60 p-3">
              <p className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.14em] text-slate-400">
                <Cable size={12} className="text-violet-400" />
                Patch cords del rack
              </p>
              {rackLinks.length === 0 ? (
                <p className="mt-2 text-[10px] text-slate-500">
                  Conecta equipos en la topología para documentar el cableado.
                </p>
              ) : (
                <div className="mt-2 space-y-1.5">
                  {rackLinks.slice(0, 14).map((link: Link) => {
                    const source = devices.find((device) => device.id === link.source);
                    const target = devices.find((device) => device.id === link.target);
                    const color = MEDIA_META[link.media].color;
                    return (
                      <div
                        key={link.id}
                        className="rounded-lg border border-ink-700/50 bg-ink-950/50 px-2 py-1.5"
                      >
                        <div className="flex items-center justify-between gap-2 text-[9.5px]">
                          <span className="truncate text-slate-300">{source?.name ?? '?'}</span>
                          <span className="font-mono text-[8px] text-slate-500">
                            {MEDIA_META[link.media].short}
                          </span>
                          <span className="truncate text-slate-300">{target?.name ?? '?'}</span>
                        </div>
                        <div className="mt-1 flex items-center gap-1">
                          <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: color }} />
                          <span className="h-0.5 flex-1 rounded-full" style={{ backgroundColor: color }} />
                          <Cable size={9} style={{ color }} />
                          <span className="h-0.5 flex-1 rounded-full" style={{ backgroundColor: color }} />
                          <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: color }} />
                        </div>
                      </div>
                    );
                  })}
                  {rackLinks.length > 14 ? (
                    <p className="text-[9px] text-slate-500">
                      +{rackLinks.length - 14} enlaces más. Selecciona un equipo para ver el detalle.
                    </p>
                  ) : null}
                </div>
              )}
            </div>

            {rackable.length > 0 ? (
              <div className="flex items-start gap-2 rounded-xl border border-amber-500/20 bg-amber-500/5 px-2.5 py-2 text-[9.5px] leading-snug text-amber-300/90">
                <AlertTriangle size={12} className="mt-0.5 shrink-0" />
                <span>
                  Las posiciones se resuelven automáticamente si hay solapamiento. Pulsa
                  Auto-organizar para fijar el layout actual.
                </span>
              </div>
            ) : null}
          </div>
        )}
      </aside>
    </div>
  );
}
