'use client';

import { useState } from 'react';
import { formatCLP, quote } from '@/core/pricing';
import { useI18n } from '@/lib/i18n/client';

const OPEN = 11, CLOSE = 15;
const SIZES = [
  { es: 'Estudio', en: 'Studio', sqm: 30, beds: 0, baths: 1 },
  { es: '1D/1B', en: '1 bed, 1 bath', sqm: 55, beds: 1, baths: 1 },
  { es: '2D/1B', en: '2 bed, 1 bath', sqm: 65, beds: 2, baths: 1 },
];
const clock = (h: number) => `${Math.floor(h)}:${String(Math.round((h % 1) * 60)).padStart(2, '0')}`;
const span = (h: number) => [Math.floor(h) && `${Math.floor(h)} h`, Math.round((h % 1) * 60) && `${Math.round((h % 1) * 60)} min`].filter(Boolean).join(' ');

/** Option C: the hours between check-out and check-in, filled with the estimated duration from the pricing engine. */
export function TurnoverClock() {
  const { t } = useI18n();
  const [i, setI] = useState(1);
  const { sqm, beds, baths } = SIZES[i];
  const q = quote({ property: { sqm, beds, baths }, type: 'turnover', extras: [], equipmentBy: 'cleaner', mode: 'market', recurrence: 'none', startsAt: new Date(Date.UTC(2030, 0, 10)), now: new Date(Date.UTC(2030, 0, 1)) });
  const end = OPEN + q.durationHours;
  const pct = (100 * q.durationHours) / (CLOSE - OPEN);
  const spare = CLOSE - end;
  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <fieldset className="flex flex-wrap gap-2">
          <legend className="sr-only">{t('Tamaño del departamento', 'Apartment size')}</legend>
          {SIZES.map((s, k) => (
            <label key={s.en} className="cursor-pointer rounded-lg border border-white/35 px-4 py-2.5 text-sm font-semibold has-[:checked]:border-hero has-[:checked]:bg-hero has-[:checked]:text-ink has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-white">
              <input type="radio" name="size" checked={i === k} onChange={() => setI(k)} className="sr-only" />{t(s.es, s.en)}
            </label>
          ))}
        </fieldset>
        <p className="text-brand-100">{sqm} m², <b className="font-display text-2xl font-bold text-white tabular-nums">{formatCLP(q.total)}</b> {t('en total', 'in total')}</p>
      </div>

      <div className="mt-8" aria-live="polite">
        <div className="relative h-24 overflow-hidden rounded-lg bg-white/12 sm:h-32">
          <div className="absolute inset-y-0 left-0 flex items-center overflow-hidden bg-hero px-4 text-ink transition-[width] duration-700 ease-in-out motion-reduce:transition-none sm:px-6" style={{ width: `${pct}%` }}>
            <p className="leading-tight"><b className="font-display text-xl font-bold sm:text-3xl">{span(q.durationHours)}</b><br /><span className="text-sm sm:text-base">{t('de limpieza, estimado', 'of cleaning, estimated')}</span></p>
          </div>
          {spare >= 0.75 && (
            <div className="absolute inset-y-0 right-0 flex items-center justify-center px-2 text-center text-sm leading-tight transition-[width] duration-700 ease-in-out motion-reduce:transition-none sm:text-base" style={{ width: `${100 - pct}%` }}>
              <p><b>{span(spare)}</b><br />{t('de sobra', 'to spare')}</p>
            </div>
          )}
        </div>
        <div aria-hidden className="mt-2 flex justify-between px-px">{Array.from({ length: 17 }, (_, k) => <span key={k} className={`w-0.5 bg-white/50 ${k % 4 ? 'h-2' : 'h-4'}`} />)}</div>
        <ol className="relative mt-4 space-y-3 sm:h-28 sm:space-y-0">
          <Mark time={clock(OPEN)} text={t('Sale el huésped y entra tu limpiador verificado', 'The guest leaves and your verified cleaner comes in')} className="sm:left-0" />
          <Mark time={clock(end)} text={t('Recibes el checklist completo y las fotos', 'You get the finished checklist and photos')} className="transition-[right] duration-700 ease-in-out motion-reduce:transition-none sm:right-(--rest) sm:text-right" style={{ '--rest': `${100 - pct}%` } as React.CSSProperties} />
          <Mark time={clock(CLOSE)} text={t('Entra el siguiente huésped', 'The next guest arrives')} className="sm:right-0 sm:text-right" />
        </ol>
      </div>
    </div>
  );
}

function Mark({ time, text, className, style }: { time: string; text: string; className: string; style?: React.CSSProperties }) {
  return (
    <li className={`flex items-baseline gap-4 sm:absolute sm:block sm:w-44 lg:w-52 ${className}`} style={style}>
      <span className="w-20 shrink-0 font-display text-2xl font-bold tabular-nums sm:text-4xl">{time}</span>
      <p className="text-brand-100 sm:mt-1">{text}</p>
    </li>
  );
}
