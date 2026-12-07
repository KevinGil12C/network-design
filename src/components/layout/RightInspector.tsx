import { useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  Cable,
  CheckCircle2,
  Copy,
  Crosshair,
  EthernetPort,
  FileCode2,
  HardDrive,
  Info,
  ListChecks,
  Monitor,
  Network,
  Plus,
  RefreshCw,
  Route,
  ShieldCheck,
  StickyNote,
  Trash2,
  TriangleAlert,
  Wand2,
  XCircle,
} from 'lucide-react';
import type {
  CanvasNote,
  Device,
  DeviceInterface,
  DeviceServices,
  FirewallRule,
  Link,
  StaticRoute,
  SubnetZone,
} from '../../types/network';
import {
  MEDIA_META,
  createInterface,
  getDeviceTypicalUse,
  isEndDevice,
  isRouterLike as isRouterLikeDevice,
  isServerLike,
  isSwitch,
  primaryInterface,
} from '../../engine/deviceFactory';
import { getDeviceMeta } from '../../plugins/devicePlugins';
import {
  detectIpConflicts,
  findOverlappingZones,
  getSubnetInfo,
  intToIp,
  ipInSubnet,
  isValidIp,
  isValidPrefix,
  maskToPrefix,
  networkInt,
  parseCidr,
  prefixToMask,
} from '../../engine/subnetting';
import {
  generateCiscoPreview,
  generateLinuxPreview,
  generateWindowsPreview,
} from '../../engine/cliParser';
import {
  useNetworkStore,
  useSelectedDevice,
  useSelectedNote,
  useSelectedZone,
} from '../../store/useNetworkStore';
import { DeviceIcon } from '../canvas/DeviceIcon';
import {
  Badge,
  Button,
  CopyButton,
  Field,
  Input,
  Section,
  Select,
  SmallInput,
  SmallSelect,
  Textarea,
  Toggle,
  cn,
  type BadgeTone,
} from '../ui/primitives';

const STATUS_TONE: Record<Device['status'], BadgeTone> = {
  ok: 'ok',
  warning: 'warn',
  error: 'danger',
};

const STATUS_LABEL: Record<Device['status'], string> = {
  ok: 'Operativo',
  warning: 'Advertencia',
  error: 'Error',
};

function connectedLink(
  deviceId: string,
  ifaceId: string,
  links: Link[],
): Link | undefined {
  return links.find(
    (l) =>
      (l.source === deviceId && l.sourceInterface === ifaceId) ||
      (l.target === deviceId && l.targetInterface === ifaceId),
  );
}

function otherEnd(link: Link, deviceId: string): { deviceId: string; ifaceId: string } {
  return link.source === deviceId
    ? { deviceId: link.target, ifaceId: link.targetInterface }
    : { deviceId: link.source, ifaceId: link.sourceInterface };
}

export function RightInspector() {
  const device = useSelectedDevice();
  const zone = useSelectedZone();
  const note = useSelectedNote();
  const selectedLinkId = useNetworkStore((s) => s.selectedLinkId);
  const links = useNetworkStore((s) => s.links);

  const link = selectedLinkId ? links.find((l) => l.id === selectedLinkId) ?? null : null;

  return (
    <aside className="flex w-[332px] shrink-0 flex-col border-l border-ink-700 bg-ink-900">
      <div className="flex h-9 shrink-0 items-center justify-between border-b border-ink-700 px-3">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
          Inspector
        </span>
        <span className="font-mono text-[10px] text-zinc-500">
          {device ? 'nodo' : zone ? 'zona' : note ? 'nota' : link ? 'enlace' : 'sin selección'}
        </span>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto">
        {device ? <DeviceInspector key={device.id} device={device} /> : null}
        {!device && zone ? <ZoneInspector key={zone.id} zone={zone} /> : null}
        {!device && !zone && note ? <NoteInspector key={note.id} note={note} /> : null}
        {!device && !zone && !note && link ? <LinkInspector link={link} /> : null}
        {!device && !zone && !note && !link ? <GlobalInspector /> : null}
      </div>
    </aside>
  );
}

function InterfaceCard({
  device,
  iface,
  links,
  devices,
  conflictIps,
  onRemove,
}: {
  device: Device;
  iface: DeviceInterface;
  links: Link[];
  devices: Device[];
  conflictIps: Set<string>;
  onRemove?: () => void;
}) {
  const updateInterface = useNetworkStore((s) => s.updateInterface);
  const link = connectedLink(device.id, iface.id, links);
  const other = link ? otherEnd(link, device.id) : null;
  const otherDevice = other ? devices.find((d) => d.id === other.deviceId) : null;
  const prefix = iface.mask ? maskToPrefix(iface.mask) : null;
  const ipError = iface.ip && !isValidIp(iface.ip) ? 'IP inválida' : null;
  const maskError = iface.mask && maskToPrefix(iface.mask) === null ? 'Máscara inválida' : null;
  const subnetInfo =
    iface.ip && isValidIp(iface.ip) && prefix !== null ? getSubnetInfo(iface.ip, prefix) : null;
  const isReservedHostIp =
    subnetInfo && prefix !== null && prefix < 31
      ? iface.ip === subnetInfo.network
        ? 'Esta IP es el ID de Red (primera IP): no se asigna a equipos'
        : iface.ip === subnetInfo.broadcast
          ? 'Esta IP es el Broadcast (última IP): no se asigna a equipos'
          : null
      : null;
  const gatewayError =
    iface.gateway && !isValidIp(iface.gateway) ? 'Gateway inválido' : null;
  const gatewayOutside =
    iface.gateway && iface.ip && prefix !== null && isValidIp(iface.gateway) && !ipInSubnet(iface.gateway, iface.ip, prefix)
      ? 'Gateway fuera de la subred'
      : null;
  const conflict = iface.ip ? conflictIps.has(iface.ip) : false;
  const isSwitchDevice = isSwitch(device);
  const showDhcp = isEndDevice(device);

  return (
    <div
      className={cn(
        'rounded border bg-ink-850 p-2',
        iface.enabled ? 'border-ink-700' : 'border-ink-700/60 opacity-65',
        conflict && 'border-red-500/60',
      )}
    >
      <div className="flex items-center gap-2">
        <EthernetPort size={13} className={iface.enabled ? 'text-brand-400' : 'text-slate-600'} />
        <div className="min-w-0 flex-1">
          <p className="truncate font-mono text-[11px] font-semibold text-slate-200">{iface.name}</p>
          <p className="truncate text-[8.5px] text-slate-500">
            {iface.mac} · {iface.speed}
          </p>
        </div>
        {conflict ? <Badge tone="danger">Conflicto</Badge> : null}
        <button
          type="button"
          onClick={() => updateInterface(device.id, iface.id, { enabled: !iface.enabled })}
          className={cn(
            'rounded px-1.5 py-0.5 text-[8.5px] font-bold uppercase',
            iface.enabled ? 'bg-emerald-500/15 text-emerald-300' : 'bg-ink-800 text-slate-500',
          )}
        >
          {iface.enabled ? 'up' : 'down'}
        </button>
        {onRemove ? (
          <button type="button" className="icon-btn h-6 w-6" onClick={onRemove} title="Quitar NIC">
            <Trash2 size={11} />
          </button>
        ) : null}
      </div>

      <div className="mt-2 grid grid-cols-2 gap-1.5">
        <Field label="Dirección IP" error={ipError ?? isReservedHostIp}>
          <SmallInput
            value={iface.ip ?? ''}
            placeholder="192.168.1.10"
            onChange={(event) => updateInterface(device.id, iface.id, { ip: event.target.value || undefined })}
            className={cn((ipError || isReservedHostIp || conflict) && 'border-red-500/60')}
          />
        </Field>
        <Field label="Máscara" error={maskError}>
          <SmallInput
            value={iface.mask ?? ''}
            placeholder="255.255.255.0"
            onChange={(event) => updateInterface(device.id, iface.id, { mask: event.target.value || undefined })}
            className={cn(maskError && 'border-red-500/60')}
          />
        </Field>
        {/* Atajos rápidos de máscara */}
        <div className="col-span-2 flex flex-wrap items-center gap-1">
          <span className="text-[9px] text-zinc-500">Atajos:</span>
          {[
            { p: 24, label: '/24 (254)' },
            { p: 25, label: '/25 (126)' },
            { p: 26, label: '/26 (62)' },
            { p: 27, label: '/27 (30)' },
            { p: 28, label: '/28 (14)' },
            { p: 30, label: '/30 (2)' },
          ].map((preset) => (
            <button
              key={preset.p}
              type="button"
              onClick={() => updateInterface(device.id, iface.id, { mask: prefixToMask(preset.p) })}
              className={cn(
                'rounded border px-1.5 py-0.5 font-mono text-[9px] transition',
                prefix === preset.p
                  ? 'border-brand-500 bg-brand-500/15 text-brand-300'
                  : 'border-ink-700 bg-ink-900 text-zinc-400 hover:border-ink-500 hover:text-zinc-200',
              )}
              title={`Aplicar máscara ${prefixToMask(preset.p)}`}
            >
              {preset.label}
            </button>
          ))}
        </div>
        {subnetInfo ? (
          <div className="col-span-2 rounded border border-ink-700 bg-ink-900/70 px-2 py-1.5 font-mono text-[9px] leading-relaxed text-zinc-400">
            <span className="text-zinc-500">Red:</span> {subnetInfo.network}{' '}
            <span className="text-zinc-600">(no usable)</span> ·{' '}
            <span className="text-zinc-500">Útiles:</span>{' '}
            <span className="text-zinc-200">
              {subnetInfo.firstHost} – {subnetInfo.lastHost}
            </span>{' '}
            · <span className="text-zinc-500">Broadcast:</span> {subnetInfo.broadcast}{' '}
            <span className="text-zinc-600">(no usable)</span>
          </div>
        ) : null}
        <Field label="Gateway" error={gatewayError ?? gatewayOutside}>
          <SmallInput
            value={iface.gateway ?? ''}
            placeholder="192.168.1.1"
            onChange={(event) => updateInterface(device.id, iface.id, { gateway: event.target.value || undefined })}
            className={cn((gatewayError || gatewayOutside) && 'border-amber-500/60')}
          />
        </Field>
        <Field label={isSwitchDevice ? 'VLAN acceso' : 'VLAN / tag'}>
          <SmallInput
            type="number"
            min={1}
            max={4094}
            value={iface.vlan ?? ''}
            placeholder="1"
            onChange={(event) =>
              updateInterface(device.id, iface.id, {
                vlan: event.target.value ? Number(event.target.value) : undefined,
              })
            }
          />
        </Field>
        {isSwitchDevice ? (
          <Field label="Modo de puerto">
            <SmallSelect
              value={iface.mode ?? 'access'}
              onChange={(event) =>
                updateInterface(device.id, iface.id, {
                  mode: event.target.value as DeviceInterface['mode'],
                })
              }
            >
              <option value="access">access</option>
              <option value="trunk">trunk</option>
              <option value="routed">routed</option>
            </SmallSelect>
          </Field>
        ) : null}
        {showDhcp ? (
          <div className="col-span-2 flex items-center justify-between rounded-md border border-ink-700/70 bg-ink-950/50 px-2 py-1.5">
            <span className="text-[9.5px] font-semibold text-slate-400">DHCP en esta interfaz</span>
            <Toggle
              checked={Boolean(iface.dhcp)}
              onChange={(value) => updateInterface(device.id, iface.id, { dhcp: value })}
              tone="ok"
            />
          </div>
        ) : null}
      </div>

      <div className="mt-2 flex flex-wrap items-center gap-2 text-[8.5px]">
        <span className="text-slate-500">
          {iface.enabled ? 'Estado: link up' : 'Estado: administratively down'}
        </span>
        {prefix !== null ? (
          <span className="rounded bg-ink-800 px-1.5 py-0.5 font-mono text-slate-400">/{prefix}</span>
        ) : null}
        {otherDevice ? (
          <span className="flex items-center gap-1 text-brand-400/80">
            <Cable size={9} />
            {otherDevice.name}
          </span>
        ) : (
          <span className="text-slate-600">sin cable</span>
        )}
      </div>
    </div>
  );
}

