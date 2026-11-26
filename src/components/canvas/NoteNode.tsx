import { memo } from 'react';
import { NodeResizer, type Node, type NodeProps } from '@xyflow/react';
import { StickyNote } from 'lucide-react';
import type { CanvasNote } from '../../types/network';
import { useNetworkStore } from '../../store/useNetworkStore';
import { cn } from '../ui/primitives';

export type NoteNodeData = { note: CanvasNote };

function NoteNodeInner({ data, selected }: NodeProps<Node<NoteNodeData>>) {
  const note = data.note;
  const updateNote = useNetworkStore((s) => s.updateNote);
  const moveNote = useNetworkStore((s) => s.moveNote);

  return (
    <div
      className={cn(
        'flex h-full w-full flex-col overflow-hidden rounded-md border bg-ink-900/95 text-left transition-colors',
        selected ? 'border-[1.5px] border-[#3b82f6]' : 'border-ink-600',
      )}
      style={{ borderTopWidth: 3, borderTopColor: note.color }}
    >
      <NodeResizer
        isVisible={selected}
        minWidth={160}
        minHeight={88}
        onResizeEnd={(_event, params) => {
          moveNote(note.id, params.x, params.y, params.width, params.height);
        }}
      />
      <div className="flex items-center gap-1.5 border-b border-ink-700 px-2.5 py-1.5">
        <StickyNote size={11} style={{ color: note.color }} className="shrink-0" />
        <input
          value={note.title}
          onChange={(e) => updateNote(note.id, { title: e.target.value })}
          onMouseDown={(e) => e.stopPropagation()}
          placeholder="Título de nota..."
          className="nodrag nopan min-w-0 flex-1 bg-transparent text-[11px] font-semibold text-white outline-none placeholder:text-zinc-500"
        />
      </div>
      <textarea
        value={note.text}
        onChange={(e) => updateNote(note.id, { text: e.target.value })}
        onMouseDown={(e) => e.stopPropagation()}
        placeholder="Escribe notas, credenciales, IPs o comentarios..."
        className="nodrag nopan min-h-0 flex-1 resize-none bg-transparent px-2.5 py-2 text-[10.5px] leading-relaxed text-zinc-300 outline-none placeholder:text-zinc-600"
      />
    </div>
  );
}

export const NoteNode = memo(NoteNodeInner);
