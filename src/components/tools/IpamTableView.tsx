import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Database,
  Download,
  Layers,
  Network,
  Search,
  ShieldAlert,
  Table2,
  Wifi,
  XCircle,
} from 'lucide-react';
import type { Device, DeviceInterface, IpamRow, SubnetZone } from '../../types/network';
import {
  detectIpConflicts,
  getSubnetInfo,
  intToIp,
  ipInSubnet,
  ipSort,
  ipToInt,
  isApipa,
  isValidIp,
  maskToPrefix,
  prefixToMask,
} from '../../engine/subnetting';
import { useNetworkStore } from '../../store/useNetworkStore';
import {
  Badge,
  Button,
  EmptyState,
  Input,
  Select,
  cn,
  type BadgeTone,
} from '../ui/primitives';

const PAGE_SIZE = 100;
const PER_ZONE_LIMIT = 512;
const TOTAL_LIMIT = 4096;

const STATUS_LABEL: Record<IpamRow['status'], string> = {
  active: 'En uso',
  conflict: 'Conflicto',
  apipa: 'APIPA',
  free: 'Libre',
  reserved: 'Reservado',
  gateway: 'Gateway',
  network: 'Red',
  broadcast: 'Broadcast',
};

const STATUS_TONE: Record<IpamRow['status'], BadgeTone> = {
  active: 'ok',
  conflict: 'danger',
  apipa: 'warn',
  free: 'neutral',
  reserved: 'violet',
  gateway: 'brand',
  network: 'neutral',
  broadcast: 'neutral',
};