function DeviceInspector({ device }: { device: Device }) {
  const devices = useNetworkStore((s) => s.devices);
  const links = useNetworkStore((s) => s.links);
  const updateDevice = useNetworkStore((s) => s.updateDevice);
  const updateInterface = useNetworkStore((s) => s.updateInterface);
  const addInterface = useNetworkStore((s) => s.addInterface);
  const removeInterface = useNetworkStore((s) => s.removeInterface);
  const deleteDevice = useNetworkStore((s) => s.deleteDevice);
  const duplicateDevice = useNetworkStore((s) => s.duplicateDevice);
  const openDesktop = useNetworkStore((s) => s.openDesktop);
  const sendPing = useNetworkStore((s) => s.sendPing);
  const lastPacket = useNetworkStore((s) => s.lastPacket);
  const [tab, setTab] = useState<'config' | 'cli' | 'services'>('config');
  const availableTabs: Array<'config' | 'cli' | 'services'> = isServerLike(device)
    ? ['config', 'cli', 'services']
    : ['config', 'cli'];
  const activeTab = availableTabs.includes(tab) ? tab : 'config';
  const [vendor, setVendor] = useState<'native' | 'cisco' | 'linux' | 'windows'>('native');
  const [newVlan, setNewVlan] = useState({ id: '', name: '' });
  const [newRoute, setNewRoute] = useState({ destination: '', prefix: '24', nextHop: '' });
  const [newRipNetwork, setNewRipNetwork] = useState('');
  const [newOspfNetwork, setNewOspfNetwork] = useState('');
  const [newBgpNetwork, setNewBgpNetwork] = useState('');
  const [newBgpNeighbor, setNewBgpNeighbor] = useState({ ip: '', asn: '65001' });
  const [newRule, setNewRule] = useState({
    action: 'deny' as FirewallRule['action'],
    protocol: 'any' as FirewallRule['protocol'],
    source: 'any',
    destination: 'any',
    port: '',
    description: '',
  });
  const [pingTarget, setPingTarget] = useState('');

  const meta = getDeviceMeta(device.type);
  const conflicts = useMemo(() => detectIpConflicts(devices), [devices]);
  const conflictIps = useMemo(() => new Set(conflicts.map((c) => c.ip)), [conflicts]);
  const preview = useMemo(() => {
    const terminal = getDeviceMeta(device.type).terminal;
    if (vendor === 'cisco' || (vendor === 'native' && terminal === 'cisco')) {
      return { language: 'cisco', code: generateCiscoPreview(device) };
    }
    if (vendor === 'linux' || (vendor === 'native' && terminal === 'linux')) {
      return { language: 'bash', code: generateLinuxPreview(device) };
    }
    if (vendor === 'windows' || (vendor === 'native' && terminal === 'windows')) {
      return { language: 'cmd', code: generateWindowsPreview(device) };
    }
    return { language: 'cisco', code: generateCiscoPreview(device) };
  }, [device, vendor]);

  const isRouterLike = isRouterLikeDevice(device);
  const targetCandidates = devices.filter(
    (d) => d.id !== device.id && d.interfaces.some((i) => i.enabled && i.ip),
  );

  const updateServices = (updater: (services: DeviceServices) => DeviceServices) => {
    updateDevice(device.id, (current) => ({
      ...current,
      config: { ...current.config, services: updater(current.config.services) },
    }));
  };

  const addVlan = () => {
    const id = Number(newVlan.id);
    if (!Number.isInteger(id) || id < 1 || id > 4094) return;
    if (device.config.vlans.some((v) => v.id === id)) return;
    updateDevice(device.id, (current) => ({
      ...current,
      config: {
        ...current.config,
        vlans: [
          ...current.config.vlans,
          { id, name: newVlan.name || `VLAN${String(id).padStart(4, '0')}` },
        ],
      },
    }));
    setNewVlan({ id: '', name: '' });
  };

  const removeVlan = (id: number) => {
    updateDevice(device.id, (current) => ({
      ...current,
      config: {
        ...current.config,
        vlans: current.config.vlans.filter((v) => v.id !== id),
      },
      interfaces: current.interfaces.map((i) => (i.vlan === id ? { ...i, vlan: 1 } : i)),
    }));
  };

  const addRoute = () => {
    const prefix = Number(newRoute.prefix);
    if (!isValidIp(newRoute.destination) || !isValidPrefix(prefix) || !isValidIp(newRoute.nextHop)) return;
    const route: StaticRoute = {
      id: `route-${Date.now().toString(36)}`,
      destination: newRoute.destination,
      prefix,
      nextHop: newRoute.nextHop,
      metric: 1,
    };
    updateDevice(device.id, (current) => ({
      ...current,
      config: { ...current.config, staticRoutes: [...current.config.staticRoutes, route] },
    }));
    setNewRoute({ destination: '', prefix: '24', nextHop: '' });
  };

  const addRipNetwork = () => {
    const parsed = parseCidr(newRipNetwork.trim());
    if (!parsed) return;
    const network = networkInt(parsed.ip, parsed.prefix);
    if (network === null) return;
    const entry = `${intToIp(network)}/${parsed.prefix}`;
    updateDevice(device.id, (current) => ({
      ...current,
      config: {
        ...current.config,
        rip: {
          enabled: true,
          networks: Array.from(new Set([...(current.config.rip?.networks ?? []), entry])),
        },
      },
    }));
    setNewRipNetwork('');
  };

  const addOspfNetwork = () => {
    const parsed = parseCidr(newOspfNetwork.trim());
    if (!parsed) return;
    const network = networkInt(parsed.ip, parsed.prefix);
    if (network === null) return;
    const entry = `${intToIp(network)}/${parsed.prefix}`;
    updateDevice(device.id, (current) => ({
      ...current,
      config: {
        ...current.config,
        ospf: {
          enabled: true,
          processId: current.config.ospf?.processId ?? 1,
          area: current.config.ospf?.area ?? 0,
          networks: Array.from(new Set([...(current.config.ospf?.networks ?? []), entry])),
        },
      },
    }));
    setNewOspfNetwork('');
  };

  const addBgpNetwork = () => {
    const parsed = parseCidr(newBgpNetwork.trim());
    if (!parsed) return;
    const network = networkInt(parsed.ip, parsed.prefix);
    if (network === null) return;
    const entry = `${intToIp(network)}/${parsed.prefix}`;
    updateDevice(device.id, (current) => ({
      ...current,
      config: {
        ...current.config,
        bgp: {
          ...current.config.bgp,
          enabled: true,
          networks: Array.from(new Set([...(current.config.bgp?.networks ?? []), entry])),
        },
      },
    }));
    setNewBgpNetwork('');
  };

  const addBgpNeighbor = () => {
    const asn = Number(newBgpNeighbor.asn);
    if (!isValidIp(newBgpNeighbor.ip.trim()) || !Number.isInteger(asn) || asn < 1 || asn > 4294967295) return;
    updateDevice(device.id, (current) => ({
      ...current,
      config: {
        ...current.config,
        bgp: {
          ...current.config.bgp,
          enabled: true,
          neighbors: [
            ...(current.config.bgp?.neighbors ?? []).filter(
              (item) => item.ip !== newBgpNeighbor.ip.trim(),
            ),
            { ip: newBgpNeighbor.ip.trim(), remoteAs: asn },
          ],
        },
      },
    }));
    setNewBgpNeighbor({ ip: '', asn: '65001' });
  };

  const addRule = () => {
    const rule: FirewallRule = {
      id: `acl-${Date.now().toString(36)}`,
      action: newRule.action,
      protocol: newRule.protocol,
      source: newRule.source || 'any',
      destination: newRule.destination || 'any',
      port: newRule.port.trim() || undefined,
      description: newRule.description,
      enabled: true,
    };
    updateDevice(device.id, (current) => ({
      ...current,
      config: { ...current.config, firewallRules: [...current.config.firewallRules, rule] },
    }));
    setNewRule({ action: 'deny', protocol: 'any', source: 'any', destination: 'any', port: '', description: '' });
  };

  const runQuickPing = () => {
    if (!pingTarget) return;
    sendPing(device.id, pingTarget);
  };

  const lastResult =
    lastPacket &&
    ((lastPacket.sourceId === device.id && lastPacket.targetId === pingTarget) ||
      (lastPacket.targetId === device.id && lastPacket.sourceId === pingTarget))
      ? lastPacket
      : null;

  return (
    <div className="flex flex-col">
      <div className="border-b border-ink-700 px-3 py-2.5">
        <div className="flex items-center gap-2">
          <DeviceIcon type={device.type} size={15} className="shrink-0 text-zinc-400" />
          <input
            className="min-w-0 flex-1 truncate border-none bg-transparent text-xs font-semibold text-white outline-none focus:text-brand-400"
            value={device.name}
            onChange={(event) =>
              updateDevice(device.id, (current) => ({
                ...current,
                name: event.target.value,
                config: { ...current.config, hostname: event.target.value.toLowerCase().replace(/\s+/g, '-') },
              }))
            }
          />
          <Badge tone={STATUS_TONE[device.status]}>{STATUS_LABEL[device.status]}</Badge>
        </div>
        <div className="mt-2 flex items-center gap-1">
          <Button variant="secondary" onClick={() => openDesktop(device.id)} className="flex-1">
            <Monitor size={12} />
            Escritorio
          </Button>
          <Button variant="ghost" onClick={() => duplicateDevice(device.id)} title="Duplicar">
            <Copy size={12} />
          </Button>
          <Button variant="danger" onClick={() => deleteDevice(device.id)} title="Eliminar equipo">
            <Trash2 size={12} />
          </Button>
        </div>
      </div>

      {/* Pestañas subrayadas limpias */}
      <div className="flex h-8 shrink-0 items-stretch border-b border-ink-700 px-2">
        {availableTabs.map((id) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            className={cn(
              'flex-1 border-b-2 text-[11px] font-medium transition',
              activeTab === id
                ? 'border-brand-500 text-white'
                : 'border-transparent text-zinc-500 hover:text-zinc-300',
            )}
          >
            {id === 'config' ? 'Configuración' : id === 'cli' ? 'CLI' : 'Servicios'}
          </button>
        ))}
      </div>

      <div className="space-y-4 p-3">

      {activeTab === 'config' ? (
        <div className="space-y-4">
          <div className="rounded border border-ink-700 bg-ink-850 px-2.5 py-2">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
              Dónde se usa normalmente · {meta.label}
            </p>
            <p className="mt-1 text-[11px] leading-snug text-zinc-300">
              {getDeviceTypicalUse(device.type)}
            </p>
          </div>

          <Section title="Identidad">
            <div className="grid grid-cols-2 gap-2">
              <Field label="Hostname">
                <Input
                  value={device.config.hostname}
                  onChange={(event) =>
                    updateDevice(device.id, (current) => ({
                      ...current,
                      config: { ...current.config, hostname: event.target.value },
                    }))
                  }
                />
              </Field>
              <Field label="Dominio">
                <Input
                  value={device.config.domain ?? ''}
                  placeholder="empresa.local"
                  onChange={(event) =>
                    updateDevice(device.id, (current) => ({
                      ...current,
                      config: { ...current.config, domain: event.target.value || undefined },
                    }))
                  }
                />
              </Field>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <Field label="Etiqueta / Tag">
                <SmallInput
                  value={device.config.tag ?? ''}
                  placeholder="Ej. Piso 2, Crítico, ISP"
                  onChange={(event) =>
                    updateDevice(device.id, (current) => ({
                      ...current,
                      config: { ...current.config, tag: event.target.value || undefined },
                    }))
                  }
                />
              </Field>
              <Field label="Color de etiqueta">
                <div className="flex h-7 items-center gap-1">
                  {['#3b82f6', '#22c55e', '#eab308', '#ef4444', '#8b5cf6', '#f97316'].map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() =>
                        updateDevice(device.id, (current) => ({
                          ...current,
                          config: {
                            ...current.config,
                            color: current.config.color === c ? undefined : c,
                          },
                        }))
                      }
                      className={cn(
                        'h-4 w-4 rounded-sm border transition',
                        device.config.color === c ? 'border-white scale-110' : 'border-transparent',
                      )}
                      style={{ backgroundColor: c }}
                      title={c}
                    />
                  ))}
                </div>
              </Field>
            </div>
            <Field label="Notas">
              <Textarea
                className="min-h-16 text-[11px]"
                value={device.config.notes ?? ''}
                placeholder="Documenta el rol de este equipo…"
                onChange={(event) =>
                  updateDevice(device.id, (current) => ({
                    ...current,
                    config: { ...current.config, notes: event.target.value },
                  }))
                }
              />
            </Field>
          </Section>

          <Section
            title={`Interfaces (${device.interfaces.length})`}
            action={
              device.type === 'server' ? (
                <Button variant="ghost" onClick={() => addInterface(device.id)} className="px-1.5 py-1">
                  <Plus size={12} />
                  NIC
                </Button>
              ) : null
            }
          >
            <div className="space-y-2">
              {device.interfaces.map((iface) => (
                <InterfaceCard
                  key={iface.id}
                  device={device}
                  iface={iface}
                  links={links}
                  devices={devices}
                  conflictIps={conflictIps}
                  onRemove={
                    device.type === 'server' && device.interfaces.length > 1
                      ? () => removeInterface(device.id, iface.id)
                      : undefined
                  }
                />
              ))}
            </div>
            <Button
              variant="ghost"
              className="w-full border border-dashed border-ink-600"
              onClick={() => {
                const name = `eth${device.interfaces.length}`;
                updateDevice(device.id, (current) => ({
                  ...current,
                  interfaces: [...current.interfaces, createInterface(name)],
                }));
              }}
            >
              <Plus size={12} />
              Agregar interfaz
            </Button>
          </Section>

          {(isSwitch(device) || device.config.vlans.length > 0) ? (
            <Section title="VLANs" description="Segmentación 802.1Q del switch">
              <div className="space-y-1.5">
                {device.config.vlans.map((vlan) => (
                  <div
                    key={vlan.id}
                    className="flex items-center gap-2 rounded-lg border border-ink-700/60 bg-ink-900/50 px-2 py-1.5"
                  >
                    <span className="w-10 shrink-0 rounded bg-ink-800 px-1 py-0.5 text-center font-mono text-[10px] text-brand-300">
                      {vlan.id}
                    </span>
                    <input
                      className="min-w-0 flex-1 border-none bg-transparent text-[10.5px] text-slate-200 outline-none"
                      value={vlan.name}
                      onChange={(event) =>
                        updateDevice(device.id, (current) => ({
                          ...current,
                          config: {
                            ...current.config,
                            vlans: current.config.vlans.map((v) =>
                              v.id === vlan.id ? { ...v, name: event.target.value } : v,
                            ),
                          },
                        }))
                      }
                    />
                    <button
                      type="button"
                      className="icon-btn h-6 w-6"
                      onClick={() => removeVlan(vlan.id)}
                      title="Eliminar VLAN"
                    >
                      <Trash2 size={10} />
                    </button>
                  </div>
                ))}
              </div>
              <div className="grid grid-cols-[70px_1fr_auto] gap-1.5">
                <SmallInput
                  type="number"
                  min={1}
                  max={4094}
                  placeholder="ID"
                  value={newVlan.id}
                  onChange={(event) => setNewVlan((v) => ({ ...v, id: event.target.value }))}
                />
                <SmallInput
                  placeholder="Nombre de VLAN"
                  value={newVlan.name}
                  onChange={(event) => setNewVlan((v) => ({ ...v, name: event.target.value }))}
                />
                <Button variant="secondary" onClick={addVlan} className="px-2">
                  <Plus size={12} />
                </Button>
              </div>
            </Section>
          ) : null}

          {isSwitch(device) ? (
            <Section
              title="Spanning Tree"
              description="Prevención de bucles L2 (STP/RSTP)"
              action={
                <Toggle
                  checked={device.config.stp?.enabled ?? true}
                  onChange={(value) =>
                    updateDevice(device.id, (current) => ({
                      ...current,
                      config: {
                        ...current.config,
                        stp: {
                          enabled: value,
                          priority: current.config.stp?.priority ?? 32768,
                        },
                      },
                    }))
                  }
                />
              }
            >
              <div className="grid grid-cols-[1fr_90px] items-center gap-1.5">
                <span className="text-[10px] text-slate-400">Prioridad del bridge</span>
                <SmallInput
                  type="number"
                  min={0}
                  max={65535}
                  value={String(device.config.stp?.priority ?? 32768)}
                  onChange={(event) =>
                    updateDevice(device.id, (current) => ({
                      ...current,
                      config: {
                        ...current.config,
                        stp: {
                          enabled: current.config.stp?.enabled ?? true,
                          priority: Math.max(0, Math.min(65535, Number(event.target.value) || 0)),
                        },
                      },
                    }))
                  }
                />
              </div>
            </Section>
          ) : null}

          {isRouterLike ? (
            <Section title="Rutas estáticas" description="Enrutamiento L3 por destino">
              <div className="space-y-1.5">
                {device.config.staticRoutes.length === 0 ? (
                  <p className="rounded-lg border border-dashed border-ink-700 px-2 py-2 text-[10px] text-slate-500">
                    Sin rutas estáticas. Las redes conectadas se calculan automáticamente.
                  </p>
                ) : (
                  device.config.staticRoutes.map((route) => (
                    <div
                      key={route.id}
                      className="flex items-center gap-2 rounded-lg border border-ink-700/60 bg-ink-900/50 px-2 py-1.5"
                    >
                      <Route size={11} className="text-brand-400" />
                      <span className="min-w-0 flex-1 truncate font-mono text-[10px] text-slate-300">
                        {route.destination}/{route.prefix} via {route.nextHop}
                      </span>
                      <button
                        type="button"
                        className="icon-btn h-6 w-6"
                        onClick={() =>
                          updateDevice(device.id, (current) => ({
                            ...current,
                            config: {
                              ...current.config,
                              staticRoutes: current.config.staticRoutes.filter((r) => r.id !== route.id),
                            },
                          }))
                        }
                      >
                        <Trash2 size={10} />
                      </button>
                    </div>
                  ))
                )}
              </div>
              <div className="grid grid-cols-[1fr_58px_1fr_auto] gap-1.5">
                <SmallInput
                  placeholder="0.0.0.0"
                  value={newRoute.destination}
                  onChange={(event) => setNewRoute((r) => ({ ...r, destination: event.target.value }))}
                />
                <SmallInput
                  type="number"
                  min={0}
                  max={32}
                  value={newRoute.prefix}
                  onChange={(event) => setNewRoute((r) => ({ ...r, prefix: event.target.value }))}
                />
                <SmallInput
                  placeholder="next-hop"
                  value={newRoute.nextHop}
                  onChange={(event) => setNewRoute((r) => ({ ...r, nextHop: event.target.value }))}
                />
                <Button variant="secondary" onClick={addRoute} className="px-2">
                  <Plus size={12} />
                </Button>
              </div>
            </Section>
          ) : null}

          {isRouterLike ? (
            <Section
              title="RIP"
              description="Enrutamiento dinámico distance-vector"
              action={
                <Toggle
                  checked={device.config.rip?.enabled ?? false}
                  onChange={(value) =>
                    updateDevice(device.id, (current) => ({
                      ...current,
                      config: {
                        ...current.config,
                        rip: {
                          enabled: value,
                          networks: current.config.rip?.networks ?? [],
                        },
                      },
                    }))
                  }
                />
              }
            >
              <div className="space-y-1.5">
                {(device.config.rip?.networks.length ?? 0) === 0 ? (
                  <p className="rounded-lg border border-dashed border-ink-700 px-2 py-2 text-[10px] text-slate-500">
                    Sin redes anunciadas. Agrega una red para iniciar el proceso RIP.
                  </p>
                ) : (
                  device.config.rip.networks.map((network) => (
                    <div
                      key={network}
                      className="flex items-center gap-2 rounded-lg border border-ink-700/60 bg-ink-900/50 px-2 py-1.5"
                    >
                      <Route size={11} className="text-cyan-400" />
                      <span className="min-w-0 flex-1 truncate font-mono text-[10px] text-slate-300">
                        {network}
                      </span>
                      <button
                        type="button"
                        className="icon-btn h-6 w-6"
                        title="Quitar red RIP"
                        onClick={() =>
                          updateDevice(device.id, (current) => ({
                            ...current,
                            config: {
                              ...current.config,
                              rip: {
                                enabled: current.config.rip?.enabled ?? true,
                                networks: (current.config.rip?.networks ?? []).filter(
                                  (item) => item !== network,
                                ),
                              },
                            },
                          }))
                        }
                      >
                        <Trash2 size={10} />
                      </button>
                    </div>
                  ))
                )}
                <div className="grid grid-cols-[1fr_auto] gap-1.5">
                  <SmallInput
                    placeholder="192.168.1.0/24"
                    value={newRipNetwork}
                    onChange={(event) => setNewRipNetwork(event.target.value)}
                  />
                  <Button variant="secondary" onClick={addRipNetwork} className="px-2">
                    <Plus size={12} />
                  </Button>
                </div>
              </div>
            </Section>
          ) : null}

          {isRouterLike ? (
            <Section
              title="OSPF"
              description="Link-state por área (Dijkstra)"
              action={
                <Toggle
                  checked={device.config.ospf?.enabled ?? false}
                  onChange={(value) =>
                    updateDevice(device.id, (current) => ({
                      ...current,
                      config: {
                        ...current.config,
                        ospf: {
                          enabled: value,
                          processId: current.config.ospf?.processId ?? 1,
                          area: current.config.ospf?.area ?? 0,
                          networks: current.config.ospf?.networks ?? [],
                        },
                      },
                    }))
                  }
                />
              }
            >
              <div className="space-y-1.5">
                <Field label="Área">
                  <SmallInput
                    type="number"
                    min={0}
                    max={4294967295}
                    value={device.config.ospf?.area ?? 0}
                    onChange={(event) =>
                      updateDevice(device.id, (current) => ({
                        ...current,
                        config: {
                          ...current.config,
                          ospf: {
                            enabled: current.config.ospf?.enabled ?? false,
                            processId: current.config.ospf?.processId ?? 1,
                            area: Math.max(0, Number(event.target.value) || 0),
                            networks: current.config.ospf?.networks ?? [],
                          },
                        },
                      }))
                    }
                  />
                </Field>
                {(device.config.ospf?.networks.length ?? 0) === 0 ? (
                  <p className="rounded-lg border border-dashed border-ink-700 px-2 py-2 text-[10px] text-slate-500">
                    Sin redes anunciadas. Agrega una red para iniciar el proceso OSPF.
                  </p>
                ) : (
                  device.config.ospf.networks.map((network) => (
                    <div
                      key={network}
                      className="flex items-center gap-2 rounded-lg border border-ink-700/60 bg-ink-900/50 px-2 py-1.5"
                    >
                      <Route size={11} className="text-emerald-400" />
                      <span className="min-w-0 flex-1 truncate font-mono text-[10px] text-slate-300">
                        {network}
                      </span>
                      <button
                        type="button"
                        className="icon-btn h-6 w-6"
                        title="Quitar red OSPF"
                        onClick={() =>
                          updateDevice(device.id, (current) => ({
                            ...current,
                            config: {
                              ...current.config,
                              ospf: {
                                enabled: current.config.ospf?.enabled ?? true,
                                processId: current.config.ospf?.processId ?? 1,
                                area: current.config.ospf?.area ?? 0,
                                networks: (current.config.ospf?.networks ?? []).filter(
                                  (item) => item !== network,
                                ),
                              },
                            },
                          }))
                        }
                      >
                        <Trash2 size={10} />
                      </button>
                    </div>
                  ))
                )}
                <div className="grid grid-cols-[1fr_auto] gap-1.5">
                  <SmallInput
                    placeholder="10.0.0.0/30"
                    value={newOspfNetwork}
                    onChange={(event) => setNewOspfNetwork(event.target.value)}
                  />
                  <Button variant="secondary" onClick={addOspfNetwork} className="px-2">
                    <Plus size={12} />
                  </Button>
                </div>
              </div>
            </Section>
          ) : null}

          {isRouterLike ? (
            <Section
              title="BGP"
              description="Path-vector entre AS (eBGP)"
              action={
                <Toggle
                  checked={device.config.bgp?.enabled ?? false}
                  onChange={(value) =>
                    updateDevice(device.id, (current) => ({
                      ...current,
                      config: {
                        ...current.config,
                        bgp: { ...current.config.bgp, enabled: value },
                      },
                    }))
                  }
                />
              }
            >
              <div className="space-y-1.5">
                <div className="grid grid-cols-3 gap-1.5">
                  <Field label="AS local">
                    <SmallInput
                      type="number"
                      min={1}
                      max={4294967295}
                      value={device.config.bgp?.asn ?? 65000}
                      onChange={(event) =>
                        updateDevice(device.id, (current) => ({
                          ...current,
                          config: {
                            ...current.config,
                            bgp: {
                              ...current.config.bgp,
                              asn: Math.max(1, Number(event.target.value) || 65000),
                            },
                          },
                        }))
                      }
                    />
                  </Field>
                  <Field label="Local Pref">
                    <SmallInput
                      type="number"
                      min={0}
                      max={4294967295}
                      value={device.config.bgp?.localPref ?? 100}
                      onChange={(event) =>
                        updateDevice(device.id, (current) => ({
                          ...current,
                          config: {
                            ...current.config,
                            bgp: {
                              ...current.config.bgp,
                              localPref: Math.max(0, Number(event.target.value) || 0),
                            },
                          },
                        }))
                      }
                    />
                  </Field>
                  <Field label="Router ID">
                    <SmallInput
                      placeholder="1.1.1.1"
                      value={device.config.bgp?.routerId ?? ''}
                      onChange={(event) =>
                        updateDevice(device.id, (current) => ({
                          ...current,
                          config: {
                            ...current.config,
                            bgp: { ...current.config.bgp, routerId: event.target.value },
                          },
                        }))
                      }
                    />
                  </Field>
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  {[
                    { key: 'ospf' as const, label: 'Redistribuir OSPF' },
                    { key: 'rip' as const, label: 'Redistribuir RIP' },
                  ].map((item) => (
                    <div
                      key={item.key}
                      className="flex items-center justify-between rounded-lg border border-ink-700/60 bg-ink-900/50 px-2 py-1.5"
                    >
                      <span className="text-[9.5px] text-slate-300">{item.label}</span>
                      <Toggle
                        checked={device.config.bgp?.redistribute?.[item.key] ?? false}
                        onChange={(value) =>
                          updateDevice(device.id, (current) => ({
                            ...current,
                            config: {
                              ...current.config,
                              bgp: {
                                ...current.config.bgp,
                                redistribute: {
                                  ospf: current.config.bgp?.redistribute?.ospf ?? false,
                                  rip: current.config.bgp?.redistribute?.rip ?? false,
                                  [item.key]: value,
                                },
                              },
                            },
                          }))
                        }
                      />
                    </div>
                  ))}
                </div>
                <p className="text-[9.5px] font-semibold uppercase tracking-wide text-slate-500">
                  Vecinos
                </p>
                {(device.config.bgp?.neighbors.length ?? 0) === 0 ? (
                  <p className="rounded-lg border border-dashed border-ink-700 px-2 py-2 text-[10px] text-slate-500">
                    Sin vecinos. Agrega la IP del peer y su ASN remoto.
                  </p>
                ) : (
                  device.config.bgp.neighbors.map((neighbor) => (
                    <div
                      key={neighbor.ip}
                      className="flex items-center gap-2 rounded-lg border border-ink-700/60 bg-ink-900/50 px-2 py-1.5"
                    >
                      <Route size={11} className="text-violet-400" />
                      <span className="min-w-0 flex-1 truncate font-mono text-[10px] text-slate-300">
                        {neighbor.ip} · AS {neighbor.remoteAs}
                      </span>
                      <button
                        type="button"
                        className="icon-btn h-6 w-6"
                        title="Quitar vecino BGP"
                        onClick={() =>
                          updateDevice(device.id, (current) => ({
                            ...current,
                            config: {
                              ...current.config,
                              bgp: {
                                ...current.config.bgp,
                                neighbors: (current.config.bgp?.neighbors ?? []).filter(
                                  (item) => item.ip !== neighbor.ip,
                                ),
                              },
                            },
                          }))
                        }
                      >
                        <Trash2 size={10} />
                      </button>
                    </div>
                  ))
                )}
                <div className="grid grid-cols-[1fr_72px_auto] gap-1.5">
                  <SmallInput
                    placeholder="10.0.0.2"
                    value={newBgpNeighbor.ip}
                    onChange={(event) =>
                      setNewBgpNeighbor((value) => ({ ...value, ip: event.target.value }))
                    }
                  />
                  <SmallInput
                    placeholder="AS"
                    value={newBgpNeighbor.asn}
                    onChange={(event) =>
                      setNewBgpNeighbor((value) => ({ ...value, asn: event.target.value }))
                    }
                  />
                  <Button variant="secondary" onClick={addBgpNeighbor} className="px-2">
                    <Plus size={12} />
                  </Button>
                </div>
                <p className="text-[9.5px] font-semibold uppercase tracking-wide text-slate-500">
                  Redes anunciadas
                </p>
                {(device.config.bgp?.networks.length ?? 0) === 0 ? (
                  <p className="rounded-lg border border-dashed border-ink-700 px-2 py-2 text-[10px] text-slate-500">
                    Sin redes anunciadas por BGP.
                  </p>
                ) : (
                  device.config.bgp.networks.map((network) => (
                    <div
                      key={network}
                      className="flex items-center gap-2 rounded-lg border border-ink-700/60 bg-ink-900/50 px-2 py-1.5"
                    >
                      <Route size={11} className="text-violet-400" />
                      <span className="min-w-0 flex-1 truncate font-mono text-[10px] text-slate-300">
                        {network}
                      </span>
                      <button
                        type="button"
                        className="icon-btn h-6 w-6"
                        title="Quitar red BGP"
                        onClick={() =>
                          updateDevice(device.id, (current) => ({
                            ...current,
                            config: {
                              ...current.config,
                              bgp: {
                                ...current.config.bgp,
                                networks: (current.config.bgp?.networks ?? []).filter(
                                  (item) => item !== network,
                                ),
                              },
                            },
                          }))
                        }
                      >
                        <Trash2 size={10} />
                      </button>
                    </div>
                  ))
                )}
                <div className="grid grid-cols-[1fr_auto] gap-1.5">
                  <SmallInput
                    placeholder="172.16.0.0/16"
                    value={newBgpNetwork}
                    onChange={(event) => setNewBgpNetwork(event.target.value)}
                  />
                  <Button variant="secondary" onClick={addBgpNetwork} className="px-2">
                    <Plus size={12} />
                  </Button>
                </div>
              </div>
            </Section>
          ) : null}

          {isRouterLike ? (
            <Section
              title="Failover WAN"
              description="Ruta por defecto secundaria si cae el enlace primario"
              action={
                <Toggle
                  checked={device.config.wanFailover?.enabled ?? false}
                  onChange={(value) =>
                    updateDevice(device.id, (current) => ({
                      ...current,
                      config: {
                        ...current.config,
                        wanFailover: { ...current.config.wanFailover, enabled: value },
                      },
                    }))
                  }
                />
              }
            >
              <div className="space-y-1.5">
                {[
                  { key: 'primaryInterfaceId' as const, label: 'Primaria' },
                  { key: 'backupInterfaceId' as const, label: 'Secundaria' },
                ].map((slot) => (
                  <Field key={slot.key} label={slot.label}>
                    <SmallSelect
                      value={device.config.wanFailover?.[slot.key] ?? ''}
                      onChange={(event) =>
                        updateDevice(device.id, (current) => ({
                          ...current,
                          config: {
                            ...current.config,
                            wanFailover: {
                              ...current.config.wanFailover,
                              enabled: current.config.wanFailover?.enabled ?? false,
                              [slot.key]: event.target.value || undefined,
                            },
                          },
                        }))
                      }
                    >
                      <option value="">— ninguna —</option>
                      {device.interfaces
                        .filter((iface) => iface.kind !== 'console' && iface.ip)
                        .map((iface) => (
                          <option key={iface.id} value={iface.id}>
                            {iface.name} · {iface.ip}
                          </option>
                        ))}
                    </SmallSelect>
                  </Field>
                ))}
              </div>
            </Section>
          ) : null}

          <Section
            title="Firewall / ACL"
            action={
              <Toggle
                checked={device.config.services.firewallEnabled}
                onChange={(value) =>
                  updateServices((services) => ({ ...services, firewallEnabled: value }))
                }
                tone="danger"
              />
            }
            description="Reglas DENY evaluadas durante la simulación"
          >
            <div className="space-y-1.5">
              {device.config.firewallRules.length === 0 ? (
                <p className="rounded-lg border border-dashed border-ink-700 px-2 py-2 text-[10px] text-slate-500">
                  Sin ACLs. El tráfico se permite por defecto.
                </p>
              ) : (
                device.config.firewallRules.map((rule) => (
                  <div
                    key={rule.id}
                    className={cn(
                      'rounded-lg border px-2 py-1.5',
                      rule.action === 'deny'
                        ? 'border-red-500/25 bg-red-500/5'
                        : 'border-emerald-500/25 bg-emerald-500/5',
                    )}
                  >
                    <div className="flex items-center gap-1.5">
                      <Badge tone={rule.action === 'deny' ? 'danger' : 'ok'}>{rule.action}</Badge>
                      <span className="text-[9px] text-slate-500">
                        {rule.protocol}
                        {rule.port ? `:${rule.port}` : ''}
                      </span>
                      <span className="min-w-0 flex-1 truncate font-mono text-[9.5px] text-slate-300">
                        {rule.source} → {rule.destination}
                      </span>
                      <Toggle
                        checked={rule.enabled}
                        onChange={(value) =>
                          updateDevice(device.id, (current) => ({
                            ...current,
                            config: {
                              ...current.config,
                              firewallRules: current.config.firewallRules.map((r) =>
                                r.id === rule.id ? { ...r, enabled: value } : r,
                              ),
                            },
                          }))
                        }
                      />
                      <button
                        type="button"
                        className="icon-btn h-6 w-6"
                        onClick={() =>
                          updateDevice(device.id, (current) => ({
                            ...current,
                            config: {
                              ...current.config,
                              firewallRules: current.config.firewallRules.filter((r) => r.id !== rule.id),
                            },
                          }))
                        }
                      >
                        <Trash2 size={10} />
                      </button>
                    </div>
                    {rule.description ? (
                      <p className="mt-1 text-[9px] text-slate-500">{rule.description}</p>
                    ) : null}
                  </div>
                ))
              )}
            </div>
            <div className="space-y-1.5 rounded-lg border border-ink-700/60 bg-ink-950/40 p-2">
              <div className="grid grid-cols-3 gap-1.5">
                <SmallSelect
                  value={newRule.action}
                  onChange={(event) =>
                    setNewRule((r) => ({ ...r, action: event.target.value as FirewallRule['action'] }))
                  }
                >
                  <option value="deny">deny</option>
                  <option value="allow">allow</option>
                </SmallSelect>
                <SmallSelect
                  value={newRule.protocol}
                  onChange={(event) =>
                    setNewRule((r) => ({ ...r, protocol: event.target.value as FirewallRule['protocol'] }))
                  }
                >
                  <option value="any">any</option>
                  <option value="icmp">icmp</option>
                  <option value="tcp">tcp</option>
                  <option value="udp">udp</option>
                </SmallSelect>
                <SmallInput
                  placeholder="puerto (ej. 3306)"
                  value={newRule.port}
                  onChange={(event) => setNewRule((r) => ({ ...r, port: event.target.value }))}
                />
              </div>
              <SmallInput
                placeholder="descripción opcional"
                value={newRule.description}
                onChange={(event) => setNewRule((r) => ({ ...r, description: event.target.value }))}
              />
              <div className="grid grid-cols-[1fr_auto_1fr_auto] items-center gap-1.5">
                <SmallInput
                  placeholder="origen any/CIDR"
                  value={newRule.source}
                  onChange={(event) => setNewRule((r) => ({ ...r, source: event.target.value }))}
                />
                <ArrowRight size={12} className="text-slate-500" />
                <SmallInput
                  placeholder="destino any/CIDR"
                  value={newRule.destination}
                  onChange={(event) => setNewRule((r) => ({ ...r, destination: event.target.value }))}
                />
                <Button variant="secondary" onClick={addRule} className="px-2">
                  <Plus size={12} />
                </Button>
              </div>
            </div>
          </Section>

          {device.type === 'server' ? (
            <Section title="Servicios del servidor" description="Abre el escritorio para editar pools y registros">
              <div className="space-y-1.5 rounded-lg border border-ink-700/60 bg-ink-900/50 p-2">
                {(
                  [
                    ['dhcp', 'DHCP', device.config.services.dhcp.enabled],
                    ['dns', 'DNS', device.config.services.dns.enabled],
                    ['http', 'Web HTTP/HTTPS', device.config.services.http.enabled],
                    ['database', 'Base de Datos SQL', device.config.services.database.enabled],
                    ['mail', 'Correo SMTP/IMAP', device.config.services.mail.enabled],
                    ['fileServer', 'Archivos FTP/SMB', device.config.services.fileServer.enabled],
                    ['syslog', 'Syslog', device.config.services.syslog.enabled],
                    ['pbx', 'PBX VoIP', device.config.services.pbx.enabled],
                  ] as const
                ).map(([key, label, enabled]) => (
                  <Toggle
                    key={key}
                    checked={enabled}
                    label={label}
                    onChange={(value) =>
                      updateServices((services) => ({
                        ...services,
                        [key]: { ...services[key], enabled: value },
                      }))
                    }
                    tone={key === 'http' ? 'ok' : 'brand'}
                  />
                ))}
              </div>
              <Button variant="secondary" className="w-full" onClick={() => openDesktop(device.id)}>
                <Monitor size={13} />
                Gestionar servicios
              </Button>
            </Section>
          ) : null}

          <Section title="Rack 19&quot;">
            <div className="grid grid-cols-2 gap-2">
              <Field label="Posición U">
                <Input
                  type="number"
                  min={0}
                  max={42}
                  value={device.rack?.position ?? 0}
                  onChange={(event) =>
                    updateDevice(device.id, (current) => ({
                      ...current,
                      rack: {
                        position: Number(event.target.value) || 0,
                        units: current.rack?.units ?? meta.rackUnits,
                      },
                    }))
                  }
                />
              </Field>
              <Field label="Altura (U)">
                <Input
                  type="number"
                  min={1}
                  max={12}
                  value={device.rack?.units ?? meta.rackUnits}
                  onChange={(event) =>
                    updateDevice(device.id, (current) => ({
                      ...current,
                      rack: {
                        position: current.rack?.position ?? 0,
                        units: Number(event.target.value) || 1,
                      },
                    }))
                  }
                />
              </Field>
            </div>
          </Section>
        </div>
      ) : null}

      {activeTab === 'cli' ? (
        <div className="space-y-2.5">
          <div className="rounded-lg border border-brand-500/20 bg-brand-500/5 px-2.5 py-2 text-[10px] leading-snug text-slate-400">
            <p className="flex items-center gap-1.5 font-semibold text-brand-300">
              <FileCode2 size={12} />
              Vista previa sincronizada
            </p>
            <p className="mt-1">Los comandos se regeneran en tiempo real al editar el formulario visual.</p>
          </div>
          <div className="flex items-center gap-1 rounded-lg border border-ink-700 bg-ink-900/70 p-0.5">
            {(['native', 'cisco', 'linux', 'windows'] as const).map((item) => (
              <button
                key={item}
                type="button"
                onClick={() => setVendor(item)}
                className={cn(
                  'flex-1 rounded px-1 py-1 text-[9px] font-semibold uppercase transition',
                  vendor === item ? 'bg-brand-500/15 text-brand-200' : 'text-slate-500 hover:text-slate-300',
                )}
              >
                {item === 'native' ? 'Nativo' : item}
              </button>
            ))}
          </div>
          <div className="overflow-hidden rounded-xl border border-ink-700/70 bg-ink-950/80">
            <div className="flex items-center justify-between border-b border-ink-700/60 px-2.5 py-1.5">
              <span className="font-mono text-[9px] uppercase tracking-wide text-slate-500">
                {preview.language}
              </span>
              <CopyButton value={preview.code} />
            </div>
            <pre className="max-h-[440px] overflow-auto p-3 font-mono text-[10px] leading-relaxed text-emerald-200/90">
              {preview.code}
            </pre>
          </div>
        </div>
      ) : null}

      {activeTab === 'services' ? (
        <div className="space-y-4">
          {isServerLike(device) ? (
            <Section title="Servicios empresariales">
              <div className="space-y-2 rounded border border-ink-700 bg-ink-850 p-2.5">
                {(
                  [
                    ['dhcp', 'DHCP', device.config.services.dhcp.enabled],
                    ['dns', 'DNS (A/CNAME/MX)', device.config.services.dns.enabled],
                    ['http', 'Web HTTP/HTTPS', device.config.services.http.enabled],
                    ['database', 'Base de Datos SQL', device.config.services.database.enabled],
                    ['mail', 'Correo SMTP/IMAP', device.config.services.mail.enabled],
                    ['fileServer', 'Archivos FTP/SMB', device.config.services.fileServer.enabled],
                    ['syslog', 'Syslog', device.config.services.syslog.enabled],
                    ['pbx', 'PBX VoIP', device.config.services.pbx.enabled],
                  ] as const
                ).map(([key, label, enabled]) => (
                  <Toggle
                    key={key}
                    checked={enabled}
                    label={label}
                    onChange={(value) =>
                      updateServices((services) => ({
                        ...services,
                        [key]: { ...services[key], enabled: value },
                      }))
                    }
                    tone={key === 'http' || key === 'database' ? 'ok' : 'brand'}
                  />
                ))}
              </div>
              <Button variant="primary" className="w-full" onClick={() => openDesktop(device.id)}>
                <Monitor size={12} />
                Configurar en escritorio
              </Button>
            </Section>
          ) : null}

          <DiagnosticsPanel device={device} />

          <Section title="Ping rápido">
            <div className="space-y-2 rounded border border-ink-700 bg-ink-850 p-2.5">
              <SmallSelect value={pingTarget} onChange={(event) => setPingTarget(event.target.value)}>
                <option value="">Selecciona destino…</option>
                {targetCandidates.map((candidate) => (
                  <option key={candidate.id} value={candidate.id}>
                    {candidate.name} · {primaryInterface(candidate)?.ip ?? 'sin IP'}
                  </option>
                ))}
              </SmallSelect>
              <Button variant="primary" className="w-full" disabled={!pingTarget} onClick={runQuickPing}>
                <Crosshair size={13} />
                Enviar Ping / PDU
              </Button>
              {lastResult ? (
                <div
                  className={cn(
                    'rounded-lg border px-2 py-2 text-[10px]',
                    lastResult.success
                      ? 'border-emerald-500/30 bg-emerald-500/5 text-emerald-300'
                      : 'border-red-500/30 bg-red-500/5 text-red-300',
                  )}
                >
                  <p className="flex items-center gap-1.5 font-semibold">
                    {lastResult.success ? <CheckCircle2 size={12} /> : <XCircle size={12} />}
                    {lastResult.success ? 'Ping exitoso' : 'Ping fallido'}
                  </p>
                  <p className="mt-1 leading-snug text-slate-400">
                    {lastResult.success
                      ? `RTT ${lastResult.rttMs ?? 1} ms · ${lastResult.steps.length} eventos`
                      : lastResult.diagnosis}
                  </p>
                </div>
              ) : null}
            </div>
          </Section>
        </div>
      ) : null}
      </div>
    </div>
  );
}

