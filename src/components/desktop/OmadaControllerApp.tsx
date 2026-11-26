import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Plus,
  Radio,
  RefreshCw,
  ShieldCheck,
  Wifi,
} from 'lucide-react';
import type { Device } from '../../types/network';
import { DEVICE_META, primaryInterface } from '../../engine/deviceFactory';
import { simulatePacket } from '../../engine/packetEngine';
import { findDeviceByIp } from '../../engine/servicesEngine';
import { useNetworkStore } from '../../store/useNetworkStore';
import { DeviceIcon } from '../DeviceIcon';
import { Badge, Button, SmallInput, Toggle, cn } from '../ui/primitives';

interface SsidEntry {
  id: string;
  name: string;
  vlan: number;
  band: string;
  security: string;
  enabled: boolean;
}

export function OmadaControllerApp({ device }: { device: Device }) {
  const devices = useNetworkStore((s) => s.devices);
  const links = useNetworkStore((s) => s.links);
  const recordPacketResult = useNetworkStore((s) => s.recordPacketResult);

  const controllers = useMemo(
    () => devices.filter((d) => d.type === 'omada-controller'),
    [devices],
  );
  const defaultCtrl = controllers[0];
  const defaultIp = defaultCtrl ? primaryInterface(defaultCtrl)?.ip ?? '' : '';

  const [controllerHost, setControllerHost] = useState(
    device.type === 'omada-controller' ? primaryInterface(device)?.ip ?? '127.0.0.1' : defaultIp,
  );
  const [connectedCtrlId, setConnectedCtrlId] = useState<string | null>(
    device.type === 'omada-controller' ? device.id : null,
  );
  const [connError, setConnError] = useState<string | null>(null);
  const [connInfo, setConnInfo] = useState<string | null>(
    device.type === 'omada-controller' ? 'Sesión local en Omada OC200' : null,
  );
  const [adoptedIds, setAdoptedIds] = useState<Record<string, boolean>>({});
  const [tab, setTab] = useState<'devices' | 'wlans' | 'clients'>('devices');
  const [ssids, setSsids] = useState<SsidEntry[]>([
    { id: 'ssid-1', name: 'Corporativo-5G', vlan: 10, band: '2.4G / 5G', security: 'WPA3-Personal', enabled: true },
    { id: 'ssid-2', name: 'Invitados-Guest', vlan: 20, band: '2.4G / 5G', security: 'Portal Cautivo', enabled: true },
  ]);
  const [newSsid, setNewSsid] = useState('');
  const [newSsidVlan, setNewSsidVlan] = useState('30');

  const managedDevices = useMemo(
    () =>
      devices.filter((d) =>
        ['omada-eap', 'access-point', 'switch-poe', 'switch-l2', 'switch-l3', 'load-balancer', 'wifi-repeater'].includes(
          d.type,
        ),
      ),
    [devices],
  );

  const wifiClients = useMemo(
    () => devices.filter((d) => ['laptop', 'smartphone', 'wifi-repeater'].includes(d.type)),
    [devices],
  );

  const connectToController = (targetIp?: string) => {
    const ip = (targetIp ?? controllerHost).trim();
    if (targetIp) setControllerHost(targetIp);
    setConnError(null);
    setConnInfo(null);

    const target = ip ? findDeviceByIp(devices, ip) : controllers[0];
    if (!target) {
      setConnectedCtrlId(null);
      setConnError(
        'No se encontró ninguna Controladora Omada OC200 con esa IP. Agrega una "Omada OC200" al lienzo y asígnale una IP.',
      );
      return;
    }

    if (target.id === device.id) {
      setConnectedCtrlId(target.id);
      setConnInfo(`Conectado localmente a ${target.name} (Omada SDN Controller)`);
      return;
    }

    const port = target.config.services.http.port || 8088;
    const pkt = simulatePacket(device.id, target.id, devices, links, {
      protocol: 'TCP',
      port,
      serviceLabel: 'Omada-SDN',
      respectPacketLoss: true,
    });
    recordPacketResult(pkt);

    if (!pkt.success) {
      setConnectedCtrlId(null);
      setConnError(pkt.diagnosis ?? 'No se pudo alcanzar la controladora Omada SDN.');
      return;
    }

    setConnectedCtrlId(target.id);
    setConnInfo(`Conectado a ${target.name} (${ip}:${port}) · RTT ${pkt.rttMs ?? 1} ms`);
  };

  const activeController = connectedCtrlId
    ? devices.find((d) => d.id === connectedCtrlId) ?? null
    : null;

  const isSoftwareControllerMode = !controllers.length && device.type === 'server';
  const showDashboard = Boolean(activeController) || isSoftwareControllerMode;

  return (
    <div className="flex h-full flex-col overflow-y-auto p-4">
      <div className="flex flex-wrap items-start justify-between gap-2 border-b border-ink-700 pb-3">
        <div>
          <h2 className="flex items-center gap-2 text-sm font-semibold text-white">
            <Radio size={15} className="text-brand-500" />
            TP-Link Omada SDN Controller — GUI
          </h2>
          <p className="mt-0.5 text-[11px] text-zinc-500">
            Administra APs Omada EAP, Switches PoE, Balanceadores y SSIDs desde el navegador de cualquier PC o Servidor.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {controllers.map((ctrl) => {
            const ip = primaryInterface(ctrl)?.ip ?? '';
            return (
              <button
                key={ctrl.id}
                type="button"
                onClick={() => connectToController(ip)}
                className="rounded border border-brand-500/40 bg-brand-500/10 px-2 py-1 font-mono text-[10px] text-brand-300 hover:bg-brand-500/20"
              >
                {ctrl.name} ({ip || 'sin IP'})
              </button>
            );
          })}
        </div>
      </div>

      {/* Barra de conexión a la controladora */}
      <div className="mt-3 flex flex-wrap items-center gap-2 rounded border border-ink-700 bg-ink-850 p-2.5">
        <span className="text-[11px] font-medium text-zinc-400">IP Controladora Omada:</span>
        <div className="w-44">
          <SmallInput
            value={controllerHost}
            onChange={(e) => setControllerHost(e.target.value)}
            placeholder="192.168.10.50"
          />
        </div>
        <Button variant="primary" onClick={() => connectToController()}>
          <RefreshCw size={12} />
          Conectar GUI
        </Button>
        {connInfo ? (
          <span className="ml-auto flex items-center gap-1 text-[10.5px] text-green-500">
            <CheckCircle2 size={12} />
            {connInfo}
          </span>
        ) : null}
      </div>

      {connError ? (
        <div className="mt-3 flex items-start gap-2 rounded border border-red-500/40 bg-red-500/10 px-3 py-2.5 text-[11px] text-red-300">
          <AlertTriangle size={14} className="mt-0.5 shrink-0" />
          <span>{connError}</span>
        </div>
      ) : null}

      {!showDashboard ? (
        <div className="mt-6 flex flex-1 flex-col items-center justify-center rounded border border-dashed border-ink-700 p-6 text-center">
          <Radio size={26} className="text-zinc-600" />
          <p className="mt-2 text-xs font-semibold text-zinc-300">
            Conéctate a una Controladora Omada OC200 en tu red
          </p>
          <p className="mt-1 max-w-md text-[11px] text-zinc-500">
            Agrega una <strong>Omada OC200</strong> al lienzo, asígnale una IP en tu red y pulsa{' '}
            <strong>Conectar GUI</strong> para adoptar y administrar tus APs Omada EAP y switches.
          </p>
        </div>
      ) : (
        <div className="mt-3 space-y-3">
          {/* KPIs estilo Omada SDN */}
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <div className="rounded border border-ink-700 bg-ink-850 px-3 py-2">
              <p className="text-[10px] uppercase tracking-wider text-zinc-500">Controladora</p>
              <p className="mt-0.5 truncate text-xs font-semibold text-green-500">
                {activeController?.name ?? `${device.name} (Software)`} · Online
              </p>
            </div>
            <div className="rounded border border-ink-700 bg-ink-850 px-3 py-2">
              <p className="text-[10px] uppercase tracking-wider text-zinc-500">Equipos SDN</p>
              <p className="mt-0.5 font-mono text-sm font-bold text-white">{managedDevices.length}</p>
            </div>
            <div className="rounded border border-ink-700 bg-ink-850 px-3 py-2">
              <p className="text-[10px] uppercase tracking-wider text-zinc-500">Clientes Wi-Fi</p>
              <p className="mt-0.5 font-mono text-sm font-bold text-brand-400">{wifiClients.length}</p>
            </div>
            <div className="rounded border border-ink-700 bg-ink-850 px-3 py-2">
              <p className="text-[10px] uppercase tracking-wider text-zinc-500">SSIDs activos</p>
              <p className="mt-0.5 font-mono text-sm font-bold text-green-400">
                {ssids.filter((s) => s.enabled).length} / {ssids.length}
              </p>
            </div>
          </div>

          {/* Sub-pestañas Omada */}
          <div className="flex border-b border-ink-700">
            {(
              [
                { id: 'devices' as const, label: `Dispositivos (${managedDevices.length})` },
                { id: 'wlans' as const, label: `Redes Wi-Fi / SSIDs (${ssids.length})` },
                { id: 'clients' as const, label: `Clientes (${wifiClients.length})` },
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={cn(
                  'border-b-2 px-3 py-1.5 text-[11px] font-medium transition',
                  tab === item.id
                    ? 'border-brand-500 text-white'
                    : 'border-transparent text-zinc-500 hover:text-zinc-300',
                )}
              >
                {item.label}
              </button>
            ))}
          </div>

          {tab === 'devices' ? (
            <div className="overflow-x-auto rounded border border-ink-700">
              {managedDevices.length === 0 ? (
                <p className="p-4 text-center text-xs text-zinc-500">
                  No hay APs Omada EAP, Switches PoE ni Balanceadores en el lienzo todavía.
                </p>
              ) : (
                <table className="w-full border-collapse text-left text-[11px]">
                  <thead className="border-b border-ink-700 bg-ink-900 text-[10px] uppercase tracking-wider text-zinc-500">
                    <tr>
                      <th className="px-3 py-2">Dispositivo</th>
                      <th className="px-2 py-2">Modelo</th>
                      <th className="px-2 py-2">Dirección IP</th>
                      <th className="px-2 py-2">Estado SDN</th>
                      <th className="px-3 py-2 text-right">Acción</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-ink-700">
                    {managedDevices.map((item) => {
                      const adopted = adoptedIds[item.id] ?? item.type === 'omada-eap';
                      const ip = primaryInterface(item)?.ip ?? 'Sin IP';
                      return (
                        <tr key={item.id} className="bg-ink-850/50">
                          <td className="flex items-center gap-2 px-3 py-2 font-medium text-white">
                            <DeviceIcon type={item.type} size={15} className="text-zinc-300" />
                            {item.name}
                          </td>
                          <td className="px-2 py-2 text-zinc-400">{DEVICE_META[item.type].short}</td>
                          <td className="px-2 py-2 font-mono text-zinc-300">{ip}</td>
                          <td className="px-2 py-2">
                            <Badge tone={adopted ? 'ok' : 'warn'}>
                              {adopted ? 'Adoptado' : 'Pendiente'}
                            </Badge>
                          </td>
                          <td className="px-3 py-2 text-right">
                            <Button
                              variant={adopted ? 'ghost' : 'primary'}
                              onClick={() =>
                                setAdoptedIds((prev) => ({ ...prev, [item.id]: !adopted }))
                              }
                            >
                              {adopted ? 'Olvidar' : 'Adoptar'}
                            </Button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}
            </div>
          ) : null}

          {tab === 'wlans' ? (
            <div className="space-y-2">
              {ssids.map((s) => (
                <div
                  key={s.id}
                  className="flex items-center justify-between gap-2 rounded border border-ink-700 bg-ink-850 px-3 py-2"
                >
                  <div className="flex items-center gap-2.5">
                    <Wifi size={14} className={s.enabled ? 'text-brand-500' : 'text-zinc-600'} />
                    <div>
                      <p className="text-xs font-semibold text-white">{s.name}</p>
                      <p className="font-mono text-[10px] text-zinc-500">
                        VLAN {s.vlan} · {s.band} · {s.security}
                      </p>
                    </div>
                  </div>
                  <Toggle
                    checked={s.enabled}
                    onChange={(val) =>
                      setSsids((prev) => prev.map((x) => (x.id === s.id ? { ...x, enabled: val } : x)))
                    }
                    tone="ok"
                  />
                </div>
              ))}
              <div className="flex items-center gap-2 pt-1">
                <SmallInput
                  placeholder="Nuevo SSID (ej. Oficina-WiFi)"
                  value={newSsid}
                  onChange={(e) => setNewSsid(e.target.value)}
                />
                <div className="w-24">
                  <SmallInput
                    type="number"
                    placeholder="VLAN"
                    value={newSsidVlan}
                    onChange={(e) => setNewSsidVlan(e.target.value)}
                  />
                </div>
                <Button
                  variant="secondary"
                  onClick={() => {
                    if (!newSsid.trim()) return;
                    setSsids((prev) => [
                      ...prev,
                      {
                        id: `ssid-${Date.now().toString(36)}`,
                        name: newSsid.trim(),
                        vlan: Number(newSsidVlan) || 1,
                        band: '2.4G / 5G',
                        security: 'WPA2/WPA3',
                        enabled: true,
                      },
                    ]);
                    setNewSsid('');
                  }}
                >
                  <Plus size={12} />
                  Crear SSID
                </Button>
              </div>
            </div>
          ) : null}

          {tab === 'clients' ? (
            <div className="space-y-1.5">
              {wifiClients.length === 0 ? (
                <p className="rounded border border-dashed border-ink-700 p-4 text-center text-xs text-zinc-500">
                  No hay Laptops, Móviles Wi-Fi ni Repetidores en el lienzo.
                </p>
              ) : (
                wifiClients.map((client) => {
                  const iface = primaryInterface(client);
                  return (
                    <div
                      key={client.id}
                      className="flex items-center justify-between rounded border border-ink-700 bg-ink-850 px-3 py-2 text-[11px]"
                    >
                      <div className="flex items-center gap-2">
                        <DeviceIcon type={client.type} size={15} className="text-zinc-300" />
                        <span className="font-medium text-white">{client.name}</span>
                      </div>
                      <span className="font-mono text-zinc-400">{iface?.ip ?? 'Sin IP'}</span>
                      <span className="font-mono text-[10px] text-zinc-500">{iface?.mac}</span>
                    </div>
                  );
                })
              )}
            </div>
          ) : null}

          <div className="flex items-center gap-2 rounded border border-ink-700 bg-ink-900 px-3 py-2 text-[10.5px] text-zinc-500">
            <ShieldCheck size={13} className="shrink-0 text-brand-500" />
            <span>
              En redes reales, <strong>Omada OC200</strong> se conecta al Switch PoE y los administradores acceden a esta GUI desde una PC o Servidor por el puerto 8088/8043.
            </span>
          </div>
        </div>
      )}
    </div>
  );
}
