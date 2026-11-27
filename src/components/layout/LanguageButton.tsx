import { Globe2 } from 'lucide-react';
import { useI18n } from '../../i18n';

export function LanguageButton() {
  const { locale, toggleLocale, t } = useI18n();
  return (
    <button
      type="button"
      className="flex h-7 items-center gap-1 rounded px-1.5 text-[10px] font-semibold text-zinc-400 transition hover:bg-ink-800 hover:text-zinc-100"
      onClick={toggleLocale}
      title={t('language.title')}
      aria-label={t('language.aria')}
    >
      <Globe2 size={13} />
      <span className="font-mono">{locale === 'es' ? 'ES' : 'EN'}</span>
    </button>
  );
}
