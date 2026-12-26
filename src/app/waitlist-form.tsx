'use client';

import Link from 'next/link';
import { useActionState, useEffect, useState } from 'react';
import { WAITLIST_COMUNAS } from '@/lib/comunas';
import { useI18n } from '@/lib/i18n/client';
import { joinWaitlistAction, type WaitlistState } from './waitlist-actions';

const SEGMENTS: [string, string, string][] = [
  ['host', 'Anfitrión de Airbnb', 'Airbnb host'],
  ['manager', 'Administro varias propiedades', 'I manage several properties'],
  ['home', 'Mi hogar', 'My home'],
  ['office', 'Mi oficina', 'My office'],
  ['cleaner', 'Quiero trabajar limpiando', 'I want to work as a cleaner'],
];

export function WaitlistForm() {
  const { t } = useI18n();
  const [state, action, pending] = useActionState<WaitlistState, FormData>(joinWaitlistAction, {});
  // campaign that brought the visitor (e.g. ?utm_source=instagram), to know which channel fills the list
  const [source, setSource] = useState('');
  useEffect(() => setSource(new URLSearchParams(location.search).get('utm_source') ?? ''), []);
  if (state.ok)
    return (
      <div role="status" className="card self-start border-green-200 bg-green-50 text-green-900">
        <p className="font-semibold">{state.ok}</p>
        <p className="mt-1 text-sm">{t('Mientras tanto, síguenos en', 'Meanwhile, follow us on')} <a className="underline" href="https://instagram.com/nakichile" target="_blank" rel="noopener noreferrer">@nakichile</a>.</p>
      </div>
    );
  return (
    <form action={action} className="card space-y-3 self-start">
      {state.error && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800">{state.error}</p>}
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="label">{t('Nombre', 'Name')}<input name="name" className="input" maxLength={120} autoComplete="given-name" /></label>
        <label className="label">{t('Correo', 'Email')}<input name="email" type="email" required maxLength={200} className="input" autoComplete="email" /></label>
      </div>
      <label className="label">{t('Busco Naki para', 'I want Naki for')}
        <select name="segment" required className="input" defaultValue="">
          <option value="" disabled>{t('Elige una opción', 'Choose an option')}</option>
          {SEGMENTS.map(([v, es, en]) => <option key={v} value={v}>{t(es, en)}</option>)}
        </select>
      </label>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="label">Comuna
          <select name="comuna" className="input" defaultValue="">
            <option value="">—</option>
            {WAITLIST_COMUNAS.map((c) => <option key={c}>{c}</option>)}
            <option value="Otra">{t('Otra', 'Other')}</option>
          </select>
        </label>
        <label className="label">{t('N° de propiedades (opcional)', 'Number of properties (optional)')}<input name="properties" type="number" min={0} max={1000} className="input" /></label>
      </div>
      <input type="hidden" name="source" value={source} />
      {/* honeypot for bots */}
      <input name="website" tabIndex={-1} autoComplete="off" className="hidden" aria-hidden />
      <label className="flex items-start gap-2 text-xs text-slate-600">
        <input type="checkbox" name="privacy" required className="mt-0.5" />
        <span>{t('Acepto que Naki use estos datos para avisarme del lanzamiento, según la', 'I agree that Naki may use this data to tell me about the launch, under the')} <Link href="/privacidad" className="underline">{t('política de privacidad', 'privacy policy')}</Link>. {t('Puedo darme de baja cuando quiera.', 'I can unsubscribe at any time.')}</span>
      </label>
      <button className="btn-primary w-full" disabled={pending} data-track="lista-espera">{pending ? t('Guardando…', 'Saving…') : t('Avísenme', 'Notify me')}</button>
    </form>
  );
}
