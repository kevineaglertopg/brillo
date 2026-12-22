'use client';

import Link from 'next/link';
import { useState } from 'react';
import { formatCLP, quote, withKnownCleaner } from '@/core/pricing';
import { feeLabel } from '@/components/fee';
import { DoorGlyph } from '@/components/door';
import { RollingPrice } from '@/components/rolling-price';
import { useI18n } from '@/lib/i18n/client';

/** Uses the same pricing engine as the booking form. Dates only matter for the urgency surcharge, so they are fixed. */
const price = (sqm: number, beds: number, baths: number, type: 'turnover' | 'deep') =>
  quote({
    property: { sqm, beds, baths }, type, extras: [], equipmentBy: 'cleaner', mode: 'market', recurrence: 'none',
    startsAt: new Date(Date.UTC(2030, 0, 10)), now: new Date(Date.UTC(2030, 0, 1)),
  });

export function PriceCalculator() {
  const { t } = useI18n();
  const [sqm, setSqm] = useState(55);
  const [beds, setBeds] = useState(1);
  const [baths, setBaths] = useState(1);
  const [type, setType] = useState<'turnover' | 'deep'>('turnover');
  const q = price(sqm, beds, baths, type);
  const later = q.newPair && withKnownCleaner(q);
  return (
    <div className="grid overflow-hidden rounded-2xl bg-white md:grid-cols-[1.2fr_1fr]">
      <div className="space-y-6 p-6 sm:p-8">
        <label className="block">
          <span className="flex items-baseline justify-between font-semibold">{t('Superficie', 'Floor area')} <output className="font-display text-2xl font-bold tabular-nums">{sqm} m²</output></span>
          <input type="range" min={20} max={250} step={5} value={sqm} onChange={(e) => setSqm(+e.target.value)} className="mt-3 w-full accent-brand-600" />
        </label>
        <Stepper label={t('Dormitorios', 'Bedrooms')} value={beds} min={0} max={6} onChange={setBeds} less={t('Quitar un dormitorio', 'One bedroom less')} more={t('Agregar un dormitorio', 'One bedroom more')} />
        <Stepper label={t('Baños', 'Bathrooms')} value={baths} min={1} max={5} onChange={setBaths} less={t('Quitar un baño', 'One bathroom less')} more={t('Agregar un baño', 'One bathroom more')} />
        <fieldset className="grid grid-cols-2 gap-2">
          <legend className="sr-only">{t('Tipo de limpieza', 'Type of cleaning')}</legend>
          {([['turnover', t('Regular', 'Regular')], ['deep', t('Profunda', 'Deep')]] as const).map(([v, label]) => (
            <label key={v} className="cursor-pointer rounded-lg border-2 border-slate-200 px-3 py-2.5 text-center font-semibold has-[:checked]:border-brand-600 has-[:checked]:bg-brand-50 has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-brand-500">
              <input type="radio" name="calc-type" value={v} checked={type === v} onChange={() => setType(v)} className="sr-only" />
              {label}
            </label>
          ))}
        </fieldset>
      </div>
      <div className="flex flex-col justify-between gap-6 bg-hero p-6 sm:p-8">
        <div aria-live="polite">
          <p className="font-semibold">{t('Pagas en total', 'You pay in total')}</p>
          <p className="font-display text-6xl font-extrabold tracking-tight tabular-nums"><RollingPrice value={q.total} /></p>
          <dl className="mt-5 space-y-1.5 text-sm">
            <Row k={t('Servicio, con productos incluidos', 'Service, products included')} v={formatCLP(q.service)} />
            <Row k={feeLabel(q, t)} v={formatCLP(q.fee)} />
            <Row k={t('Duración estimada', 'Estimated duration')} v={`${t(String(q.durationHours).replace('.', ','), String(q.durationHours))} h`} />
          </dl>
          {later && <p className="mt-4 text-sm">{t(`Precio de tus ${q.newPair!.jobs} primeras limpiezas con cada limpiador. Desde la siguiente con la misma persona pagas ${formatCLP(later.total)}.`, `Price for your first ${q.newPair!.jobs} cleanings with each cleaner. After that, with the same person, you pay ${formatCLP(later.total)}.`)}</p>}
        </div>
        <Link href="/ingresar?registro=1&rol=client" className="btn-primary btn-lg">{t('Reservar una limpieza', 'Book a cleaning')}<DoorGlyph /></Link>
      </div>
    </div>
  );
}

function Row({ k, v }: { k: string; v: string }) {
  return <div className="flex justify-between gap-4 border-t border-ink/20 pt-1.5"><dt>{k}</dt><dd className="font-semibold tabular-nums">{v}</dd></div>;
}

function Stepper({ label, value, min, max, onChange, less, more }: { label: string; value: number; min: number; max: number; onChange: (n: number) => void; less: string; more: string }) {
  const b = 'btn size-12 p-0 text-xl';
  return (
    <div className="flex items-center justify-between gap-4">
      <span className="font-semibold">{label}</span>
      <div className="flex items-center gap-1">
        <button type="button" className={b} aria-label={less} disabled={value <= min} onClick={() => onChange(value - 1)}>−</button>
        <output className="w-10 text-center font-display text-2xl font-bold tabular-nums">{value}</output>
        <button type="button" className={b} aria-label={more} disabled={value >= max} onClick={() => onChange(value + 1)}>+</button>
      </div>
    </div>
  );
}
