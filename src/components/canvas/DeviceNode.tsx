import { memo, useEffect, useRef, useState } from 'react';
import { Handle, Position, type Node, type NodeProps } from '@xyflow/react';
import { Check, X } from 'lucide-react';
import type { Device } from '../../types/network';
import { DEVICE_META, isServerLike, primaryInterface } from '../../engine/deviceFactory';
import { maskToPrefix } from '../../engine/subnetting';
import { DeviceIcon } from '../DeviceIcon';
import { cn } from '../ui/primitives';

export type DeviceNodeData = {
  device: Device;
  packetStatus?: 'ok' | 'drop';
  packetHint?: string;
  isRenaming?: boolean;
  onCommitRename?: (deviceId: string, newName: string) => void;
  onCancelRename?: () => void;
};

const STATUS_DOT: Record<Device['status'], string> = {
  ok: 'bg-[#22c55e]',
  warning: 'bg-[#eab308]',
  error: 'bg-[#ef4444]',
};

function serviceTags(device: Device): string[] {
  if (!isServerLike(device)) return [];
  const s = device.config.services;
  const tags: string[] = [];
  if (s.dhcp.enabled) tags.push('DHCP');
  if (s.dns.enabled) tags.push('DNS');
  if (s.http.enabled) tags.push('WEB');
  if (s.database?.enabled) tags.push('SQL');
  if (s.mail?.enabled) tags.push('MAIL');
  if (s.fileServer?.enabled) tags.push('FTP');
  return tags;
}

