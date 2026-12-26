'use client';

import { useEffect, useState, type RefObject } from 'react';
import { RollingPrice } from '@/components/rolling-price';
import { useI18n } from '@/lib/i18n/client';

/** Phones: the price stays in view above the menu while the form is filled in, until the summary itself is reached. */
export function TotalBar({ total, summary }: { total?: number; summary: RefObject<HTMLElement | null> }) {
  const { t } = useI18n();
  const [hidden, setHidden] = useState(false);
  useEffect(() => {
    const io = new IntersectionObserver(([e]) => setHidden(e.isIntersecting || e.boundingClientRect.top < 0), { rootMargin: '0px 0px -120px 0px' });
    io.observe(summary.current!);
    return () => io.disconnect();
  }, [summary]);
  return (
    <div inert={hidden} className={`fixed inset-x-0 bottom-[calc(3.8rem+env(safe-area-inset-bottom))] z-30 flex items-center gap-4 border-t border-slate-200 bg-white px-4 py-2.5 transition-transform duration-300 ease-out motion-reduce:transition-none md:bottom-0 lg:hidden ${hidden ? 'translate-y-[200%]' : ''}`}>
      <div className="flex-1 leading-none">
        <p className="text-xs text-slate-600">Total</p>
        {total === undefined ? <p className="mt-1 text-sm text-slate-500">{t('Calculando…', 'Calculating…')}</p> : <RollingPrice value={total} className="font-display text-2xl font-bold tabular-nums" />}
      </div>
      <button type="button" className="btn" onClick={() => summary.current!.scrollIntoView({ block: 'center' })}>{t('Ver resumen', 'See summary')}</button>
    </div>
  );
}
