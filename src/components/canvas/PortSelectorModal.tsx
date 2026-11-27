import { useEffect, useMemo, useState } from 'react';
import { Cable, Link2, Wifi, Zap } from 'lucide-react';
import type { DeviceInterface, MediaType } from '../../types/network';
import { MEDIA_META } from '../../engine/deviceFactory';
import { useNetworkStore } from '../../store/useNetworkStore';
import { Button, Field, Modal, SmallInput, Toggle, cn } from '../ui/primitives';

export interface PendingConnection {
  sourceId: string;
  targetId: string;
}

function interfaceLabel(iface: DeviceInterface): string {
  const ip = iface.ip ? ` · ${iface.ip}` : '';
  const vlan = iface.vlan ? ` · VLAN ${iface.vlan}` : '';
  return `${iface.name}${ip}${vlan}`;
}

export function PortSelectorModal({
  pending,
  onClose,
}: {
  pending: PendingConnection | null;
  onClose: () => void;
}) {
  const devices = useNetworkStore((s) => s.devices);
  const links = useNetworkStore((s) => s.links);
  const connectionMedia = useNetworkStore((s) => s.connectionMedia);
  const addLink = useNetworkStore((s) => s.addLink);
  const addNotification = useNetworkStore((s) => s.addNotification);

  const [sourceIface, setSourceIface] = useState<string>('');
  const [targetIface, setTargetIface] = useState<string>('');
  const [media, setMedia] = useState<MediaType>(connectionMedia);
  const [lengthM, setLengthM] = useState(10);
  const [wirelessOverride, setWirelessOverride] = useState<boolean | null>(null);

  const source = pending ? devices.find((d) => d.id === pending.sourceId) : undefined;
  const target = pending ? devices.find((d) => d.id === pending.targetId) : undefined;

  const used = useMemo(() => {
    const set = new Set<string>();
    for (const link of links) {
      set.add(link.sourceInterface);
      set.add(link.targetInterface);
    }
    return set;
  }, [links]);

  const freeSource = useMemo(
    () => source?.interfaces.filter((i) => i.enabled && !used.has(i.id)) ?? [],
    [source, used],
  );
  const freeTarget = useMemo(
    () => target?.interfaces.filter((i) => i.enabled && !used.has(i.id)) ?? [],
    [target, used],
  );

  useEffect(() => {
    if (!pending) return;
    setSourceIface(freeSource[0]?.id ?? '');
    setTargetIface(freeTarget[0]?.id ?? '');
    setMedia(connectionMedia);
    setLengthM(connectionMedia === 'fiber' ? 300 : 10);
    setWirelessOverride(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pending?.sourceId, pending?.targetId, connectionMedia]);

  if (!pending || !source || !target) return null;

  const inferredWireless =
    source.interfaces.find((iface) => iface.id === sourceIface)?.kind === 'wifi' &&
    target.interfaces.find((iface) => iface.id === targetIface)?.kind === 'wifi';
  const isWireless = wirelessOverride ?? inferredWireless;
  const resolvedMedia: MediaType = media === 'auto' ? (lengthM > 100 ? 'fiber' : 'cat6') : media;
  const lengthWarning =
    resolvedMedia === 'cat6' && lengthM > 100
      ? 'Cat6 supera 100 m: el enlace se marcará como no operativo.'
      : resolvedMedia === 'fiber' && lengthM > 10000
        ? 'Fibra supera 10 km: fuera de especificación.'
        : null;

  const confirm = () => {
    if (!sourceIface || !targetIface) return;
    const ok = addLink({
      source: source.id,
      sourceInterface: sourceIface,
      target: target.id,
      targetInterface: targetIface,
      media: resolvedMedia,
      lengthM: Math.max(1, Math.min(20000, lengthM)),
      wireless: isWireless,
    });
    if (ok) {
      addNotification({
        type: 'success',
        title: 'Enlace creado',
        message: `${source.name} ↔ ${target.name} · ${MEDIA_META[resolvedMedia].label}${isWireless ? ' · Wi-Fi' : ''}`,
      });
      onClose();
    }
  };

  const autoConnect = () => {
    if (freeSource.length === 0 || freeTarget.length === 0) {
      addNotification({
        type: 'warning',
        title: 'Sin puertos libres',
        message: 'Uno de los equipos no tiene interfaces disponibles.',
      });
      return;
    }
    const ok = addLink({
      source: source.id,
      sourceInterface: freeSource[0].id,
      target: target.id,
      targetInterface: freeTarget[0].id,
      media: resolvedMedia,
      lengthM: Math.max(1, Math.min(20000, lengthM)),
      wireless: isWireless,
    });
    if (ok) {
      addNotification({
        type: 'success',
        title: 'Conexión automática',
        message: `${source.name}:${freeSource[0].name} ↔ ${target.name}:${freeTarget[0].name}`,
      });
      onClose();
    }
  };

  const renderList = (
    title: string,
    deviceName: string,
    ifaces: DeviceInterface[],
    value: string,
    onChange: (id: string) => void,
  ) => (
    <div className="space-y-1.5">
      <p className="field-label">
        {title} · {deviceName}
      </p>
      <div className="max-h-56 space-y-1 overflow-y-auto rounded-xl border border-ink-700 bg-ink-950/60 p-1.5">
        {ifaces.length === 0 ? (
          <p className="px-2 py-3 text-center text-xs text-amber-400">Sin interfaces libres</p>
        ) : (
          ifaces.map((iface) => (
            <button
              key={iface.id}
              type="button"
              onClick={() => onChange(iface.id)}
              className={cn(
                'flex w-full items-center gap-2 rounded-lg border px-2.5 py-2 text-left text-xs transition',
                value === iface.id
                  ? 'border-brand-500/60 bg-brand-500/10 text-brand-200'
                  : 'border-transparent text-slate-300 hover:border-ink-600 hover:bg-ink-850',
              )}
            >
              <Cable size={13} className="shrink-0 text-slate-500" />
              <span className="min-w-0 flex-1">
                <span className="block truncate font-mono text-[11px]">{interfaceLabel(iface)}</span>
                <span className="block truncate text-[9.5px] text-slate-500">
                  {iface.kind.toUpperCase()} · {iface.speed} · {iface.mode ?? 'access'}
                </span>
              </span>
              {value === iface.id ? <span className="text-[9px] font-bold text-brand-300">SEL</span> : null}
            </button>
          ))
        )}
      </div>
    </div>
  );

  return (
    <Modal
      open={Boolean(pending)}
      onClose={onClose}
      title="Seleccionar interfaces"
      subtitle={`${source.name} ↔ ${target.name}`}
      icon={Link2}
      size="md"
      footer={
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-[11px] text-slate-500">
            {MEDIA_META[resolvedMedia].label} · {lengthM} m
          </p>
          <div className="flex items-center gap-2">
            <Button variant="ghost" onClick={autoConnect}>
              <Zap size={14} />
              Conexión automática
            </Button>
            <Button variant="primary" onClick={confirm} disabled={!sourceIface || !targetIface}>
              Crear enlace
            </Button>
          </div>
        </div>
      }
    >
      <div className="space-y-4 p-5">
        <div className="grid gap-4 sm:grid-cols-2">
          {renderList('Origen', source.name, freeSource, sourceIface, setSourceIface)}
          {renderList('Destino', target.name, freeTarget, targetIface, setTargetIface)}
        </div>

        <div className="flex items-center justify-between rounded-xl border border-ink-700/70 bg-ink-900/60 px-3 py-2">
          <div className="flex items-center gap-2">
            <Wifi size={14} className={isWireless ? 'text-sky-400' : 'text-slate-500'} />
            <div>
              <p className="text-[11px] font-bold text-slate-200">Enlace inalámbrico</p>
              <p className="text-[9.5px] text-slate-500">
                Se dibuja con puntos en vez de cable.
              </p>
            </div>
          </div>
          <Toggle checked={isWireless} onChange={setWirelessOverride} tone="brand" />
        </div>

        <div className="grid gap-3 sm:grid-cols-[1fr_140px]">
          <Field label="Tipo de medio">
            <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
              {(Object.keys(MEDIA_META) as MediaType[]).map((key) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => {
                    setMedia(key);
                    if (key === 'fiber' && lengthM <= 100) setLengthM(300);
                  }}
                  className={cn(
                    'rounded-lg border px-2 py-1.5 text-left text-[10.5px] font-semibold transition',
                    media === key
                      ? 'border-brand-500/60 bg-brand-500/10 text-brand-200'
                      : 'border-ink-700 bg-ink-950/60 text-slate-400 hover:border-ink-500',
                  )}
                >
                  <span
                    className="mb-1 block h-1 w-6 rounded-full"
                    style={{ backgroundColor: MEDIA_META[key].color }}
                  />
                  {MEDIA_META[key].short}
                </button>
              ))}
            </div>
          </Field>
          <Field label="Longitud (m)" hint={MEDIA_META[media].description}>
            <SmallInput
              type="number"
              min={1}
              max={20000}
              value={lengthM}
              onChange={(event) => setLengthM(Number(event.target.value) || 1)}
              className="h-[38px] text-sm"
            />
          </Field>
        </div>

        {lengthWarning ? (
          <p className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-[11px] text-amber-300">
            {lengthWarning}
          </p>
        ) : null}
      </div>
    </Modal>
  );
}