function DiagnosticsPanel({ device }: { device: Device }) {
  const devices = useNetworkStore((s) => s.devices);
  const links = useNetworkStore((s) => s.links);
  const zones = useNetworkStore((s) => s.zones);
  const conflicts = detectIpConflicts(devices);
  const overlaps = findOverlappingZones(zones);
  const issues: Array<{ tone: 'ok' | 'warn' | 'danger' | 'info'; text: string }> = [];

  const deviceConflicts = conflicts.filter((c) => c.deviceIds.includes(device.id));
  for (const conflict of deviceConflicts) {
    issues.push({ tone: 'danger', text: `Conflicto de IP: ${conflict.ip} está duplicada en la red.` });
  }
  for (const iface of device.interfaces) {
    if (iface.ip && iface.ip.startsWith('169.254.')) {
      issues.push({ tone: 'warn', text: `${iface.name} usa APIPA ${iface.ip}; el DHCP no respondió.` });
    }
    if (!iface.enabled) {
      issues.push({ tone: 'warn', text: `${iface.name} está administrativamente down.` });
    }
    if (iface.ip && iface.mask) {
      const prefix = maskToPrefix(iface.mask);
      if (prefix === null) {
        issues.push({ tone: 'danger', text: `${iface.name} tiene una máscara inválida.` });
      } else if (iface.gateway && !ipInSubnet(iface.gateway, iface.ip, prefix)) {
        issues.push({ tone: 'warn', text: `${iface.name}: el gateway ${iface.gateway} no pertenece a la subred.` });
      }
    }
  }
  const deviceLinks = links.filter((l) => l.source === device.id || l.target === device.id);
  if (deviceLinks.length === 0 && !['cloud', 'patch-panel', 'wall-jack'].includes(device.type)) {
    issues.push({ tone: 'info', text: 'El equipo no tiene cables conectados.' });
  }
  for (const link of deviceLinks) {
    if (link.media === 'cat6' && link.lengthM > 100) {
      issues.push({ tone: 'danger', text: `Enlace Cat6 de ${link.lengthM} m excede 100 m.` });
    }
    if (link.status === 'down') {
      issues.push({ tone: 'danger', text: 'Uno de sus enlaces está marcado como caído.' });
    }
  }
  if (isEndDevice(device) && !device.interfaces.some((i) => i.ip)) {
    issues.push({ tone: 'warn', text: 'El equipo no tiene dirección IP configurada.' });
  }
  if (device.type === 'router' && device.config.staticRoutes.length === 0) {
    const hasRemote = device.interfaces.filter((i) => i.ip).length > 1;
    if (hasRemote) {
      issues.push({
        tone: 'info',
        text: 'Router sin rutas estáticas: solo alcanzará redes directamente conectadas.',
      });
    }
  }
  if (overlaps.length > 0) {
    issues.push({ tone: 'warn', text: `Hay ${overlaps.length} solapamiento(s) de subredes en las zonas.` });
  }
  if (issues.length === 0) {
    issues.push({ tone: 'ok', text: 'Sin problemas detectados en la configuración local.' });
  }

  return (
    <Section title="Diagnóstico" description="Comprobaciones automáticas de capa 1–3">
      <div className="space-y-1.5">
        {issues.map((issue, index) => {
          const Icon =
            issue.tone === 'ok'
              ? CheckCircle2
              : issue.tone === 'warn'
                ? AlertTriangle
                : issue.tone === 'danger'
                  ? XCircle
                  : Info;
          return (
            <div
              key={`${issue.text}-${index}`}
              className={cn(
                'flex items-start gap-2 rounded-lg border px-2 py-1.5 text-[10px] leading-snug',
                issue.tone === 'ok'
                  ? 'border-emerald-500/25 bg-emerald-500/5 text-emerald-300'
                  : issue.tone === 'warn'
                    ? 'border-amber-500/25 bg-amber-500/5 text-amber-300'
                    : issue.tone === 'danger'
                      ? 'border-red-500/25 bg-red-500/5 text-red-300'
                      : 'border-ink-600 bg-ink-900/50 text-slate-400',
              )}
            >
              <Icon size={12} className="mt-0.5 shrink-0" />
              <span>{issue.text}</span>
            </div>
          );
        })}
      </div>
    </Section>
  );
}

