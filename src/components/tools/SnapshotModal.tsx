import { useState } from 'react';
import { Archive, GitCompareArrows, History, RotateCcw, Trash2 } from 'lucide-react';
import { useNetworkStore } from '../../store/useNetworkStore';
import { Badge, Button, Field, Input, Modal } from '../ui/primitives';

const DIFF_LABEL = {
  added: 'Alta',
  removed: 'Baja',
  changed: 'Cambio',
} as const;

const DIFF_TONE = {
  added: 'ok',
  removed: 'danger',
  changed: 'warn',
} as const;

export function SnapshotModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const namedSnapshots = useNetworkStore((s) => s.namedSnapshots);
  const saveNamedSnapshot = useNetworkStore((s) => s.saveNamedSnapshot);
  const restoreNamedSnapshot = useNetworkStore((s) => s.restoreNamedSnapshot);
  const deleteNamedSnapshot = useNetworkStore((s) => s.deleteNamedSnapshot);
  const compareNamedSnapshot = useNetworkStore((s) => s.compareNamedSnapshot);
  const [name, setName] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const selected = namedSnapshots.find((item) => item.id === selectedId) ?? null;
  const diff = selected ? compareNamedSnapshot(selected.id) : [];

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Versiones guardadas"
      subtitle="Compara y restaura estados locales del proyecto"
      icon={Archive}
      size="lg"
      footer={
        <div className="flex items-center justify-between gap-2">
          <span className="font-mono text-[10px] text-zinc-500">
            {namedSnapshots.length}/20 versiones · el historial Undo/Redo no se altera al guardar
          </span>
          <Button variant="ghost" onClick={onClose}>
            Cerrar
          </Button>
        </div>
      }
    >
      <div className="space-y-4 p-4">
        <div className="flex flex-wrap items-end gap-2">
          <div className="min-w-[220px] flex-1">
            <Field label="Nombre de la versión">
              <Input
                value={name}
                placeholder="Ej. Antes de migrar a OSPF"
                onChange={(event) => setName(event.target.value)}
              />
            </Field>
          </div>
          <Button
            variant="primary"
            onClick={() => {
              saveNamedSnapshot(name);
              setName('');
            }}
          >
            <History size={12} />
            Guardar versión
          </Button>
        </div>

        {namedSnapshots.length === 0 ? (
          <p className="rounded border border-ink-700 bg-ink-950 p-4 text-center text-[11px] text-zinc-500">
            Aún no hay versiones guardadas.
          </p>
        ) : (
          <div className="space-y-1.5">
            {namedSnapshots.map((snapshotEntry) => (
              <div
                key={snapshotEntry.id}
                className="flex flex-wrap items-center gap-2 rounded border border-ink-700 bg-ink-950 px-3 py-2"
              >
                <button
                  type="button"
                  onClick={() => setSelectedId(snapshotEntry.id)}
                  className="min-w-[180px] flex-1 text-left"
                >
                  <span className="block truncate text-[11px] font-medium text-zinc-100">
                    {snapshotEntry.name}
                  </span>
                  <span className="font-mono text-[9.5px] text-zinc-500">
                    {new Date(snapshotEntry.createdAt).toLocaleString('es-ES')}
                  </span>
                </button>
                <Button
                  variant="ghost"
                  onClick={() => setSelectedId(snapshotEntry.id)}
                  title="Comparar con el estado actual"
                >
                  <GitCompareArrows size={12} />
                  Comparar
                </Button>
                <Button
                  variant="secondary"
                  onClick={() => {
                    if (
                      window.confirm(
                        `¿Restaurar "${snapshotEntry.name}"? Se reemplazará la topología actual.`,
                      )
                    ) {
                      restoreNamedSnapshot(snapshotEntry.id);
                      onClose();
                    }
                  }}
                >
                  <RotateCcw size={12} />
                  Restaurar
                </Button>
                <button
                  type="button"
                  className="icon-btn"
                  onClick={() => {
                    deleteNamedSnapshot(snapshotEntry.id);
                    if (selectedId === snapshotEntry.id) setSelectedId(null);
                  }}
                  title="Eliminar versión"
                >
                  <Trash2 size={12} />
                </button>
              </div>
            ))}
          </div>
        )}

        {selected ? (
          <div className="rounded border border-ink-700 bg-ink-950 p-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-semibold text-white">
                Diferencias con «{selected.name}»
              </h3>
              <Badge tone={diff.length === 0 ? 'ok' : 'warn'}>
                {diff.length === 0 ? 'Sin cambios' : `${diff.length} cambios`}
              </Badge>
            </div>
            {diff.length === 0 ? (
              <p className="mt-2 text-[10.5px] text-zinc-500">
                La topología actual coincide con la versión seleccionada.
              </p>
            ) : (
              <ul className="mt-2 max-h-56 space-y-1 overflow-auto text-[10.5px]">
                {diff.map((entry, index) => (
                  <li
                    key={`${entry.entity}-${entry.id}-${index}`}
                    className="flex flex-wrap items-center gap-2 border-b border-ink-800 py-1 last:border-0"
                  >
                    <Badge tone={DIFF_TONE[entry.kind]}>{DIFF_LABEL[entry.kind]}</Badge>
                    <span className="font-mono text-zinc-500">{entry.entity}</span>
                    <span className="text-zinc-200">{entry.label}</span>
                    {entry.detail ? (
                      <span className="text-zinc-500">{entry.detail}</span>
                    ) : null}
                  </li>
                ))}
              </ul>
            )}
          </div>
        ) : null}
      </div>
    </Modal>
  );
}