function downloadCsv(filename: string, rows: IpamRow[]): void {
  const header = [
    'IP',
    'Mascara',
    'Prefijo',
    'Estado',
    'Zona',
    'Dispositivo',
    'Interfaz',
    'MAC',
    'VLAN',
    'Nota',
  ];
  const escape = (value: string | number | undefined) => {
    const text = String(value ?? '');
    return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
  };
  const lines = [
    header.join(','),
    ...rows.map((row) =>
      [
        row.ip,
        row.mask,
        row.prefix,
        STATUS_LABEL[row.status],
        row.zoneName,
        row.deviceName,
        row.interfaceName,
        row.mac,
        row.vlan,
        row.note,
      ]
        .map(escape)
        .join(','),
    ),
  ];
  const blob = new Blob([`\uFEFF${lines.join('\n')}`], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

function buildRows(devices: Device[], zones: SubnetZone[]): {
  rows: IpamRow[];
  truncatedZones: string[];
} {
  const conflictMap = new Map(detectIpConflicts(devices).map((conflict) => [conflict.ip, conflict]));
  const ifaceIndex = new Map<string, { device: Device; iface: DeviceInterface }>();
  for (const device of devices) {
    for (const iface of device.interfaces) {
      if (iface.ip && isValidIp(iface.ip)) {
        ifaceIndex.set(iface.ip, { device, iface });
      }
    }
  }

  const poolRanges: Array<{ start: number; end: number }> = [];
  for (const device of devices) {
    for (const pool of device.config.services.dhcp.pools) {
      if (!pool.enabled) continue;
      const start = ipToInt(pool.startIp);
      const end = ipToInt(pool.endIp);
      if (start !== null && end !== null && end >= start) {
        poolRanges.push({ start, end });
      }
    }
  }

  const rows: IpamRow[] = [];
  const covered = new Set<string>();
  const truncatedZones: string[] = [];
  let total = 0;

  for (const zone of zones) {
    const info = getSubnetInfo(zone.network, zone.prefix);
    if (!info) continue;
    const available = Math.max(0, info.broadcastInt - info.networkInt + 1);
    const limit = Math.min(available, PER_ZONE_LIMIT, Math.max(0, TOTAL_LIMIT - total));
    if (limit <= 0) break;
    if (available > limit) truncatedZones.push(zone.name);

    for (let offset = 0; offset < limit; offset += 1) {
      const value = info.networkInt + offset;
      const ip = intToIp(value);
      covered.add(ip);
      const used = ifaceIndex.get(ip);
      const conflict = conflictMap.get(ip);
      let status: IpamRow['status'] = 'free';
      let note: string | undefined;

      if (conflict) {
        status = 'conflict';
        note = `IP duplicada en ${conflict.deviceIds.length} equipos`;
      } else if (isApipa(ip)) {
        status = 'apipa';
        note = 'DHCP sin respuesta';
      } else if (ip === info.network) {
        status = 'network';
        note = 'Dirección de red';
      } else if (ip === info.broadcast) {
        status = 'broadcast';
        note = 'Dirección de broadcast';
      } else if (zone.gateway === ip) {
        status = 'gateway';
        note = 'Gateway de la zona';
      } else if (used) {
        status = 'active';
      } else if (poolRanges.some((range) => value >= range.start && value <= range.end)) {
        status = 'reserved';
        note = 'Rango DHCP';
      }

      const deviceName = conflict
        ? conflict.deviceIds
            .map((id) => devices.find((device) => device.id === id)?.name ?? '?')
            .join(', ')
        : used?.device.name;

      rows.push({
        ip,
        mask: used?.iface.mask ?? info.mask,
        prefix: used?.iface.mask ? maskToPrefix(used.iface.mask) ?? info.prefix : info.prefix,
        deviceId: used?.device.id,
        deviceName,
        interfaceName: used?.iface.name,
        vlan: used?.iface.vlan,
        zoneName: zone.name,
        status,
        mac: used?.iface.mac,
        note,
      });
    }
    total += limit;
  }

  for (const [ip, entry] of ifaceIndex.entries()) {
    if (covered.has(ip)) continue;
    const conflict = conflictMap.get(ip);
    const zone = zones.find(
      (candidate) => isValidIp(candidate.network) && ipInSubnet(ip, candidate.network, candidate.prefix),
    );
    const prefix = entry.iface.mask
      ? maskToPrefix(entry.iface.mask) ?? zone?.prefix ?? 24
      : zone?.prefix ?? 24;
    rows.push({
      ip,
      mask: entry.iface.mask ?? prefixToMask(prefix),
      prefix,
      deviceId: entry.device.id,
      deviceName: conflict
        ? conflict.deviceIds
            .map((id) => devices.find((device) => device.id === id)?.name ?? '?')
            .join(', ')
        : entry.device.name,
      interfaceName: entry.iface.name,
      vlan: entry.iface.vlan,
      zoneName: zone?.name ?? 'Sin zona',
      status: conflict ? 'conflict' : isApipa(ip) ? 'apipa' : 'active',
      mac: entry.iface.mac,
      note: conflict
        ? `IP duplicada en ${conflict.deviceIds.length} equipos`
        : isApipa(ip)
          ? 'DHCP sin respuesta'
          : zone
            ? undefined
            : 'Fuera de zonas',
    });
  }

  rows.sort((a, b) => ipSort(a.ip, b.ip));
  return { rows, truncatedZones };
}

export function IpamTableView() {
  const devices = useNetworkStore((s) => s.devices);
  const zones = useNetworkStore((s) => s.zones);
  const setView = useNetworkStore((s) => s.setView);

  const [query, setQuery] = useState('');
  const [zoneFilter, setZoneFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState<'all' | IpamRow['status']>('all');
  const [page, setPage] = useState(1);

  const { rows, truncatedZones } = useMemo(() => buildRows(devices, zones), [devices, zones]);

  const stats = useMemo(() => {
    const conflicts = rows.filter((row) => row.status === 'conflict').length;
    const apipa = rows.filter((row) => row.status === 'apipa').length;
    const used = rows.filter((row) => row.status === 'active' || row.status === 'gateway').length;
    const free = rows.filter((row) => row.status === 'free').length;
    const reserved = rows.filter((row) => row.status === 'reserved').length;
    return { total: rows.length, conflicts, apipa, used, free, reserved };
  }, [rows]);

  const zoneNames = useMemo(() => {
    const names = new Set<string>();
    for (const zone of zones) names.add(zone.name);
    if (rows.some((row) => row.zoneName === 'Sin zona')) names.add('Sin zona');
    return Array.from(names);
  }, [zones, rows]);

  const filtered = useMemo(() => {
    const term = query.trim().toLowerCase();
    return rows.filter((row) => {
      if (zoneFilter !== 'all' && row.zoneName !== zoneFilter) return false;
      if (statusFilter !== 'all' && row.status !== statusFilter) return false;
      if (!term) return true;
      return [row.ip, row.deviceName, row.interfaceName, row.zoneName, row.mac, row.note]
        .join(' ')
        .toLowerCase()
        .includes(term);
    });
  }, [rows, query, zoneFilter, statusFilter]);

  useEffect(() => {
    setPage(1);
  }, [query, zoneFilter, statusFilter]);

  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, pageCount);
  const paged = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  const handleExport = () => {
    const stamp = new Date().toISOString().slice(0, 10);
    downloadCsv(`network-design-ipam-${stamp}.csv`, filtered);
  };

  return (
    <div className="flex h-full min-h-0 flex-col overflow-hidden bg-ink-950/30">
      <div className="shrink-0 border-b border-ink-700/70 bg-ink-950/70 px-4 py-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-brand-500/30 bg-brand-500/10 text-brand-300">
              <Table2 size={19} />
            </span>
            <div>
              <h1 className="text-sm font-black tracking-tight text-white">IPAM · Gestión de direcciones</h1>
              <p className="mt-0.5 text-[11px] text-slate-500">
                Inventario por zona, rangos DHCP, conflictos y direcciones APIPA. Exporta el resultado a
                CSV.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Button variant="secondary" onClick={() => setView('logical')}>
              <Network size={13} />
              Ir a topología
            </Button>
            <Button variant="primary" onClick={handleExport} disabled={filtered.length === 0}>
              <Download size={13} />
              Exportar CSV
            </Button>
          </div>
        </div>

        <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-6">
          {[
            { label: 'Direcciones', value: stats.total, icon: Database, tone: 'text-slate-300' },
            { label: 'En uso', value: stats.used, icon: CheckCircle2, tone: 'text-emerald-300' },
            { label: 'Libres', value: stats.free, icon: Network, tone: 'text-slate-400' },
            { label: 'Reservadas', value: stats.reserved, icon: Layers, tone: 'text-violet-300' },
            { label: 'Conflictos', value: stats.conflicts, icon: ShieldAlert, tone: 'text-red-300' },
            { label: 'APIPA', value: stats.apipa, icon: Wifi, tone: 'text-amber-300' },
          ].map((item) => (
            <div
              key={item.label}
              className="flex items-center gap-2 rounded-xl border border-ink-700/70 bg-ink-900/60 px-2.5 py-2"
            >
              <item.icon size={15} className={item.tone} />
              <div className="min-w-0">
                <p className={cn('font-mono text-base font-bold leading-none', item.tone)}>
                  {item.value}
                </p>
                <p className="mt-1 truncate text-[9px] uppercase tracking-wide text-slate-500">
                  {item.label}
                </p>
              </div>
            </div>
          ))}
        </div>

        <div className="mt-3 flex flex-col gap-2 lg:flex-row lg:items-center">
          <div className="relative flex-1">
            <Search
              size={13}
              className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-500"
            />
            <Input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Buscar por IP, equipo, interfaz, MAC o nota…"
              className="py-1.5 pl-8 text-xs"
            />
          </div>
          <div className="grid grid-cols-2 gap-2 sm:flex sm:items-center">
            <Select
              value={zoneFilter}
              onChange={(event) => setZoneFilter(event.target.value)}
              className="py-1.5 text-xs"
            >
              <option value="all">Todas las zonas</option>
              {zoneNames.map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </Select>
            <Select
              value={statusFilter}
              onChange={(event) => setStatusFilter(event.target.value as 'all' | IpamRow['status'])}
              className="py-1.5 text-xs"
            >
              <option value="all">Todos los estados</option>
              {(Object.keys(STATUS_LABEL) as IpamRow['status'][]).map((status) => (
                <option key={status} value={status}>
                  {STATUS_LABEL[status]}
                </option>
              ))}
            </Select>
            <span className="col-span-2 whitespace-nowrap text-[10px] text-slate-500 sm:col-span-1">
              {filtered.length} de {rows.length} direcciones
            </span>
          </div>
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-auto">
        {rows.length === 0 ? (
          <div className="p-4">
            <EmptyState
              icon={Table2}
              title="Sin direcciones que mostrar"
              description="Crea zonas de subred o configura IPs en tus equipos para que el IPAM construya el inventario automáticamente."
              action={
                <Button variant="primary" onClick={() => setView('logical')}>
                  <Network size={13} />
                  Ir a la topología
                </Button>
              }
            />
          </div>
        ) : filtered.length === 0 ? (
          <div className="p-4">
            <EmptyState
              icon={Search}
              title="Sin resultados"
              description="Ajusta la búsqueda o los filtros de zona y estado para ver otras direcciones."
              action={
                <Button
                  variant="secondary"
                  onClick={() => {
                    setQuery('');
                    setZoneFilter('all');
                    setStatusFilter('all');
                  }}
                >
                  Limpiar filtros
                </Button>
              }
            />
          </div>
        ) : (
          <table className="w-full min-w-[980px] border-collapse text-left">
            <thead className="sticky top-0 z-10 bg-ink-950/95 text-[9px] uppercase tracking-[0.12em] text-slate-500 backdrop-blur">
              <tr>
                <th className="px-3 py-2 font-semibold">Dirección IP</th>
                <th className="px-3 py-2 font-semibold">Estado</th>
                <th className="px-3 py-2 font-semibold">Dispositivo</th>
                <th className="px-3 py-2 font-semibold">Interfaz</th>
                <th className="px-3 py-2 font-semibold">Zona</th>
                <th className="px-3 py-2 font-semibold">VLAN</th>
                <th className="px-3 py-2 font-semibold">MAC</th>
                <th className="px-3 py-2 font-semibold">Nota</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-ink-700/50">
              {paged.map((row) => (
                <tr
                  key={`${row.ip}-${row.zoneName}-${row.interfaceName ?? ''}`}
                  className={cn(
                    'transition hover:bg-ink-850/70',
                    row.status === 'conflict'
                      ? 'bg-red-500/5'
                      : row.status === 'apipa'
                        ? 'bg-amber-500/5'
                        : row.status === 'free'
                          ? 'bg-ink-950/20'
                          : row.status === 'reserved'
                            ? 'bg-violet-500/5'
                            : row.status === 'gateway'
                              ? 'bg-brand-500/5'
                              : 'bg-ink-900/30',
                  )}
                >
                  <td className="px-3 py-1.5">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-[11px] font-semibold text-slate-200">
                        {row.ip}
                      </span>
                      <span className="rounded bg-ink-800 px-1 py-0.5 font-mono text-[8.5px] text-slate-500">
                        /{row.prefix}
                      </span>
                    </div>
                    <p className="font-mono text-[9px] text-slate-600">{row.mask}</p>
                  </td>
                  <td className="px-3 py-1.5">
                    <Badge tone={STATUS_TONE[row.status]}>
                      {row.status === 'conflict' ? <XCircle size={9} /> : null}
                      {row.status === 'apipa' ? <AlertTriangle size={9} /> : null}
                      {row.status === 'active' ? <CheckCircle2 size={9} /> : null}
                      {STATUS_LABEL[row.status]}
                    </Badge>
                  </td>
                  <td className="max-w-[190px] px-3 py-1.5">
                    <p className="truncate text-[10.5px] text-slate-300">
                      {row.deviceName ?? '—'}
                    </p>
                  </td>
                  <td className="px-3 py-1.5 font-mono text-[10px] text-slate-400">
                    {row.interfaceName ?? '—'}
                  </td>
                  <td className="max-w-[170px] px-3 py-1.5">
                    <p className="truncate text-[10px] text-slate-400">{row.zoneName}</p>
                  </td>
                  <td className="px-3 py-1.5 font-mono text-[10px] text-slate-400">
                    {row.vlan ?? '—'}
                  </td>
                  <td className="px-3 py-1.5 font-mono text-[9.5px] text-slate-500">
                    {row.mac ?? '—'}
                  </td>
                  <td className="max-w-[240px] px-3 py-1.5">
                    <p className="truncate text-[9.5px] text-slate-500">{row.note ?? ''}</p>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-ink-700/70 bg-ink-950/70 px-4 py-2">
        <div className="flex flex-wrap items-center gap-3 text-[10px] text-slate-500">
          <span>
            Mostrando {paged.length} de {filtered.length} direcciones
          </span>
          {truncatedZones.length > 0 ? (
            <span className="flex items-center gap-1 text-amber-400/80">
              <AlertTriangle size={10} />
              Vista truncada en: {truncatedZones.join(', ')}
            </span>
          ) : null}
          {stats.conflicts > 0 ? (
            <span className="flex items-center gap-1 text-red-400/80">
              <ShieldAlert size={10} />
              {stats.conflicts} conflictos detectados
            </span>
          ) : null}
        </div>
        <div className="flex items-center gap-1.5">
          <Button
            variant="ghost"
            className="px-2 py-1"
            disabled={safePage <= 1}
            onClick={() => setPage((value) => Math.max(1, value - 1))}
          >
            <ChevronLeft size={13} />
          </Button>
          <span className="min-w-[70px] text-center font-mono text-[10px] text-slate-500">
            {safePage} / {pageCount}
          </span>
          <Button
            variant="ghost"
            className="px-2 py-1"
            disabled={safePage >= pageCount}
            onClick={() => setPage((value) => Math.min(pageCount, value + 1))}
          >
            <ChevronRight size={13} />
          </Button>
        </div>
      </div>
    </div>
  );
}
