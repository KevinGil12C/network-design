import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Binary,
  Calculator,
  CheckCircle2,
  Layers,
  Network,
  Plus,
  Trash2,
  Wand2,
} from 'lucide-react';
import type { VlsmRequest } from '../../types/network';
import {
  calculateSupernet,
  calculateVlsm,
  getSubnetInfo,
  isValidIp,
  isValidPrefix,
  prefixToMask,
  toBinaryBreakdown,
} from '../../engine/subnetting';
import { useNetworkStore } from '../../store/useNetworkStore';
import {
  Badge,
  Button,
  Field,
  Input,
  Modal,
  ProgressBar,
  SmallInput,
  cn,
} from '../ui/primitives';

interface RequestRow {
  id: string;
  name: string;
  hosts: string;
}

interface VlsmPreset {
  id: string;
  label: string;
  description: string;
  baseIp: string;
  basePrefix: string;
  requests: Array<{ name: string; hosts: string }>;
}

const VLSM_PRESETS: VlsmPreset[] = [
  {
    id: 'pyme',
    label: 'Oficina PyME (/24)',
    description: '4 subredes clásicas en 192.168.0.0/24',
    baseIp: '192.168.0.0',
    basePrefix: '24',
    requests: [
      { name: 'Ventas', hosts: '50' },
      { name: 'Administración', hosts: '25' },
      { name: 'Servidores', hosts: '10' },
      { name: 'Enlace WAN', hosts: '2' },
    ],
  },
  {
    id: 'corp',
    label: 'Empresa Corporativa (/22)',
    description: '6 segmentos con Wi-Fi, TI, Servidores y DMZ',
    baseIp: '10.10.0.0',
    basePrefix: '22',
    requests: [
      { name: 'Empleados LAN', hosts: '200' },
      { name: 'Wi-Fi Invitados', hosts: '100' },
      { name: 'Ingeniería TI', hosts: '60' },
      { name: 'Servidores BD', hosts: '28' },
      { name: 'DMZ Web', hosts: '12' },
      { name: 'Enlace ISP', hosts: '2' },
    ],
  },
  {
    id: 'campus',
    label: 'Campus Universitario (/21)',
    description: 'Laboratorios, Wi-Fi alumnos, Docentes y Data Center',
    baseIp: '172.16.0.0',
    basePrefix: '21',
    requests: [
      { name: 'Laboratorios', hosts: '500' },
      { name: 'Wi-Fi Estudiantes', hosts: '250' },
      { name: 'Docentes', hosts: '120' },
      { name: 'Administración', hosts: '50' },
      { name: 'Servidores Campus', hosts: '24' },
      { name: 'Enlace WAN', hosts: '2' },
    ],
  },
  {
    id: 'sucursales',
    label: 'Matriz + Sucursales (/24)',
    description: '3 sedes + servidores + 2 enlaces WAN /30',
    baseIp: '192.168.100.0',
    basePrefix: '24',
    requests: [
      { name: 'Matriz', hosts: '60' },
      { name: 'Sucursal Norte', hosts: '30' },
      { name: 'Sucursal Sur', hosts: '30' },
      { name: 'Servidores', hosts: '12' },
      { name: 'WAN Norte', hosts: '2' },
      { name: 'WAN Sur', hosts: '2' },
    ],
  },
];

