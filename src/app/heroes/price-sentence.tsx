'use client';

import Link from 'next/link';
import { useState } from 'react';
import { buildChecklist } from '@/core/checklist';
import { formatCLP, quote } from '@/core/pricing';
import { useI18n } from '@/lib/i18n/client';
import { Icon } from '@/components/icon';

/** Option D: the headline is the calculator. Below it, the checklist the cleaner would complete for that home. */
export function PriceSentence() {
  const { t, tr } = useI18n();
  const [sqm, setSqm] = useState(55);
  const [beds, setBeds] = useState(1);
  const [baths, setBaths] = useState(1);
  const q = quote({ property: { sqm, beds, baths }, type: 'turnover', extras: [], equipmentBy: 'cleaner', mode: 'market', recurrence: 'none', startsAt: new Date(Date.UTC(2030, 0, 10)), now: new Date(Date.UTC(2030, 0, 1)) });
  const zones = Object.entries(Object.groupBy(buildChecklist({ sqm, beds, baths }, 'turnover', []), (x) => x.zone));
  const count = (n: number, es: string, en: string) => t(`${n} ${es}${n === 1 ? '' : 's'}`, `${n} ${en}${n === 1 ? '' : 's'}`);
  return (
    <>
      <h1 className="max-w-5xl text-[2.6rem] font-bold leading-[1.3] tracking-[-0.035em] sm:text-6xl sm:leading-[1.3] lg:text-7xl lg:leading-[1.3]">
        {t('Dejar impecable un depto de', 'A spotless')}{' '}
        <Pick label={t('Superficie', 'Floor area')} value={sqm} onChange={setSqm} options={[30, 40, 55, 70, 90, 120, 160].map((n) => [n, `${n} m²`])} />{' '}
        {t('con', 'apartment with')}{' '}
        <Pick label={t('Dormitorios', 'Bedrooms')} value={beds} onChange={setBeds} options={[1, 2, 3, 4].map((n) => [n, count(n, 'dormitorio', 'bedroom')])} />{' '}
        {t('y', 'and')}{' '}
        <Pick label={t('Baños', 'Bathrooms')} value={baths} onChange={setBaths} options={[1, 2, 3].map((n) => [n, count(n, 'baño', 'bathroom')])} />{' '}
        {t('cuesta', 'costs')} <output className="whitespace-nowrap rounded-xl bg-brand-600 px-[0.2em] text-white">{formatCLP(q.total)}</output>
      </h1>
      <div className="mt-9 flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
        <p className="max-w-xl text-lg leading-relaxed">{t('Con productos incluidos, reservando con más de 24 h de anticipación. Un limpiador verificado completa el checklist con fotos, y tu pago queda retenido hasta que lo apruebas.', 'Products included, when you book more than 24 h ahead. A verified cleaner completes the checklist with photos, and your payment stays on hold until you approve it.')}</p>
        <div className="flex flex-wrap gap-3">
          <Link href="/ingresar?registro=1&rol=client" className="btn-primary px-6 py-3.5 text-base">{t('Reservar una limpieza', 'Book a cleaning')}</Link>
          <Link href="/ingresar?registro=1&rol=cleaner" className="btn border-ink/25 bg-transparent px-6 py-3.5 text-base hover:bg-hero-200">{t('Quiero trabajar limpiando', 'I want to work as a cleaner')}</Link>
        </div>
      </div>
      <div className="mt-12 rounded-2xl bg-white p-5 sm:p-8">
        <h2 className="text-xl font-bold">{t('Esto es lo que queda hecho', 'This is what gets done')}</h2>
        <div className="mt-5 gap-x-8 sm:columns-2 lg:columns-4">
          {zones.map(([zone, items]) => (
            <div key={zone} className="mb-6 break-inside-avoid">
              <h3 className="font-bold">{tr(zone)}</h3>
              <ul className="mt-2 space-y-1.5 text-sm text-slate-600">
                {items!.map((x) => <li key={x.label} className="flex gap-2"><Icon name="check" className="mt-0.5 size-4 stroke-[2.8] text-brand-500" />{tr(x.label)}</li>)}
              </ul>
            </div>
          ))}
        </div>
      </div>
    </>
  );
}

function Pick({ label, value, onChange, options }: { label: string; value: number; onChange: (n: number) => void; options: [number, string][] }) {
  return (
    <span className="relative inline-block whitespace-nowrap border-b-[0.07em] border-brand-600 pr-[0.75em] leading-none text-brand-600 focus-within:rounded focus-within:outline-3 focus-within:outline-brand-500">
      {options.find(([n]) => n === value)![1]}
      <svg aria-hidden viewBox="0 0 24 24" className="absolute right-0 top-1/2 size-[0.6em] -translate-y-1/3 fill-none stroke-current stroke-[3.5]" strokeLinecap="round" strokeLinejoin="round"><path d="m5 9 7 7 7-7" /></svg>
      <select aria-label={label} value={value} onChange={(e) => onChange(+e.target.value)} className="absolute inset-0 size-full cursor-pointer text-base text-ink opacity-0">
        {options.map(([n, l]) => <option key={n} value={n}>{l}</option>)}
      </select>
    </span>
  );
}
