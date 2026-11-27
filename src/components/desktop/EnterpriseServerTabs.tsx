import { useState } from 'react';
import {
  ClipboardPaste,
  Copy,
  Database,
  FileText,
  FolderOpen,
  Globe2,
  Mail,
  Plus,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import type {
  DatabaseEngine,
  Device,
  DeviceServices,
  FilePermission,
  FileServerProtocol,
  VirtualHostRoute,
} from '../../types/network';
import { DB_ENGINE_META } from '../../engine/servicesEngine';
import { Badge, Button, Field, Input, SmallInput, SmallSelect, Textarea, Toggle } from '../ui/primitives';

type UpdateServices = (updater: (current: DeviceServices) => DeviceServices) => void;

async function copyText(text: string): Promise<void> {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    return;
  }
}

async function pasteText(): Promise<string> {
  try {
    return await navigator.clipboard.readText();
  } catch {
    return '';
  }
}

// ============================================================================
// TAB: BASE DE DATOS (MySQL / PostgreSQL / SQL Server)
// ============================================================================

export function DatabaseServiceTab({
  device,
  updateServices,
}: {
  device: Device;
  updateServices: UpdateServices;
}) {
  const db = device.config.services.database;
  const [newDbName, setNewDbName] = useState('');
  const [newAllowedIp, setNewAllowedIp] = useState('');

  const updateDb = (updater: (c: DeviceServices['database']) => DeviceServices['database']) => {
    updateServices((current) => ({ ...current, database: updater(current.database) }));
  };

  return (
    <div className="space-y-2.5">
      <div className="flex items-center justify-between rounded-xl border border-ink-700/70 bg-ink-900/60 px-3 py-2">
        <div>
          <p className="flex items-center gap-1.5 text-[11px] font-bold text-slate-200">
            <Database size={13} className="text-emerald-400" />
            Servidor de Bases de Datos ({DB_ENGINE_META[db.engine].label})
          </p>
          <p className="text-[9.5px] text-slate-500">
            Acepta consultas SQL remotas desde PCs y Laptops en el puerto TCP:{db.port}.
          </p>
        </div>
        <Toggle
          checked={db.enabled}
          onChange={(value) => updateDb((c) => ({ ...c, enabled: value }))}
          tone="ok"
        />
      </div>

      <div className="grid grid-cols-2 gap-2 rounded-xl border border-ink-700/70 bg-ink-900/60 p-3 sm:grid-cols-4">
        <Field label="Motor SQL">
          <SmallSelect
            value={db.engine}
            onChange={(e) => {
              const engine = e.target.value as DatabaseEngine;
              updateDb((c) => ({
                ...c,
                engine,
                port: DB_ENGINE_META[engine].defaultPort,
              }));
            }}
          >
            <option value="mysql">MySQL 8.0</option>
            <option value="postgresql">PostgreSQL 16</option>
            <option value="sqlserver">SQL Server 2022</option>
          </SmallSelect>
        </Field>
        <Field label="Puerto TCP">
          <SmallInput
            type="number"
            value={db.port}
            onChange={(e) => updateDb((c) => ({ ...c, port: Number(e.target.value) || 3306 }))}
          />
        </Field>
        <Field label="Usuario admin">
          <SmallInput
            value={db.username}
            onChange={(e) => updateDb((c) => ({ ...c, username: e.target.value }))}
          />
        </Field>
        <Field label="Contraseña">
          <SmallInput
            value={db.password}
            onChange={(e) => updateDb((c) => ({ ...c, password: e.target.value }))}
          />
        </Field>
      </div>

      <div className="grid gap-2.5 sm:grid-cols-2">
        <div className="rounded-xl border border-ink-700/70 bg-ink-900/60 p-3">
          <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-slate-400">
            Bases de datos ({db.databases.length})
          </p>
          <div className="mt-2 space-y-1">
            {db.databases.map((name) => (
              <div
                key={name}
                className="flex items-center justify-between rounded-lg border border-ink-700/60 bg-ink-950/60 px-2 py-1"
              >
                <span className="font-mono text-[10.5px] text-emerald-300">{name}</span>
                <button
                  type="button"
                  className="icon-btn h-5 w-5"
                  onClick={() => updateDb((c) => ({ ...c, databases: c.databases.filter((d) => d !== name) }))}
                >
                  <Trash2 size={10} />
                </button>
              </div>
            ))}
          </div>
          <div className="mt-2 flex gap-1.5">
            <SmallInput
              placeholder="nueva_db"
              value={newDbName}
              onChange={(e) => setNewDbName(e.target.value)}
            />
            <Button
              variant="secondary"
              className="px-2"
              onClick={() => {
                const clean = newDbName.trim().replace(/\s+/g, '_');
                if (!clean || db.databases.includes(clean)) return;
                updateDb((c) => ({ ...c, databases: [...c.databases, clean] }));
                setNewDbName('');
              }}
            >
              <Plus size={12} />
            </Button>
          </div>
        </div>

        <div className="rounded-xl border border-ink-700/70 bg-ink-900/60 p-3">
          <p className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.14em] text-slate-400">
            <ShieldCheck size={12} className="text-brand-400" />
            IPs / Subredes permitidas (bind-address)
          </p>
          <div className="mt-2 space-y-1">
            {db.allowedIps.map((cidr) => (
              <div
                key={cidr}
                className="flex items-center justify-between rounded-lg border border-ink-700/60 bg-ink-950/60 px-2 py-1"
              >
                <span className="font-mono text-[10.5px] text-brand-300">{cidr}</span>
                <button
                  type="button"
                  className="icon-btn h-5 w-5"
                  onClick={() =>
                    updateDb((c) => ({ ...c, allowedIps: c.allowedIps.filter((ip) => ip !== cidr) }))
                  }
                >
                  <Trash2 size={10} />
                </button>
              </div>
            ))}
          </div>
          <div className="mt-2 flex gap-1.5">
            <SmallInput
              placeholder="192.168.10.0/24 o 0.0.0.0/0"
              value={newAllowedIp}
              onChange={(e) => setNewAllowedIp(e.target.value)}
            />
            <Button
              variant="secondary"
              className="px-2"
              onClick={() => {
                const clean = newAllowedIp.trim();
                if (!clean || db.allowedIps.includes(clean)) return;
                updateDb((c) => ({ ...c, allowedIps: [...c.allowedIps, clean] }));
                setNewAllowedIp('');
              }}
            >
              <Plus size={12} />
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// TAB: CORREO ELECTRÓNICO (SMTP / IMAP / POP3)
// ============================================================================

export function MailServiceTab({
  device,
  updateServices,
}: {
  device: Device;
  updateServices: UpdateServices;
}) {
  const mail = device.config.services.mail;
  const [newUser, setNewUser] = useState('');
  const [newName, setNewName] = useState('');
  const [newPass, setNewPass] = useState('mail123');

  const updateMail = (updater: (c: DeviceServices['mail']) => DeviceServices['mail']) => {
    updateServices((current) => ({ ...current, mail: updater(current.mail) }));
  };

  return (
    <div className="space-y-2.5">
      <div className="flex items-center justify-between rounded-xl border border-ink-700/70 bg-ink-900/60 px-3 py-2">
        <div>
          <p className="flex items-center gap-1.5 text-[11px] font-bold text-slate-200">
            <Mail size={13} className="text-brand-400" />
            Servidor de Correo Electrónico (SMTP / IMAP / POP3)
          </p>
          <p className="text-[9.5px] text-slate-500">
            Dominio @{mail.domain} · SMTP:{mail.smtpPort} · IMAP:{mail.imapPort} · POP3:{mail.pop3Port}
          </p>
        </div>
        <Toggle
          checked={mail.enabled}
          onChange={(value) => updateMail((c) => ({ ...c, enabled: value }))}
          tone="ok"
        />
      </div>

      <div className="grid grid-cols-2 gap-2 rounded-xl border border-ink-700/70 bg-ink-900/60 p-3 sm:grid-cols-4">
        <Field label="Dominio de correo">
          <SmallInput
            value={mail.domain}
            onChange={(e) => updateMail((c) => ({ ...c, domain: e.target.value.replace(/^@/, '') }))}
            placeholder="empresa.local"
          />
        </Field>
        <Field label="Puerto SMTP">
          <SmallInput
            type="number"
            value={mail.smtpPort}
            onChange={(e) => updateMail((c) => ({ ...c, smtpPort: Number(e.target.value) || 25 }))}
          />
        </Field>
        <Field label="Puerto IMAP">
          <SmallInput
            type="number"
            value={mail.imapPort}
            onChange={(e) => updateMail((c) => ({ ...c, imapPort: Number(e.target.value) || 143 }))}
          />
        </Field>
        <Field label="Puerto POP3">
          <SmallInput
            type="number"
            value={mail.pop3Port}
            onChange={(e) => updateMail((c) => ({ ...c, pop3Port: Number(e.target.value) || 110 }))}
          />
        </Field>
      </div>

      <div className="rounded-xl border border-ink-700/70 bg-ink-900/60 p-3">
        <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-slate-400">
          Buzones / Cuentas ({mail.accounts.length})
        </p>
        <div className="mt-2 space-y-1.5">
          {mail.accounts.map((acc) => (
            <div
              key={acc.id}
              className="flex items-center gap-2 rounded-lg border border-ink-700/60 bg-ink-950/60 px-2.5 py-1.5 text-[10.5px]"
            >
              <span className="font-mono font-semibold text-brand-300">{acc.address}</span>
              <span className="min-w-0 flex-1 truncate text-slate-400">{acc.name}</span>
              <span className="font-mono text-[9px] text-slate-500">pass: {acc.password}</span>
              <button
                type="button"
                className="icon-btn h-5 w-5"
                onClick={() =>
                  updateMail((c) => ({ ...c, accounts: c.accounts.filter((a) => a.id !== acc.id) }))
                }
              >
                <Trash2 size={10} />
              </button>
            </div>
          ))}
        </div>
        <div className="mt-2 grid grid-cols-[1fr_1fr_90px_auto] gap-1.5">
          <SmallInput
            placeholder={`usuario@${mail.domain}`}
            value={newUser}
            onChange={(e) => setNewUser(e.target.value)}
          />
          <SmallInput
            placeholder="Nombre visible"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
          />
          <SmallInput placeholder="Clave" value={newPass} onChange={(e) => setNewPass(e.target.value)} />
          <Button
            variant="secondary"
            className="px-2"
            onClick={() => {
              const raw = newUser.trim();
              if (!raw) return;
              const address = raw.includes('@') ? raw : `${raw}@${mail.domain}`;
              updateMail((c) => ({
                ...c,
                accounts: [
                  ...c.accounts,
                  {
                    id: `acc-${Date.now().toString(36)}`,
                    address,
                    name: newName.trim() || address.split('@')[0],
                    password: newPass || 'mail123',
                  },
                ],
              }));
              setNewUser('');
              setNewName('');
            }}
          >
            <Plus size={12} />
          </Button>
        </div>
      </div>

      <div className="rounded-xl border border-ink-700/70 bg-ink-900/60 p-3">
        <div className="flex items-center justify-between">
          <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-slate-400">
            Correos almacenados ({mail.messages.length})
          </p>
          <Button
            variant="ghost"
            className="px-1.5 py-0.5 text-[9px]"
            disabled={mail.messages.length === 0}
            onClick={() => updateMail((c) => ({ ...c, messages: [] }))}
          >
            Limpiar
          </Button>
        </div>
        {mail.messages.length === 0 ? (
          <p className="mt-1.5 text-[10px] text-slate-500">Sin mensajes aún.</p>
        ) : (
          <div className="mt-1.5 space-y-1">
            {mail.messages.slice(0, 8).map((m) => (
              <div
                key={m.id}
                className="rounded-lg border border-ink-700/50 bg-ink-950/60 px-2 py-1 text-[9.5px]"
              >
                <span className="font-mono text-brand-300">{m.from}</span> →{' '}
                <span className="font-mono text-emerald-300">{m.to}</span> ·{' '}
                <span className="font-semibold text-slate-200">{m.subject}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

// ============================================================================
// TAB: SERVIDOR DE ARCHIVOS (FTP / SFTP / SMB)
// ============================================================================

export function FileServiceTab({
  device,
  updateServices,
}: {
  device: Device;
  updateServices: UpdateServices;
}) {
  const fs = device.config.services.fileServer;
  const [newUser, setNewUser] = useState({ username: '', password: '', permission: 'read-write' as FilePermission });
  const [newFile, setNewFile] = useState({ name: '', sizeKb: '128', content: '' });
  const [clipboardText, setClipboardText] = useState('');

  const updateFs = (updater: (c: DeviceServices['fileServer']) => DeviceServices['fileServer']) => {
    updateServices((current) => ({ ...current, fileServer: updater(current.fileServer) }));
  };

  return (
    <div className="space-y-2.5">
      <div className="flex items-center justify-between rounded-xl border border-ink-700/70 bg-ink-900/60 px-3 py-2">
        <div>
          <p className="flex items-center gap-1.5 text-[11px] font-bold text-slate-200">
            <FolderOpen size={13} className="text-amber-400" />
            Servidor de Archivos ({fs.protocol.toUpperCase()} · TCP:{fs.port})
          </p>
          <p className="text-[9.5px] text-slate-500">
            Comparte respaldos, manuales e instaladores accesibles desde el Cliente FTP de las PCs.
          </p>
        </div>
        <Toggle
          checked={fs.enabled}
          onChange={(value) => updateFs((c) => ({ ...c, enabled: value }))}
          tone="ok"
        />
      </div>

      <div className="grid grid-cols-2 gap-2 rounded-xl border border-ink-700/70 bg-ink-900/60 p-3">
        <Field label="Protocolo">
          <SmallSelect
            value={fs.protocol}
            onChange={(e) => {
              const protocol = e.target.value as FileServerProtocol;
              const defaultPort = protocol === 'sftp' ? 22 : protocol === 'smb' ? 445 : 21;
              updateFs((c) => ({ ...c, protocol, port: defaultPort }));
            }}
          >
            <option value="ftp">FTP (Puerto 21)</option>
            <option value="sftp">SFTP (Puerto 22)</option>
            <option value="smb">SMB / CIFS (Puerto 445)</option>
          </SmallSelect>
        </Field>
        <Field label="Puerto TCP">
          <SmallInput
            type="number"
            value={fs.port}
            onChange={(e) => updateFs((c) => ({ ...c, port: Number(e.target.value) || 21 }))}
          />
        </Field>
      </div>

      <div className="rounded-xl border border-ink-700/70 bg-ink-900/60 p-3">
        <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-slate-400">
          Usuarios y permisos ({fs.users.length})
        </p>
        <div className="mt-2 space-y-1">
          {fs.users.map((u) => (
            <div
              key={u.id}
              className="flex items-center gap-2 rounded-lg border border-ink-700/60 bg-ink-950/60 px-2.5 py-1.5 text-[10px]"
            >
              <span className="font-mono font-semibold text-amber-300">{u.username}</span>
              <span className="font-mono text-slate-500">pass: {u.password}</span>
              <Badge tone="neutral">{u.permission}</Badge>
              <button
                type="button"
                className="icon-btn ml-auto h-5 w-5"
                onClick={() => updateFs((c) => ({ ...c, users: c.users.filter((x) => x.id !== u.id) }))}
              >
                <Trash2 size={10} />
              </button>
            </div>
          ))}
        </div>
        <div className="mt-2 grid grid-cols-[1fr_1fr_110px_auto] gap-1.5">
          <SmallInput
            placeholder="usuario"
            value={newUser.username}
            onChange={(e) => setNewUser((s) => ({ ...s, username: e.target.value }))}
          />
          <SmallInput
            placeholder="contraseña"
            value={newUser.password}
            onChange={(e) => setNewUser((s) => ({ ...s, password: e.target.value }))}
          />
          <SmallSelect
            value={newUser.permission}
            onChange={(e) => setNewUser((s) => ({ ...s, permission: e.target.value as FilePermission }))}
          >
            <option value="read">read</option>
            <option value="read-write">read-write</option>
            <option value="admin">admin</option>
          </SmallSelect>
          <Button
            variant="secondary"
            className="px-2"
            onClick={() => {
              if (!newUser.username.trim()) return;
              updateFs((c) => ({
                ...c,
                users: [
                  ...c.users,
                  {
                    id: `fuser-${Date.now().toString(36)}`,
                    username: newUser.username.trim(),
                    password: newUser.password || '1234',
                    permission: newUser.permission,
                  },
                ],
              }));
              setNewUser({ username: '', password: '', permission: 'read-write' });
            }}
          >
            <Plus size={12} />
          </Button>
        </div>
      </div>

      <div className="rounded-xl border border-ink-700/70 bg-ink-900/60 p-3">
        <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-slate-400">
          Archivos compartidos ({fs.files.length})
        </p>
        <div className="mt-2 space-y-1">
          {fs.files.map((f) => (
            <div
              key={f.id}
              className="flex items-center gap-2 rounded-lg border border-ink-700/60 bg-ink-950/60 px-2.5 py-1.5 text-[10px]"
            >
              <FileText size={11} className="text-amber-400" />
              <span className="font-mono font-semibold text-slate-200">{f.name}</span>
              <span className="ml-auto font-mono text-[9px] text-slate-500">{f.sizeKb} KB</span>
              <button
                type="button"
                className="icon-btn h-5 w-5"
                onClick={() => updateFs((c) => ({ ...c, files: c.files.filter((x) => x.id !== f.id) }))}
              >
                <Trash2 size={10} />
              </button>
            </div>
          ))}
        </div>
        <div className="mt-2 grid grid-cols-[1fr_80px_auto] gap-1.5">
          <SmallInput
            placeholder="respaldo-router.cfg"
            value={newFile.name}
            onChange={(e) => setNewFile((s) => ({ ...s, name: e.target.value }))}
          />
          <SmallInput
            type="number"
            placeholder="KB"
            value={newFile.sizeKb}
            onChange={(e) => setNewFile((s) => ({ ...s, sizeKb: e.target.value }))}
          />
          <Button
            variant="secondary"
            className="px-2"
            onClick={() => {
              if (!newFile.name.trim()) return;
              updateFs((c) => ({
                ...c,
                files: [
                  ...c.files,
                  {
                    id: `file-${Date.now().toString(36)}`,
                    name: newFile.name.trim(),
                    sizeKb: Number(newFile.sizeKb) || 64,
                    updatedAt: Date.now(),
                    owner: 'admin',
                    content: newFile.content || `Contenido simulado de ${newFile.name.trim()}`,
                  },
                ],
              }));
              setNewFile({ name: '', sizeKb: '128', content: '' });
            }}
          >
            <Plus size={12} />
          </Button>
        </div>
        <div className="mt-2 flex flex-wrap gap-1.5">
          <Button
            variant="secondary"
            className="px-2"
            onClick={() => {
              setClipboardText(newFile.content);
              void copyText(newFile.content);
            }}
          >
            <Copy size={11} />
            Copiar contenido
          </Button>
          <Button
            variant="secondary"
            className="px-2"
            onClick={async () => {
              const text = await pasteText();
              if (!text) return;
              setClipboardText(text);
              setNewFile((s) => ({ ...s, content: text }));
            }}
          >
            <ClipboardPaste size={11} />
            Pegar contenido
          </Button>
        </div>
        <Field label="Portapapeles / contenido del archivo">
          <Textarea
            className="min-h-[90px] text-[10px]"
            value={clipboardText}
            onChange={(e) => {
              setClipboardText(e.target.value);
              setNewFile((s) => ({ ...s, content: e.target.value }));
            }}
            placeholder="Pega aquí el contenido del archivo"
          />
        </Field>
      </div>
    </div>
  );
}

// ============================================================================
// SUBSECCIÓN HTTP AVANZADO: HTTPS + RUTAS VIRTUALES / API REST / PROXY REVERSO
// ============================================================================

export function AdvancedHttpRoutesEditor({
  device,
  updateHttp,
}: {
  device: Device;
  updateHttp: (updater: (c: DeviceServices['http']) => DeviceServices['http']) => void;
}) {
  const http = device.config.services.http;
  const routes = http.routes ?? [];

  const addRoute = () => {
    const newRoute: VirtualHostRoute = {
      id: `vroute-${Date.now().toString(36)}`,
      path: '/api/status',
      contentType: 'application/json',
      statusCode: 200,
      body: JSON.stringify({ status: 'ok', service: device.name, uptime: '99.98%' }, null, 2),
      enabled: true,
    };
    updateHttp((c) => ({ ...c, routes: [...(c.routes ?? []), newRoute] }));
  };

  const mutateRoute = (id: string, patch: Partial<VirtualHostRoute>) => {
    updateHttp((c) => ({
      ...c,
      routes: (c.routes ?? []).map((r) => (r.id === id ? { ...r, ...patch } : r)),
    }));
  };

  return (
    <div className="space-y-2.5 rounded-xl border border-ink-700/70 bg-ink-900/60 p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="flex items-center gap-1.5 text-[10.5px] font-bold text-slate-200">
            <Globe2 size={12} className="text-brand-400" />
            HTTPS y Rutas Virtuales / API REST / Proxy Reverso
          </p>
          <p className="text-[9.5px] text-slate-500">
            Configura endpoints (/api/status, /intranet) con códigos 200, 403, 502 o 503.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-[9.5px] text-slate-400">HTTPS ({http.httpsPort ?? 443})</span>
          <Toggle
            checked={Boolean(http.httpsEnabled)}
            onChange={(value) => updateHttp((c) => ({ ...c, httpsEnabled: value, httpsPort: c.httpsPort ?? 443 }))}
            tone="ok"
          />
        </div>
      </div>

      <div className="space-y-2">
        {routes.map((route) => (
          <div key={route.id} className="rounded-lg border border-ink-700/60 bg-ink-950/60 p-2.5">
            <div className="grid grid-cols-[1fr_110px_110px_auto] items-center gap-1.5">
              <SmallInput
                placeholder="/api/status"
                value={route.path}
                onChange={(e) => mutateRoute(route.id, { path: e.target.value })}
              />
              <SmallSelect
                value={String(route.statusCode)}
                onChange={(e) =>
                  mutateRoute(route.id, {
                    statusCode: Number(e.target.value) as VirtualHostRoute['statusCode'],
                  })
                }
              >
                <option value="200">200 OK</option>
                <option value="403">403 Forbidden</option>
                <option value="502">502 Bad Gateway</option>
                <option value="503">503 Unavailable</option>
              </SmallSelect>
              <SmallSelect
                value={route.contentType}
                onChange={(e) =>
                  mutateRoute(route.id, {
                    contentType: e.target.value as VirtualHostRoute['contentType'],
                  })
                }
              >
                <option value="application/json">JSON</option>
                <option value="text/html">HTML</option>
                <option value="text/plain">Texto</option>
              </SmallSelect>
              <button
                type="button"
                className="icon-btn h-6 w-6"
                onClick={() =>
                  updateHttp((c) => ({ ...c, routes: (c.routes ?? []).filter((r) => r.id !== route.id) }))
                }
              >
                <Trash2 size={10} />
              </button>
            </div>
            <div className="mt-1.5 grid grid-cols-2 gap-1.5">
              <Input
                className="py-1 text-[10px]"
                placeholder="Host virtual opcional (ej. api.empresa.local)"
                value={route.host ?? ''}
                onChange={(e) => mutateRoute(route.id, { host: e.target.value || undefined })}
              />
              <Input
                className="py-1 text-[10px]"
                placeholder="Proxy Reverso opcional (ej. 192.168.10.20:3306)"
                value={route.reverseProxyTarget ?? ''}
                onChange={(e) => mutateRoute(route.id, { reverseProxyTarget: e.target.value || undefined })}
              />
            </div>
            <Textarea
              className="mt-1.5 min-h-[56px] font-mono text-[10px]"
              value={route.body}
              onChange={(e) => mutateRoute(route.id, { body: e.target.value })}
            />
          </div>
        ))}
      </div>

      <Button variant="secondary" onClick={addRoute}>
        <Plus size={12} />
        Añadir ruta virtual / API REST
      </Button>
    </div>
  );
}
