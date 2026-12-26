'use client';

import { useRouter } from 'next/navigation';
import { useTransition } from 'react';
import { LANG_COOKIE } from '@/lib/i18n';
import { useI18n } from '@/lib/i18n/client';

/** ES / EN switch. Saves the choice in a cookie for a year and re-renders the page. */
export function LangToggle({ dark = false }: { dark?: boolean }) {
  const { lang } = useI18n();
  const router = useRouter();
  const [pending, start] = useTransition();
  const set = (l: 'es' | 'en') => {
    if (l === lang) return;
    document.cookie = `${LANG_COOKIE}=${l}; path=/; max-age=${60 * 60 * 24 * 365}; samesite=lax`;
    start(() => router.refresh());
  };
  const base = 'min-h-9 min-w-9 cursor-pointer rounded-md px-2 text-xs font-bold transition';
  const on = dark ? 'bg-white text-ink' : 'bg-ink text-white';
  const off = dark ? 'text-white/70 hover:text-white' : 'text-slate-500 hover:text-ink';
  return (
    <div role="group" aria-label={lang === 'en' ? 'Language' : 'Idioma'} className={`inline-flex items-center gap-0.5 rounded-lg border p-0.5 ${dark ? 'border-white/20' : 'border-slate-200'} ${pending ? 'opacity-60' : ''}`}>
      {(['es', 'en'] as const).map((l) => (
        <button key={l} type="button" onClick={() => set(l)} aria-pressed={lang === l} className={`${base} ${lang === l ? on : off}`}>
          {l.toUpperCase()}
        </button>
      ))}
    </div>
  );
}
