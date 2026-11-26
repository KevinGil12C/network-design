import {
  Award,
  Boxes,
  Code2,
  Cpu,
  ExternalLink,
  Github,
  Globe2,
  Heart,
  Network,
  Scale,
  ShieldCheck,
  Sparkles,
  Terminal,
} from 'lucide-react';
import { PROJECT } from '../../data/project';
import { Badge, Button, CopyButton, Modal } from '../ui/primitives';

const STACK = [
  { name: 'React 18', detail: 'Interfaz de usuario', icon: Code2 },
  { name: 'TypeScript', detail: 'Tipado estricto', icon: ShieldCheck },
  { name: 'Vite', detail: 'Build ultrarrápido', icon: Cpu },
  { name: 'Tailwind CSS', detail: 'Diseño oscuro', icon: Sparkles },
  { name: 'React Flow', detail: 'Lienzo de topología', icon: Network },
  { name: 'xterm.js', detail: 'Terminal real', icon: Terminal },
  { name: 'Zustand', detail: 'Estado global', icon: Boxes },
  { name: 'Lucide', detail: 'Iconografía', icon: Award },
] as const;

export function CreditsModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      size="lg"
      icon={Heart}
      title="Créditos y autoría"
      subtitle="Conoce al autor, la licencia y las tecnologías detrás de Network Design."
      accent="brand"
      footer={
        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
          <span>
            © {PROJECT.year} {PROJECT.author}. Todos los derechos reservados bajo licencia {PROJECT.license}.
          </span>
          <Button variant="secondary" onClick={onClose}>
            Cerrar
          </Button>
        </div>
      }
    >
      <div className="space-y-5 p-5">
        <section className="relative overflow-hidden rounded-2xl border border-brand-500/25 bg-gradient-to-br from-brand-500/12 via-ink-900 to-violet-500/5 p-5">
          <div className="pointer-events-none absolute -right-12 -top-16 h-44 w-44 rounded-full bg-brand-500/10 blur-3xl" />
          <div className="relative flex flex-col gap-4 sm:flex-row sm:items-center">
            <span className="flex h-20 w-20 shrink-0 items-center justify-center rounded-2xl border border-brand-500/40 bg-ink-950/70 font-mono text-2xl font-black tracking-tight text-brand-300 shadow-glow">
              KCG
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone="brand">Autor y mantenedor</Badge>
                <Badge tone="ok">{PROJECT.license}</Badge>
                <Badge tone="violet">{PROJECT.year}</Badge>
              </div>
              <h3 className="mt-2 text-xl font-black tracking-tight text-white">{PROJECT.author}</h3>
              <p className="mt-0.5 font-mono text-xs text-brand-300">{PROJECT.handle}</p>
              <p className="mt-2 max-w-xl text-xs leading-relaxed text-slate-400">
                Ingeniero de redes y desarrollador full-stack. Network Design nace como una herramienta
                abierta para estudiar, documentar y validar arquitecturas de red sin depender de
                simuladores pesados.
              </p>
            </div>
          </div>
          <div className="relative mt-4 flex flex-wrap gap-2">
            <a
              href={PROJECT.homepage}
              target="_blank"
              rel="noreferrer"
              className="btn-secondary"
            >
              <Globe2 size={14} />
              kevscl.com
              <ExternalLink size={11} />
            </a>
            <a
              href={PROJECT.repo}
              target="_blank"
              rel="noreferrer"
              className="btn-secondary"
            >
              <Github size={14} />
              KevinGil12C/network-design
              <ExternalLink size={11} />
            </a>
            <CopyButton value={PROJECT.repo} label="Copiar repositorio" />
          </div>
        </section>

        <section className="grid gap-2.5 sm:grid-cols-3">
          {[
            {
              icon: Network,
              title: 'Diseño',
              text: 'Topología lógica, zonas de subred y rack 19” con patch cords.',
            },
            {
              icon: Cpu,
              title: 'Ingeniería',
              text: 'VLSM, supernetting, CIDR, IPAM, ACLs, NAT y rutas estáticas.',
            },
            {
              icon: Terminal,
              title: 'Operación',
              text: 'CLI Cisco IOS, Bash y Windows CMD con servicios reales simulados.',
            },
          ].map((item) => (
            <div
              key={item.title}
              className="rounded-xl border border-ink-700/70 bg-ink-900/60 p-3"
            >
              <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-brand-500/25 bg-brand-500/10 text-brand-300">
                <item.icon size={15} />
              </span>
              <p className="mt-2 text-xs font-bold text-slate-100">{item.title}</p>
              <p className="mt-0.5 text-[10.5px] leading-snug text-slate-500">{item.text}</p>
            </div>
          ))}
        </section>

        <section className="space-y-2">
          <div className="flex items-center gap-2">
            <Boxes size={14} className="text-brand-400" />
            <h3 className="text-xs font-bold uppercase tracking-[0.16em] text-slate-400">
              Stack tecnológico
            </h3>
          </div>
          <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
            {STACK.map((item) => (
              <div
                key={item.name}
                className="rounded-lg border border-ink-700/60 bg-ink-950/50 px-2.5 py-2"
              >
                <div className="flex items-center gap-1.5">
                  <item.icon size={12} className="text-brand-400" />
                  <p className="truncate text-[10.5px] font-semibold text-slate-200">{item.name}</p>
                </div>
                <p className="mt-0.5 truncate text-[9px] text-slate-500">{item.detail}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="rounded-xl border border-ink-700/60 bg-ink-950/50 p-4">
          <div className="flex items-center gap-2">
            <Scale size={14} className="text-emerald-400" />
            <h3 className="text-xs font-bold text-slate-200">Licencia MIT</h3>
          </div>
          <p className="mt-1.5 text-[11px] leading-relaxed text-slate-500">
            Se concede permiso, de forma gratuita, a cualquier persona que obtenga una copia de este
            software y de los archivos de documentación asociados, para tratar el Software sin
            restricción, incluyendo sin limitación los derechos de usar, copiar, modificar, fusionar,
            publicar, distribuir, sublicenciar y vender copias del Software, sujeto a las condiciones de
            la licencia MIT. El software se proporciona “tal cual”, sin garantía de ningún tipo.
          </p>
          <div className="mt-2 flex flex-wrap items-center gap-2 text-[10px] text-slate-500">
            <Badge tone="ok">Uso comercial permitido</Badge>
            <Badge tone="brand">Modificación permitida</Badge>
            <Badge tone="neutral">Sin garantía</Badge>
          </div>
        </section>

        <p className="text-center text-[10px] leading-relaxed text-slate-600">
          Hecho con dedicación para la comunidad de redes. Si encuentras un error o quieres proponer una
          mejora, abre un issue o pull request en el repositorio oficial.
        </p>
      </div>
    </Modal>
  );
}
