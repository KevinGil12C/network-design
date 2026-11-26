import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Database,
  Download,
  FileCode2,
  FolderOpen,
  Inbox,
  Mail,
  Play,
  RefreshCw,
  Send,
  Upload,
} from 'lucide-react';
import type { Device, MailMessage, SharedFile } from '../../types/network';
import { isServerLike, primaryInterface } from '../../engine/deviceFactory';
import {
  DB_ENGINE_META,
  connectFileServer,
  downloadSharedFile,
  fetchMailbox,
  queryDatabase,
  sendMailMessage,
  uploadSharedFile,
  type DbQueryResult,
  type FileActionResult,
  type MailActionResult,
} from '../../engine/servicesEngine';
import { useNetworkStore } from '../../store/useNetworkStore';
import { Badge, Button, Field, Input, SmallInput, Textarea, cn } from '../ui/primitives';

// ============================================================================
// CLIENTE SQL (MySQL / PostgreSQL / SQL Server)
// ============================================================================

export function DbClientApp({ device }: { device: Device }) {
  const devices = useNetworkStore((s) => s.devices);
  const recordPacketResult = useNetworkStore((s) => s.recordPacketResult);

  const dbServers = useMemo(
    () => devices.filter((d) => isServerLike(d) && d.config.services.database.enabled),
    [devices],
  );
  const firstServer = dbServers[0];
  const firstIp = firstServer ? primaryInterface(firstServer)?.ip ?? '' : '';

  const [host, setHost] = useState(firstIp || '192.168.10.20');
  const [port, setPort] = useState(String(firstServer?.config.services.database.port ?? 3306));
  const [username, setUsername] = useState(firstServer?.config.services.database.username ?? 'root');
  const [password, setPassword] = useState(firstServer?.config.services.database.password ?? 'admin123');
  const [database, setDatabase] = useState(
    firstServer?.config.services.database.databases[0] ?? 'inventario_db',
  );
  const [query, setQuery] = useState('SELECT * FROM usuarios;');
  const [result, setResult] = useState<DbQueryResult | null>(null);

  const runQuery = (overrideSql?: string) => {
    const sqlToRun = overrideSql ?? query;
    if (overrideSql) setQuery(overrideSql);
    const state = useNetworkStore.getState();
    const current = state.devices.find((d) => d.id === device.id) ?? device;
    const res = queryDatabase(current, state.devices, state.links, {
      host,
      port: Number(port) || 3306,
      username,
      password,
      database,
      query: sqlToRun,
    });
    if (res.packetResult) {
      recordPacketResult(res.packetResult);
    }
    setResult(res);
  };

  const quickQueries = [
    'SHOW DATABASES;',
    'SHOW TABLES;',
    'SELECT * FROM usuarios;',
    'SELECT * FROM productos;',
    'SELECT * FROM ventas;',
    'SELECT VERSION();',
  ];

  return (
    <div className="flex h-full flex-col overflow-y-auto p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="flex items-center gap-2 text-sm font-bold text-white">
            <Database size={16} className="text-emerald-400" />
            Cliente de Bases de Datos SQL
          </h2>
          <p className="mt-0.5 text-[11px] text-slate-500">
            Conecta con servidores MySQL / PostgreSQL / SQL Server validando subredes, gateway, firewall y whitelist.
          </p>
        </div>
        {dbServers.length > 0 ? (
          <div className="flex flex-wrap gap-1">
            {dbServers.map((srv) => {
              const ip = primaryInterface(srv)?.ip ?? '';
              const db = srv.config.services.database;
              return (
                <button
                  key={srv.id}
                  type="button"
                  onClick={() => {
                    setHost(ip);
                    setPort(String(db.port));
                    setUsername(db.username);
                    setPassword(db.password);
                    setDatabase(db.databases[0] ?? '');
                  }}
                  className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2 py-1 text-[9.5px] font-semibold text-emerald-300 hover:bg-emerald-500/20"
                >
                  {srv.name} ({DB_ENGINE_META[db.engine].label} · {ip}:{db.port})
                </button>
              );
            })}
          </div>
        ) : null}
      </div>

      <div className="mt-3 grid grid-cols-2 gap-2 rounded-xl border border-ink-700/70 bg-ink-900/60 p-3 sm:grid-cols-5">
        <Field label="Host / IP">
          <SmallInput value={host} onChange={(e) => setHost(e.target.value)} placeholder="192.168.10.20" />
        </Field>
        <Field label="Puerto">
          <SmallInput type="number" value={port} onChange={(e) => setPort(e.target.value)} placeholder="3306" />
        </Field>
        <Field label="Usuario">
          <SmallInput value={username} onChange={(e) => setUsername(e.target.value)} placeholder="root" />
        </Field>
        <Field label="Contraseña">
          <SmallInput type="password" value={password} onChange={(e) => setPassword(e.target.value)} />
        </Field>
        <Field label="Base de datos">
          <SmallInput value={database} onChange={(e) => setDatabase(e.target.value)} placeholder="inventario_db" />
        </Field>
      </div>

      <div className="mt-3 rounded-xl border border-ink-700/70 bg-ink-900/60 p-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-[10px] font-bold uppercase tracking-[0.14em] text-slate-400">
            Consulta SQL
          </span>
          <div className="flex flex-wrap gap-1">
            {quickQueries.map((q) => (
              <button
                key={q}
                type="button"
                onClick={() => runQuery(q)}
                className="rounded border border-ink-600 bg-ink-950/70 px-1.5 py-0.5 font-mono text-[9px] text-slate-300 hover:border-brand-500/50 hover:text-brand-200"
              >
                {q}
              </button>
            ))}
          </div>
        </div>
        <div className="mt-2 flex gap-2">
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') runQuery();
            }}
            className="font-mono text-xs"
            placeholder="SELECT * FROM usuarios;"
          />
          <Button variant="primary" onClick={() => runQuery()}>
            <Play size={13} />
            Ejecutar
          </Button>
        </div>
      </div>

      {result ? (
        <div
          className={cn(
            'mt-3 rounded-xl border p-3',
            result.success
              ? 'border-emerald-500/30 bg-emerald-500/5'
              : 'border-red-500/30 bg-red-500/5',
          )}
        >
          <div className="flex items-start gap-2">
            {result.success ? (
              <CheckCircle2 size={15} className="mt-0.5 shrink-0 text-emerald-400" />
            ) : (
              <AlertTriangle size={15} className="mt-0.5 shrink-0 text-red-400" />
            )}
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <p className={cn('text-xs font-bold', result.success ? 'text-emerald-200' : 'text-red-200')}>
                  {result.success ? 'Conexión y consulta exitosas' : result.errorCode ?? 'Error de conexión SQL'}
                </p>
                {result.ip ? <Badge tone="neutral">{result.ip}:{port}</Badge> : null}
              </div>
              <p className="mt-0.5 text-[11px] text-slate-300">{result.message}</p>
            </div>
          </div>

          {result.success && result.columns && result.rows ? (
            <div className="mt-3 overflow-x-auto rounded-lg border border-ink-700/70 bg-ink-950/80">
              <table className="w-full border-collapse text-left font-mono text-[10.5px]">
                <thead>
                  <tr className="border-b border-ink-700 bg-ink-900/90 text-brand-300">
                    {result.columns.map((col) => (
                      <th key={col} className="px-2.5 py-1.5 font-semibold">
                        {col}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {result.rows.map((row, idx) => (
                    <tr key={idx} className="border-b border-ink-800/70 text-slate-300 last:border-0">
                      {row.map((cell, cIdx) => (
                        <td key={cIdx} className="px-2.5 py-1.5">
                          {cell}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

// ============================================================================
// CLIENTE DE CORREO ELECTRÓNICO (SMTP / IMAP)
// ============================================================================

export function MailClientApp({ device }: { device: Device }) {
  const devices = useNetworkStore((s) => s.devices);
  const updateDevice = useNetworkStore((s) => s.updateDevice);
  const recordPacketResult = useNetworkStore((s) => s.recordPacketResult);

  const allAccounts = useMemo(() => {
    const list: Array<{ server: Device; address: string; password: string; name: string }> = [];
    for (const d of devices) {
      if (!isServerLike(d) || !d.config.services.mail.enabled) continue;
      for (const acc of d.config.services.mail.accounts) {
        list.push({ server: d, address: acc.address, password: acc.password, name: acc.name });
      }
    }
    return list;
  }, [devices]);

  const [email, setEmail] = useState(allAccounts[0]?.address ?? 'admin@empresa.local');
  const [password, setPassword] = useState(allAccounts[0]?.password ?? 'mail123');
  const [view, setView] = useState<'inbox' | 'sent' | 'compose'>('inbox');
  const [to, setTo] = useState(allAccounts[1]?.address ?? 'soporte@empresa.local');
  const [subject, setSubject] = useState('Prueba de conectividad SMTP');
  const [body, setBody] = useState(`Hola,\nCorreo enviado desde ${device.name} a través de la red simulada.`);
  const [status, setStatus] = useState<MailActionResult | null>(null);
  const [inbox, setInbox] = useState<MailMessage[]>([]);
  const [sent, setSent] = useState<MailMessage[]>([]);

  const syncMailbox = (overrideEmail?: string, overridePassword?: string) => {
    const state = useNetworkStore.getState();
    const current = state.devices.find((d) => d.id === device.id) ?? device;
    const res = fetchMailbox(current, state.devices, state.links, {
      email: overrideEmail ?? email,
      password: overridePassword ?? password,
    });
    if (res.packetResult) recordPacketResult(res.packetResult);
    setStatus(res);
    if (res.success) {
      setInbox(res.inbox ?? []);
      setSent(res.sent ?? []);
    }
  };

  const handleSend = () => {
    const state = useNetworkStore.getState();
    const current = state.devices.find((d) => d.id === device.id) ?? device;
    const res = sendMailMessage(current, state.devices, state.links, {
      from: email,
      to,
      subject,
      body,
    });
    if (res.packetResult) recordPacketResult(res.packetResult);
    setStatus(res);
    if (res.success && res.serverId && res.mailMessage) {
      const msg = res.mailMessage;
      updateDevice(res.serverId, (srv) => ({
        ...srv,
        config: {
          ...srv.config,
          services: {
            ...srv.config.services,
            mail: {
              ...srv.config.services.mail,
              messages: [msg, ...srv.config.services.mail.messages],
            },
          },
        },
      }));
      setSent((prev) => [msg, ...prev]);
      setSubject('');
      setBody('');
      setView('sent');
    }
  };

  return (
    <div className="flex h-full flex-col overflow-y-auto p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="flex items-center gap-2 text-sm font-bold text-white">
            <Mail size={16} className="text-brand-400" />
            Cliente de Correo Corporativo (SMTP / IMAP)
          </h2>
          <p className="mt-0.5 text-[11px] text-slate-500">
            Envía y recibe correos reales entre PCs usando resolución DNS (MX/A) y puertos 25/143.
          </p>
        </div>
        {allAccounts.length > 0 ? (
          <div className="flex flex-wrap gap-1">
            {allAccounts.slice(0, 4).map((acc) => (
              <button
                key={acc.address}
                type="button"
                onClick={() => {
                  setEmail(acc.address);
                  setPassword(acc.password);
                  syncMailbox(acc.address, acc.password);
                }}
                className="rounded-lg border border-brand-500/30 bg-brand-500/10 px-2 py-1 text-[9.5px] font-semibold text-brand-200 hover:bg-brand-500/20"
              >
                {acc.address}
              </button>
            ))}
          </div>
        ) : null}
      </div>

      <div className="mt-3 flex flex-wrap items-end gap-2 rounded-xl border border-ink-700/70 bg-ink-900/60 p-3">
        <div className="min-w-[180px] flex-1">
          <Field label="Mi buzón">
            <SmallInput value={email} onChange={(e) => setEmail(e.target.value)} placeholder="admin@empresa.local" />
          </Field>
        </div>
        <div className="w-36">
          <Field label="Contraseña">
            <SmallInput type="password" value={password} onChange={(e) => setPassword(e.target.value)} />
          </Field>
        </div>
        <Button variant="primary" onClick={() => syncMailbox()}>
          <RefreshCw size={12} />
          Sincronizar IMAP
        </Button>
      </div>

      <div className="mt-2.5 flex items-center gap-1.5">
        <Button variant={view === 'inbox' ? 'primary' : 'secondary'} onClick={() => setView('inbox')}>
          <Inbox size={12} />
          Recibidos ({inbox.length})
        </Button>
        <Button variant={view === 'sent' ? 'primary' : 'secondary'} onClick={() => setView('sent')}>
          <Send size={12} />
          Enviados ({sent.length})
        </Button>
        <Button variant={view === 'compose' ? 'primary' : 'secondary'} onClick={() => setView('compose')}>
          <Mail size={12} />
          Redactar correo
        </Button>
      </div>

      {status ? (
        <div
          className={cn(
            'mt-2.5 rounded-xl border px-3 py-2 text-[11px]',
            status.success
              ? 'border-emerald-500/30 bg-emerald-500/5 text-emerald-200'
              : 'border-red-500/30 bg-red-500/5 text-red-200',
          )}
        >
          <p className="font-semibold">{status.message}</p>
          {status.dnsSteps.length > 0 ? (
            <p className="mt-0.5 font-mono text-[9.5px] text-slate-400">
              DNS: {status.dnsSteps.join(' → ')}
            </p>
          ) : null}
        </div>
      ) : null}

      <div className="mt-3 min-h-0 flex-1">
        {view === 'compose' ? (
          <div className="space-y-2.5 rounded-xl border border-ink-700/70 bg-ink-900/60 p-3">
            <Field label="Para (destinatario)">
              <Input value={to} onChange={(e) => setTo(e.target.value)} placeholder="soporte@empresa.local" />
            </Field>
            <Field label="Asunto">
              <Input value={subject} onChange={(e) => setSubject(e.target.value)} placeholder="Asunto del mensaje" />
            </Field>
            <Field label="Mensaje">
              <Textarea
                className="min-h-[120px] text-xs"
                value={body}
                onChange={(e) => setBody(e.target.value)}
              />
            </Field>
            <Button variant="primary" onClick={handleSend}>
              <Send size={13} />
              Enviar correo (SMTP)
            </Button>
          </div>
        ) : (
          <div className="space-y-2">
            {(view === 'inbox' ? inbox : sent).length === 0 ? (
              <p className="rounded-xl border border-dashed border-ink-700 px-4 py-6 text-center text-xs text-slate-500">
                {view === 'inbox'
                  ? 'Bandeja vacía. Pulsa "Sincronizar IMAP" para consultar el servidor de correo.'
                  : 'No hay correos enviados en esta sesión.'}
              </p>
            ) : (
              (view === 'inbox' ? inbox : sent).map((msg) => (
                <div key={msg.id} className="rounded-xl border border-ink-700/70 bg-ink-900/60 p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs font-bold text-white">{msg.subject}</p>
                    <span className="font-mono text-[9px] text-slate-500">
                      {new Date(msg.timestamp).toLocaleTimeString('es-ES')}
                    </span>
                  </div>
                  <p className="mt-0.5 font-mono text-[10px] text-brand-300">
                    De: {msg.from} · Para: {msg.to}
                  </p>
                  <p className="mt-2 whitespace-pre-wrap text-[11px] leading-relaxed text-slate-300">
                    {msg.body}
                  </p>
                </div>
              ))
            )}
          </div>
        )}
      </div>
    </div>
  );
}

// ============================================================================
// CLIENTE FTP / EXPLORADOR DE ARCHIVOS DE RED
// ============================================================================

export function FileClientApp({ device }: { device: Device }) {
  const devices = useNetworkStore((s) => s.devices);
  const updateDevice = useNetworkStore((s) => s.updateDevice);
  const recordPacketResult = useNetworkStore((s) => s.recordPacketResult);

  const fileServers = useMemo(
    () => devices.filter((d) => isServerLike(d) && d.config.services.fileServer.enabled),
    [devices],
  );
  const firstSrv = fileServers[0];

  const [host, setHost] = useState(
    firstSrv ? primaryInterface(firstSrv)?.ip ?? '192.168.10.20' : '192.168.10.20',
  );
  const [port, setPort] = useState(String(firstSrv?.config.services.fileServer.port ?? 21));
  const [username, setUsername] = useState(
    firstSrv?.config.services.fileServer.users[0]?.username ?? 'admin',
  );
  const [password, setPassword] = useState(
    firstSrv?.config.services.fileServer.users[0]?.password ?? 'ftp123',
  );
  const [status, setStatus] = useState<FileActionResult | null>(null);
  const [files, setFiles] = useState<SharedFile[]>([]);
  const [previewFile, setPreviewFile] = useState<SharedFile | null>(null);
  const [uploadName, setUploadName] = useState('reporte-red.txt');
  const [uploadContent, setUploadContent] = useState(`Diagnóstico generado desde ${device.name}`);

  const handleConnect = () => {
    const state = useNetworkStore.getState();
    const current = state.devices.find((d) => d.id === device.id) ?? device;
    const res = connectFileServer(current, state.devices, state.links, {
      host,
      port: Number(port) || 21,
      username,
      password,
    });
    if (res.packetResult) recordPacketResult(res.packetResult);
    setStatus(res);
    if (res.success) {
      setFiles(res.files ?? []);
    }
  };

  const handleDownload = (fileId: string) => {
    const state = useNetworkStore.getState();
    const current = state.devices.find((d) => d.id === device.id) ?? device;
    const res = downloadSharedFile(current, state.devices, state.links, {
      host,
      port: Number(port) || 21,
      username,
      password,
      fileId,
    });
    if (res.packetResult) recordPacketResult(res.packetResult);
    setStatus(res);
    if (res.success && res.downloadedFile) {
      setPreviewFile(res.downloadedFile);
    }
  };

  const handleUpload = () => {
    const state = useNetworkStore.getState();
    const current = state.devices.find((d) => d.id === device.id) ?? device;
    const res = uploadSharedFile(current, state.devices, state.links, {
      host,
      port: Number(port) || 21,
      username,
      password,
      fileName: uploadName,
      content: uploadContent,
    });
    if (res.packetResult) recordPacketResult(res.packetResult);
    setStatus(res);
    if (res.success && res.serverId && res.uploadedFile) {
      const uploaded = res.uploadedFile;
      updateDevice(res.serverId, (srv) => ({
        ...srv,
        config: {
          ...srv.config,
          services: {
            ...srv.config.services,
            fileServer: {
              ...srv.config.services.fileServer,
              files: [uploaded, ...srv.config.services.fileServer.files],
            },
          },
        },
      }));
      setFiles((prev) => [uploaded, ...prev]);
    }
  };

  return (
    <div className="flex h-full flex-col overflow-y-auto p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="flex items-center gap-2 text-sm font-bold text-white">
            <FolderOpen size={16} className="text-amber-400" />
            Cliente FTP / Explorador de Red
          </h2>
          <p className="mt-0.5 text-[11px] text-slate-500">
            Conecta por IP o dominio, lista archivos compartidos, descarga y sube archivos generando tráfico real.
          </p>
        </div>
        {fileServers.length > 0 ? (
          <div className="flex flex-wrap gap-1">
            {fileServers.map((srv) => {
              const ip = primaryInterface(srv)?.ip ?? '';
              const fs = srv.config.services.fileServer;
              return (
                <button
                  key={srv.id}
                  type="button"
                  onClick={() => {
                    setHost(ip);
                    setPort(String(fs.port));
                    if (fs.users[0]) {
                      setUsername(fs.users[0].username);
                      setPassword(fs.users[0].password);
                    }
                  }}
                  className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-2 py-1 text-[9.5px] font-semibold text-amber-300 hover:bg-amber-500/20"
                >
                  {srv.name} ({fs.protocol.toUpperCase()} · {ip}:{fs.port})
                </button>
              );
            })}
          </div>
        ) : null}
      </div>

      <div className="mt-3 grid grid-cols-2 gap-2 rounded-xl border border-ink-700/70 bg-ink-900/60 p-3 sm:grid-cols-5">
        <Field label="Host / IP">
          <SmallInput value={host} onChange={(e) => setHost(e.target.value)} placeholder="files.local" />
        </Field>
        <Field label="Puerto">
          <SmallInput type="number" value={port} onChange={(e) => setPort(e.target.value)} placeholder="21" />
        </Field>
        <Field label="Usuario">
          <SmallInput value={username} onChange={(e) => setUsername(e.target.value)} />
        </Field>
        <Field label="Contraseña">
          <SmallInput type="password" value={password} onChange={(e) => setPassword(e.target.value)} />
        </Field>
        <div className="flex items-end">
          <Button variant="primary" className="w-full" onClick={handleConnect}>
            <RefreshCw size={12} />
            Conectar
          </Button>
        </div>
      </div>

      {status ? (
        <div
          className={cn(
            'mt-2.5 rounded-xl border px-3 py-2 text-[11px]',
            status.success
              ? 'border-emerald-500/30 bg-emerald-500/5 text-emerald-200'
              : 'border-red-500/30 bg-red-500/5 text-red-200',
          )}
        >
          <p className="font-semibold">{status.message}</p>
        </div>
      ) : null}

      <div className="mt-3 grid gap-3 lg:grid-cols-[1.3fr_1fr]">
        <div className="rounded-xl border border-ink-700/70 bg-ink-900/60 p-3">
          <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-slate-400">
            Archivos remotos ({files.length})
          </p>
          {files.length === 0 ? (
            <p className="mt-2 rounded-lg border border-dashed border-ink-700 px-3 py-5 text-center text-xs text-slate-500">
              Pulsa "Conectar" para listar los archivos compartidos del servidor.
            </p>
          ) : (
            <div className="mt-2 space-y-1.5">
              {files.map((file) => (
                <div
                  key={file.id}
                  className="flex items-center gap-2 rounded-lg border border-ink-700/60 bg-ink-950/60 px-2.5 py-2"
                >
                  <FileCode2 size={14} className="shrink-0 text-amber-400" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-mono text-[11px] font-semibold text-slate-200">{file.name}</p>
                    <p className="text-[9px] text-slate-500">
                      {file.sizeKb} KB · propietario: {file.owner}
                    </p>
                  </div>
                  <Button variant="secondary" className="px-2 py-1 text-[10px]" onClick={() => handleDownload(file.id)}>
                    <Download size={11} />
                    Descargar
                  </Button>
                </div>
              ))}
            </div>
          )}

          {previewFile ? (
            <div className="mt-3 rounded-lg border border-brand-500/30 bg-ink-950/80 p-2.5">
              <p className="font-mono text-[10px] font-bold text-brand-300">
                Descargado: {previewFile.name} ({previewFile.sizeKb} KB)
              </p>
              <pre className="mt-1 max-h-32 overflow-y-auto whitespace-pre-wrap font-mono text-[10px] text-slate-300">
                {previewFile.content}
              </pre>
            </div>
          ) : null}
        </div>

        <div className="rounded-xl border border-ink-700/70 bg-ink-900/60 p-3">
          <p className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.14em] text-slate-400">
            <Upload size={12} className="text-brand-400" />
            Subir archivo al servidor
          </p>
          <div className="mt-2 space-y-2">
            <Field label="Nombre del archivo">
              <SmallInput value={uploadName} onChange={(e) => setUploadName(e.target.value)} />
            </Field>
            <Field label="Contenido">
              <Textarea
                className="min-h-[100px] font-mono text-[11px]"
                value={uploadContent}
                onChange={(e) => setUploadContent(e.target.value)}
              />
            </Field>
            <Button variant="primary" className="w-full" onClick={handleUpload}>
              <Upload size={12} />
              Subir archivo
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
