import { useMemo, useState, type CSSProperties } from 'react';
import {
  Cable,
  Check,
  Copy,
  ExternalLink,
  Network,
  Search,
  Stethoscope,
  Terminal,
} from 'lucide-react';
import {
  CABLE_STANDARDS,
  COMMAND_DICTIONARY,
  TROUBLESHOOTING,
} from '../../data/tutorials';
import { PROJECT } from '../../data/project';
import { Badge, Button, CopyButton, Input, Modal, cn } from '../ui/primitives';

type Tab = 'subnetting' | 'commands' | 'cabling' | 'troubleshooting';

const MASK_SHORTCUTS = [
  { cidr: '/24', mask: '255.255.255.0', total: 256, usable: 254, use: 'Casa / Oficina estándar (ej. 192.168.1.0/24)' },
  { cidr: '/25', mask: '255.255.255.128', total: 128, usable: 126, use: 'Departamento grande (mitad de un /24)' },
  { cidr: '/26', mask: '255.255.255.192', total: 64, usable: 62, use: 'Área mediana (Ventas, Wi-Fi piso)' },
  { cidr: '/27', mask: '255.255.255.224', total: 32, usable: 30, use: 'Oficina pequeña, VLAN Admin o Cámaras' },
  { cidr: '/28', mask: '255.255.255.240', total: 16, usable: 14, use: 'DMZ o red de servidores dedicados' },
  { cidr: '/29', mask: '255.255.255.248', total: 8, usable: 6, use: 'Bloque pequeño de IPs públicas o gestión' },
  { cidr: '/30', mask: '255.255.255.252', total: 4, usable: 2, use: 'Enlace punto a punto entre 2 Routers (WAN)' },
];

const WIRE_STYLE: Record<string, CSSProperties> = {
  'Blanco/Verde': {
    backgroundImage: 'repeating-linear-gradient(90deg, #f8fafc 0 4px, #22c55e 4px 8px)',
  },
  Verde: { backgroundColor: '#22c55e' },
  'Blanco/Naranja': {
    backgroundImage: 'repeating-linear-gradient(90deg, #f8fafc 0 4px, #f97316 4px 8px)',
  },
  Naranja: { backgroundColor: '#f97316' },
  Azul: { backgroundColor: '#3b82f6' },
  'Blanco/Azul': {
    backgroundImage: 'repeating-linear-gradient(90deg, #f8fafc 0 4px, #3b82f6 4px 8px)',
  },
  'Blanco/Marrón': {
    backgroundImage: 'repeating-linear-gradient(90deg, #f8fafc 0 4px, #92400e 4px 8px)',
  },
  Marrón: { backgroundColor: '#92400e' },
};

function Wire({ color }: { color: string }) {
  return (
    <span className="inline-flex items-center gap-2">
      <span
        className="h-2 w-7 rounded-full border border-white/20"
        style={WIRE_STYLE[color] ?? { backgroundColor: color }}
      />
      <span className="text-[10px] text-slate-400">{color}</span>
    </span>
  );
}

