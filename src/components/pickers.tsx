'use client';

import { useState } from 'react';
import { formatCLP } from '@/core/pricing';
import { useI18n } from '@/lib/i18n/client';

/** 1 to 5 stars, as real radio buttons named "rating". */
export function StarPicker() {
  const { t } = useI18n();
  const [n, setN] = useState(5);
  const labels = [t('Mal', 'Bad'), t('Regular', 'Fair'), t('Correcto', 'OK'), t('Muy bien', 'Very good'), t('Excelente', 'Excellent')];
  return (
    <fieldset>
      <legend className="label">{t('Calificación', 'Rating')}</legend>
      <div className="mt-1 flex items-center">
        {labels.map((label, i) => (
          <label key={i} className="-ml-1 grid size-11 cursor-pointer place-items-center rounded-lg transition-[scale] active:scale-85 has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-brand-500">
            <input type="radio" name="rating" value={i + 1} checked={n === i + 1} onChange={() => setN(i + 1)} aria-label={`${i + 1}: ${label}`} className="sr-only" />
            <svg aria-hidden viewBox="0 0 24 24" className={`size-8 transition-[fill] duration-200 ${i < n ? 'fill-star' : 'fill-slate-300'}`} style={{ transitionDelay: `${i * 35}ms` }}><path d="m12 2.500 2.900 6.100 6.600.800-4.900 4.600 1.300 6.600L12 17.300l-5.900 3.300 1.300-6.600L2.500 9.400l6.600-.800z" /></svg>
          </label>
        ))}
        <span className="ml-2 text-sm font-semibold" aria-hidden>{labels[n - 1]}</span>
      </div>
    </fieldset>
  );
}

/** Tip amounts as buttons, as radio buttons named "tip". */
export function TipPicker({ amounts }: { amounts: number[] }) {
  const { t } = useI18n();
  return (
    <fieldset>
      <legend className="label mb-1.5">{t('Propina (100% para el limpiador)', 'Tip (100% goes to the cleaner)')}</legend>
      <div className="flex flex-wrap gap-2">
        {amounts.map((x) => (
          <label key={x} className="inline-flex min-h-11 cursor-pointer items-center rounded-lg border-2 border-slate-200 bg-white px-3 text-sm font-semibold tabular-nums transition-colors has-[:checked]:border-brand-600 has-[:checked]:bg-brand-100 has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-brand-500">
            <input type="radio" name="tip" value={x} defaultChecked={x === 0} className="sr-only" />{x ? formatCLP(x) : t('Sin propina', 'No tip')}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