function DeviceNodeInner({ data, selected }: NodeProps<Node<DeviceNodeData>>) {
  const device = data.device;
  const packetStatus = data.packetStatus;
  const isRenaming = Boolean(data.isRenaming);
  const meta = DEVICE_META[device.type];
  const iface = primaryInterface(device);
  const prefix = iface?.mask ? maskToPrefix(iface.mask) : undefined;
  const tags = serviceTags(device);

  const [draftName, setDraftName] = useState(device.name);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isRenaming) {
      setDraftName(device.name);
      requestAnimationFrame(() => {
        inputRef.current?.focus();
        inputRef.current?.select();
      });
    }
  }, [isRenaming, device.name]);

  const commit = () => {
    const trimmed = draftName.trim();
    if (trimmed && trimmed !== device.name) {
      data.onCommitRename?.(device.id, trimmed);
    } else {
      data.onCancelRename?.();
    }
  };

  const customColor = device.config.color;
  const customTag = device.config.tag?.trim();

  return (
    <div
      className={cn(
        'group relative w-auto min-w-[124px] max-w-[196px] select-none rounded-md bg-[#181b20] px-3 py-2 text-left transition-colors',
        packetStatus === 'ok'
          ? 'border-[1.5px] border-[#22c55e]'
          : packetStatus === 'drop'
            ? 'border-[1.5px] border-[#ef4444]'
            : selected
              ? 'border-[1.5px] border-[#3b82f6]'
              : 'border border-[#2e3440] hover:border-[#3f4654]',
      )}
      style={customColor && !selected && !packetStatus ? { borderLeftWidth: 3, borderLeftColor: customColor } : undefined}
    >
      {packetStatus === 'ok' ? (
        <span
          className="absolute -right-2 -top-2 z-30 flex h-5 w-5 items-center justify-center rounded-full border border-ink-900 bg-[#22c55e] text-white"
          title={data.packetHint ?? 'Paquete entregado'}
        >
          <Check size={11} strokeWidth={3} />
        </span>
      ) : null}
      {packetStatus === 'drop' ? (
        <span
          className="absolute -right-2 -top-2 z-30 flex h-5 w-5 items-center justify-center rounded-full border border-ink-900 bg-[#ef4444] text-white"
          title={data.packetHint ?? 'Paquete descartado / perdido'}
        >
          <X size={11} strokeWidth={3} />
        </span>
      ) : null}

      <div className="flex items-center gap-2.5">
        <DeviceIcon
          type={device.type}
          size={22}
          className="shrink-0 text-zinc-300"
          style={selected ? { color: '#3b82f6' } : undefined}
        />
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            {isRenaming ? (
              <input
                ref={inputRef}
                value={draftName}
                onChange={(e) => setDraftName(e.target.value)}
                onBlur={commit}
                onKeyDown={(e) => {
                  e.stopPropagation();
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    commit();
                  } else if (e.key === 'Escape') {
                    e.preventDefault();
                    data.onCancelRename?.();
                  }
                }}
                onMouseDown={(e) => e.stopPropagation()}
                onClick={(e) => e.stopPropagation()}
                className="nodrag nopan w-24 rounded border border-brand-500 bg-ink-950 px-1 py-0 text-[12px] font-medium leading-tight text-white outline-none"
              />
            ) : (
              <span className="truncate text-[12px] font-medium leading-tight text-zinc-100">
                {device.name}
              </span>
            )}
            <span
              className={cn('h-1.5 w-1.5 shrink-0 rounded-full', STATUS_DOT[device.status])}
              title={
                device.status === 'ok'
                  ? 'Operativo'
                  : device.status === 'warning'
                    ? 'Advertencia'
                    : 'Error'
              }
            />
          </div>
          {iface?.ip ? (
            <p className="mt-0.5 truncate font-mono text-[10px] leading-tight text-zinc-400">
              {iface.ip}
              {prefix !== undefined ? `/${prefix}` : ''}
            </p>
          ) : null}
        </div>
      </div>

      {customTag || tags.length > 0 ? (
        <div className="mt-1.5 flex flex-wrap items-center gap-1 border-t border-ink-700 pt-1">
          {customTag ? (
            <span
              className="rounded px-1 py-0.5 text-[8.5px] font-semibold"
              style={{
                backgroundColor: customColor ? `${customColor}24` : 'rgba(59,130,246,0.16)',
                color: customColor || '#60a5fa',
              }}
            >
              {customTag}
            </span>
          ) : null}
          {tags.slice(0, 5).map((tag) => (
            <span
              key={tag}
              className="font-mono text-[8.5px] font-medium tracking-wide text-zinc-500"
            >
              {tag}
            </span>
          ))}
        </div>
      ) : null}

      {/* Tooltip técnico compacto (oculto mientras se renombra) */}
      {!isRenaming ? (
        <div className="pointer-events-none absolute bottom-full left-1/2 z-50 mb-2 hidden w-52 -translate-x-1/2 rounded border border-ink-700 bg-ink-900 p-2.5 text-left shadow-panel group-hover:block">
          <div className="flex items-center justify-between gap-2 border-b border-ink-700 pb-1.5">
            <span className="truncate text-[11px] font-semibold text-white">{device.name}</span>
            <span className="text-[9.5px] text-zinc-500">{meta.short}</span>
          </div>
          <dl className="mt-1.5 space-y-0.5 text-[10px]">
            <div className="flex justify-between gap-2">
              <dt className="text-zinc-500">IP</dt>
              <dd className="font-mono text-zinc-300">{iface?.ip ?? '—'}</dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-zinc-500">Gateway</dt>
              <dd className="font-mono text-zinc-300">{iface?.gateway ?? '—'}</dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-zinc-500">Puertos</dt>
              <dd className="font-mono text-zinc-300">
                {device.interfaces.filter((i) => i.enabled).length}/{device.interfaces.length} up
              </dd>
            </div>
          </dl>
          <p className="mt-1.5 border-t border-ink-700 pt-1 text-[9px] text-zinc-500">
            Clic derecho para opciones · F2 renombrar
          </p>
        </div>
      ) : null}

      <Handle type="target" position={Position.Left} id="tl" className="!h-2 !w-2" />
      <Handle type="source" position={Position.Right} id="sr" className="!h-2 !w-2" />
      <Handle type="target" position={Position.Top} id="tt" className="!h-2 !w-2" />
      <Handle type="source" position={Position.Bottom} id="sb" className="!h-2 !w-2" />
    </div>
  );
}

export const DeviceNode = memo(DeviceNodeInner);
