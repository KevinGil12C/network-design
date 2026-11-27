import { useCallback, useEffect, useMemo, useRef, useState, type MouseEvent as ReactMouseEvent } from 'react';
import {
  Background,
  BackgroundVariant,
  BaseEdge,
  Controls,
  MiniMap,
  ReactFlow,
  ReactFlowProvider,
  getSmoothStepPath,
  useReactFlow,
  type Connection,
  type Edge,
  type EdgeChange,
  type EdgeProps,
  Handle,
  type Node,
  type NodeChange,
  type NodeProps,
  Position,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import {
  Activity,
  Cable,
  ClipboardCopy,
  Copy,
  Crosshair,
  Layers,
  Maximize2,
  Monitor,
  MousePointerClick,
  Pencil,
  Power,
  RefreshCw,
  ScanLine,
  SlidersHorizontal,
  StickyNote,
  Trash2,
  X,
} from 'lucide-react';
import type { Device, DeviceType, Link, MediaType } from '../../types/network';
import {
  MEDIA_META,
  isEndDevice,
  isTerminalDevice,
  primaryInterface,
} from '../../engine/deviceFactory';
import {
  getDeviceMeta,
  isBuiltinDeviceType,
  listDevicePlugins,
  pluginCapabilities,
} from '../../plugins/devicePlugins';
import { maskToPrefix } from '../../engine/subnetting';
import { useNetworkStore } from '../../store/useNetworkStore';
import { DeviceIcon } from './DeviceIcon';
import { Button, cn } from '../ui/primitives';
import { DeviceNode, type DeviceNodeData } from './DeviceNode';
import { NoteNode } from './NoteNode';
import { SubnetZoneNode } from './SubnetZoneNode';
import { PortSelectorModal, type PendingConnection } from './PortSelectorModal';
import { PacketTracePanel } from './PacketTracePanel';

const NODE_TYPES = {
  device: DeviceNode,
  pluginDevice: PluginDeviceNode,
  subnetZone: SubnetZoneNode,
  canvasNote: NoteNode,
};

const EDGE_COLORS: Record<MediaType, string> = {
  auto: '#64748b',
  cat6: '#22c55e',
  fiber: '#a855f7',
  serial: '#eab308',
  console: '#3b82f6',
};

function WirelessEdge({
  id,
  sourceX,
  sourceY,
  targetX,
  targetY,
  sourcePosition,
  targetPosition,
  label,
  labelStyle,
  labelBgStyle,
  labelBgPadding,
  labelBgBorderRadius,
  markerEnd,
  style,
  data,
}: EdgeProps) {
  const [path, labelX, labelY] = getSmoothStepPath({
    sourceX,
    sourceY,
    sourcePosition,
    targetX,
    targetY,
    targetPosition,
    borderRadius: 12,
  });
  const stroke = (style?.stroke as string) ?? '#38bdf8';
  const active = Boolean((data as { packetActive?: boolean } | undefined)?.packetActive);

  return (
    <>
      <BaseEdge
        id={id}
        path={path}
        label={label}
        labelX={labelX}
        labelY={labelY}
        labelStyle={labelStyle}
        labelBgStyle={labelBgStyle}
        labelBgPadding={labelBgPadding}
        labelBgBorderRadius={labelBgBorderRadius}
        markerEnd={markerEnd}
        style={{ ...style, stroke: 'transparent' }}
        interactionWidth={20}
      />
      <path
        d={path}
        fill="none"
        stroke={stroke}
        strokeWidth={active ? 3 : 2.2}
        strokeDasharray="0.1 11"
        strokeLinecap="round"
        opacity={style?.opacity ?? 1}
        pointerEvents="none"
        className={active ? 'packet-edge packet-dots' : undefined}
      />
    </>
  );
}

function PluginDeviceNode({ data, selected }: NodeProps<Node<DeviceNodeData>>) {
  const device = data.device;
  const meta = getDeviceMeta(device.type);
  const capabilities = pluginCapabilities(device.type);
  const iface = primaryInterface(device);
  const isRenaming = Boolean(data.isRenaming);
  const [draftName, setDraftName] = useState(device.name);

  useEffect(() => {
    if (isRenaming) {
      setDraftName(device.name);
      requestAnimationFrame(() => {
        const input = document.querySelector<HTMLInputElement>(`[data-plugin-rename="${device.id}"]`);
        input?.focus();
        input?.select();
      });
    }
  }, [isRenaming, device.name, device.id]);

  const commit = () => {
    const trimmed = draftName.trim();
    if (trimmed && trimmed !== device.name) data.onCommitRename?.(device.id, trimmed);
    else data.onCancelRename?.();
  };

  const role = capabilities.router
    ? 'Router'
    : capabilities.switch
      ? 'Switch'
      : capabilities.server
        ? 'Servidor'
        : capabilities.endpoint
          ? 'Terminal'
          : 'Dispositivo';

  return (
    <div
      className={cn(
        'group relative w-auto min-w-[124px] max-w-[196px] select-none rounded-md bg-[#181b20] px-3 py-2 text-left transition-colors',
        selected ? 'border-[1.5px] border-[#3b82f6]' : 'border border-[#2e3440] hover:border-[#3f4654]',
      )}
      style={{ borderLeftWidth: 3, borderLeftColor: meta.accent }}
    >
      <div className="flex items-center gap-2.5">
        <DeviceIcon type={device.type} size={22} className="shrink-0 text-zinc-300" />
        <div className="min-w-0 flex-1">
          {isRenaming ? (
            <input
              data-plugin-rename={device.id}
              value={draftName}
              onChange={(event) => setDraftName(event.target.value)}
              onBlur={commit}
              onKeyDown={(event) => {
                event.stopPropagation();
                if (event.key === 'Enter') {
                  event.preventDefault();
                  commit();
                } else if (event.key === 'Escape') {
                  event.preventDefault();
                  data.onCancelRename?.();
                }
              }}
              onMouseDown={(event) => event.stopPropagation()}
              onClick={(event) => event.stopPropagation()}
              className="nodrag nopan w-24 rounded border border-brand-500 bg-ink-950 px-1 py-0 text-[12px] text-white outline-none"
            />
          ) : (
            <span className="truncate text-[12px] font-medium leading-tight text-zinc-100">
              {device.name}
            </span>
          )}
          <p className="truncate text-[9px] uppercase tracking-wide" style={{ color: meta.accent }}>
            {role} · {meta.short}
          </p>
          {iface?.ip ? (
            <p className="mt-0.5 truncate font-mono text-[10px] leading-tight text-zinc-400">{iface.ip}</p>
          ) : null}
        </div>
      </div>
      <Handle type="target" position={Position.Left} id="tl" className="!h-2 !w-2" />
      <Handle type="source" position={Position.Right} id="sr" className="!h-2 !w-2" />
      <Handle type="target" position={Position.Top} id="tt" className="!h-2 !w-2" />
      <Handle type="source" position={Position.Bottom} id="sb" className="!h-2 !w-2" />
    </div>
  );
}

const EDGE_TYPES = { wireless: WirelessEdge };

function shortInterface(name: string): string {
  return name
    .replace('GigabitEthernet', 'Gi')
    .replace('FastEthernet', 'Fa')
    .replace('Ethernet', 'Eth');
}

function CanvasInner() {
  const devices = useNetworkStore((s) => s.devices);
  const links = useNetworkStore((s) => s.links);
  const zones = useNetworkStore((s) => s.zones);
  const notes = useNetworkStore((s) => s.notes);
  const selectedDeviceId = useNetworkStore((s) => s.selectedDeviceId);
  const selectedLinkId = useNetworkStore((s) => s.selectedLinkId);
  const selectedZoneId = useNetworkStore((s) => s.selectedZoneId);
  const selectedNoteId = useNetworkStore((s) => s.selectedNoteId);
  const tool = useNetworkStore((s) => s.tool);
  const simMode = useNetworkStore((s) => s.simMode);
  const lastPacket = useNetworkStore((s) => s.lastPacket);
  const pingBurstCount = useNetworkStore((s) => s.pingBurstCount);
  const setPingBurstCount = useNetworkStore((s) => s.setPingBurstCount);
  const connectionMedia = useNetworkStore((s) => s.connectionMedia);
  const selectDevice = useNetworkStore((s) => s.selectDevice);
  const selectZone = useNetworkStore((s) => s.selectZone);
  const selectLink = useNetworkStore((s) => s.selectLink);
  const selectNote = useNetworkStore((s) => s.selectNote);
  const clearSelection = useNetworkStore((s) => s.clearSelection);
  const moveDevice = useNetworkStore((s) => s.moveDevice);
  const moveZone = useNetworkStore((s) => s.moveZone);
  const addNote = useNetworkStore((s) => s.addNote);
  const moveNote = useNetworkStore((s) => s.moveNote);
  const addDevice = useNetworkStore((s) => s.addDevice);
  const updateDevice = useNetworkStore((s) => s.updateDevice);
  const duplicateDevice = useNetworkStore((s) => s.duplicateDevice);
  const deleteDevice = useNetworkStore((s) => s.deleteDevice);
  const updateLink = useNetworkStore((s) => s.updateLink);
  const deleteLink = useNetworkStore((s) => s.deleteLink);
  const runDhcp = useNetworkStore((s) => s.runDhcp);
  const openDesktop = useNetworkStore((s) => s.openDesktop);
  const sendPing = useNetworkStore((s) => s.sendPing);
  const sendPingBurst = useNetworkStore((s) => s.sendPingBurst);
  const setTool = useNetworkStore((s) => s.setTool);
  const addZone = useNetworkStore((s) => s.addZone);
  const addNotification = useNetworkStore((s) => s.addNotification);
  const loadTemplate = useNetworkStore((s) => s.loadTemplate);

  const { screenToFlowPosition, fitView } = useReactFlow();
  const [pending, setPending] = useState<PendingConnection | null>(null);
  const [pingSource, setPingSource] = useState<string | null>(null);
  const [traceOpen, setTraceOpen] = useState(false);
  const [highlight, setHighlight] = useState(false);
  const [renamingDeviceId, setRenamingDeviceId] = useState<string | null>(null);
  const [contextMenu, setContextMenu] = useState<
    | { kind: 'device'; deviceId: string; x: number; y: number }
    | { kind: 'link'; linkId: string; x: number; y: number }
    | { kind: 'pane'; x: number; y: number; flowX: number; flowY: number }
    | null
  >(null);
  const wrapperRef = useRef<HTMLDivElement>(null);
  const previousCount = useRef(devices.length);
  const highlightTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const handleCommitRename = useCallback(
    (deviceId: string, newName: string) => {
      updateDevice(deviceId, (current) => ({
        ...current,
        name: newName,
        config: {
          ...current.config,
          hostname: newName.toLowerCase().replace(/\s+/g, '-'),
        },
      }));
      setRenamingDeviceId(null);
    },
    [updateDevice],
  );

  const handleCancelRename = useCallback(() => {
    setRenamingDeviceId(null);
  }, []);

  // Atajo F2 para renombrar nodo seleccionado + Escape para cerrar menú contextual
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const editing =
        target?.tagName === 'INPUT' ||
        target?.tagName === 'TEXTAREA' ||
        target?.tagName === 'SELECT';
      if (event.key === 'Escape' && contextMenu) {
        setContextMenu(null);
        return;
      }
      if (!editing && event.key === 'F2' && selectedDeviceId) {
        event.preventDefault();
        setContextMenu(null);
        setRenamingDeviceId(selectedDeviceId);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedDeviceId, contextMenu]);

  useEffect(() => {
    if (previousCount.current === 0 && devices.length > 0) {
      setTimeout(() => fitView({ padding: 0.22, duration: 500 }), 120);
    }
    previousCount.current = devices.length;
  }, [devices.length, fitView]);

  useEffect(() => {
    if (tool !== 'ping') setPingSource(null);
  }, [tool]);

  useEffect(() => {
    if (!lastPacket) return;
    setTraceOpen(true);
    setHighlight(true);
    if (highlightTimer.current) clearTimeout(highlightTimer.current);
    highlightTimer.current = setTimeout(() => setHighlight(false), 3400);
    return () => {
      if (highlightTimer.current) clearTimeout(highlightTimer.current);
    };
  }, [lastPacket]);

  const nodes = useMemo<Node[]>(() => {
    const zoneNodes: Node[] = zones.map((zone) => ({
      id: zone.id,
      type: 'subnetZone',
      position: { x: zone.x, y: zone.y },
      data: { zone },
      style: { width: zone.width, height: zone.height },
      selected: selectedZoneId === zone.id,
      draggable: true,
      selectable: true,
      zIndex: 0,
    }));
    const deviceNodes: Node[] = devices.map((device) => {
      let packetStatus: 'ok' | 'drop' | undefined;
      let packetHint: string | undefined;
      if (highlight && lastPacket) {
        if (lastPacket.success && lastPacket.targetId === device.id) {
          packetStatus = 'ok';
          packetHint = `✓ Entregado · RTT ${lastPacket.rttMs ?? 1} ms`;
        } else if (
          !lastPacket.success &&
          (lastPacket.dropDeviceId === device.id ||
            (!lastPacket.dropDeviceId && !lastPacket.dropLinkId && lastPacket.sourceId === device.id))
        ) {
          packetStatus = 'drop';
          packetHint = `✗ ${lastPacket.statusLabel ?? 'Descartado'}`;
        }
      }
      return {
        id: device.id,
        type: isBuiltinDeviceType(device.type) ? 'device' : 'pluginDevice',
        position: { x: device.x, y: device.y },
        data: {
          device,
          packetStatus,
          packetHint,
          isRenaming: renamingDeviceId === device.id,
          onCommitRename: handleCommitRename,
          onCancelRename: handleCancelRename,
        },
        selected: selectedDeviceId === device.id,
        draggable: renamingDeviceId !== device.id,
        selectable: true,
        zIndex: 2,
      };
    });
    const noteNodes: Node[] = notes.map((note) => ({
      id: note.id,
      type: 'canvasNote',
      position: { x: note.x, y: note.y },
      data: { note },
      style: { width: note.width, height: note.height },
      selected: selectedNoteId === note.id,
      draggable: true,
      selectable: true,
      zIndex: 1,
    }));
    return [...zoneNodes, ...noteNodes, ...deviceNodes];
  }, [
    zones,
    notes,
    devices,
    selectedZoneId,
    selectedNoteId,
    selectedDeviceId,
    highlight,
    lastPacket,
    renamingDeviceId,
    handleCommitRename,
    handleCancelRename,
  ]);

  const edges = useMemo<Edge[]>(() => {
    return links.map((link) => {
      const source = devices.find((d) => d.id === link.source);
      const target = devices.find((d) => d.id === link.target);
      const sourceIface = source?.interfaces.find((i) => i.id === link.sourceInterface);
      const targetIface = target?.interfaces.find((i) => i.id === link.targetInterface);
      const isWireless =
        link.wireless ??
        (sourceIface?.kind === 'wifi' && targetIface?.kind === 'wifi');
      const color =
        link.status === 'down'
          ? '#ef4444'
          : isWireless
            ? '#38bdf8'
            : EDGE_COLORS[link.media];
      const isDropLink = Boolean(highlight && lastPacket && !lastPacket.success && lastPacket.dropLinkId === link.id);
      const isActive = Boolean(highlight && lastPacket?.pathLinkIds.includes(link.id));
      const baseLabel = `${shortInterface(sourceIface?.name ?? '?')} ↔ ${shortInterface(targetIface?.name ?? '?')}`;
      const qualitySuffix =
        (link.packetLossPercent ?? 0) > 0
          ? ` · ${link.packetLossPercent}% loss`
          : (link.latencyMs ?? 0) >= 20
            ? ` · ${link.latencyMs}ms`
            : '';
      const edgeLabel = isDropLink
        ? `✗ ${lastPacket?.failureCategory === 'packet-loss' ? 'PERDIDO' : 'DROP'} · ${baseLabel}`
        : `${isWireless ? 'Wi-Fi · ' : ''}${baseLabel}${qualitySuffix}`;
      return {
        id: link.id,
        source: link.source,
        target: link.target,
        type: isWireless ? 'wireless' : 'smoothstep',
        label: edgeLabel,
        data: { packetActive: isActive && !isDropLink },
        animated: isActive && !isDropLink,
        className: isActive && !isDropLink ? 'packet-edge' : undefined,
        selected: selectedLinkId === link.id,
        labelStyle: {
          fill: isDropLink ? '#fecaca' : isActive && lastPacket?.success ? '#bbf7d0' : '#a1a1aa',
          fontSize: 9,
          fontFamily: 'monospace',
          fontWeight: isDropLink ? 600 : 400,
        },
        labelBgStyle: {
          fill: isDropLink ? '#7f1d1d' : 'rgb(var(--ink-900))',
          fillOpacity: 0.95,
        },
        labelBgPadding: [4, 2] as [number, number],
        labelBgBorderRadius: 3,
        style: {
          stroke: isDropLink
            ? '#ef4444'
            : isActive
              ? lastPacket?.success
                ? '#22c55e'
                : '#eab308'
              : selectedLinkId === link.id
                ? '#3b82f6'
                : color,
          strokeWidth: isDropLink ? 2.5 : isActive ? 2.2 : 1.5,
          strokeDasharray: isWireless
            ? undefined
            : link.status === 'down' || isDropLink
              ? '5 4'
              : undefined,
          opacity: link.status === 'down' ? 0.6 : 1,
        },
      };
    });
  }, [links, devices, highlight, lastPacket, selectedLinkId]);

  const handleNodesChange = useCallback(
    (changes: NodeChange[]) => {
      for (const change of changes) {
        if (change.type === 'position' && change.position) {
          const isZone = zones.some((z) => z.id === change.id);
          const isNote = notes.some((n) => n.id === change.id);
          if (isZone) moveZone(change.id, change.position.x, change.position.y);
          else if (isNote) moveNote(change.id, change.position.x, change.position.y);
          else moveDevice(change.id, change.position.x, change.position.y);
        }
        if (change.type === 'select' && change.selected) {
          const isZone = zones.some((z) => z.id === change.id);
          const isNote = notes.some((n) => n.id === change.id);
          if (isZone) selectZone(change.id);
          else if (isNote) selectNote(change.id);
          else selectDevice(change.id);
        }
      }
    },
    [zones, notes, moveZone, moveNote, moveDevice, selectZone, selectNote, selectDevice],
  );

  const handleEdgesChange = useCallback(
    (changes: EdgeChange[]) => {
      for (const change of changes) {
        if (change.type === 'remove') deleteLink(change.id);
        if (change.type === 'select' && change.selected) selectLink(change.id);
      }
    },
    [deleteLink, selectLink],
  );

  const handleConnect = useCallback((connection: Connection) => {
    if (!connection.source || !connection.target) return;
    if (connection.source === connection.target) return;
    setPending({ sourceId: connection.source, targetId: connection.target });
  }, []);

  const handleNodeClick = useCallback(
    (_event: ReactMouseEvent, node: Node) => {
      if (node.type === 'subnetZone') {
        selectZone(node.id);
        return;
      }
      if (node.type === 'canvasNote') {
        selectNote(node.id);
        return;
      }
      if (tool === 'ping') {
        if (!pingSource) {
          setPingSource(node.id);
          addNotification({
            type: 'info',
            title: 'Origen seleccionado',
            message: 'Ahora haz clic en el equipo de destino.',
          });
        } else if (pingSource === node.id) {
          setPingSource(null);
        } else {
          if (pingBurstCount > 1) {
            sendPingBurst(pingSource, node.id, pingBurstCount);
          } else {
            sendPing(pingSource, node.id);
          }
          setPingSource(null);
        }
        return;
      }
      selectDevice(node.id);
    },
    [tool, pingSource, pingBurstCount, selectZone, selectDevice, addNotification, sendPing, sendPingBurst],
  );

  const handleNodeDoubleClick = useCallback(
    (_event: ReactMouseEvent, node: Node) => {
      if (node.type !== 'device') return;
      const device = devices.find((d) => d.id === node.id);
      if (!device) return;
      if (isTerminalDevice(device)) {
        openDesktop(device.id);
      } else {
        selectDevice(device.id);
      }
    },
    [devices, openDesktop, selectDevice],
  );

  const handlePaneClick = useCallback(
    (event: ReactMouseEvent) => {
      setContextMenu(null);
      if (tool === 'zone') {
        const position = screenToFlowPosition({ x: event.clientX, y: event.clientY });
        const index = zones.length;
        const third = Math.min(250, 100 + index);
        const colors = ['#3b82f6', '#22c55e', '#8b5cf6', '#eab308', '#ef4444'];
        const zone = addZone({
          name: `Zona ${index + 1}`,
          network: `192.168.${third}.0`,
          prefix: 24,
          vlanId: 10 + index,
          color: colors[index % colors.length],
          x: Math.max(20, position.x - 170),
          y: Math.max(20, position.y - 110),
          width: 340,
          height: 220,
          gateway: `192.168.${third}.1`,
          autoAssign: false,
        });
        setTool('select');
        selectZone(zone);
        addNotification({
          type: 'success',
          title: 'Zona creada',
          message: 'Ajusta red, VLAN y auto-asigna IPs desde el inspector derecho.',
        });
        return;
      }
      clearSelection();
    },
    [tool, zones.length, screenToFlowPosition, addZone, setTool, selectZone, addNotification, clearSelection],
  );

  const relativeMenuPos = useCallback((clientX: number, clientY: number) => {
    const rect = wrapperRef.current?.getBoundingClientRect();
    if (!rect) return { x: clientX, y: clientY };
    const x = Math.min(Math.max(8, clientX - rect.left), Math.max(8, rect.width - 230));
    const y = Math.min(Math.max(8, clientY - rect.top), Math.max(8, rect.height - 290));
    return { x, y };
  }, []);

  const handleNodeContextMenu = useCallback(
    (event: ReactMouseEvent, node: Node) => {
      event.preventDefault();
      if (node.type !== 'device') {
        selectZone(node.id);
        setContextMenu(null);
        return;
      }
      selectDevice(node.id);
      const pos = relativeMenuPos(event.clientX, event.clientY);
      setContextMenu({ kind: 'device', deviceId: node.id, x: pos.x, y: pos.y });
    },
    [relativeMenuPos, selectDevice, selectZone],
  );

  const handleEdgeContextMenu = useCallback(
    (event: ReactMouseEvent, edge: Edge) => {
      event.preventDefault();
      selectLink(edge.id);
      const pos = relativeMenuPos(event.clientX, event.clientY);
      setContextMenu({ kind: 'link', linkId: edge.id, x: pos.x, y: pos.y });
    },
    [relativeMenuPos, selectLink],
  );

  const handlePaneContextMenu = useCallback(
    (event: MouseEvent | ReactMouseEvent) => {
      event.preventDefault();
      const pos = relativeMenuPos(event.clientX, event.clientY);
      const flowPos = screenToFlowPosition({ x: event.clientX, y: event.clientY });
      setContextMenu({ kind: 'pane', x: pos.x, y: pos.y, flowX: flowPos.x, flowY: flowPos.y });
    },
    [relativeMenuPos, screenToFlowPosition],
  );

  const sourceDevice = pingSource ? devices.find((d) => d.id === pingSource) : null;
  const canTrace = Boolean(lastPacket);
  const ctxDevice =
    contextMenu?.kind === 'device'
      ? devices.find((d) => d.id === contextMenu.deviceId) ?? null
      : null;
  const ctxLink =
    contextMenu?.kind === 'link'
      ? links.find((l) => l.id === contextMenu.linkId) ?? null
      : null;

  return (
    <div ref={wrapperRef} className="relative h-full w-full overflow-hidden">
      <ReactFlow
        nodes={nodes}
        edges={edges}
        nodeTypes={NODE_TYPES}
        edgeTypes={EDGE_TYPES}
        onNodesChange={handleNodesChange}
        onEdgesChange={handleEdgesChange}
        onConnect={handleConnect}
        onNodeClick={(e, n) => {
          setContextMenu(null);
          handleNodeClick(e, n);
        }}
        onNodeDoubleClick={handleNodeDoubleClick}
        onNodeContextMenu={handleNodeContextMenu}
        onEdgeClick={(_event, edge) => {
          setContextMenu(null);
          selectLink(edge.id);
        }}
        onEdgeContextMenu={handleEdgeContextMenu}
        onPaneClick={handlePaneClick}
        onPaneContextMenu={handlePaneContextMenu}
        onMoveStart={() => setContextMenu(null)}
        fitView
        fitViewOptions={{ padding: 0.24 }}
        minZoom={0.2}
        maxZoom={2.6}
        zoomOnDoubleClick={false}
        deleteKeyCode={null}
        proOptions={{ hideAttribution: true }}
        defaultEdgeOptions={{ type: 'smoothstep' }}
        style={{ background: 'transparent' }}
      >
        <Background variant={BackgroundVariant.Dots} gap={20} size={1} color="var(--canvas-dot)" />
        <Controls position="top-right" showInteractive={false} />
        <MiniMap
          position="bottom-right"
          pannable
          zoomable
          style={{ width: 148, height: 92 }}
          maskColor="rgba(14,16,19,0.6)"
          nodeColor={(node) =>
            node.type === 'subnetZone'
              ? `${(node.data as { zone?: { color?: string } }).zone?.color ?? '#262a33'}44`
              : '#3b82f6'
          }
        />
      </ReactFlow>

      {/* Botón discreto para reabrir última traza PDU si está cerrada */}
      {canTrace && !traceOpen ? (
        <button
          type="button"
          className="absolute bottom-3 left-3 z-20 flex items-center gap-1.5 rounded border border-ink-700 bg-ink-900 px-2.5 py-1 text-[11px] font-medium text-zinc-300 transition hover:border-brand-500 hover:text-white"
          onClick={() => setTraceOpen(true)}
        >
          <Activity size={12} className="text-brand-500" />
          Última traza PDU
        </button>
      ) : null}

      {/* Banner de herramienta */}
      {tool === 'ping' || tool === 'zone' ? (
        <div className="absolute left-1/2 top-3 z-20 -translate-x-1/2">
          <div className="flex items-center gap-2.5 rounded-md border border-ink-700 bg-ink-900 px-3 py-1.5 shadow-panel">
            {tool === 'ping' ? (
              <>
                <Crosshair size={14} className="text-brand-500" />
                <p className="text-[11px] text-zinc-300">
                  {sourceDevice ? (
                    <>
                      Origen <span className="font-semibold text-white">{sourceDevice.name}</span> · elige el
                      destino
                    </>
                  ) : (
                    'Haz clic en el nodo de origen del Ping / PDU'
                  )}
                </p>
                <div className="flex items-center gap-0.5 rounded border border-ink-700 bg-ink-950 p-0.5">
                  {[1, 4, 10].map((n) => (
                    <button
                      key={n}
                      type="button"
                      onClick={() => setPingBurstCount(n)}
                      className={cn(
                        'rounded-sm px-1.5 py-0.5 font-mono text-[9.5px] font-medium transition',
                        pingBurstCount === n
                          ? 'bg-brand-500 text-white'
                          : 'text-zinc-500 hover:text-zinc-200',
                      )}
                      title={`Enviar ráfaga de ${n} paquete(s)`}
                    >
                      {n}x
                    </button>
                  ))}
                </div>
              </>
            ) : (
              <>
                <ScanLine size={14} className="text-brand-500" />
                <p className="text-[11px] text-zinc-300">
                  Haz clic en el lienzo para crear una zona de subred
                </p>
              </>
            )}
            <button
              className="icon-btn h-6 w-6"
              onClick={() => {
                setTool('select');
                setPingSource(null);
              }}
              aria-label="Cancelar"
            >
              <X size={12} />
            </button>
          </div>
        </div>
      ) : null}

      {/* Estado vacío sobrio */}
      {devices.length === 0 && zones.length === 0 && notes.length === 0 ? (
        <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center p-6">
          <div className="pointer-events-auto w-full max-w-md rounded-md border border-ink-700 bg-ink-900 p-5 text-center shadow-panel">
            <h3 className="text-sm font-semibold text-white">Lienzo vacío</h3>
            <p className="mt-1 text-xs text-zinc-400">
              Agrega equipos desde el panel izquierdo o carga una plantilla de referencia.
            </p>
            <div className="mt-4 flex flex-wrap justify-center gap-2">
              <Button variant="primary" onClick={() => loadTemplate('red-casa')}>
                <MousePointerClick size={12} />
                Red de Casa
              </Button>
              <Button variant="secondary" onClick={() => loadTemplate('oficina-pyme')}>
                Oficina PyME
              </Button>
              <Button variant="secondary" onClick={() => loadTemplate('vlans')}>
                <Layers size={12} />
                VLANs
              </Button>
            </div>
          </div>
        </div>
      ) : null}

      {/* Panel de traza */}
      {traceOpen && lastPacket ? (
        <div className="absolute bottom-3 left-3 z-30">
          <PacketTracePanel
            result={lastPacket}
            stepMode={simMode === 'step'}
            onClose={() => setTraceOpen(false)}
          />
        </div>
      ) : null}

      {/* Menú contextual (clic derecho en nodo, enlace o lienzo) */}
      {contextMenu ? (
        <div
          className="absolute z-50 w-52 overflow-hidden rounded-md border border-ink-700 bg-ink-900 py-1 shadow-panel animate-floatIn"
          style={{ left: contextMenu.x, top: contextMenu.y }}
          onContextMenu={(e) => e.preventDefault()}
        >
          {contextMenu.kind === 'device' && ctxDevice ? (
            <>
              <div className="flex items-center gap-2 border-b border-ink-700 px-2.5 py-1.5">
                <DeviceIcon type={ctxDevice.type} size={15} className="shrink-0 text-zinc-400" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[11px] font-semibold text-white">{ctxDevice.name}</p>
                  <p className="truncate font-mono text-[9.5px] text-zinc-500">
                    {primaryInterface(ctxDevice)?.ip ?? getDeviceMeta(ctxDevice.type).short}
                  </p>
                </div>
              </div>

              <button
                type="button"
                className="flex w-full items-center gap-2 px-2.5 py-1.5 text-left text-[11px] text-zinc-200 hover:bg-ink-800 hover:text-white"
                onClick={() => {
                  setRenamingDeviceId(ctxDevice.id);
                  setContextMenu(null);
                }}
              >
                <Pencil size={12} className="text-zinc-400" />
                <span className="flex-1">Renombrar</span>
                <span className="font-mono text-[9.5px] text-zinc-500">F2</span>
              </button>

              {isTerminalDevice(ctxDevice) ? (
                <button
                  type="button"
                  className="flex w-full items-center gap-2 px-2.5 py-1.5 text-left text-[11px] text-zinc-200 hover:bg-ink-800 hover:text-white"
                  onClick={() => {
                    openDesktop(ctxDevice.id);
                    setContextMenu(null);
                  }}
                >
                  <Monitor size={12} className="text-brand-500" />
                  <span className="flex-1">Abrir escritorio / CLI</span>
                </button>
              ) : null}

              <button
                type="button"
                className="flex w-full items-center gap-2 px-2.5 py-1.5 text-left text-[11px] text-zinc-200 hover:bg-ink-800 hover:text-white"
                onClick={() => {
                  setTool('ping');
                  setPingSource(ctxDevice.id);
                  setContextMenu(null);
                  addNotification({
                    type: 'info',
                    title: `Ping desde ${ctxDevice.name}`,
                    message: 'Haz clic en el nodo destino.',
                  });
                }}
              >
                <Crosshair size={12} className="text-zinc-400" />
                <span className="flex-1">Enviar Ping desde aquí</span>
              </button>

              {isEndDevice(ctxDevice) ? (
                <button
                  type="button"
                  className="flex w-full items-center gap-2 px-2.5 py-1.5 text-left text-[11px] text-zinc-200 hover:bg-ink-800 hover:text-white"
                  onClick={() => {
                    runDhcp(ctxDevice.id);
                    setContextMenu(null);
                  }}
                >
                  <RefreshCw size={12} className="text-zinc-400" />
                  <span className="flex-1">Renovar IP (DHCP)</span>
                </button>
              ) : null}

              {primaryInterface(ctxDevice)?.ip ? (
                <button
                  type="button"
                  className="flex w-full items-center gap-2 px-2.5 py-1.5 text-left text-[11px] text-zinc-200 hover:bg-ink-800 hover:text-white"
                  onClick={() => {
                    const ip = primaryInterface(ctxDevice)?.ip ?? '';
                    void navigator.clipboard?.writeText(ip);
                    addNotification({ type: 'info', title: 'IP copiada', message: ip });
                    setContextMenu(null);
                  }}
                >
                  <ClipboardCopy size={12} className="text-zinc-400" />
                  <span className="flex-1">Copiar IP</span>
                </button>
              ) : null}

              <div className="my-1 border-t border-ink-700" />

              <button
                type="button"
                className="flex w-full items-center gap-2 px-2.5 py-1.5 text-left text-[11px] text-zinc-200 hover:bg-ink-800 hover:text-white"
                onClick={() => {
                  duplicateDevice(ctxDevice.id);
                  setContextMenu(null);
                }}
              >
                <Copy size={12} className="text-zinc-400" />
                <span className="flex-1">Duplicar</span>
              </button>

              <button
                type="button"
                className="flex w-full items-center gap-2 px-2.5 py-1.5 text-left text-[11px] text-red-400 hover:bg-red-500/10"
                onClick={() => {
                  deleteDevice(ctxDevice.id);
                  setContextMenu(null);
                }}
              >
                <Trash2 size={12} />
                <span className="flex-1">Eliminar equipo</span>
                <span className="font-mono text-[9.5px] text-red-400/70">Supr</span>
              </button>
            </>
          ) : null}

          {contextMenu.kind === 'link' && ctxLink ? (
            <>
              <div className="border-b border-ink-700 px-2.5 py-1.5">
                <p className="truncate text-[11px] font-semibold text-white">
                  {linkSummary(ctxLink, devices)}
                </p>
                <p className="font-mono text-[9.5px] text-zinc-500">
                  {MEDIA_META[ctxLink.media].short} · {ctxLink.lengthM}m · {ctxLink.status}
                </p>
              </div>

              <button
                type="button"
                className="flex w-full items-center gap-2 px-2.5 py-1.5 text-left text-[11px] text-zinc-200 hover:bg-ink-800 hover:text-white"
                onClick={() => {
                  updateLink(ctxLink.id, { status: ctxLink.status === 'up' ? 'down' : 'up' });
                  setContextMenu(null);
                }}
              >
                <Power size={12} className={ctxLink.status === 'up' ? 'text-yellow-500' : 'text-green-500'} />
                <span className="flex-1">
                  {ctxLink.status === 'up' ? 'Apagar enlace (down)' : 'Encender enlace (up)'}
                </span>
              </button>

              <button
                type="button"
                className="flex w-full items-center gap-2 px-2.5 py-1.5 text-left text-[11px] text-zinc-200 hover:bg-ink-800 hover:text-white"
                onClick={() => {
                  sendPing(ctxLink.source, ctxLink.target);
                  setContextMenu(null);
                }}
              >
                <Activity size={12} className="text-zinc-400" />
                <span className="flex-1">Probar enlace (Ping)</span>
              </button>

              <button
                type="button"
                className="flex w-full items-center gap-2 px-2.5 py-1.5 text-left text-[11px] text-zinc-200 hover:bg-ink-800 hover:text-white"
                onClick={() => {
                  selectLink(ctxLink.id);
                  setContextMenu(null);
                }}
              >
                <SlidersHorizontal size={12} className="text-zinc-400" />
                <span className="flex-1">Calidad / Packet Loss</span>
              </button>

              <div className="my-1 border-t border-ink-700" />

              <button
                type="button"
                className="flex w-full items-center gap-2 px-2.5 py-1.5 text-left text-[11px] text-red-400 hover:bg-red-500/10"
                onClick={() => {
                  deleteLink(ctxLink.id);
                  setContextMenu(null);
                }}
              >
                <Trash2 size={12} />
                <span className="flex-1">              Eliminar enlace
</span>
              </button>
            </>
          ) : null}

          {contextMenu.kind === 'pane' ? (
            <>
              <div className="border-b border-ink-700 px-2.5 py-1 text-[9.5px] font-semibold uppercase tracking-wider text-zinc-500">
                Agregar equipo aquí
              </div>
              {(
                [
                  'router',
                  'mikrotik',
                  'modem-ont',
                  'switch-l2',
                  'omada-controller',
                  'firewall',
                  'server-web',
                  'server-db',
                  'nas',
                  'pc',
                  'laptop',
                  ...listDevicePlugins()
                    .filter((plugin) => !isBuiltinDeviceType(plugin.type))
                    .map((plugin) => plugin.type),
                ] as DeviceType[]
              ).map((type) => (
                <button
                  key={type}
                  type="button"
                  className="flex w-full items-center gap-2 px-2.5 py-1.5 text-left text-[11px] text-zinc-200 hover:bg-ink-800 hover:text-white"
                  onClick={() => {
                    addDevice(type, Math.round(contextMenu.flowX - 65), Math.round(contextMenu.flowY - 22));
                    setContextMenu(null);
                  }}
                >
                  <DeviceIcon type={type} size={14} className="text-zinc-400" />
                  <span className="flex-1">{getDeviceMeta(type).short}</span>
                </button>
              ))}

              <div className="my-1 border-t border-ink-700" />

              <button
                type="button"
                className="flex w-full items-center gap-2 px-2.5 py-1.5 text-left text-[11px] text-zinc-200 hover:bg-ink-800 hover:text-white"
                onClick={() => {
                  addNote({
                    title: 'Nota de red',
                    text: 'Anota aquí IPs, contraseñas o detalles del cableado.',
                    color: '#eab308',
                    x: Math.max(20, contextMenu.flowX - 110),
                    y: Math.max(20, contextMenu.flowY - 55),
                    width: 230,
                    height: 120,
                  });
                  setContextMenu(null);
                }}
              >
                <StickyNote size={12} className="text-yellow-500" />
                <span className="flex-1">Agregar nota / etiqueta</span>
              </button>

              <button
                type="button"
                className="flex w-full items-center gap-2 px-2.5 py-1.5 text-left text-[11px] text-zinc-200 hover:bg-ink-800 hover:text-white"
                onClick={() => {
                  const index = zones.length;
                  const third = Math.min(250, 100 + index);
                  const id = addZone({
                    name: `Zona ${index + 1}`,
                    network: `192.168.${third}.0`,
                    prefix: 24,
                    vlanId: 10 + index,
                    color: '#3b82f6',
                    x: Math.max(20, contextMenu.flowX - 170),
                    y: Math.max(20, contextMenu.flowY - 110),
                    width: 340,
                    height: 220,
                    gateway: `192.168.${third}.1`,
                    autoAssign: false,
                  });
                  selectZone(id);
                  setContextMenu(null);
                }}
              >
                <ScanLine size={12} className="text-zinc-400" />
                <span className="flex-1">Crear zona aquí</span>
              </button>

              <button
                type="button"
                className="flex w-full items-center gap-2 px-2.5 py-1.5 text-left text-[11px] text-zinc-200 hover:bg-ink-800 hover:text-white"
                onClick={() => {
                  fitView({ padding: 0.22, duration: 300 });
                  setContextMenu(null);
                }}
              >
                <Maximize2 size={12} className="text-zinc-400" />
                <span className="flex-1">Ajustar vista</span>
              </button>
            </>
          ) : null}
        </div>
      ) : null}

      {pending ? (
        <PortSelectorModal
          pending={pending}
          onClose={() => setPending(null)}
        />
      ) : null}

      {/* Indicador discreto de medio por defecto */}
      <div className="pointer-events-none absolute bottom-3 right-3 z-10 flex items-center gap-1.5 rounded border border-ink-700 bg-ink-900 px-2 py-1 font-mono text-[10px] text-zinc-400">
        <Cable size={11} style={{ color: EDGE_COLORS[connectionMedia] }} />
        {MEDIA_META[connectionMedia].short}
      </div>
    </div>
  );
}

export function NetworkCanvas() {
  return (
    <ReactFlowProvider>
      <CanvasInner />
    </ReactFlowProvider>
  );
}

export function canvasDeviceLabel(device: Device): string {
  const iface = primaryInterface(device);
  const prefix = iface?.mask ? maskToPrefix(iface.mask) : undefined;
  return `${device.name} · ${iface?.ip ?? 'sin IP'}${prefix ? `/${prefix}` : ''} · ${getDeviceMeta(device.type).short}`;
}

export function linkSummary(link: Link, devices: Device[]): string {
  const source = devices.find((d) => d.id === link.source);
  const target = devices.find((d) => d.id === link.target);
  return `${source?.name ?? '?'} ↔ ${target?.name ?? '?'}`;
}
