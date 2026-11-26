import { memo } from 'react';
import { NodeResizer, type Node, type NodeProps } from '@xyflow/react';
import { Wand2 } from 'lucide-react';
import type { SubnetZone } from '../../types/network';
import { getSubnetInfo } from '../../engine/subnetting';
import { useNetworkStore } from '../../store/useNetworkStore';
import { cn } from '../ui/primitives';

export type ZoneNodeData = { zone: SubnetZone };

function ZoneNodeInner({ data, selected }: NodeProps<Node<ZoneNodeData>>) {
  const zone = data.zone;
  const moveZone = useNetworkStore((s) => s.moveZone);
  const assignIpsToZone = useNetworkStore((s) => s.assignIpsToZone);
  const devices = useNetworkStore((s) => s.devices);
  const info = getSubnetInfo(zone.network, zone.prefix);
  const inside = devices.filter(
    (d) =>
      d.x >= zone.x &&
      d.x <= zone.x + zone.width &&
      d.y >= zone.y &&
      d.y <= zone.y + zone.height,
  ).length;

  return (
    <>
      <NodeResizer
        isVisible={selected}
        minWidth={220}
        minHeight={130}
        lineClassName="!border-brand-500/40"
        handleClassName="!bg-brand-500 !border-ink-950"
        onResize={(_event, params) => {
          moveZone(zone.id, params.x, params.y, params.width, params.height);
        }}
      />
      <div
        className={cn(
          'h-full w-full rounded-2xl border-2 border-dashed transition',
          selected && 'shadow-[0_0_0_2px_rgba(6,182,212,0.25)]',
        )}
        style={{
          borderColor: `${zone.color}99`,
          backgroundColor: `${zone.color}12`,
        }}
      >
        <div
          className="flex items-center gap-2 rounded-t-2xl px-3 py-2"
          style={{ backgroundColor: `${zone.color}1f` }}
        >
          <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: zone.color }} />
          <div className="min-w-0 flex-1">
            <p className="truncate text-[11.5px] font-bold" style={{ color: zone.color }}>
              {zone.name}
            </p>
            <p className="truncate font-mono text-[9.5px] text-slate-400">
              {zone.network}/{zone.prefix}
              {zone.vlanId ? ` · VLAN ${zone.vlanId}` : ''}
              {info ? ` · ${info.hostCount} hosts` : ''}
            </p>
          </div>
          <button
            type="button"
            className="nodrag flex items-center gap-1 rounded-md border border-ink-600/80 bg-ink-900/80 px-1.5 py-1 text-[9px] font-semibold text-slate-300 hover:border-brand-500/50 hover:text-white"
            onClick={(event) => {
              event.stopPropagation();
              assignIpsToZone(zone.id);
            }}
            title="Auto-asignar IPs a los equipos dentro de la zona"
          >
            <Wand2 size={10} />
            IPs
          </button>
        </div>
        <div className="flex items-center justify-between px-3 py-1.5 text-[9.5px] text-slate-500">
          <span>{inside} equipo{inside === 1 ? '' : 's'} dentro</span>
          <span className="font-mono">{info ? `GW ${info.firstHost}` : ''}</span>
        </div>
      </div>
    </>
  );
}

export const SubnetZoneNode = memo(ZoneNodeInner);
