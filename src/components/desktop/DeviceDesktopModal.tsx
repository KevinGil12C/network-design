import { useEffect, useMemo, useRef, useState } from 'react';
import { Terminal as XTerm } from '@xterm/xterm';
import { FitAddon } from '@xterm/addon-fit';
import '@xterm/xterm/css/xterm.css';
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  ClipboardPaste,
  Copy,
  Database,
  FileText,
  FolderOpen,
  Globe2,
  HardDrive,
  Lock,
  Mail,
  Monitor,
  Network,
  Phone,
  Plus,
  Power,
  Radio,
  RefreshCw,
  RotateCw,
  Search,
  Server,
  ShieldCheck,
  SquareTerminal,
  Trash2,
  Wifi,
  XCircle,
} from 'lucide-react';
import type {
  BuiltinDeviceType,
  Device,
  DeviceServices,
  DhcpPool,
  DnsRecord,
  NatRule,
  SipExtension,
} from '../../types/network';
import { isEndDevice, isServerLike, primaryInterface } from '../../engine/deviceFactory';
import { sanitizeHtml } from '../../utils/sanitizeHtml';
import { getDeviceMeta, pluginCapabilities } from '../../plugins/devicePlugins';
import { maskToPrefix } from '../../engine/subnetting';
import { emulationClient } from '../../engine/emulationClient';
import {
  ciscoPrompt,
  createCiscoSession,
  getCompletions,
  runCiscoCommand,
  runLinuxCommand,
  runWindowsCommand,
  type CiscoSession,
  type CliRuntime,
} from '../../engine/cliParser';
import {
  defaultDnsRecord,
  defaultPoolForServer,
  fetchWebByHost,
  findWebServers,
  nextSipExtension,
  type WebFetchResult,
} from '../../engine/servicesEngine';
import { useDesktopDevice, useNetworkStore } from '../../store/useNetworkStore';
import { copyToClipboard, pasteFromClipboard } from '../../utils/clipboard';
import { DeviceIcon } from '../canvas/DeviceIcon';
import { DbClientApp, FileClientApp, MailClientApp } from './EnterpriseClients';
import { OmadaControllerApp } from './OmadaControllerApp';
import {
  AdvancedHttpRoutesEditor,
  DatabaseServiceTab,
  FileServiceTab,
  MailServiceTab,
} from './EnterpriseServerTabs';
import {
  Badge,
  Button,
  Field,
  Input,
  Modal,
  SmallInput,
  SmallSelect,
  Textarea,
  Toggle,
  cn,
} from '../ui/primitives';

export type DesktopApp = 'network' | 'terminal' | 'browser' | 'db' | 'mail' | 'files' | 'omada' | 'services';

interface AppDefinition {
  id: DesktopApp;
  label: string;
  icon: typeof Network;
}

type ServiceTab = 'dhcp' | 'dns' | 'http' | 'database' | 'mail' | 'files' | 'syslog' | 'pbx';

const SERVICE_TABS_BY_TYPE: Partial<Record<BuiltinDeviceType, ServiceTab[]>> = {
  'server-web': ['http', 'dns'],
  'server-db': ['database'],
  'server-mail': ['mail', 'dns'],
  nas: ['files'],
  'backup-nas': ['files'],
  'omada-controller': ['http', 'syslog'],
  'pbx-panasonic': ['pbx'],
  'server-virt': ['http'],
  'license-server': ['http'],
};

export function desktopAppsFor(device: Device, terminalKind: string): DesktopApp[] {
  const apps: DesktopApp[] = ['network'];
  const capabilities = pluginCapabilities(device.type);
  if (terminalKind !== 'none') apps.push('terminal');
  if (capabilities.endpoint && !capabilities.server && terminalKind !== 'none') {
    apps.push('browser');
    apps.push('mail');
  }
  if (device.type === 'omada-controller') apps.push('omada');
  if (capabilities.server) apps.push('services');
  return apps;
}

export function serviceTabsFor(device: Device): ServiceTab[] {
  const all: ServiceTab[] = ['dhcp', 'dns', 'http', 'database', 'mail', 'files', 'syslog', 'pbx'];
  const allowed = SERVICE_TABS_BY_TYPE[device.type as BuiltinDeviceType];
  return allowed ? all.filter((tab) => allowed.includes(tab)) : all;
}

function boundEmulatorCommand(command: string, terminalKind: string): string {
  const trimmed = command.trim();
  if (!/^ping\s+/i.test(trimmed)) return trimmed;
  if (/\brepeat\s+\d+/i.test(trimmed) || /(?:^|\s)-(?:c|n|W)\s*\d+/i.test(trimmed)) {
    return trimmed;
  }
  return terminalKind === 'cisco' ? `${trimmed} repeat 4` : `${trimmed} -c 4`;
}

function ipSummary(device: Device): string {
  const iface = primaryInterface(device);
  if (!iface?.ip) return 'sin IP';
  const prefix = iface.mask ? maskToPrefix(iface.mask) : null;
  return `${iface.ip}${prefix !== null ? `/${prefix}` : ''}`;
}

