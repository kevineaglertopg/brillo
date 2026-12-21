'use client';

import { useRouter } from 'next/navigation';
import { useTransition } from 'react';
import { DESIGN_COOKIE, DESIGNS, type Design } from '@/lib/design';
import { useI18n } from '@/lib/i18n/client';

export function DesignSwitcher({ current }: { current: Design }) {
  const { t } = useI18n();
  const router = useRouter();
  const [pending, start] = useTransition();
  const set = (d: Design) => {
    document.cookie = `${DESIGN_COOKIE}=${d}; path=/; max-age=2592000; samesite=lax`;
    start(() => router.refresh());
    window.scrollTo({ top: 0 });
  };
  return (
    <div role="group" aria-label={t('Opciones de diseño', 'Design options')} className={`fixed bottom-24 left-1/2 z-50 flex -translate-x-1/2 items-center gap-1 rounded-full bg-black p-1.5 pl-4 text-sm font-semibold text-white shadow-xl md:bottom-5 ${pending ? 'opacity-70' : ''}`}>
      <span className="mr-1">{t('Opción', 'Option')}</span>
      {DESIGNS.map((d) => (
        <button key={d} type="button" aria-pressed={d === current} onClick={() => set(d)} className="size-10 rounded-full uppercase hover:bg-white/20 aria-pressed:bg-white aria-pressed:text-black">{d}</button>
      ))}
    </div>
  );
}