function newRow(index: number): RequestRow {
  return {
    id: `req-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    name: `Departamento ${index + 1}`,
    hosts: '50',
  };
}

export function VlsmCalculatorModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const zones = useNetworkStore((s) => s.zones);
  const applyVlsm = useNetworkStore((s) => s.applyVlsm);
  const setView = useNetworkStore((s) => s.setView);

  const [baseIp, setBaseIp] = useState('192.168.0.0');
  const [basePrefix, setBasePrefix] = useState('24');
  const [requests, setRequests] = useState<RequestRow[]>([
    { ...newRow(0), name: 'Ventas', hosts: '50' },
    { ...newRow(1), name: 'Administración', hosts: '25' },
    { ...newRow(2), name: 'Servidores', hosts: '10' },
    { ...newRow(3), name: 'Enlaces WAN', hosts: '2' },
  ]);

  const prefix = Number(basePrefix);
  const validBase = isValidIp(baseIp) && isValidPrefix(prefix);
  const baseInfo = validBase ? getSubnetInfo(baseIp, prefix) : null;

  const result = useMemo(() => {
    if (!validBase) return { allocations: [], failed: [] };
    const payload: VlsmRequest[] = requests.map((row) => ({
      name: row.name.trim() || 'Sin nombre',
      hosts: Math.max(1, Math.min(1000000, Number(row.hosts) || 1)),
    }));
    return calculateVlsm(baseIp, prefix, payload);
  }, [baseIp, prefix, requests, validBase]);

  const supernet = useMemo(() => {
    if (result.allocations.length === 0) return null;
    return calculateSupernet(
      result.allocations.map((allocation) => ({
        network: allocation.network,
        prefix: allocation.prefix,
      })),
    );
  }, [result.allocations]);

  const zoneSupernet = useMemo(() => {
    const subnets = zones
      .filter((zone) => isValidIp(zone.network) && isValidPrefix(zone.prefix))
      .map((zone) => ({ network: zone.network, prefix: zone.prefix }));
    return subnets.length > 0 ? calculateSupernet(subnets) : null;
  }, [zones]);

  const binary = validBase ? toBinaryBreakdown(baseIp, prefix) : [];
  const totalRequested = requests.reduce((sum, row) => sum + Math.max(1, Number(row.hosts) || 1), 0);
  const totalUsable = result.allocations.reduce((sum, allocation) => sum + allocation.usableHosts, 0);

  const updateRow = (id: string, patch: Partial<RequestRow>) => {
    setRequests((current) => current.map((row) => (row.id === id ? { ...row, ...patch } : row)));
  };

  const addRow = () => setRequests((current) => [...current, newRow(current.length)]);

  const removeRow = (id: string) => {
    setRequests((current) => (current.length > 1 ? current.filter((row) => row.id !== id) : current));
  };

  const [activePresetId, setActivePresetId] = useState<string>('pyme');

  const loadPreset = (preset: VlsmPreset) => {
    setActivePresetId(preset.id);
    setBaseIp(preset.baseIp);
    setBasePrefix(preset.basePrefix);
    setRequests(
      preset.requests.map((r, idx) => ({
        ...newRow(idx),
        name: r.name,
        hosts: r.hosts,
      })),
    );
  };

  const apply = (withTopology: boolean) => {
    if (result.allocations.length === 0) return;
    applyVlsm(result.allocations, `VLSM ${baseIp}/${prefix}`, { withTopology });
    setView('logical');
    onClose();
  };

  const supernetInfo = supernet ? getSubnetInfo(supernet.network, supernet.prefix) : null;
  const zoneSupernetInfo = zoneSupernet
    ? getSubnetInfo(zoneSupernet.network, zoneSupernet.prefix)
    : null;

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="xl"
      icon={Calculator}
      title="Calculadora VLSM / CIDR / Supernet"
      subtitle="Dimensiona subredes óptimas, revisa el binario y aplica las zonas al lienzo."
      accent="brand"
      footer={
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-3 text-[10.5px] text-slate-500">
            <span>
              {result.allocations.length} subredes · {totalRequested} hosts solicitados
            </span>
            {result.failed.length > 0 ? (
              <Badge tone="warn">{result.failed.length} sin asignar</Badge>
            ) : null}
          </div>
          <div className="flex items-center gap-2">
            <Button variant="ghost" onClick={onClose}>
              Cancelar
            </Button>
            <Button
              variant="secondary"
              onClick={() => apply(false)}
              disabled={result.allocations.length === 0}
            >
              <Layers size={13} />
              Solo zonas
            </Button>
            <Button
              variant="primary"
              onClick={() => apply(true)}
              disabled={result.allocations.length === 0}
            >
              <Wand2 size={13} />
              Aplicar con topología
            </Button>
          </div>
        </div>
      }
    >
      <div className="space-y-4 p-5">
        {/* Prediseños VLSM listos en 1 clic */}
        <section className="space-y-1.5">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
            Prediseños VLSM listos para generar topología
          </p>
          <div className="grid gap-1.5 sm:grid-cols-2 lg:grid-cols-4">
            {VLSM_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                onClick={() => loadPreset(preset)}
                className={cn(
                  'rounded border px-2.5 py-2 text-left transition',
                  activePresetId === preset.id
                    ? 'border-brand-500 bg-ink-800'
                    : 'border-ink-700 bg-ink-850 hover:border-ink-500 hover:bg-ink-800',
                )}
              >
                <p className="truncate text-[11px] font-semibold text-white">{preset.label}</p>
                <p className="mt-0.5 truncate text-[10px] text-zinc-500">{preset.description}</p>
              </button>
            ))}
          </div>
        </section>

        <section className="grid gap-3 lg:grid-cols-[1fr_1.2fr]">
          <div className="rounded-xl border border-ink-700/70 bg-ink-900/60 p-3">
            <div className="flex items-center gap-2">
              <Network size={14} className="text-brand-400" />
              <h3 className="text-xs font-bold uppercase tracking-[0.14em] text-slate-400">
                Red base
              </h3>
            </div>
            <div className="mt-2 grid grid-cols-[1fr_82px] gap-2">
              <Field
                label="Dirección de red"
                error={baseIp && !isValidIp(baseIp) ? 'IPv4 inválida' : undefined}
              >
                <Input
                  value={baseIp}
                  onChange={(event) => setBaseIp(event.target.value)}
                  placeholder="192.168.0.0"
                  className={cn(!isValidIp(baseIp) && 'border-red-500/60')}
                />
              </Field>
              <Field
                label="Prefijo"
                error={!isValidPrefix(prefix) ? '0–32' : undefined}
              >
                <Input
                  type="number"
                  min={0}
                  max={32}
                  value={basePrefix}
                  onChange={(event) => setBasePrefix(event.target.value)}
                  className={cn(!isValidPrefix(prefix) && 'border-red-500/60')}
                />
              </Field>
            </div>
            {baseInfo ? (
              <div className="mt-2 grid grid-cols-2 gap-1.5 text-[10px]">
                {[
                  ['Máscara', baseInfo.mask],
                  ['Wildcard', baseInfo.wildcard],
                  ['Primer host', baseInfo.firstHost],
                  ['Último host', baseInfo.lastHost],
                  ['Broadcast', baseInfo.broadcast],
                  ['Hosts útiles', String(baseInfo.hostCount)],
                ].map(([label, value]) => (
                  <div
                    key={label}
                    className="rounded-lg border border-ink-700/60 bg-ink-950/50 px-2 py-1.5"
                  >
                    <p className="text-[8.5px] uppercase tracking-wide text-slate-500">{label}</p>
                    <p className="mt-0.5 truncate font-mono text-[10px] text-slate-200">{value}</p>
                  </div>
                ))}
              </div>
            ) : (
              <p className="mt-2 rounded-lg border border-red-500/30 bg-red-500/5 px-2.5 py-2 text-[10px] text-red-300">
                Introduce una red IPv4 y un prefijo válido para calcular.
              </p>
            )}
          </div>

          <div className="rounded-xl border border-ink-700/70 bg-ink-900/60 p-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Layers size={14} className="text-violet-400" />
                <h3 className="text-xs font-bold uppercase tracking-[0.14em] text-slate-400">
                  Requerimientos
                </h3>
              </div>
              <Button variant="secondary" onClick={addRow} className="px-2 py-1">
                <Plus size={12} />
                Añadir
              </Button>
            </div>
            <div className="mt-2 space-y-1.5">
              {requests.map((row, index) => {
                const allocation = result.allocations.find((a) => a.name === (row.name.trim() || 'Sin nombre'));
                return (
                  <div
                    key={row.id}
                    className="grid grid-cols-[1fr_82px_74px_28px] items-center gap-1.5"
                  >
                    <SmallInput
                      value={row.name}
                      onChange={(event) => updateRow(row.id, { name: event.target.value })}
                      placeholder={`Subred ${index + 1}`}
                    />
                    <SmallInput
                      type="number"
                      min={1}
                      max={1000000}
                      value={row.hosts}
                      onChange={(event) => updateRow(row.id, { hosts: event.target.value })}
                      title="Hosts requeridos"
                    />
                    <span className="rounded-md border border-ink-700/60 bg-ink-950/60 px-1.5 py-1 text-center font-mono text-[9.5px] text-brand-300">
                      {allocation ? `/${allocation.prefix}` : '—'}
                    </span>
                    <button
                      type="button"
                      className="icon-btn h-7 w-7"
                      onClick={() => removeRow(row.id)}
                      disabled={requests.length <= 1}
                      title="Eliminar requerimiento"
                    >
                      <Trash2 size={11} />
                    </button>
                  </div>
                );
              })}
            </div>
            <p className="mt-2 text-[9.5px] leading-snug text-slate-500">
              El cálculo ordena de mayor a menor, alinea cada bloque y reserva direcciones de red y
              broadcast. El prefijo resultante aparece junto a cada fila.
            </p>
          </div>
        </section>

        {result.allocations.length > 0 ? (
          <section className="overflow-hidden rounded-xl border border-ink-700/70">
            <div className="flex items-center justify-between border-b border-ink-700/60 bg-ink-950/60 px-3 py-2">
              <div className="flex items-center gap-2">
                <CheckCircle2 size={13} className="text-emerald-400" />
                <h3 className="text-xs font-bold text-slate-200">Asignación VLSM</h3>
              </div>
              <span className="font-mono text-[9.5px] text-slate-500">
                {totalUsable} hosts útiles reservados
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[820px] border-collapse text-left">
                <thead className="bg-ink-950/80 text-[9px] uppercase tracking-[0.12em] text-slate-500">
                  <tr>
                    <th className="px-3 py-2 font-semibold">Subred</th>
                    <th className="px-3 py-2 font-semibold">Red / CIDR</th>
                    <th className="px-3 py-2 font-semibold">Máscara</th>
                    <th className="px-3 py-2 font-semibold">Rango útil</th>
                    <th className="px-3 py-2 font-semibold">Broadcast</th>
                    <th className="px-3 py-2 font-semibold">Hosts</th>
                    <th className="px-3 py-2 font-semibold">Uso</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-ink-700/60">
                  {result.allocations.map((allocation) => (
                    <tr key={allocation.name} className="bg-ink-900/40">
                      <td className="px-3 py-2 text-[10.5px] font-semibold text-slate-200">
                        {allocation.name}
                      </td>
                      <td className="px-3 py-2 font-mono text-[10px] text-brand-300">
                        {allocation.network}/{allocation.prefix}
                      </td>
                      <td className="px-3 py-2 font-mono text-[10px] text-slate-400">
                        {allocation.mask}
                      </td>
                      <td className="px-3 py-2 font-mono text-[9.5px] text-slate-400">
                        {allocation.firstHost} – {allocation.lastHost}
                      </td>
                      <td className="px-3 py-2 font-mono text-[9.5px] text-slate-500">
                        {allocation.broadcast}
                      </td>
                      <td className="px-3 py-2 font-mono text-[10px] text-slate-300">
                        {allocation.hostsRequested}
                        <span className="text-slate-600"> / {allocation.usableHosts}</span>
                      </td>
                      <td className="px-3 py-2">
                        <div className="flex items-center gap-1.5">
                          <ProgressBar
                            value={allocation.utilization}
                            tone={allocation.utilization > 90 ? 'warn' : 'ok'}
                          />
                          <span className="w-8 shrink-0 text-right font-mono text-[9px] text-slate-500">
                            {allocation.utilization.toFixed(0)}%
                          </span>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        ) : null}

        {result.failed.length > 0 ? (
          <section className="space-y-1.5">
            {result.failed.map((failure) => (
              <p
                key={failure.name}
                className="flex items-start gap-2 rounded-lg border border-amber-500/30 bg-amber-500/5 px-3 py-2 text-[10.5px] text-amber-300"
              >
                <AlertTriangle size={13} className="mt-0.5 shrink-0" />
                <span>
                  <strong>{failure.name}</strong> ({failure.hosts} hosts): {failure.reason}
                </span>
              </p>
            ))}
          </section>
        ) : null}

        <section className="grid gap-3 lg:grid-cols-2">
          <div className="rounded-xl border border-ink-700/70 bg-ink-900/60 p-3">
            <div className="flex items-center gap-2">
              <Network size={14} className="text-emerald-400" />
              <h3 className="text-xs font-bold uppercase tracking-[0.14em] text-slate-400">
                Supernet de la asignación
              </h3>
            </div>
            {supernetInfo ? (
              <>
                <p className="mt-2 font-mono text-lg font-bold text-emerald-300">
                  {supernetInfo.cidr}
                </p>
                <div className="mt-1 grid grid-cols-2 gap-1.5 text-[10px]">
                  <div className="rounded-lg bg-ink-950/60 px-2 py-1.5">
                    <p className="text-[8.5px] uppercase tracking-wide text-slate-500">Máscara</p>
                    <p className="font-mono text-slate-300">{supernetInfo.mask}</p>
                  </div>
                  <div className="rounded-lg bg-ink-950/60 px-2 py-1.5">
                    <p className="text-[8.5px] uppercase tracking-wide text-slate-500">Rango</p>
                    <p className="truncate font-mono text-slate-300">
                      {supernetInfo.firstHost} – {supernetInfo.lastHost}
                    </p>
                  </div>
                </div>
                <p className="mt-2 text-[9.5px] leading-snug text-slate-500">
                  Dirección resumen que cubre las {result.allocations.length} subredes calculadas.
                </p>
              </>
            ) : (
              <p className="mt-2 text-[10.5px] text-slate-500">
                Añade requerimientos válidos para calcular la superred.
              </p>
            )}
          </div>

          <div className="rounded-xl border border-ink-700/70 bg-ink-900/60 p-3">
            <div className="flex items-center gap-2">
              <Layers size={14} className="text-violet-400" />
              <h3 className="text-xs font-bold uppercase tracking-[0.14em] text-slate-400">
                Zonas actuales del lienzo
              </h3>
            </div>
            {zoneSupernetInfo ? (
              <>
                <p className="mt-2 font-mono text-lg font-bold text-violet-300">
                  {zoneSupernetInfo.cidr}
                </p>
                <p className="mt-1 text-[10px] text-slate-500">
                  {zones.length} zonas · máscara {zoneSupernetInfo.mask} · resumen de la topología
                  existente.
                </p>
                <div className="mt-2 flex flex-wrap gap-1">
                  {zones.slice(0, 8).map((zone) => (
                    <span
                      key={zone.id}
                      className="rounded border px-1.5 py-0.5 font-mono text-[9px]"
                      style={{
                        color: zone.color,
                        borderColor: `${zone.color}55`,
                        backgroundColor: `${zone.color}12`,
                      }}
                    >
                      {zone.network}/{zone.prefix}
                    </span>
                  ))}
                </div>
              </>
            ) : (
              <p className="mt-2 text-[10.5px] text-slate-500">
                Aún no hay zonas válidas. Aplica una asignación VLSM para crearlas.
              </p>
            )}
          </div>
        </section>

        <section className="rounded-xl border border-ink-700/70 bg-ink-900/60 p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Binary size={14} className="text-brand-400" />
              <h3 className="text-xs font-bold uppercase tracking-[0.14em] text-slate-400">
                Desglose binario
              </h3>
            </div>
            <div className="flex items-center gap-3 text-[9.5px] text-slate-500">
              <span className="flex items-center gap-1">
                <span className="h-2.5 w-2.5 rounded-sm bg-brand-500" />
                Red ({prefix} bits)
              </span>
              <span className="flex items-center gap-1">
                <span className="h-2.5 w-2.5 rounded-sm bg-emerald-500" />
                Host ({32 - prefix} bits)
              </span>
            </div>
          </div>
          {binary.length > 0 ? (
            <div className="mt-3 space-y-1.5 overflow-x-auto">
              {binary.map((octet, octetIndex) => (
                <div key={octetIndex} className="flex items-center gap-2">
                  <span className="w-12 shrink-0 text-right font-mono text-[10px] text-slate-400">
                    {octet.value}
                  </span>
                  <div className="flex gap-0.5">
                    {octet.bits.map((bit) => (
                      <span
                        key={bit.index}
                        className={cn(
                          'flex h-6 w-5 items-center justify-center rounded font-mono text-[11px] font-bold',
                          bit.role === 'network'
                            ? 'bg-brand-500/20 text-brand-200'
                            : 'bg-emerald-500/20 text-emerald-200',
                        )}
                        title={`Bit ${bit.index + 1} · ${bit.role}`}
                      >
                        {bit.bit}
                      </span>
                    ))}
                  </div>
                  <span className="ml-1 font-mono text-[9px] text-slate-600">
                    .{octetIndex < 3 ? '' : ''}
                  </span>
                </div>
              ))}
              <p className="mt-2 font-mono text-[10px] text-slate-500">
                {baseIp}/{prefix} → máscara {prefixToMask(prefix)}
              </p>
            </div>
          ) : (
            <p className="mt-2 text-[10.5px] text-slate-500">
              El desglose aparecerá cuando la red base sea válida.
            </p>
          )}
        </section>

        <div className="flex items-start gap-2 rounded-xl border border-brand-500/20 bg-brand-500/5 px-3 py-2 text-[10px] leading-snug text-slate-400">
          <ArrowRight size={12} className="mt-0.5 shrink-0 text-brand-400" />
          <span>
            Al aplicar, se crean zonas de subred en el lienzo con su VLAN sugerida. Después puedes
            mover los equipos dentro de cada zona y usar <strong>Auto-asignar IPs</strong> en el
            inspector de zona.
          </span>
        </div>
      </div>
    </Modal>
  );
}
