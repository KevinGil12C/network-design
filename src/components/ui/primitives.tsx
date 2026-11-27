import { Check, Copy, X, type LucideIcon } from 'lucide-react';
import {
  useEffect,
  useState,
  type ButtonHTMLAttributes,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from 'react';
import { useI18n } from '../../i18n';

export function cn(...classes: Array<string | false | null | undefined>): string {
  return classes.filter(Boolean).join(' ');
}

export type ModalSize = 'sm' | 'md' | 'lg' | 'xl' | 'full';

const SIZE_CLASS: Record<ModalSize, string> = {
  sm: 'max-w-md',
  md: 'max-w-2xl',
  lg: 'max-w-4xl',
  xl: 'max-w-6xl',
  full: 'max-w-[96vw]',
};

export function Modal({
  open,
  onClose,
  title,
  subtitle,
  icon: Icon,
  children,
  footer,
  size = 'lg',
  accent = 'brand',
}: {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  subtitle?: ReactNode;
  icon?: LucideIcon;
  children: ReactNode;
  footer?: ReactNode;
  size?: ModalSize;
  accent?: 'brand' | 'ok' | 'warn' | 'danger';
}) {
  const { t } = useI18n();
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;
  const accentClass =
    accent === 'ok'
      ? 'text-green-500 bg-ink-800 border-ink-600'
      : accent === 'warn'
        ? 'text-yellow-500 bg-ink-800 border-ink-600'
        : accent === 'danger'
          ? 'text-red-500 bg-ink-800 border-ink-600'
          : 'text-brand-500 bg-ink-800 border-ink-600';

  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center p-3 sm:p-6">
      <div
        className="absolute inset-0 bg-black/60"
        onClick={onClose}
        aria-hidden="true"
      />
      <div
        role="dialog"
        aria-modal="true"
        className={cn(
          'relative flex max-h-[92vh] w-full flex-col overflow-hidden rounded-lg border border-ink-700 bg-ink-900 shadow-panel animate-floatIn',
          SIZE_CLASS[size],
        )}
      >
        <header className="flex items-center justify-between gap-3 border-b border-ink-700 px-4 py-2.5">
          <div className="flex min-w-0 items-center gap-2.5">
            {Icon ? (
              <span className={cn('flex h-7 w-7 shrink-0 items-center justify-center rounded border', accentClass)}>
                <Icon size={15} />
              </span>
            ) : null}
            <div className="min-w-0">
              <h2 className="truncate text-sm font-semibold text-white">{title}</h2>
              {subtitle ? <p className="truncate text-[11px] text-zinc-500">{subtitle}</p> : null}
            </div>
          </div>
          <button className="icon-btn shrink-0" onClick={onClose} aria-label={t('primitives.close')}>
            <X size={16} />
          </button>
        </header>
        <div className="min-h-0 flex-1 overflow-y-auto">{children}</div>
        {footer ? (
          <footer className="border-t border-ink-700 bg-ink-900 px-4 py-2.5">{footer}</footer>
        ) : null}
      </div>
    </div>
  );
}

type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';

const BUTTON_CLASS: Record<ButtonVariant, string> = {
  primary: 'btn-primary',
  secondary: 'btn-secondary',
  ghost: 'btn-ghost',
  danger: 'btn-danger',
};

export function Button({
  variant = 'secondary',
  className,
  children,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: ButtonVariant }) {
  return (
    <button type="button" className={cn(BUTTON_CLASS[variant], className)} {...props}>
      {children}
    </button>
  );
}

export function Field({
  label,
  hint,
  error,
  children,
  className,
}: {
  label?: ReactNode;
  hint?: ReactNode;
  error?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <label className={cn('block space-y-1.5', className)}>
      {label ? <span className="field-label block">{label}</span> : null}
      {children}
      {error ? <span className="block text-[11px] font-medium text-red-400">{error}</span> : null}
      {!error && hint ? <span className="block text-[11px] text-slate-500">{hint}</span> : null}
    </label>
  );
}

export function Input({ className, ...props }: InputHTMLAttributes<HTMLInputElement>) {
  return <input className={cn('field-input', className)} {...props} />;
}

export function SmallInput({ className, ...props }: InputHTMLAttributes<HTMLInputElement>) {
  return <input className={cn('field-input-sm', className)} {...props} />;
}

export function Select({ className, children, ...props }: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select className={cn('field-input', className)} {...props}>
      {children}
    </select>
  );
}

export function SmallSelect({ className, children, ...props }: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select className={cn('field-input-sm', className)} {...props}>
      {children}
    </select>
  );
}