function ZoneInspector({ zone }: { zone: SubnetZone }) {
  const zones = useNetworkStore((s) => s.zones);
  const devices = useNetworkStore((s) => s.devices);
  const updateZone = useNetworkStore((s) => s.updateZone);
  const deleteZone = useNetworkStore((s) => s.deleteZone);
  const assignIpsToZone = useNetworkStore((s) => s.assignIpsToZone);
  const info = getSubnetInfo(zone.network, zone.prefix);
  const overlaps = findOverlappingZones(zones).filter(
    (pair) => pair.a.id === zone.id || pair.b.id === zone.id,
  );
  const inside = devices.filter(
    (d) =>
      d.x >= zone.x && d.x <= zone.x + zone.width && d.y >= zone.y && d.y <= zone.y + zone.height,
  );
  const palette = ['#06b6d4', '#10b981', '#8b5cf6', '#f59e0b', '#f43f5e', '#22d3ee', '#84cc16'];

  return (
    <div className="space-y-3 p-3">
      <div className="rounded-xl border border-ink-700/70 bg-ink-900/70 p-3">
        <div className="flex items-center gap-2">
          <span className="h-3 w-3 rounded-full" style={{ backgroundColor: zone.color }} />
          <h2 className="min-w-0 flex-1 truncate text-sm font-bold text-white">{zone.name}</h2>
          <Badge tone="brand">Zona</Badge>
        </div>
        <p className="mt-1 font-mono text-[10px] text-slate-500">
          {zone.network}/{zone.prefix}
          {zone.vlanId ? ` · VLAN ${zone.vlanId}` : ''}
        </p>
        <div className="mt-2 flex gap-1.5">
          <Button variant="primary" className="flex-1" onClick={() => assignIpsToZone(zone.id)}>
            <Wand2 size={13} />
            Auto-asignar IPs
          </Button>
          <Button variant="danger" onClick={() => deleteZone(zone.id)}>
            <Trash2 size={13} />
          </Button>
        </div>
      </div>

      <Section title="Parámetros de subred">
        <Field label="Nombre">
          <Input value={zone.name} onChange={(event) => updateZone(zone.id, { name: event.target.value })} />
        </Field>
        <div className="grid grid-cols-[1fr_72px] gap-2">
          <Field
            label="Red"
            error={zone.network && !isValidIp(zone.network) ? 'Red inválida' : undefined}
          >
            <Input
              value={zone.network}
              onChange={(event) => updateZone(zone.id, { network: event.target.value })}
              className={cn(!isValidIp(zone.network) && 'border-red-500/60')}
            />
          </Field>
          <Field label="Prefijo">
            <Input
              type="number"
              min={0}
              max={32}
              value={zone.prefix}
              onChange={(event) => updateZone(zone.id, { prefix: Number(event.target.value) || 0 })}
            />
          </Field>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <Field label="Gateway">
            <Input
              value={zone.gateway ?? ''}
              placeholder="192.168.1.1"
              onChange={(event) => updateZone(zone.id, { gateway: event.target.value || undefined })}
            />
          </Field>
          <Field label="VLAN">
            <Input
              type="number"
              min={1}
              max={4094}
              value={zone.vlanId ?? ''}
              onChange={(event) =>
                updateZone(zone.id, { vlanId: event.target.value ? Number(event.target.value) : undefined })
              }
            />
          </Field>
        </div>
        <Field label="Color de zona">
          <div className="flex flex-wrap items-center gap-1.5">
            {palette.map((color) => (
              <button
                key={color}
                type="button"
                onClick={() => updateZone(zone.id, { color })}
                className={cn(
                  'h-6 w-6 rounded-md border-2 transition',
                  zone.color === color ? 'border-white' : 'border-transparent',
                )}
                style={{ backgroundColor: color }}
                title={color}
              />
            ))}
            <input
              type="color"
              value={zone.color}
              onChange={(event) => updateZone(zone.id, { color: event.target.value })}
              className="h-6 w-8"
            />
          </div>
        </Field>
      </Section>

      {info ? (
        <Section title="Cálculo de subred">
          <div className="grid grid-cols-2 gap-1.5 text-[10px]">
            {[
              ['Máscara', info.mask],
              ['Wildcard', info.wildcard],
              ['Red', info.network],
              ['Broadcast', info.broadcast],
              ['Primer host', info.firstHost],
              ['Último host', info.lastHost],
              ['Hosts útiles', String(info.hostCount)],
              ['Total IPs', String(info.totalAddresses)],
            ].map(([label, value]) => (
              <div key={label} className="rounded-lg border border-ink-700/60 bg-ink-900/50 px-2 py-1.5">
                <p className="text-[8.5px] uppercase tracking-wide text-slate-500">{label}</p>
                <p className="mt-0.5 truncate font-mono text-[10px] text-slate-200">{value}</p>
              </div>
            ))}
          </div>
        </Section>
      ) : (
        <p className="rounded-lg border border-red-500/30 bg-red-500/5 px-2.5 py-2 text-[10px] text-red-300">
          Red o prefijo inválido. Corrige los parámetros para calcular la subred.
        </p>
      )}

      {overlaps.length > 0 ? (
        <div className="space-y-1.5">
          {overlaps.map((pair) => {
            const other = pair.a.id === zone.id ? pair.b : pair.a;
            return (
              <p
                key={other.id}
                className="flex items-start gap-1.5 rounded-lg border border-amber-500/30 bg-amber-500/5 px-2.5 py-2 text-[10px] text-amber-300"
              >
                <TriangleAlert size={12} className="mt-0.5 shrink-0" />
                Solapamiento con "{other.name}" ({other.network}/{other.prefix}).
              </p>
            );
          })}
        </div>
      ) : null}

      <Section title={`Dispositivos dentro (${inside.length})`}>
        {inside.length === 0 ? (
          <p className="rounded-lg border border-dashed border-ink-700 px-2 py-2 text-[10px] text-slate-500">
            Mueve equipos dentro del rectángulo y pulsa Auto-asignar IPs.
          </p>
        ) : (
          <div className="space-y-1">
            {inside.map((device) => (
              <div
                key={device.id}
                className="flex items-center gap-2 rounded-lg border border-ink-700/60 bg-ink-900/50 px-2 py-1.5"
              >
                <DeviceIcon type={device.type} size={12} className="text-brand-400" />
                <span className="min-w-0 flex-1 truncate text-[10px] text-slate-300">{device.name}</span>
                <span className="font-mono text-[9px] text-slate-500">
                  {primaryInterface(device)?.ip ?? 'sin IP'}
                </span>
              </div>
            ))}
          </div>
        )}
      </Section>
    </div>
  );
}