function formatTime(timestamp: number): string {
  return new Date(timestamp).toLocaleTimeString('es-ES', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

export function DeviceDesktopModal() {
  const device = useDesktopDevice();
  const closeDesktop = useNetworkStore((s) => s.closeDesktop);
  if (!device) return null;
  return <DesktopWindow key={device.id} device={device} onClose={closeDesktop} />;
}

function DesktopWindow({ device, onClose }: { device: Device; onClose: () => void }) {
  const terminalKind = getDeviceMeta(device.type).terminal;
  const [app, setApp] = useState<DesktopApp>('network');

  const apps = useMemo<AppDefinition[]>(() => {
    const list: AppDefinition[] = [{ id: 'network', label: 'Red', icon: Network }];
    if (terminalKind !== 'none') {
      list.push({
        id: 'terminal',
        label:
          terminalKind === 'cisco'
            ? 'Consola IOS'
            : terminalKind === 'linux'
              ? 'Terminal Bash'
              : 'Símbolo del sistema',
        icon: SquareTerminal,
      });
    }
    for (const id of desktopAppsFor(device, terminalKind)) {
      if (id === 'network' || id === 'terminal') continue;
      const definitions: Record<Exclude<DesktopApp, 'network' | 'terminal'>, AppDefinition> = {
        browser: { id: 'browser', label: 'Navegador', icon: Globe2 },
        db: { id: 'db', label: 'Cliente BD', icon: Database },
        mail: { id: 'mail', label: 'Correo', icon: Mail },
        files: { id: 'files', label: 'Archivos FTP', icon: FolderOpen },
        omada: { id: 'omada', label: 'Omada SDN', icon: Radio },
        services: { id: 'services', label: 'Servicios', icon: Server },
      };
      list.push(definitions[id]);
    }
    return list;
  }, [device, terminalKind]);

  const activeApp = apps.some((entry) => entry.id === app) ? app : 'network';
  const meta = getDeviceMeta(device.type);

  return (
    <Modal
      open
      onClose={onClose}
      size="full"
      icon={Monitor}
      title={
        <span className="flex items-center gap-2">
          <span className="truncate">{device.name}</span>
          <Badge tone="neutral">{meta.short}</Badge>
        </span>
      }
      subtitle={`${meta.label} · ${ipSummary(device)} · sesión local`}
      accent="brand"
      footer={
        <div className="flex flex-wrap items-center justify-between gap-2 text-[10.5px] text-slate-500">
          <span className="flex flex-wrap items-center gap-3">
            <span className="flex items-center gap-1.5">
              <span
                className={cn(
                  'h-2 w-2 rounded-full',
                  device.status === 'ok'
                    ? 'bg-emerald-400'
                    : device.status === 'warning'
                      ? 'bg-amber-400'
                      : 'bg-red-400',
                )}
              />
              {device.status === 'ok'
                ? 'Operativo'
                : device.status === 'warning'
                  ? 'Advertencia'
                  : 'Error'}
            </span>
            <span className="font-mono">{ipSummary(device)}</span>
            <span className="hidden sm:inline">Los cambios se guardan en el proyecto automáticamente.</span>
          </span>
          <Button variant="secondary" onClick={onClose}>
            Cerrar sesión
          </Button>
        </div>
      }
    >
      <div className="flex h-[76vh] min-h-0">
        <aside className="flex w-[176px] shrink-0 flex-col border-r border-ink-700/70 bg-ink-950/70 p-2.5">
          <div className="rounded-xl border border-ink-700/70 bg-ink-900/70 p-2.5">
            <span
              className="flex h-10 w-10 items-center justify-center rounded-xl border"
              style={{
                color: meta.accent,
                backgroundColor: `${meta.accent}14`,
                borderColor: `${meta.accent}40`,
              }}
            >
              <DeviceIcon type={device.type} size={20} />
            </span>
            <p className="mt-2 truncate text-xs font-bold text-white">{device.name}</p>
            <p className="truncate text-[9.5px] text-slate-500">{meta.label}</p>
            <div className="mt-1.5 flex flex-wrap gap-1">
              <Badge tone={device.status === 'ok' ? 'ok' : device.status === 'warning' ? 'warn' : 'danger'}>
                {device.status === 'ok' ? 'OK' : device.status === 'warning' ? 'Warn' : 'Error'}
              </Badge>
              <Badge tone="neutral">{terminalKind === 'none' ? 'sin shell' : terminalKind}</Badge>
            </div>
          </div>

          <nav className="mt-3 space-y-1">
            {apps.map((entry) => (
              <button
                key={entry.id}
                type="button"
                onClick={() => setApp(entry.id)}
                className={cn(
                  'flex w-full items-center gap-2 rounded-lg border px-2.5 py-2 text-left text-[10.5px] font-semibold transition',
                  activeApp === entry.id
                    ? 'border-brand-500/40 bg-brand-500/12 text-brand-200'
                    : 'border-transparent text-slate-400 hover:border-ink-700 hover:bg-ink-850 hover:text-slate-200',
                )}
              >
                <entry.icon size={13} />
                {entry.label}
              </button>
            ))}
          </nav>

          <div className="mt-auto space-y-1.5 rounded-xl border border-ink-700/60 bg-ink-900/50 p-2 text-[9px] text-slate-500">
            <p className="flex items-center gap-1.5">
              <HardDrive size={10} />
              MAC {primaryInterface(device)?.mac ?? '—'}
            </p>
            <p className="flex items-center gap-1.5">
              <Activity size={10} />
              {device.interfaces.length} interfaces
            </p>
            <p className="flex items-center gap-1.5">
              <ShieldCheck size={10} />
              MIT · {new Date().getFullYear()}
            </p>
          </div>
        </aside>

        <main className="min-w-0 flex-1 overflow-hidden bg-ink-950/40">
          {activeApp === 'network' ? <NetworkApp device={device} /> : null}
          {activeApp === 'terminal' ? <TerminalApp device={device} /> : null}
          {activeApp === 'browser' ? <BrowserApp device={device} /> : null}
          {activeApp === 'db' ? <DbClientApp device={device} /> : null}
          {activeApp === 'mail' ? <MailClientApp device={device} /> : null}
          {activeApp === 'files' ? <FileClientApp device={device} /> : null}
          {activeApp === 'omada' ? <OmadaControllerApp device={device} /> : null}
          {activeApp === 'services' ? <ServicesApp device={device} /> : null}
        </main>
      </div>
    </Modal>
  );
}

function NetworkApp({ device }: { device: Device }) {
  const updateInterface = useNetworkStore((s) => s.updateInterface);
  const updateDevice = useNetworkStore((s) => s.updateDevice);
  const runDhcp = useNetworkStore((s) => s.runDhcp);
  const releaseDhcp = useNetworkStore((s) => s.releaseDhcp);
  const [dhcpLog, setDhcpLog] = useState<{
    success: boolean;
    message: string;
    steps: Array<{ phase: string; detail: string; tone: string }>;
  } | null>(null);

  const endDevice = isEndDevice(device);
  const routerLike =
    device.type === 'router' || device.type === 'switch-l3' || device.type === 'firewall';
  const nat = device.config.services.nat;

  const updateNat = (updater: (nat: DeviceServices['nat']) => DeviceServices['nat']) => {
    updateDevice(device.id, (current) => ({
      ...current,
      config: {
        ...current.config,
        services: {
          ...current.config.services,
          nat: updater(current.config.services.nat),
        },
      },
    }));
  };

  const addNatRule = () => {
    const rule: NatRule = {
      id: `nat-${Date.now().toString(36)}`,
      type: 'static',
      insideLocal: '',
      insideGlobal: '',
      enabled: true,
    };
    updateNat((current) => ({ ...current, rules: [...current.rules, rule] }));
  };

  return (
    <div className="h-full overflow-y-auto p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-sm font-bold text-white">
            <Network size={16} className="text-brand-400" />
            Configuración de red
          </h2>
          <p className="mt-0.5 text-[11px] text-slate-500">
            Edita direcciones, máscaras, gateways y DHCP de cada interfaz.
          </p>
        </div>
        <Badge tone={device.status === 'ok' ? 'ok' : device.status === 'warning' ? 'warn' : 'danger'}>
          {device.interfaces.filter((iface) => iface.enabled).length} interfaces up
        </Badge>
      </div>

      <div className="mt-3 grid gap-3 xl:grid-cols-[1.4fr_1fr]">
        <div className="space-y-2.5">
          {device.interfaces.map((iface) => {
            const prefix = iface.mask ? maskToPrefix(iface.mask) : null;
            return (
              <div
                key={iface.id}
                className={cn(
                  'rounded-xl border bg-ink-900/60 p-3',
                  iface.enabled ? 'border-ink-700/70' : 'border-ink-700/40 opacity-70',
                )}
              >
                <div className="flex items-center gap-2">
                  <span
                    className={cn(
                      'h-2 w-2 rounded-full',
                      iface.enabled ? 'bg-emerald-400' : 'bg-slate-600',
                    )}
                  />
                  <p className="min-w-0 flex-1 truncate font-mono text-[11px] font-semibold text-slate-200">
                    {iface.name}
                  </p>
                  <span className="rounded bg-ink-800 px-1.5 py-0.5 font-mono text-[8.5px] text-slate-500">
                    {iface.speed}
                  </span>
                  <button
                    type="button"
                    onClick={() => updateInterface(device.id, iface.id, { enabled: !iface.enabled })}
                    className={cn(
                      'rounded px-1.5 py-0.5 text-[8.5px] font-bold uppercase',
                      iface.enabled
                        ? 'bg-emerald-500/15 text-emerald-300'
                        : 'bg-ink-800 text-slate-500',
                    )}
                  >
                    {iface.enabled ? 'up' : 'down'}
                  </button>
                </div>
                <p className="mt-0.5 font-mono text-[8.5px] text-slate-600">
                  {iface.mac} {prefix !== null ? `· /${prefix}` : ''}
                  {iface.vlan ? ` · VLAN ${iface.vlan}` : ''}
                </p>

                <div className="mt-2 grid grid-cols-2 gap-2">
                  <Field label="Dirección IP">
                    <SmallInput
                      value={iface.ip ?? ''}
                      placeholder="192.168.1.10"
                      onChange={(event) =>
                        updateInterface(device.id, iface.id, {
                          ip: event.target.value || undefined,
                          dhcp: false,
                        })
                      }
                    />
                  </Field>
                  <Field label="Máscara">
                    <SmallInput
                      value={iface.mask ?? ''}
                      placeholder="255.255.255.0"
                      onChange={(event) =>
                        updateInterface(device.id, iface.id, {
                          mask: event.target.value || undefined,
                        })
                      }
                    />
                  </Field>
                  <Field label="Gateway">
                    <SmallInput
                      value={iface.gateway ?? ''}
                      placeholder="192.168.1.1"
                      onChange={(event) =>
                        updateInterface(device.id, iface.id, {
                          gateway: event.target.value || undefined,
                        })
                      }
                    />
                  </Field>
                  {endDevice ? (
                    <div className="flex items-end justify-between rounded-md border border-ink-700/60 bg-ink-950/50 px-2 py-1.5">
                      <span className="text-[9.5px] font-semibold text-slate-400">DHCP</span>
                      <Toggle
                        checked={Boolean(iface.dhcp)}
                        onChange={(value) =>
                          updateInterface(device.id, iface.id, {
                            dhcp: value,
                            ...(value ? { ip: undefined, gateway: undefined } : {}),
                          })
                        }
                        tone="ok"
                      />
                    </div>
                  ) : (
                    <div className="flex items-end">
                      <span className="w-full rounded-md border border-ink-700/60 bg-ink-950/50 px-2 py-2 text-center text-[9px] text-slate-500">
                        {iface.mode ?? 'routed'}
                      </span>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        <div className="space-y-2.5">
          {endDevice ? (
            <div className="rounded-xl border border-ink-700/70 bg-ink-900/60 p-3">
              <p className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.14em] text-slate-400">
                <RefreshCw size={12} className="text-emerald-400" />
                Cliente DHCP
              </p>
              <p className="mt-1 text-[10px] leading-snug text-slate-500">
                Renueva una concesión contra los servidores DHCP de la topología o libera la actual.
              </p>
              <div className="mt-2 grid grid-cols-2 gap-1.5">
                <Button
                  variant="primary"
                  onClick={() => {
                    const result = runDhcp(device.id);
                    setDhcpLog(result);
                  }}
                >
                  <RefreshCw size={12} />
                  Renovar
                </Button>
                <Button
                  variant="secondary"
                  onClick={() => {
                    releaseDhcp(device.id);
                    setDhcpLog(null);
                  }}
                >
                  <Power size={12} />
                  Liberar
                </Button>
              </div>
              {dhcpLog ? (
                <div
                  className={cn(
                    'mt-2 rounded-lg border px-2.5 py-2',
                    dhcpLog.success
                      ? 'border-emerald-500/30 bg-emerald-500/5'
                      : 'border-amber-500/30 bg-amber-500/5',
                  )}
                >
                  <p
                    className={cn(
                      'flex items-center gap-1.5 text-[10px] font-semibold',
                      dhcpLog.success ? 'text-emerald-300' : 'text-amber-300',
                    )}
                  >
                    {dhcpLog.success ? <CheckCircle2 size={12} /> : <AlertTriangle size={12} />}
                    {dhcpLog.message}
                  </p>
                  <div className="mt-1.5 space-y-1">
                    {dhcpLog.steps.map((step, index) => (
                      <p
                        key={`${step.phase}-${index}`}
                        className="font-mono text-[9px] leading-snug text-slate-500"
                      >
                        <span
                          className={cn(
                            'font-bold',
                            step.tone === 'error'
                              ? 'text-red-400'
                              : step.tone === 'ok'
                                ? 'text-emerald-400'
                                : step.tone === 'warn'
                                  ? 'text-amber-400'
                                  : 'text-brand-400',
                          )}
                        >
                          {step.phase}
                        </span>{' '}
                        {step.detail}
                      </p>
                    ))}
                  </div>
                </div>
              ) : null}
            </div>
          ) : null}

          {routerLike ? (
            <div className="rounded-xl border border-ink-700/70 bg-ink-900/60 p-3">
              <div className="flex items-center justify-between gap-2">
                <p className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.14em] text-slate-400">
                  <ShieldCheck size={12} className="text-orange-400" />
                  NAT
                </p>
                <Toggle
                  checked={nat.enabled}
                  onChange={(value) => updateNat((current) => ({ ...current, enabled: value }))}
                  tone="warn"
                />
              </div>
              <div className="mt-2 space-y-1.5">
                {nat.rules.length === 0 ? (
                  <p className="rounded-lg border border-dashed border-ink-700 px-2 py-2 text-[10px] text-slate-500">
                    Sin reglas NAT. Añade una traducción estática o PAT.
                  </p>
                ) : (
                  nat.rules.map((rule) => (
                    <div
                      key={rule.id}
                      className="rounded-lg border border-ink-700/60 bg-ink-950/50 p-2"
                    >
                      <div className="flex items-center gap-1.5">
                        <SmallSelect
                          value={rule.type}
                          onChange={(event) =>
                            updateNat((current) => ({
                              ...current,
                              rules: current.rules.map((item) =>
                                item.id === rule.id
                                  ? { ...item, type: event.target.value as NatRule['type'] }
                                  : item,
                              ),
                            }))
                          }
                          className="w-20"
                        >
                          <option value="static">static</option>
                          <option value="pat">pat</option>
                        </SmallSelect>
                        <Toggle
                          checked={rule.enabled}
                          onChange={(value) =>
                            updateNat((current) => ({
                              ...current,
                              rules: current.rules.map((item) =>
                                item.id === rule.id ? { ...item, enabled: value } : item,
                              ),
                            }))
                          }
                        />
                        <button
                          type="button"
                          className="icon-btn ml-auto h-6 w-6"
                          onClick={() =>
                            updateNat((current) => ({
                              ...current,
                              rules: current.rules.filter((item) => item.id !== rule.id),
                            }))
                          }
                        >
                          <Trash2 size={10} />
                        </button>
                      </div>
                      <div className="mt-1.5 grid grid-cols-[1fr_auto_1fr] items-center gap-1">
                        <SmallInput
                          placeholder="inside local"
                          value={rule.insideLocal}
                          onChange={(event) =>
                            updateNat((current) => ({
                              ...current,
                              rules: current.rules.map((item) =>
                                item.id === rule.id
                                  ? { ...item, insideLocal: event.target.value }
                                  : item,
                              ),
                            }))
                          }
                        />
                        <ArrowRight size={10} className="text-slate-500" />
                        <SmallInput
                          placeholder="inside global"
                          value={rule.insideGlobal}
                          onChange={(event) =>
                            updateNat((current) => ({
                              ...current,
                              rules: current.rules.map((item) =>
                                item.id === rule.id
                                  ? { ...item, insideGlobal: event.target.value }
                                  : item,
                              ),
                            }))
                          }
                        />
                      </div>
                    </div>
                  ))
                )}
                <Button variant="secondary" className="w-full" onClick={addNatRule}>
                  <Plus size={12} />
                  Añadir regla NAT
                </Button>
              </div>
            </div>
          ) : null}

          <div className="rounded-xl border border-ink-700/70 bg-ink-900/60 p-3">
            <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-slate-400">
              Identidad y dominio
            </p>
            <div className="mt-2 grid gap-2 sm:grid-cols-2">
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
              <Field label="Dominio local">
                <Input
                  value={device.config.domain ?? ''}
                  onChange={(event) =>
                    updateDevice(device.id, (current) => ({
                      ...current,
                      config: { ...current.config, domain: event.target.value },
                    }))
                  }
                  placeholder="empresa.local"
                />
              </Field>
            </div>
          </div>

          <div className="rounded-xl border border-brand-500/20 bg-brand-500/5 p-3">
            <p className="flex items-center gap-1.5 text-[10px] font-bold text-brand-200">
              <Wifi size={12} />
              Consejo
            </p>
            <p className="mt-1 text-[10px] leading-snug text-slate-400">
              Los cambios se reflejan en la topología y en la configuración CLI generada. Para comandos
              avanzados usa la pestaña de terminal.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

function TerminalApp({ device }: { device: Device }) {
  const terminalKind = getDeviceMeta(device.type).terminal;
  const emulatorRunning = useNetworkStore((s) => s.emulatorRunning);
  const containerRef = useRef<HTMLDivElement>(null);
  const termRef = useRef<XTerm | null>(null);
  const [resetKey, setResetKey] = useState(0);

  useEffect(() => {
    if (terminalKind === 'none') return;
    const container = containerRef.current;
    if (!container) return;

    const term = new XTerm({
      cursorBlink: true,
      fontSize: 12.5,
      fontFamily: '"JetBrains Mono", "Cascadia Code", Consolas, monospace',
      lineHeight: 1.28,
      scrollback: 2000,
      convertEol: true,
      allowTransparency: true,
      theme: {
        background: '#050a10',
        foreground: '#cbd5e1',
        cursor: '#22d3ee',
        cursorAccent: '#050a10',
        selectionBackground: '#164e63',
        black: '#0f172a',
        red: '#f87171',
        green: '#34d399',
        yellow: '#fbbf24',
        blue: '#60a5fa',
        magenta: '#c084fc',
        cyan: '#22d3ee',
        white: '#e2e8f0',
        brightBlack: '#475569',
        brightRed: '#fca5a5',
        brightGreen: '#6ee7b7',
        brightYellow: '#fcd34d',
        brightBlue: '#93c5fd',
        brightMagenta: '#d8b4fe',
        brightCyan: '#67e8f9',
        brightWhite: '#f8fafc',
      },
    });
    const fitAddon = new FitAddon();
    term.loadAddon(fitAddon);
    term.open(container);
    termRef.current = term;

    const fit = () => {
      try {
        fitAddon.fit();
      } catch {
        // El contenedor puede no estar visible durante la transición del modal.
      }
    };
    const frame = requestAnimationFrame(fit);
    const observer = new ResizeObserver(fit);
    observer.observe(container);

    const deviceId = device.id;
    const sessionRef: { current: CiscoSession } = { current: createCiscoSession() };
    const history: string[] = [];
    let historyIndex = -1;
    let line = '';
    let activeEmulatorController: AbortController | null = null;
    let awaitingCommand = false;
    let skipPromptOnce = false;
    let disposed = false;
    let ws: WebSocket | null = null;

    if (emulatorRunning && typeof WebSocket !== 'undefined') {
      try {
        ws = emulationClient.openTerminal(deviceId);
        ws.onmessage = (event) => {
          if (!disposed && typeof event.data === 'string') {
            term.write(event.data);
          }
        };
        ws.onerror = () => {
          if (!disposed) {
            term.writeln('\r\n\x1b[33m[WebSocket PTY no disponible; usando fallback HTTP]\x1b[0m');
            term.write(prompt());
          }
        };
        ws.onclose = () => {
          if (!disposed) {
            term.writeln('\r\n\x1b[90m[sesión PTY Docker cerrada]\x1b[0m');
          }
        };
      } catch {
        ws = null;
      }
    }

    const currentDevice = () => useNetworkStore.getState().devices.find((entry) => entry.id === deviceId);

    const prompt = () => {
      const current = currentDevice();
      if (!current) return '> ';
      if (terminalKind === 'cisco') return ciscoPrompt(current, sessionRef.current);
      const host = current.config.hostname || current.name.toLowerCase().replace(/\s+/g, '-');
      if (terminalKind === 'windows') return `C:\\Users\\${host}>`;
      return `admin@${host}:~$ `;
    };

    const colorize = (text: string) => {
      if (!text) return '';
      if (
        /^(%|.*(Invalid input|no se reconoce|command not found|NXDOMAIN|timed out|Tiempo de espera|Unrecognized|No se puede resolver|rechazada|refused|Unreachable))/i.test(
          text,
        )
      ) {
        return `\x1b[31m${text}\x1b[0m`;
      }
      if (
        /^(Success|OK|Ruta estática|DHCPACK|bound to|Trace complete|Traza completa|Concesión|Conexión SSH|Acceso privilegiado|Nueva IP|Configuration saved)/i.test(
          text,
        )
      ) {
        return `\x1b[32m${text}\x1b[0m`;
      }
      if (/^(APIPA|DHCP|Sending|Tracing|Traza|PING|Haciendo ping|Type escape|Password)/i.test(text)) {
        return `\x1b[33m${text}\x1b[0m`;
      }
      return text;
    };

    const execute = async (input: string) => {
      const current = currentDevice();
      if (!current) {
        term.write('\x1b[31mDispositivo no disponible\x1b[0m\r\n');
        return;
      }
      if (useNetworkStore.getState().emulatorRunning) {
        const controller = new AbortController();
        activeEmulatorController = controller;
        try {
          const realCommand = boundEmulatorCommand(input, terminalKind);
          const real = await emulationClient.exec(current.id, realCommand, {
            signal: controller.signal,
          });
          term.write('\x1b[90m[emulación real]\x1b[0m\r\n');
          if (realCommand !== input.trim()) {
            term.write('\x1b[90m[ping limitado a 4 ecos]\x1b[0m\r\n');
          }
          for (const outputLine of real.output.split('\n')) {
            term.write(`${colorize(outputLine)}\r\n`);
          }
          if (!real.output.trim()) {
            term.write('\x1b[90m(sin salida del contenedor)\x1b[0m\r\n');
          }
        } catch (error) {
          if (!controller.signal.aborted) {
            term.write(
              `\x1b[31m${error instanceof Error ? error.message : String(error)}\x1b[0m\r\n`,
            );
          }
        } finally {
          if (activeEmulatorController === controller) activeEmulatorController = null;
        }
        return;
      }
      const runtime: CliRuntime = {
        getDevices: () => useNetworkStore.getState().devices,
        getLinks: () => useNetworkStore.getState().links,
        setDevices: (updater) => useNetworkStore.getState().setDevices(updater),
        notify: (message, type = 'info') =>
          useNetworkStore.getState().addNotification({ type, title: 'Consola', message }),
        onPacketResult: (pkt) => useNetworkStore.getState().recordPacketResult(pkt),
      };
      try {
        let result;
        if (terminalKind === 'cisco') {
          result = runCiscoCommand(input, sessionRef.current, current.id, runtime);
        } else if (terminalKind === 'windows') {
          result = runWindowsCommand(input, current.id, runtime);
        } else {
          result = runLinuxCommand(input, current.id, runtime);
        }
        sessionRef.current = result.session;
        if (result.clear) term.clear();
        if (!result.clear && result.output.length === 0) {
          term.write('\x1b[90m(sin salida)\x1b[0m\r\n');
        }
        for (const output of result.output) {
          term.write(`${colorize(output)}\r\n`);
        }
      } catch (error) {
        term.write(
          `\x1b[31mError al ejecutar: ${error instanceof Error ? error.message : String(error)}\x1b[0m\r\n`,
        );
      }
    };

    const replaceLine = (value: string) => {
      line = value;
      term.write(`\r\x1b[2K${prompt()}${value}`);
    };

    const disposable = term.onData((data) => {
      if (ws && ws.readyState === WebSocket.OPEN) {
        ws.send(data);
        return;
      }
      if (data === '\t') {
        const current = currentDevice();
        if (!current) return;
        const completions = getCompletions(line, sessionRef.current, current, terminalKind);
        if (completions.length === 1) {
          replaceLine(completions[0]);
        } else if (completions.length > 1) {
          term.write(`\r\n${completions.join('   ')}\r\n`);
          term.write(`${prompt()}${line}`);
        }
        return;
      }
      if (data === '\x1b[A') {
        if (history.length === 0) return;
        historyIndex = Math.min(history.length - 1, historyIndex + 1);
        replaceLine(history[history.length - 1 - historyIndex]);
        return;
      }
      if (data === '\x1b[B') {
        if (historyIndex < 0) return;
        historyIndex -= 1;
        replaceLine(historyIndex >= 0 ? history[history.length - 1 - historyIndex] : '');
        return;
      }
      if (data.startsWith('\x1b')) return;

      for (const char of data) {
        if (char === '\r' || char === '\n') {
          term.write('\r\n');
          const submitted = line;
          if (submitted.trim()) {
            history.push(submitted);
            if (history.length > 80) history.shift();
          }
          historyIndex = -1;
          line = '';
          awaitingCommand = true;
          void execute(submitted).finally(() => {
            awaitingCommand = false;
            if (!skipPromptOnce) term.write(prompt());
            skipPromptOnce = false;
          });
        } else if (char === '\x7f') {
          if (line.length > 0) {
            line = line.slice(0, -1);
            term.write('\b \b');
          }
        } else if (char === '\x03') {
          const wasRunning = awaitingCommand;
          if (wasRunning) skipPromptOnce = true;
          if (activeEmulatorController) activeEmulatorController.abort();
          term.write('^C\r\n');
          if (wasRunning && activeEmulatorController) {
            term.write('\x1b[90m[comando cancelado]\x1b[0m\r\n');
          }
          line = '';
          historyIndex = -1;
          term.write(prompt());
        } else if (char === '\x0c') {
          term.clear();
          term.write(prompt());
        } else if (char >= ' ') {
          line += char;
          term.write(char);
        }
      }
    });

    term.writeln('\x1b[1;36mNetwork Design — Terminal\x1b[0m');
    term.writeln(`Sesión ${terminalKind.toUpperCase()} · ${device.name}`);
    if (emulatorRunning && ws) {
      term.writeln('\x1b[32mConectando consola interactiva Docker (WebSocket PTY)...\x1b[0m');
    } else {
      term.writeln('Escribe "help" para ver comandos. Ctrl+L limpia la pantalla.');
      term.writeln('');
      term.write(prompt());
    }
    term.focus();

    return () => {
      disposed = true;
      ws?.close();
      cancelAnimationFrame(frame);
      observer.disconnect();
      disposable.dispose();
      term.dispose();
      termRef.current = null;
    };
  }, [device.id, device.name, emulatorRunning, resetKey, terminalKind]);

  if (terminalKind === 'none') {
    return (
      <div className="flex h-full items-center justify-center p-6">
        <div className="max-w-sm rounded-2xl border border-ink-700/70 bg-ink-900/60 p-6 text-center">
          <Monitor size={28} className="mx-auto text-slate-500" />
          <p className="mt-3 text-sm font-bold text-slate-200">Este equipo no tiene shell</p>
          <p className="mt-1 text-xs leading-relaxed text-slate-500">
            {device.name} es un dispositivo pasivo o sin sistema operativo administrable. Usa la
            pestaña Red para configurar sus interfaces.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col p-3">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <SquareTerminal size={15} className="text-brand-400" />
          <h2 className="text-sm font-bold text-white">
            {terminalKind === 'cisco'
              ? 'Consola Cisco IOS'
              : terminalKind === 'linux'
                ? 'Terminal Bash'
                : 'Símbolo del sistema'}
          </h2>
          <Badge tone="brand">{terminalKind}</Badge>
        </div>
        <div className="flex items-center gap-1.5">
          <Button variant="ghost" onClick={() => termRef.current?.clear()}>
            <Trash2 size={12} />
            Limpiar
          </Button>
          <Button variant="secondary" onClick={() => setResetKey((value) => value + 1)}>
            <RefreshCw size={12} />
            Reiniciar sesión
          </Button>
        </div>
      </div>
      <div
        ref={containerRef}
        className="min-h-0 flex-1 overflow-hidden rounded-xl border border-ink-700/80 bg-[#050a10]"
      />
      <p className="mt-1.5 text-[9px] text-slate-600">
        Terminal simulada. Los comandos modifican el estado real de la topología y quedan en el
        historial de deshacer.
      </p>
    </div>
  );
}

function BrowserApp({ device }: { device: Device }) {
  const devices = useNetworkStore((s) => s.devices);
  const [address, setAddress] = useState('intranet.local');
  const [result, setResult] = useState<WebFetchResult | null>(null);
  const [loading, setLoading] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  const webServers = useMemo(() => findWebServers(devices), [devices]);

  const quickLinks = useMemo(() => {
    const entries: Array<{ label: string; url: string; detail: string }> = [];
    for (const { device: server, web } of webServers) {
      const ip = primaryInterface(server)?.ip;
      if (ip) {
        entries.push({
          label: web.title || server.name,
          url: ip,
          detail: `${server.name} · ${ip}:${web.port}`,
        });
      }
      for (const route of web.routes ?? []) {
        if (!route.enabled) continue;
        const baseHost = route.host || ip || server.name;
        entries.push({
          label: `${route.path} (${route.statusCode})`,
          url: `${baseHost}${route.path}`,
          detail: `${server.name} · ${route.contentType}`,
        });
      }
      for (const record of server.config.services.dns.records) {
        if (record.type !== 'A') continue;
        entries.push({
          label: record.name,
          url: record.name,
          detail: `DNS · ${record.value}`,
        });
      }
    }
    return entries.slice(0, 10);
  }, [webServers]);

  const navigate = (target: string) => {
    const clean = target.trim();
    if (!clean) return;
    setAddress(clean);
    setLoading(true);
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => {
      const state = useNetworkStore.getState();
      const current = state.devices.find((entry) => entry.id === device.id) ?? device;
      const fetched = fetchWebByHost(clean, state.devices, current, state.links);
      if (fetched.packetResult) {
        state.recordPacketResult(
          fetched.packetResult,
          fetched.success
            ? `CONECTADO (${fetched.httpStatus ?? 200})`
            : fetched.httpStatus && fetched.httpStatus >= 400
              ? `HTTP ${fetched.httpStatus}`
              : fetched.packetResult.statusLabel,
        );
      }
      setResult(fetched);
      setLoading(false);
    }, 240);
  };

  const errorTips: Record<string, string> = {
    dns: 'Activa el servicio DNS en el servidor y crea un registro A o CNAME para el dominio.',
    refused: 'El dispositivo respondió, pero el servicio HTTP/HTTPS está apagado o en otro puerto.',
    timeout: 'No existe ningún dispositivo con esa IP. Revisa la topología y la configuración.',
    blocked: 'Una regla ACL/firewall DENY está bloqueando la conexión. Revísala en el inspector.',
    network: 'Revisa subredes, Default Gateway, VLANs y enlaces entre el cliente y el servidor.',
    forbidden: 'El servidor devolvió 403 Forbidden para esta ruta virtual.',
    'bad-gateway': 'El proxy reverso no pudo comunicarse con el backend configurado (502 Bad Gateway).',
    unavailable: 'El servicio en esta ruta está en mantenimiento o no disponible (503).',
  };

  return (
    <div className="flex h-full flex-col p-3">
      <div className="flex items-center gap-1.5 rounded-xl border border-ink-700/80 bg-ink-900/70 p-1.5">
        <button type="button" className="icon-btn h-7 w-7" disabled title="Atrás">
          <ArrowLeft size={13} />
        </button>
        <button type="button" className="icon-btn h-7 w-7" disabled title="Adelante">
          <ArrowRight size={13} />
        </button>
        <button
          type="button"
          className="icon-btn h-7 w-7"
          onClick={() => navigate(address)}
          title="Recargar"
        >
          <RotateCw size={13} />
        </button>
        <form
          className="flex min-w-0 flex-1 items-center gap-1.5"
          onSubmit={(event) => {
            event.preventDefault();
            navigate(address);
          }}
        >
          <div className="relative min-w-0 flex-1">
            <Lock
              size={11}
              className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-emerald-500"
            />
            <input
              value={address}
              onChange={(event) => setAddress(event.target.value)}
              placeholder="intranet.local o 192.168.1.10"
              className="w-full rounded-lg border border-ink-700 bg-ink-950/80 py-1.5 pl-7 pr-2 font-mono text-[11px] text-slate-200 outline-none focus:border-brand-500/60"
            />
          </div>
          <Button variant="primary" type="submit" className="px-2.5 py-1.5">
            <Search size={12} />
            Ir
          </Button>
        </form>
      </div>

      <div className="mt-2 flex min-h-0 flex-1 flex-col overflow-hidden rounded-xl border border-ink-700/80 bg-white">
        <div className="flex items-center justify-between gap-2 border-b border-slate-200 bg-slate-100 px-3 py-1.5 text-slate-600">
          <span className="truncate text-[10px] font-semibold">
            {result?.success ? result.title : result ? result.title : 'Nueva pestaña'}
          </span>
          <span className="flex items-center gap-1 text-[9px]">
            {loading ? (
              <>
                <RefreshCw size={10} className="animate-spin" />
                cargando
              </>
            ) : result?.success ? (
              <>
                <CheckCircle2 size={10} className="text-emerald-600" />
                {result.ip}
              </>
            ) : result ? (
              <>
                <XCircle size={10} className="text-red-500" />
                {result.errorCode}
              </>
            ) : (
              'listo'
            )}
          </span>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto bg-white text-slate-800">
          {loading ? (
            <div className="flex h-full flex-col items-center justify-center gap-3 text-slate-500">
              <RefreshCw size={26} className="animate-spin text-brand-600" />
              <p className="text-xs font-semibold">Resolviendo DNS y conectando…</p>
              <p className="font-mono text-[10px] text-slate-400">{address}</p>
            </div>
          ) : result?.success ? (
            <iframe
              title={result.title}
              sandbox=""
              srcDoc={sanitizeHtml(result.html)}
              className="h-full min-h-[420px] w-full border-0 bg-white"
            />
          ) : result ? (
            <div className="flex h-full min-h-[420px] flex-col items-center justify-center gap-3 p-6 text-center">
              <span className="flex h-14 w-14 items-center justify-center rounded-full bg-red-50 text-red-500">
                <AlertTriangle size={26} />
              </span>
              <div>
                <p className="text-sm font-bold text-slate-800">{result.title}</p>
                <p className="mt-1 font-mono text-[10px] text-red-500">{result.errorCode}</p>
                <p className="mx-auto mt-2 max-w-md text-xs leading-relaxed text-slate-500">
                  {result.message}
                </p>
                {errorTips[result.status] ? (
                  <p className="mx-auto mt-2 max-w-md rounded-lg bg-slate-100 px-3 py-2 text-[10.5px] text-slate-600">
                    {errorTips[result.status]}
                  </p>
                ) : null}
              </div>
              <Button variant="secondary" onClick={() => navigate(address)}>
                <RotateCw size={12} />
                Reintentar
              </Button>
            </div>
          ) : (
            <div className="p-5">
              <div className="flex items-center gap-2 text-slate-700">
                <Globe2 size={18} className="text-brand-600" />
                <h3 className="text-sm font-bold">Navegador de {device.name}</h3>
              </div>
              <p className="mt-1 text-xs text-slate-500">
                Escribe un dominio o una IP para probar DNS, HTTP y las ACL de la topología.
              </p>
              <div className="mt-4 grid gap-2 sm:grid-cols-2">
                {quickLinks.length === 0 ? (
                  <p className="col-span-full rounded-xl border border-dashed border-slate-300 px-3 py-4 text-center text-[11px] text-slate-500">
                    No hay servidores web ni registros DNS activos todavía.
                  </p>
                ) : (
                  quickLinks.map((entry) => (
                    <button
                      key={`${entry.url}-${entry.label}`}
                      type="button"
                      onClick={() => navigate(entry.url)}
                      className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-left transition hover:border-brand-400 hover:bg-brand-50"
                    >
                      <p className="flex items-center gap-1.5 truncate text-[11px] font-semibold text-slate-700">
                        <Globe2 size={12} className="text-brand-600" />
                        {entry.label}
                      </p>
                      <p className="mt-0.5 truncate font-mono text-[9px] text-slate-500">
                        {entry.detail}
                      </p>
                    </button>
                  ))
                )}
              </div>
              <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-3 text-[10.5px] leading-relaxed text-slate-500">
                Prueba estos escenarios: apaga HTTP para ver <strong>ERR_CONNECTION_REFUSED</strong>,
                borra un registro DNS para obtener <strong>ERR_NAME_NOT_RESOLVED</strong> o crea una
                ACL DENY para simular un bloqueo de firewall.
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function ServicesApp({ device }: { device: Device }) {
  const updateDevice = useNetworkStore((s) => s.updateDevice);
  const addNotification = useNetworkStore((s) => s.addNotification);
  const [tab, setTab] = useState<ServiceTab>('dhcp');
  const [clipboardText, setClipboardText] = useState('');
  const services = device.config.services;

  const updateServices = (updater: (current: DeviceServices) => DeviceServices) => {
    updateDevice(device.id, (current) => ({
      ...current,
      config: {
        ...current.config,
        services: updater(current.config.services),
      },
    }));
  };

  const updateDhcp = (updater: (current: DeviceServices['dhcp']) => DeviceServices['dhcp']) => {
    updateServices((current) => ({ ...current, dhcp: updater(current.dhcp) }));
  };
  const updateDns = (updater: (current: DeviceServices['dns']) => DeviceServices['dns']) => {
    updateServices((current) => ({ ...current, dns: updater(current.dns) }));
  };
  const updateHttp = (updater: (current: DeviceServices['http']) => DeviceServices['http']) => {
    updateServices((current) => ({ ...current, http: updater(current.http) }));
  };
  const updateSyslog = (updater: (current: DeviceServices['syslog']) => DeviceServices['syslog']) => {
    updateServices((current) => ({ ...current, syslog: updater(current.syslog) }));
  };
  const updatePbx = (updater: (current: DeviceServices['pbx']) => DeviceServices['pbx']) => {
    updateServices((current) => ({ ...current, pbx: updater(current.pbx) }));
  };

  const mutatePool = (poolId: string, updater: (pool: DhcpPool) => DhcpPool) => {
    updateDhcp((current) => ({
      ...current,
      pools: current.pools.map((pool) => (pool.id === poolId ? updater(pool) : pool)),
    }));
  };

  const tabs: Array<{ id: ServiceTab; label: string; icon: typeof Server; enabled: boolean; count: number }> = [
    {
      id: 'dhcp',
      label: 'DHCP',
      icon: Network,
      enabled: services.dhcp.enabled,
      count: services.dhcp.pools.length,
    },
    {
      id: 'dns',
      label: 'DNS',
      icon: Globe2,
      enabled: services.dns.enabled,
      count: services.dns.records.length,
    },
    {
      id: 'http',
      label: 'Web',
      icon: FileText,
      enabled: services.http.enabled,
      count: services.http.port,
    },
    {
      id: 'database',
      label: 'BD SQL',
      icon: Database,
      enabled: services.database.enabled,
      count: services.database.port,
    },
    {
      id: 'mail',
      label: 'Correo',
      icon: Mail,
      enabled: services.mail.enabled,
      count: services.mail.accounts.length,
    },
    {
      id: 'files',
      label: 'Archivos',
      icon: FolderOpen,
      enabled: services.fileServer.enabled,
      count: services.fileServer.files.length,
    },
    {
      id: 'syslog',
      label: 'Syslog',
      icon: Activity,
      enabled: services.syslog.enabled,
      count: services.syslog.entries.length,
    },
    {
      id: 'pbx',
      label: 'PBX',
      icon: Phone,
      enabled: services.pbx.enabled,
      count: services.pbx.extensions.length,
    },
  ];

  const allowedTabs = serviceTabsFor(device);
  const visibleTabs = tabs.filter((entry) => allowedTabs.includes(entry.id));
  const activeTab = visibleTabs.some((entry) => entry.id === tab)
    ? tab
    : visibleTabs[0]?.id ?? 'dhcp';
  const serverIp = primaryInterface(device)?.ip ?? '192.168.1.10';

  return (
    <div className="flex h-full flex-col p-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="flex items-center gap-2 text-sm font-bold text-white">
            <Server size={16} className="text-violet-400" />
            Servicios de red
          </h2>
          <p className="mt-0.5 text-[11px] text-slate-500">
            Configura DHCP, DNS, HTTP, Syslog y PBX del servidor {device.name}.
          </p>
        </div>
        <Badge tone="violet">
          <Database size={10} />
          {device.config.services.dhcp.leases.length} leases activos
        </Badge>
      </div>

      <div className="mt-2 flex flex-wrap gap-1 rounded-lg border border-ink-700 bg-ink-900/70 p-0.5">
        {visibleTabs.map((entry) => (
          <button
            key={entry.id}
            type="button"
            onClick={() => setTab(entry.id)}
            className={cn(
              'flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-[10px] font-semibold transition',
              activeTab === entry.id
                ? 'bg-violet-500/15 text-violet-200 shadow-[inset_0_0_0_1px_rgba(139,92,246,0.25)]'
                : 'text-slate-500 hover:text-slate-300',
            )}
          >
            <entry.icon size={12} />
            {entry.label}
            <span
              className={cn(
                'h-1.5 w-1.5 rounded-full',
                entry.enabled ? 'bg-emerald-400' : 'bg-slate-600',
              )}
            />
            <span className="font-mono text-[8.5px] text-slate-600">{entry.count}</span>
          </button>
        ))}
      </div>

      <div className="mt-2 min-h-0 flex-1 overflow-y-auto">
        {activeTab === 'dhcp' ? (
          <div className="space-y-2.5">
            <div className="flex items-center justify-between rounded-xl border border-ink-700/70 bg-ink-900/60 px-3 py-2">
              <div>
                <p className="text-[11px] font-bold text-slate-200">Servidor DHCP</p>
                <p className="text-[9.5px] text-slate-500">
                  Entrega direcciones a clientes de la topología.
                </p>
              </div>
              <Toggle
                checked={services.dhcp.enabled}
                onChange={(value) => updateDhcp((current) => ({ ...current, enabled: value }))}
                tone="ok"
              />
            </div>

            {services.dhcp.pools.map((pool) => (
              <div key={pool.id} className="rounded-xl border border-ink-700/70 bg-ink-900/60 p-3">
                <div className="flex items-center gap-2">
                  <Database size={13} className="text-brand-400" />
                  <p className="min-w-0 flex-1 truncate text-[11px] font-bold text-slate-200">
                    {pool.name}
                  </p>
                  <Toggle
                    checked={pool.enabled}
                    onChange={(value) => mutatePool(pool.id, (current) => ({ ...current, enabled: value }))}
                    tone="ok"
                  />
                  <button
                    type="button"
                    className="icon-btn h-6 w-6"
                    onClick={() =>
                      updateDhcp((current) => ({
                        ...current,
                        pools: current.pools.filter((entry) => entry.id !== pool.id),
                      }))
                    }
                  >
                    <Trash2 size={10} />
                  </button>
                </div>
                <div className="mt-2 grid grid-cols-2 gap-1.5 sm:grid-cols-3">
                  <Field label="Nombre">
                    <SmallInput
                      value={pool.name}
                      onChange={(event) => mutatePool(pool.id, (current) => ({ ...current, name: event.target.value }))}
                    />
                  </Field>
                  <Field label="Red">
                    <SmallInput
                      value={pool.network}
                      onChange={(event) => mutatePool(pool.id, (current) => ({ ...current, network: event.target.value }))}
                    />
                  </Field>
                  <Field label="Máscara">
                    <SmallInput
                      value={pool.mask}
                      onChange={(event) => mutatePool(pool.id, (current) => ({ ...current, mask: event.target.value }))}
                    />
                  </Field>
                  <Field label="Gateway">
                    <SmallInput
                      value={pool.gateway}
                      onChange={(event) => mutatePool(pool.id, (current) => ({ ...current, gateway: event.target.value }))}
                    />
                  </Field>
                  <Field label="DNS">
                    <SmallInput
                      value={pool.dnsServer}
                      onChange={(event) => mutatePool(pool.id, (current) => ({ ...current, dnsServer: event.target.value }))}
                    />
                  </Field>
                  <Field label="Rango">
                    <div className="flex items-center gap-1">
                      <SmallInput
                        value={pool.startIp}
                        onChange={(event) => mutatePool(pool.id, (current) => ({ ...current, startIp: event.target.value }))}
                      />
                      <span className="text-[9px] text-slate-600">–</span>
                      <SmallInput
                        value={pool.endIp}
                        onChange={(event) => mutatePool(pool.id, (current) => ({ ...current, endIp: event.target.value }))}
                      />
                    </div>
                  </Field>
                </div>

                <div className="mt-2 rounded-lg border border-ink-700/60 bg-ink-950/50 p-2">
                  <div className="flex items-center justify-between">
                    <p className="text-[9.5px] font-bold uppercase tracking-wide text-slate-500">
                      Reservas por MAC ({pool.reservations.length})
                    </p>
                    <Button
                      variant="ghost"
                      className="px-1.5 py-0.5 text-[9px]"
                      onClick={() =>
                        mutatePool(pool.id, (current) => ({
                          ...current,
                          reservations: [
                            ...current.reservations,
                            { mac: '', ip: '', hostname: '' },
                          ],
                        }))
                      }
                    >
                      <Plus size={10} />
                      Añadir
                    </Button>
                  </div>
                  {pool.reservations.length === 0 ? (
                    <p className="mt-1 text-[9px] text-slate-600">Sin reservas.</p>
                  ) : (
                    <div className="mt-1.5 space-y-1">
                      {pool.reservations.map((reservation, index) => (
                        <div
                          key={`${pool.id}-res-${index}`}
                          className="grid grid-cols-[1fr_1fr_1fr_24px] items-center gap-1"
                        >
                          <SmallInput
                            placeholder="MAC"
                            value={reservation.mac}
                            onChange={(event) =>
                              mutatePool(pool.id, (current) => ({
                                ...current,
                                reservations: current.reservations.map((entry, entryIndex) =>
                                  entryIndex === index ? { ...entry, mac: event.target.value } : entry,
                                ),
                              }))
                            }
                          />
                          <SmallInput
                            placeholder="IP"
                            value={reservation.ip}
                            onChange={(event) =>
                              mutatePool(pool.id, (current) => ({
                                ...current,
                                reservations: current.reservations.map((entry, entryIndex) =>
                                  entryIndex === index ? { ...entry, ip: event.target.value } : entry,
                                ),
                              }))
                            }
                          />
                          <SmallInput
                            placeholder="Hostname"
                            value={reservation.hostname}
                            onChange={(event) =>
                              mutatePool(pool.id, (current) => ({
                                ...current,
                                reservations: current.reservations.map((entry, entryIndex) =>
                                  entryIndex === index ? { ...entry, hostname: event.target.value } : entry,
                                ),
                              }))
                            }
                          />
                          <button
                            type="button"
                            className="icon-btn h-6 w-6"
                            onClick={() =>
                              mutatePool(pool.id, (current) => ({
                                ...current,
                                reservations: current.reservations.filter(
                                  (_entry, entryIndex) => entryIndex !== index,
                                ),
                              }))
                            }
                          >
                            <Trash2 size={9} />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            ))}

            <div className="flex flex-wrap items-center gap-2">
              <Button
                variant="secondary"
                onClick={() =>
                  updateDhcp((current) => ({
                    ...current,
                    pools: [...current.pools, defaultPoolForServer(device)],
                  }))
                }
              >
                <Plus size={12} />
                Añadir pool
              </Button>
              <span className="text-[9.5px] text-slate-500">
                {services.dhcp.pools.length} pools · {services.dhcp.leases.length} concesiones
              </span>
            </div>

            <div className="rounded-xl border border-ink-700/70 bg-ink-900/60 p-3">
              <div className="flex items-center justify-between">
                <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-slate-400">
                  Concesiones activas
                </p>
                <Button
                  variant="ghost"
                  className="px-1.5 py-0.5 text-[9px]"
                  onClick={() => updateDhcp((current) => ({ ...current, leases: [] }))}
                  disabled={services.dhcp.leases.length === 0}
                >
                  Limpiar
                </Button>
              </div>
              {services.dhcp.leases.length === 0 ? (
                <p className="mt-1.5 text-[9.5px] text-slate-500">Sin concesiones.</p>
              ) : (
                <div className="mt-1.5 space-y-1">
                  {services.dhcp.leases.map((lease) => (
                    <div
                      key={lease.id}
                      className="flex items-center gap-2 rounded-lg border border-ink-700/50 bg-ink-950/50 px-2 py-1.5 text-[9.5px]"
                    >
                      <span className="font-mono font-semibold text-emerald-300">{lease.ip}</span>
                      <span className="min-w-0 flex-1 truncate text-slate-400">{lease.hostname}</span>
                      <span className="font-mono text-[8.5px] text-slate-600">{lease.mac}</span>
                      <span className="font-mono text-[8.5px] text-slate-600">
                        {formatTime(lease.expiresAt)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        ) : null}

        {activeTab === 'dns' ? (
          <div className="space-y-2.5">
            <div className="flex items-center justify-between rounded-xl border border-ink-700/70 bg-ink-900/60 px-3 py-2">
              <div>
                <p className="text-[11px] font-bold text-slate-200">Servidor DNS</p>
                <p className="text-[9.5px] text-slate-500">
                  Registros A y CNAME para resolver dominios internos.
                </p>
              </div>
              <Toggle
                checked={services.dns.enabled}
                onChange={(value) => updateDns((current) => ({ ...current, enabled: value }))}
                tone="brand"
              />
            </div>

            <div className="space-y-1.5">
              {services.dns.records.map((record) => (
                <div
                  key={record.id}
                  className="grid grid-cols-[1fr_84px_1fr_70px_28px] items-center gap-1.5 rounded-xl border border-ink-700/70 bg-ink-900/60 p-2"
                >
                  <SmallInput
                    placeholder="dominio.local"
                    value={record.name}
                    onChange={(event) =>
                      updateDns((current) => ({
                        ...current,
                        records: current.records.map((entry) =>
                          entry.id === record.id ? { ...entry, name: event.target.value } : entry,
                        ),
                      }))
                    }
                  />
                  <SmallSelect
                    value={record.type}
                    onChange={(event) =>
                      updateDns((current) => ({
                        ...current,
                        records: current.records.map((entry) =>
                          entry.id === record.id
                            ? { ...entry, type: event.target.value as DnsRecord['type'] }
                            : entry,
                        ),
                      }))
                    }
                  >
                    <option value="A">A</option>
                    <option value="CNAME">CNAME</option>
                    <option value="MX">MX</option>
                  </SmallSelect>
                  <SmallInput
                    placeholder="valor"
                    value={record.value}
                    onChange={(event) =>
                      updateDns((current) => ({
                        ...current,
                        records: current.records.map((entry) =>
                          entry.id === record.id ? { ...entry, value: event.target.value } : entry,
                        ),
                      }))
                    }
                  />
                  <SmallInput
                    type="number"
                    min={0}
                    value={record.ttl}
                    onChange={(event) =>
                      updateDns((current) => ({
                        ...current,
                        records: current.records.map((entry) =>
                          entry.id === record.id
                            ? { ...entry, ttl: Number(event.target.value) || 0 }
                            : entry,
                        ),
                      }))
                    }
                  />
                  <button
                    type="button"
                    className="icon-btn h-6 w-6"
                    onClick={() =>
                      updateDns((current) => ({
                        ...current,
                        records: current.records.filter((entry) => entry.id !== record.id),
                      }))
                    }
                  >
                    <Trash2 size={10} />
                  </button>
                </div>
              ))}
              {services.dns.records.length === 0 ? (
                <p className="rounded-xl border border-dashed border-ink-700 px-3 py-4 text-center text-[10px] text-slate-500">
                  Sin registros DNS. Añade uno para publicar la intranet.
                </p>
              ) : null}
            </div>

            <Button
              variant="secondary"
              onClick={() =>
                updateDns((current) => ({
                  ...current,
                  records: [
                    ...current.records,
                    {
                      ...defaultDnsRecord(device.config.domain ?? 'intranet.local'),
                      value: serverIp,
                    },
                  ],
                }))
              }
            >
              <Plus size={12} />
              Añadir registro
            </Button>
          </div>
        ) : null}

        {activeTab === 'http' ? (
          <div className="space-y-2.5">
            <div className="flex items-center justify-between rounded-xl border border-ink-700/70 bg-ink-900/60 px-3 py-2">
              <div>
                <p className="text-[11px] font-bold text-slate-200">Servidor HTTP</p>
                <p className="text-[9.5px] text-slate-500">
                  Publica una página accesible desde el navegador de los clientes.
                </p>
              </div>
              <Toggle
                checked={services.http.enabled}
                onChange={(value) => updateHttp((current) => ({ ...current, enabled: value }))}
                tone="ok"
              />
            </div>

            <div className="grid grid-cols-[1fr_90px] gap-2">
              <Field label="Título de la página">
                <Input
                  value={services.http.title}
                  onChange={(event) =>
                    updateHttp((current) => ({ ...current, title: event.target.value }))
                  }
                />
              </Field>
              <Field label="Puerto">
                <Input
                  type="number"
                  min={1}
                  max={65535}
                  value={services.http.port}
                  onChange={(event) =>
                    updateHttp((current) => ({
                      ...current,
                      port: Number(event.target.value) || 80,
                    }))
                  }
                />
              </Field>
            </div>

            <Field label="HTML de la página">
              <Textarea
                className="min-h-[180px] text-[11px]"
                value={services.http.html}
                onChange={(event) =>
                  updateHttp((current) => ({ ...current, html: event.target.value }))
                }
              />
            </Field>

            <div className="flex flex-wrap gap-1.5">
              <Button
                variant="secondary"
                onClick={async () => {
                  setClipboardText(services.http.html);
                  const ok = await copyToClipboard(services.http.html);
                  addNotification({
                    type: ok ? 'success' : 'warning',
                    title: ok ? 'Página copiada' : 'Portapapeles no disponible',
                    message: ok
                      ? 'El HTML quedó en el portapapeles.'
                      : 'El HTML se guardó en el cuadro de portapapeles de esta ventana.',
                  });
                }}
              >
                <Copy size={12} />
                Copiar página
              </Button>
              <Button
                variant="secondary"
                onClick={async () => {
                  const text = await pasteFromClipboard();
                  if (!text) {
                    addNotification({
                      type: 'warning',
                      title: 'Portapapeles vacío',
                      message: 'Pega el contenido en el cuadro de texto y aplica el cambio.',
                    });
                    return;
                  }
                  setClipboardText(text);
                  updateHttp((current) => ({ ...current, html: text }));
                }}
              >
                <ClipboardPaste size={12} />
                Pegar página
              </Button>
              <Button
                variant="secondary"
                onClick={() => {
                  const content = clipboardText || services.http.html;
                  if (!content.trim()) return;
                  const slug =
                    services.http.title
                      .toLowerCase()
                      .replace(/[^a-z0-9]+/g, '-')
                      .replace(/^-|-$/g, '') || 'pagina';
                  const name = `${slug}.html`;
                  updateServices((current) => ({
                    ...current,
                    fileServer: {
                      ...current.fileServer,
                      files: [
                        {
                          id: `file-${Date.now().toString(36)}`,
                          name,
                          sizeKb: Math.max(1, Math.ceil(content.length / 1024)),
                          updatedAt: Date.now(),
                          owner: 'admin',
                          content,
                        },
                        ...current.fileServer.files,
                      ],
                    },
                  }));
                  addNotification({
                    type: 'success',
                    title: 'Página guardada como archivo',
                    message: `${name} ya está disponible en el servidor de archivos.`,
                  });
                }}
              >
                <FolderOpen size={12} />
                Guardar como archivo
              </Button>
            </div>

            <Field label="Portapapeles / contenido a publicar">
              <Textarea
                className="min-h-[90px] text-[11px]"
                value={clipboardText}
                onChange={(event) => setClipboardText(event.target.value)}
                placeholder="Pega aquí una página o fragmento HTML"
              />
            </Field>
            <Button
              variant="primary"
              disabled={!clipboardText.trim()}
              onClick={() => updateHttp((current) => ({ ...current, html: clipboardText }))}
            >
              Publicar contenido del portapapeles
            </Button>

            <AdvancedHttpRoutesEditor device={device} updateHttp={updateHttp} />

            <div className="rounded-xl border border-ink-700/70 bg-white p-3">
              <p className="mb-1 text-[9px] font-semibold uppercase tracking-wide text-slate-500">
                Vista previa
              </p>
              <iframe
                title="Vista previa HTTP"
                sandbox=""
                srcDoc={sanitizeHtml(services.http.html)}
                className="h-40 w-full rounded-lg border border-slate-200 bg-white"
              />
            </div>
          </div>
        ) : null}

        {activeTab === 'database' ? (
          <DatabaseServiceTab device={device} updateServices={updateServices} />
        ) : null}

        {activeTab === 'mail' ? (
          <MailServiceTab device={device} updateServices={updateServices} />
        ) : null}

        {activeTab === 'files' ? (
          <FileServiceTab device={device} updateServices={updateServices} />
        ) : null}

        {activeTab === 'syslog' ? (
          <div className="space-y-2.5">
            <div className="flex items-center justify-between rounded-xl border border-ink-700/70 bg-ink-900/60 px-3 py-2">
              <div>
                <p className="text-[11px] font-bold text-slate-200">Servidor Syslog</p>
                <p className="text-[9.5px] text-slate-500">
                  Registro centralizado de eventos de la topología.
                </p>
              </div>
              <Toggle
                checked={services.syslog.enabled}
                onChange={(value) => updateSyslog((current) => ({ ...current, enabled: value }))}
                tone="warn"
              />
            </div>

            <div className="flex items-center justify-between">
              <p className="text-[10px] text-slate-500">
                {services.syslog.entries.length} eventos almacenados
              </p>
              <Button
                variant="ghost"
                className="px-2 py-1"
                onClick={() => updateSyslog((current) => ({ ...current, entries: [] }))}
                disabled={services.syslog.entries.length === 0}
              >
                <Trash2 size={11} />
                Limpiar
              </Button>
            </div>

            <div className="space-y-1">
              {services.syslog.entries.length === 0 ? (
                <p className="rounded-xl border border-dashed border-ink-700 px-3 py-4 text-center text-[10px] text-slate-500">
                  Sin eventos. La simulación y los servicios generarán entradas.
                </p>
              ) : (
                services.syslog.entries.map((entry) => (
                  <div
                    key={entry.id}
                    className={cn(
                      'flex items-start gap-2 rounded-lg border px-2.5 py-1.5 text-[9.5px]',
                      entry.severity === 'error'
                        ? 'border-red-500/25 bg-red-500/5'
                        : entry.severity === 'warning'
                          ? 'border-amber-500/25 bg-amber-500/5'
                          : 'border-ink-700/60 bg-ink-900/50',
                    )}
                  >
                    <span className="shrink-0 font-mono text-[8.5px] text-slate-600">
                      {formatTime(entry.timestamp)}
                    </span>
                    <span
                      className={cn(
                        'shrink-0 font-bold uppercase',
                        entry.severity === 'error'
                          ? 'text-red-400'
                          : entry.severity === 'warning'
                            ? 'text-amber-400'
                            : 'text-brand-400',
                      )}
                    >
                      {entry.severity}
                    </span>
                    <span className="min-w-0 flex-1 text-slate-400">
                      <strong className="text-slate-300">{entry.source}:</strong> {entry.message}
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>
        ) : null}

        {activeTab === 'pbx' ? (
          <div className="space-y-2.5">
            <div className="flex items-center justify-between rounded-xl border border-ink-700/70 bg-ink-900/60 px-3 py-2">
              <div>
                <p className="text-[11px] font-bold text-slate-200">PBX VoIP</p>
                <p className="text-[9.5px] text-slate-500">
                  Extensiones SIP para los teléfonos IP de la topología.
                </p>
              </div>
              <Toggle
                checked={services.pbx.enabled}
                onChange={(value) => updatePbx((current) => ({ ...current, enabled: value }))}
                tone="danger"
              />
            </div>

            <div className="space-y-1.5">
              {services.pbx.extensions.map((extension) => (
                <div
                  key={extension.id}
                  className="grid grid-cols-[70px_1fr_1fr_28px] items-center gap-1.5 rounded-xl border border-ink-700/70 bg-ink-900/60 p-2"
                >
                  <SmallInput
                    placeholder="100"
                    value={extension.number}
                    onChange={(event) =>
                      updatePbx((current) => ({
                        ...current,
                        extensions: current.extensions.map((entry) =>
                          entry.id === extension.id
                            ? { ...entry, number: event.target.value }
                            : entry,
                        ),
                      }))
                    }
                  />
                  <SmallInput
                    placeholder="Nombre"
                    value={extension.name}
                    onChange={(event) =>
                      updatePbx((current) => ({
                        ...current,
                        extensions: current.extensions.map((entry) =>
                          entry.id === extension.id ? { ...entry, name: event.target.value } : entry,
                        ),
                      }))
                    }
                  />
                  <SmallInput
                    placeholder="Password SIP"
                    value={extension.password}
                    onChange={(event) =>
                      updatePbx((current) => ({
                        ...current,
                        extensions: current.extensions.map((entry) =>
                          entry.id === extension.id
                            ? { ...entry, password: event.target.value }
                            : entry,
                        ),
                      }))
                    }
                  />
                  <button
                    type="button"
                    className="icon-btn h-6 w-6"
                    onClick={() =>
                      updatePbx((current) => ({
                        ...current,
                        extensions: current.extensions.filter((entry) => entry.id !== extension.id),
                      }))
                    }
                  >
                    <Trash2 size={10} />
                  </button>
                </div>
              ))}
              {services.pbx.extensions.length === 0 ? (
                <p className="rounded-xl border border-dashed border-ink-700 px-3 py-4 text-center text-[10px] text-slate-500">
                  Sin extensiones. Añade la primera para conectar teléfonos IP.
                </p>
              ) : null}
            </div>

            <Button
              variant="secondary"
              onClick={() =>
                updatePbx((current) => {
                  const number = nextSipExtension(current.extensions.map((entry) => entry.number));
                  const extension: SipExtension = {
                    id: `sip-${number}-${Math.random().toString(36).slice(2, 6)}`,
                    number,
                    name: `Extensión ${number}`,
                    password: `sip${number}`,
                  };
                  return { ...current, extensions: [...current.extensions, extension] };
                })
              }
            >
              <Plus size={12} />
              Añadir extensión
            </Button>
          </div>
        ) : null}
      </div>
    </div>
  );
}