export function Textarea({ className, ...props }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea className={cn('w-full rounded border border-ink-600 bg-ink-800 px-2.5 py-1.5 min-h-20 font-mono text-xs text-zinc-100 outline-none transition placeholder:text-zinc-500 focus:border-brand-500', className)} {...props} />;
}

export function Toggle({
  checked,
  onChange,
  label,
  description,
  disabled,
  tone = 'brand',
}: {
  checked: boolean;
  onChange: (value: boolean) => void;
  label?: ReactNode;
  description?: ReactNode;
  disabled?: boolean;
  tone?: 'brand' | 'ok' | 'warn' | 'danger';
}) {
  const active =
    tone === 'ok'
      ? 'bg-emerald-500'
      : tone === 'warn'
        ? 'bg-amber-500'
        : tone === 'danger'
          ? 'bg-red-500'
          : 'bg-brand-500';
  return (
    <div className="flex items-start justify-between gap-3">
      {label || description ? (
        <div className="min-w-0">
          {label ? <div className="text-xs font-semibold text-slate-200">{label}</div> : null}
          {description ? <div className="mt-0.5 text-[11px] leading-snug text-slate-500">{description}</div> : null}
        </div>
      ) : null}
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={cn(
          'relative h-5 w-9 shrink-0 rounded-full border transition disabled:opacity-40',
          checked ? cn(active, 'border-transparent') : 'border-ink-600 bg-ink-800',
        )}
      >
        <span
          className={cn(
            'absolute top-0.5 h-3.5 w-3.5 rounded-full bg-white shadow transition-all',
            checked ? 'left-[18px]' : 'left-0.5',
          )}
        />
      </button>
    </div>
  );
}

export type BadgeTone = 'brand' | 'ok' | 'warn' | 'danger' | 'neutral' | 'violet';

const BADGE_CLASS: Record<BadgeTone, string> = {
  brand: 'border-brand-500/40 bg-brand-500/10 text-brand-400',
  ok: 'border-green-500/35 bg-green-500/10 text-green-400',
  warn: 'border-yellow-500/35 bg-yellow-500/10 text-yellow-400',
  danger: 'border-red-500/35 bg-red-500/10 text-red-400',
  neutral: 'border-ink-600 bg-ink-800 text-zinc-400',
  violet: 'border-ink-600 bg-ink-800 text-zinc-300',
};

export function Badge({
  children,
  tone = 'neutral',
  className,
}: {
  children: ReactNode;
  tone?: BadgeTone;
  className?: string;
}) {
  return <span className={cn('chip', BADGE_CLASS[tone], className)}>{children}</span>;
}

export function Section({
  title,
  action,
  children,
  className,
  description,
}: {
  title: ReactNode;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
  description?: ReactNode;
}) {
  return (
    <section className={cn('space-y-2.5', className)}>
      <div className="flex items-center justify-between gap-2">
        <div>
          <h3 className="section-title">{title}</h3>
          {description ? <p className="mt-1 text-[11px] text-slate-500">{description}</p> : null}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

export function CopyButton({ value, label }: { value: string; label?: string }) {
  const { t } = useI18n();
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      className="btn-ghost px-2 py-1 text-[11px]"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(value);
          setCopied(true);
          setTimeout(() => setCopied(false), 1600);
        } catch {
          setCopied(false);
        }
      }}
    >
      {copied ? <Check size={13} /> : <Copy size={13} />}
      {copied ? t('primitives.copied') : (label ?? t('primitives.copy'))}
    </button>
  );
}

export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
}: {
  icon: LucideIcon;
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 rounded-2xl border border-dashed border-ink-700/70 bg-ink-900/40 px-6 py-10 text-center">
      <span className="flex h-12 w-12 items-center justify-center rounded-2xl border border-ink-700 bg-ink-850 text-slate-400">
        <Icon size={22} />
      </span>
      <div>
        <p className="text-sm font-semibold text-slate-200">{title}</p>
        <p className="mx-auto mt-1 max-w-sm text-xs leading-relaxed text-slate-500">{description}</p>
      </div>
      {action}
    </div>
  );
}

export function ProgressBar({ value, tone = 'brand' }: { value: number; tone?: 'brand' | 'ok' | 'warn' }) {
  const bar =
    tone === 'ok' ? 'bg-emerald-500' : tone === 'warn' ? 'bg-amber-500' : 'bg-brand-500';
  return (
    <div className="h-1.5 w-full overflow-hidden rounded-full bg-ink-800">
      <div
        className={cn('h-full rounded-full transition-all', bar)}
        style={{ width: `${Math.max(0, Math.min(100, value))}%` }}
      />
    </div>
  );
}