function LinkInspector({ link }: { link: Link }) {
  const devices = useNetworkStore((s) => s.devices);
  const updateLink = useNetworkStore((s) => s.updateLink);
  const deleteLink = useNetworkStore((s) => s.deleteLink);
  const source = devices.find((d) => d.id === link.source);
  const target = devices.find((d) => d.id === link.target);
  const sourceIface = source?.interfaces.find((i) => i.id === link.sourceInterface);
  const targetIface = target?.interfaces.find((i) => i.id === link.targetInterface);
  const sourceIp = sourceIface?.ip;
  const targetIp = targetIface?.ip;
  const isWireless =
    link.wireless ?? (sourceIface?.kind === 'wifi' && targetIface?.kind === 'wifi');
  const sendPing = useNetworkStore((s) => s.sendPing);

  return (
    <div className="space-y-3 p-3">
      <div className="rounded-xl border border-ink-700/70 bg-ink-900/70 p-3">
        <div className="flex items-center gap-2">
          <Cable size={16} style={{ color: MEDIA_META[link.media].color }} />
          <h2 className="min-w-0 flex-1 truncate text-sm font-bold text-white">
            {source?.name} ↔ {target?.name}
          </h2>
          <Badge tone={link.status === 'up' ? 'ok' : 'danger'}>{link.status}</Badge>
        </div>
        <p className="mt-1 font-mono text-[10px] text-slate-500">
          {sourceIface?.name} ↔ {targetIface?.name} · {link.lengthM} m
        </p>
        <div className="mt-2 flex gap-1.5">
          <Button
            variant="secondary"
            className="flex-1"
            disabled={!sourceIp || !targetIp}
            onClick={() => sendPing(link.source, link.target)}
          >
            <Activity size={13} />
            Probar enlace
          </Button>
          <Button variant="danger" onClick={() => deleteLink(link.id)}>
            <Trash2 size={13} />
          </Button>
        </div>
      </div>

      <Section title="Propiedades del enlace">
        <Field label="Medio">
          <Select
            value={link.media}
            onChange={(event) => updateLink(link.id, { media: event.target.value as Link['media'] })}
          >
            {(Object.keys(MEDIA_META) as Array<keyof typeof MEDIA_META>).map((media) => (
              <option key={media} value={media}>
                {MEDIA_META[media].label}
              </option>
            ))}
          </Select>
        </Field>
        <div className="flex items-center justify-between rounded-lg border border-ink-700/70 bg-ink-950/50 px-2.5 py-2">
          <div>
            <p className="text-[10px] font-bold text-slate-200">Enlace inalámbrico</p>
            <p className="text-[9px] text-slate-500">Se dibuja con puntos, sin cable.</p>
          </div>
          <Toggle checked={isWireless} onChange={(value) => updateLink(link.id, { wireless: value })} />
        </div>
        <div className="grid grid-cols-2 gap-2">
          <Field label="Longitud (m)">
            <Input
              type="number"
              min={1}
              max={20000}
              value={link.lengthM}
              onChange={(event) => updateLink(link.id, { lengthM: Number(event.target.value) || 1 })}
            />
          </Field>
          <Field label="Estado">
            <Select
              value={link.status}
              onChange={(event) => updateLink(link.id, { status: event.target.value as Link['status'] })}
            >
              <option value="up">up</option>
              <option value="down">down</option>
            </Select>
          </Field>
        </div>
        {link.media === 'cat6' && link.lengthM > 100 ? (
          <p className="rounded-lg border border-amber-500/30 bg-amber-500/5 px-2.5 py-2 text-[10px] text-amber-300">
            Cat6 excede 100 m: la simulación descartará el tráfico.
          </p>
        ) : null}
      </Section>

      <Section title="Calidad de enlace y Packet Loss">
        <div className="grid grid-cols-3 gap-1.5">
          <Field label="Pérdida (%)">
            <SmallInput
              type="number"
              min={0}
              max={100}
              value={link.packetLossPercent ?? 0}
              onChange={(event) =>
                updateLink(link.id, {
                  packetLossPercent: Math.max(0, Math.min(100, Number(event.target.value) || 0)),
                })
              }
            />
          </Field>
          <Field label="Latencia (ms)">
            <SmallInput
              type="number"
              min={0}
              max={2000}
              value={link.latencyMs ?? 1}
              onChange={(event) =>
                updateLink(link.id, {
                  latencyMs: Math.max(0, Number(event.target.value) || 0),
                })
              }
            />
          </Field>
          <Field label="Ancho (Mbps)">
            <SmallInput
              type="number"
              min={1}
              max={100000}
              value={link.bandwidthMbps ?? 1000}
              onChange={(event) =>
                updateLink(link.id, {
                  bandwidthMbps: Math.max(1, Number(event.target.value) || 100),
                })
              }
            />
          </Field>
        </div>
        <div className="mt-1.5">
          <input
            type="range"
            min={0}
            max={100}
            value={link.packetLossPercent ?? 0}
            onChange={(event) =>
              updateLink(link.id, { packetLossPercent: Number(event.target.value) })
            }
            className="w-full accent-brand-500"
          />
          <div className="mt-1 flex flex-wrap gap-1">
            <button
              type="button"
              onClick={() => updateLink(link.id, { latencyMs: 1, packetLossPercent: 0, bandwidthMbps: 1000 })}
              className="rounded border border-ink-600 bg-ink-900 px-1.5 py-0.5 text-[9px] text-slate-300 hover:border-emerald-500/50"
            >
              LAN (1ms · 0%)
            </button>
            <button
              type="button"
              onClick={() => updateLink(link.id, { latencyMs: 45, packetLossPercent: 2, bandwidthMbps: 100 })}
              className="rounded border border-ink-600 bg-ink-900 px-1.5 py-0.5 text-[9px] text-slate-300 hover:border-amber-500/50"
            >
              WAN (45ms · 2%)
            </button>
            <button
              type="button"
              onClick={() => updateLink(link.id, { latencyMs: 85, packetLossPercent: 30, bandwidthMbps: 50 })}
              className="rounded border border-ink-600 bg-ink-900 px-1.5 py-0.5 text-[9px] text-red-300 hover:border-red-500/50"
            >
              Degradado (30% loss)
            </button>
          </div>
        </div>
      </Section>

      <Section
        title="QoS (cola de prioridad)"
        description="Reduce latencia y pérdida en tráfico clasificado"
        action={
          <Toggle
            checked={link.qos?.enabled ?? false}
            onChange={(value) =>
              updateLink(link.id, {
                qos: {
                  enabled: value,
                  voice: link.qos?.voice ?? true,
                  criticalPorts: link.qos?.criticalPorts ?? [],
                },
              })
            }
          />
        }
      >
        <div className="space-y-1.5">
          <div className="flex items-center justify-between rounded-lg border border-ink-700/60 bg-ink-900/50 px-2.5 py-2">
            <span className="text-[10px] text-slate-300">Priorizar voz (SIP/RTP)</span>
            <Toggle
              checked={link.qos?.voice ?? true}
              onChange={(value) =>
                updateLink(link.id, {
                  qos: {
                    enabled: link.qos?.enabled ?? false,
                    voice: value,
                    criticalPorts: link.qos?.criticalPorts ?? [],
                  },
                })
              }
            />
          </div>
          <Field label="Puertos críticos (separados por coma)">
            <SmallInput
              placeholder="5060, 8080"
              value={(link.qos?.criticalPorts ?? []).join(', ')}
              onChange={(event) =>
                updateLink(link.id, {
                  qos: {
                    enabled: link.qos?.enabled ?? false,
                    voice: link.qos?.voice ?? true,
                    criticalPorts: event.target.value
                      .split(',')
                      .map((item) => Number(item.trim()))
                      .filter((port) => Number.isInteger(port) && port > 0 && port <= 65535),
                  },
                })
              }
            />
          </Field>
        </div>
      </Section>

      <Section title="Extremos">
        {[
          { device: source, iface: sourceIface, ip: sourceIp },
          { device: target, iface: targetIface, ip: targetIp },
        ].map((end, index) => (
          <div
            key={index}
            className="flex items-center gap-2 rounded-lg border border-ink-700/60 bg-ink-900/50 px-2.5 py-2"
          >
            {end.device ? <DeviceIcon type={end.device.type} size={14} className="text-brand-400" /> : null}
            <div className="min-w-0 flex-1">
              <p className="truncate text-[10.5px] font-semibold text-slate-200">{end.device?.name ?? '—'}</p>
              <p className="truncate font-mono text-[9px] text-slate-500">
                {end.iface?.name} · {end.ip ?? 'sin IP'}
              </p>
            </div>
          </div>
        ))}
      </Section>
    </div>
  );
}

