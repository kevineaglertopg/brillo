'use client';

import Link from 'next/link';
import { useActionState, useEffect, useState } from 'react';
import { COMUNAS } from '@/lib/comunas';
import { joinWaitlistAction, type WaitlistState } from './waitlist-actions';

const SEGMENTS: [string, string][] = [
  ['host', 'Anfitrión de Airbnb'],
  ['manager', 'Administro varias propiedades'],
  ['home', 'Mi hogar'],
  ['office', 'Mi oficina'],
  ['cleaner', 'Quiero trabajar limpiando'],
];

export function WaitlistForm() {
  const [state, action, pending] = useActionState<WaitlistState, FormData>(joinWaitlistAction, {});
  // campaign that brought the visitor (e.g. ?utm_source=instagram), to know which channel fills the list
  const [source, setSource] = useState('');
  useEffect(() => setSource(new URLSearchParams(location.search).get('utm_source') ?? ''), []);
  if (state.ok)
    return (
      <div role="status" className="card self-start border-green-200 bg-green-50 text-green-900">
        <p className="font-semibold">{state.ok}</p>
        <p className="mt-1 text-sm">Mientras tanto, síguenos en <a className="underline" href="https://instagram.com/nakichile" target="_blank" rel="noopener noreferrer">@nakichile</a>.</p>
      </div>
    );
  return (
    <form action={action} className="card space-y-3 self-start">
      {state.error && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800">{state.error}</p>}
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="label">Nombre<input name="name" className="input" maxLength={120} autoComplete="given-name" /></label>
        <label className="label">Correo<input name="email" type="email" required maxLength={200} className="input" autoComplete="email" /></label>
      </div>
      <label className="label">Busco Naki para
        <select name="segment" required className="input" defaultValue="">
          <option value="" disabled>Elige una opción</option>
          {SEGMENTS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </select>
      </label>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="label">Comuna
          <select name="comuna" className="input" defaultValue="">
            <option value="">—</option>
            {COMUNAS.map((c) => <option key={c}>{c}</option>)}
            <option>Otra</option>
          </select>
        </label>
        <label className="label">N° de propiedades (opcional)<input name="properties" type="number" min={0} max={1000} className="input" /></label>
      </div>
      <input type="hidden" name="source" value={source} />
      {/* honeypot for bots */}
      <input name="website" tabIndex={-1} autoComplete="off" className="hidden" aria-hidden />
      <label className="flex items-start gap-2 text-xs text-slate-600">
        <input type="checkbox" name="privacy" required className="mt-0.5" />
        <span>Acepto que Naki use estos datos para avisarme del lanzamiento, según la <Link href="/privacidad" className="underline">política de privacidad</Link>. Puedo darme de baja cuando quiera.</span>
      </label>
      <button className="btn-primary w-full" disabled={pending} data-track="lista-espera">{pending ? 'Guardando…' : 'Avísenme'}</button>
    </form>
  );
}