export function CheatsheetModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [tab, setTab] = useState<Tab>('subnetting');
  const [query, setQuery] = useState('');
  const [copiedAll, setCopiedAll] = useState(false);

  const term = query.trim().toLowerCase();

  const commands = useMemo(
    () =>
      COMMAND_DICTIONARY.filter((entry) =>
        [entry.task, entry.cisco, entry.linux, entry.mikrotik]
          .join(' ')
          .toLowerCase()
          .includes(term),
      ),
    [term],
  );

  const troubleshooting = useMemo(
    () =>
      TROUBLESHOOTING.filter((entry) =>
        [entry.symptom, entry.causes, entry.solution].join(' ').toLowerCase().includes(term),
      ),
    [term],
  );

  const cableRows = useMemo(
    () =>
      CABLE_STANDARDS.filter((row) =>
        [row.pin, row.t568a, row.t568b].join(' ').toLowerCase().includes(term),
      ),
    [term],
  );

  const allCommands = useMemo(
    () =>
      COMMAND_DICTIONARY.map(
        (entry) =>
          `${entry.task}\n  Cisco:    ${entry.cisco}\n  Linux:    ${entry.linux}\n  MikroTik: ${entry.mikrotik}`,
      ).join('\n\n'),
    [],
  );

  const copyAll = async () => {
    try {
      await navigator.clipboard.writeText(allCommands);
      setCopiedAll(true);
      setTimeout(() => setCopiedAll(false), 1600);
    } catch {
      setCopiedAll(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="xl"
      icon={Terminal}
      title="Cheatsheet y referencia rápida"
      subtitle="Comandos multi-vendor, estándares de cableado T568A/B y guía de troubleshooting."
      accent="brand"
      footer={
        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
          <span>
            {COMMAND_DICTIONARY.length} comandos · {CABLE_STANDARDS.length} pines ·{' '}
            {TROUBLESHOOTING.length} casos de troubleshooting
          </span>
          <div className="flex items-center gap-2">
            <Button variant="secondary" onClick={copyAll}>
              {copiedAll ? <Check size={13} /> : <Copy size={13} />}
              {copiedAll ? 'Copiado' : 'Copiar comandos'}
            </Button>
            <Button variant="ghost" onClick={onClose}>
              Cerrar
            </Button>
          </div>
        </div>
      }
    >
      <div className="space-y-4 p-5">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-1 rounded-lg border border-ink-700 bg-ink-900/70 p-0.5">
            {(
              [
                { id: 'subnetting' as Tab, label: 'IPs y Máscaras', icon: Network },
                { id: 'commands' as Tab, label: 'Comandos', icon: Terminal },
                { id: 'cabling' as Tab, label: 'Cableado', icon: Cable },
                { id: 'troubleshooting' as Tab, label: 'Troubleshooting', icon: Stethoscope },
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={cn(
                  'flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-[10.5px] font-semibold transition',
                  tab === item.id
                    ? 'bg-brand-500/15 text-brand-200 shadow-[inset_0_0_0_1px_rgba(6,182,212,0.25)]'
                    : 'text-slate-500 hover:text-slate-300',
                )}
              >
                <item.icon size={12} />
                {item.label}
              </button>
            ))}
          </div>
          <div className="relative w-full sm:w-64">
            <Search
              size={13}
              className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-500"
            />
            <Input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Buscar comando, cable o síntoma…"
              className="py-1.5 pl-8 text-xs"
            />
          </div>
        </div>

        {tab === 'subnetting' ? (
          <div className="space-y-4">
            {/* Reglas de oro explicadas sin tecnicismos */}
            <div className="grid gap-2.5 md:grid-cols-2">
              <div className="rounded border border-ink-700 bg-ink-850 p-3">
                <p className="text-xs font-semibold text-white">
                  ¿Por qué NO se usan la primera ni la última IP?
                </p>
                <p className="mt-1.5 text-[11px] leading-relaxed text-zinc-400">
                  En cualquier subred (por ejemplo <code className="font-mono text-brand-400">192.168.1.0/24</code>)
                  siempre se reservan <strong>2 direcciones</strong>:
                </p>
                <ul className="mt-1.5 space-y-1 text-[11px] text-zinc-300">
                  <li>
                    • <strong>Primera IP (<code className="font-mono text-yellow-400">.0</code>) — ID de Red:</strong>{' '}
                    identifica al grupo completo en las tablas de ruteo; no puede asignarse a una PC.
                  </li>
                  <li>
                    • <strong>Última IP (<code className="font-mono text-yellow-400">.255</code>) — Broadcast:</strong>{' '}
                    sirve para enviar un mensaje a <em>todos</em> los equipos de la subred a la vez (como ARP/DHCP).
                  </li>
                  <li>
                    • Por eso siempre ves <code className="font-mono text-green-400">2^n - 2</code> hosts útiles (de{' '}
                    <code className="font-mono">.1</code> a <code className="font-mono">.254</code>).
                  </li>
                </ul>
              </div>

              <div className="rounded border border-ink-700 bg-ink-850 p-3">
                <p className="text-xs font-semibold text-white">
                  Default Gateway, APIPA y VLANs (Tips rápidos)
                </p>
                <ul className="mt-1.5 space-y-1.5 text-[11px] leading-snug text-zinc-300">
                  <li>
                    • <strong>Default Gateway:</strong> normalmente es la primera IP útil (ej.{' '}
                    <code className="font-mono text-brand-400">192.168.1.1</code>). Es la IP del Router. Sin él, una PC
                    solo puede hablar con equipos de su <em>misma subred</em>.
                  </li>
                  <li>
                    • <strong>APIPA (<code className="font-mono text-yellow-400">169.254.x.x</code>):</strong> significa
                    que la PC pidió IP por DHCP pero ningún servidor respondió.
                  </li>
                  <li>
                    • <strong>VLAN Access vs Trunk:</strong> puertos a PCs/impresoras van en{' '}
                    <code className="font-mono">access</code> (1 VLAN); cables entre Switches o hacia el Router van en{' '}
                    <code className="font-mono">trunk</code> (transportan varias VLANs).
                  </li>
                </ul>
              </div>
            </div>

            {/* Tabla de atajos de máscaras */}
            <div className="overflow-hidden rounded border border-ink-700">
              <div className="border-b border-ink-700 bg-ink-900 px-3 py-2 text-[11px] font-semibold text-white">
                Atajos rápidos de Máscaras CIDR más usadas
              </div>
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left text-[11px]">
                  <thead className="border-b border-ink-700 bg-ink-950 text-[10px] uppercase tracking-wider text-zinc-500">
                    <tr>
                      <th className="px-3 py-2">CIDR</th>
                      <th className="px-3 py-2">Máscara Decimal</th>
                      <th className="px-3 py-2">Hosts útiles</th>
                      <th className="px-3 py-2">Uso típico</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-ink-700">
                    {MASK_SHORTCUTS.map((row) => (
                      <tr key={row.cidr} className="bg-ink-850/40">
                        <td className="px-3 py-1.5 font-mono font-semibold text-brand-400">{row.cidr}</td>
                        <td className="px-3 py-1.5 font-mono text-zinc-200">{row.mask}</td>
                        <td className="px-3 py-1.5 font-mono text-green-400">
                          {row.usable} <span className="text-zinc-500">({row.total} - 2)</span>
                        </td>
                        <td className="px-3 py-1.5 text-zinc-400">{row.use}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Puertos más comunes */}
            <div className="rounded border border-ink-700 bg-ink-850 p-3">
              <p className="text-[10.5px] font-semibold uppercase tracking-wider text-zinc-500">
                Puertos TCP/UDP más comunes en servidores
              </p>
              <div className="mt-2 flex flex-wrap gap-1.5 font-mono text-[10px]">
                {[
                  '21 FTP',
                  '22 SSH/SFTP',
                  '25 SMTP',
                  '53 DNS',
                  '80 HTTP',
                  '143 IMAP',
                  '443 HTTPS',
                  '445 SMB/NAS',
                  '3306 MySQL',
                  '5432 PostgreSQL',
                  '8006 Proxmox',
                  '8088 Omada SDN',
                ].map((port) => (
                  <span
                    key={port}
                    className="rounded border border-ink-600 bg-ink-900 px-2 py-0.5 text-zinc-300"
                  >
                    {port}
                  </span>
                ))}
              </div>
            </div>
          </div>
        ) : null}

        {tab === 'commands' ? (
          <div className="overflow-hidden rounded-xl border border-ink-700/70">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[760px] border-collapse text-left">
                <thead className="bg-ink-950/80 text-[9.5px] uppercase tracking-[0.12em] text-slate-500">
                  <tr>
                    <th className="px-3 py-2 font-semibold">Tarea</th>
                    <th className="px-3 py-2 font-semibold">Cisco IOS</th>
                    <th className="px-3 py-2 font-semibold">Linux</th>
                    <th className="px-3 py-2 font-semibold">MikroTik</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-ink-700/60">
                  {commands.map((entry) => (
                    <tr key={entry.task} className="bg-ink-900/40 transition hover:bg-ink-850/70">
                      <td className="px-3 py-2 text-[10.5px] font-semibold text-slate-300">
                        {entry.task}
                      </td>
                      {[entry.cisco, entry.linux, entry.mikrotik].map((command, index) => (
                        <td key={`${entry.task}-${index}`} className="px-3 py-2">
                          <div className="flex items-center gap-1.5">
                            <code className="min-w-0 flex-1 truncate rounded bg-ink-950/80 px-1.5 py-1 font-mono text-[10px] text-emerald-200/90">
                              {command}
                            </code>
                            <CopyButton value={command} label="" />
                          </div>
                        </td>
                      ))}
                    </tr>
                  ))}
                  {commands.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="px-3 py-6 text-center text-xs text-slate-500">
                        Sin resultados para “{query}”.
                      </td>
                    </tr>
                  ) : null}
                </tbody>
              </table>
            </div>
            <div className="flex items-center justify-between border-t border-ink-700/60 bg-ink-950/50 px-3 py-2 text-[10px] text-slate-500">
              <span>{commands.length} comandos mostrados</span>
              <span className="flex items-center gap-1">
                Referencia oficial Cisco IOS / iproute2 / RouterOS
              </span>
            </div>
          </div>
        ) : null}

        {tab === 'cabling' ? (
          <div className="grid gap-4 lg:grid-cols-[1fr_300px]">
            <div className="overflow-hidden rounded-xl border border-ink-700/70">
              <table className="w-full border-collapse text-left">
                <thead className="bg-ink-950/80 text-[9.5px] uppercase tracking-[0.12em] text-slate-500">
                  <tr>
                    <th className="px-3 py-2 font-semibold">Pin</th>
                    <th className="px-3 py-2 font-semibold">T568A</th>
                    <th className="px-3 py-2 font-semibold">T568B</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-ink-700/60">
                  {cableRows.map((row) => (
                    <tr key={row.pin} className="bg-ink-900/40">
                      <td className="px-3 py-2 font-mono text-[11px] font-bold text-brand-300">
                        {row.pin}
                      </td>
                      <td className="px-3 py-2">
                        <Wire color={row.t568a} />
                      </td>
                      <td className="px-3 py-2">
                        <Wire color={row.t568b} />
                      </td>
                    </tr>
                  ))}
                  {cableRows.length === 0 ? (
                    <tr>
                      <td colSpan={3} className="px-3 py-6 text-center text-xs text-slate-500">
                        Sin resultados para “{query}”.
                      </td>
                    </tr>
                  ) : null}
                </tbody>
              </table>
            </div>
            <div className="space-y-2.5">
              <div className="rounded-xl border border-brand-500/25 bg-brand-500/5 p-3">
                <p className="flex items-center gap-1.5 text-[11px] font-bold text-brand-200">
                  <Cable size={13} />
                  Reglas del cableado estructurado
                </p>
                <ul className="mt-2 space-y-1.5 text-[10.5px] leading-snug text-slate-400">
                  <li>· Cat6: canal máximo de 100 m (90 m permanente + 10 m de patch cords).</li>
                  <li>· T568A y T568B deben usarse de forma consistente en ambos extremos.</li>
                  <li>· Cable directo: mismo estándar en ambos extremos.</li>
                  <li>· Cable cruzado: T568A en un extremo y T568B en el otro.</li>
                  <li>· Fibra óptica para distancias superiores a 100 m o entre edificios.</li>
                  <li>· El pin 1-2 y 3-6 transportan datos en 10/100BASE-TX.</li>
                </ul>
              </div>
              <div className="rounded-xl border border-ink-700/60 bg-ink-900/50 p-3">
                <p className="text-[11px] font-bold text-slate-200">Categorías soportadas</p>
                <div className="mt-2 space-y-1.5 text-[10px] text-slate-500">
                  <div className="flex items-center justify-between">
                    <span>Cat5e</span>
                    <Badge tone="neutral">1 Gbps · 100 m</Badge>
                  </div>
                  <div className="flex items-center justify-between">
                    <span>Cat6</span>
                    <Badge tone="brand">1–10 Gbps · 100 m</Badge>
                  </div>
                  <div className="flex items-center justify-between">
                    <span>Cat6a</span>
                    <Badge tone="ok">10 Gbps · 100 m</Badge>
                  </div>
                  <div className="flex items-center justify-between">
                    <span>Fibra OM3/OM4</span>
                    <Badge tone="violet">10–100 Gbps</Badge>
                  </div>
                </div>
              </div>
            </div>
          </div>
        ) : null}

        {tab === 'troubleshooting' ? (
          <div className="grid gap-2.5 sm:grid-cols-2">
            {troubleshooting.map((entry) => (
              <div
                key={entry.symptom}
                className="rounded-xl border border-ink-700/70 bg-ink-900/60 p-3"
              >
                <p className="flex items-center gap-1.5 text-[11.5px] font-bold text-amber-300">
                  <Stethoscope size={13} />
                  {entry.symptom}
                </p>
                <div className="mt-2 space-y-1.5 text-[10.5px] leading-snug">
                  <p className="text-slate-400">
                    <span className="font-semibold text-slate-300">Causas: </span>
                    {entry.causes}
                  </p>
                  <p className="text-slate-400">
                    <span className="font-semibold text-emerald-300">Solución: </span>
                    {entry.solution}
                  </p>
                </div>
              </div>
            ))}
            {troubleshooting.length === 0 ? (
              <p className="col-span-full rounded-xl border border-dashed border-ink-700 px-3 py-6 text-center text-xs text-slate-500">
                Sin resultados para “{query}”.
              </p>
            ) : null}
          </div>
        ) : null}

        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-ink-700/60 bg-ink-950/50 px-3 py-2 text-[10px] text-slate-500">
          <span>
            Referencia creada por {PROJECT.author} para el modo Academia de {PROJECT.name}.
          </span>
          <a
            href={PROJECT.repo}
            target="_blank"
            rel="noreferrer"
            className="flex items-center gap-1 font-semibold text-brand-400 hover:text-brand-300"
          >
            Documentación y ejemplos
            <ExternalLink size={10} />
          </a>
        </div>
      </div>
    </Modal>
  );
}