function NoteInspector({ note }: { note: CanvasNote }) {
  const updateNote = useNetworkStore((s) => s.updateNote);
  const deleteNote = useNetworkStore((s) => s.deleteNote);
  const palette = ['#eab308', '#3b82f6', '#22c55e', '#ef4444', '#8b5cf6', '#64748b'];

  return (
    <div className="space-y-4 p-3">
      <div className="flex items-center justify-between border-b border-ink-700 pb-2.5">
        <div className="flex items-center gap-2">
          <StickyNote size={15} style={{ color: note.color }} />
          <span className="text-xs font-semibold text-white">Nota / Etiqueta</span>
        </div>
        <Button variant="danger" onClick={() => deleteNote(note.id)} title="Eliminar nota">
          <Trash2 size={12} />
        </Button>
      </div>

      <Field label="Título">
        <Input
          value={note.title}
          onChange={(e) => updateNote(note.id, { title: e.target.value })}
          placeholder="Título de la nota"
        />
      </Field>

      <Field label="Contenido">
        <Textarea
          className="min-h-[140px]"
          value={note.text}
          onChange={(e) => updateNote(note.id, { text: e.target.value })}
          placeholder="Escribe observaciones, IPs o credenciales..."
        />
      </Field>

      <Field label="Color">
        <div className="flex items-center gap-1.5">
          {palette.map((color) => (
            <button
              key={color}
              type="button"
              onClick={() => updateNote(note.id, { color })}
              className={cn(
                'h-6 w-6 rounded border-2 transition',
                note.color === color ? 'border-white' : 'border-transparent',
              )}
              style={{ backgroundColor: color }}
            />
          ))}
          <input
            type="color"
            value={note.color}
            onChange={(e) => updateNote(note.id, { color: e.target.value })}
            className="h-6 w-7"
          />
        </div>
      </Field>
    </div>
  );
}

function GlobalInspector() {
  const shortcuts = [
    { key: 'Doble clic', action: 'Abrir escritorio / terminal' },
    { key: 'Ctrl + Z', action: 'Deshacer' },
    { key: 'Ctrl + Y', action: 'Rehacer' },
    { key: 'Supr', action: 'Eliminar selección' },
    { key: 'Esc', action: 'Cancelar herramienta' },
  ];

  return (
    <div className="flex h-full flex-col items-center justify-center p-6 text-center">
      <Network size={22} className="text-slate-400" />
      <p className="mt-3 text-xs font-medium text-slate-200">
        Selecciona un nodo o enlace para configurar
      </p>
      <div className="mt-6 w-full max-w-[230px] space-y-2 border-t border-ink-700 pt-4 text-left">
        {shortcuts.map((item) => (
          <div key={item.key} className="flex items-center justify-between text-[10.5px]">
            <span className="text-slate-300">{item.action}</span>
            <kbd className="rounded border border-ink-600 bg-ink-800 px-1.5 py-0.5 font-mono text-[9.5px] text-slate-200">
              {item.key}
            </kbd>
          </div>
        ))}
      </div>
    </div>
  );
}
