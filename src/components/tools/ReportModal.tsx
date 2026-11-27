import { useMemo, useRef } from 'react';
import { Download, FileText, Printer } from 'lucide-react';
import { buildReport } from '../../engine/reportEngine';
import { useNetworkStore } from '../../store/useNetworkStore';
import { Button, Modal } from '../ui/primitives';

function safeName(name: string): string {
  return (
    name
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '') || 'informe-red'
  );
}

export function ReportModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const workspaceName = useNetworkStore((s) => s.workspaceName);
  const devices = useNetworkStore((s) => s.devices);
  const links = useNetworkStore((s) => s.links);
  const zones = useNetworkStore((s) => s.zones);
  const notes = useNetworkStore((s) => s.notes);
  const packetLogs = useNetworkStore((s) => s.packetLogs);
  const lastBurst = useNetworkStore((s) => s.lastBurst);
  const addNotification = useNetworkStore((s) => s.addNotification);
  const frameRef = useRef<HTMLIFrameElement>(null);

  const html = useMemo(
    () =>
      buildReport({
        workspaceName,
        devices,
        links,
        zones,
        notes,
        packetLogs,
        lastBurst,
      }),
    [workspaceName, devices, links, zones, notes, packetLogs, lastBurst],
  );

  const download = () => {
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `${safeName(workspaceName)}.informe.html`;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(url);
    addNotification({
      type: 'success',
      title: 'Informe descargado',
      message: `${safeName(workspaceName)}.informe.html`,
    });
  };

  const print = () => {
    const frame = frameRef.current;
    if (!frame?.contentWindow) return;
    frame.contentWindow.focus();
    frame.contentWindow.print();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Informe de red"
      subtitle="Vista previa autocontenida, lista para imprimir o guardar como PDF"
      icon={FileText}
      size="full"
      footer={
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="font-mono text-[10px] text-zinc-500">
            {devices.length} equipos · {links.length} enlaces · {zones.length} zonas
          </span>
          <div className="flex gap-1.5">
            <Button variant="secondary" onClick={download}>
              <Download size={12} />
              Descargar HTML
            </Button>
            <Button variant="primary" onClick={print}>
              <Printer size={12} />
              Imprimir / Guardar PDF
            </Button>
          </div>
        </div>
      }
    >
      <iframe
        ref={frameRef}
        title="Vista previa del informe"
        srcDoc={html}
        className="h-[calc(92vh-110px)] w-full border-0 bg-white"
      />
    </Modal>
  );
}
