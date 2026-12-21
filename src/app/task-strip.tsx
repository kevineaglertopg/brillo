'use client';

import { useEffect, useRef } from 'react';
import { buildChecklist } from '@/core/checklist';
import { Icon } from '@/components/icon';
import { useI18n } from '@/lib/i18n/client';

const TASKS = [...new Set(buildChecklist({ sqm: 55, beds: 1, baths: 1 }, 'turnover', []).map((i) => i.label))];

/** The real checklist, sliding past as the page scrolls. It only moves when the visitor does. */
export function TaskStrip() {
  const { t, tr } = useI18n();
  const box = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLUListElement>(null);
  useEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    let id = 0;
    const move = () => {
      id = 0;
      const { top, height } = box.current!.getBoundingClientRect();
      const p = Math.min(1, Math.max(0, 1 - (top + height) / (innerHeight + height)));
      const room = list.current!.scrollWidth - box.current!.clientWidth;
      list.current!.style.transform = `translate3d(${-p * Math.max(0, room)}px,0,0)`;
    };
    const onScroll = () => { id ||= requestAnimationFrame(move); };
    move();
    addEventListener('scroll', onScroll, { passive: true });
    addEventListener('resize', onScroll);
    return () => { cancelAnimationFrame(id); removeEventListener('scroll', onScroll); removeEventListener('resize', onScroll); };
  }, []);
  return (
    <div ref={box} className="overflow-hidden bg-forest-600 text-hero">
      <ul ref={list} aria-label={t('Lo que incluye cada limpieza', 'What every cleaning includes')} className="flex w-max gap-9 px-6 py-5 font-display text-xl font-bold will-change-transform sm:text-2xl">
        {TASKS.map((x) => <li key={x} className="flex items-center gap-2.5 whitespace-nowrap"><Icon name="check" className="size-6 stroke-[3] text-white" />{tr(x)}</li>)}
      </ul>
    </div>
  );
}
