'use client';

import { useEffect, useState } from 'react';
import { EXTRAS, extrasFor, type ExtraKey, type PriceSnapshot } from '@/core/types';
import { formatCLP } from '@/core/pricing';

interface Prop { id: string; name: string; comuna: string; sqm: number; beds: number; baths: number; equipment_by: string; usage: 'short_rental' | 'home' | 'office' }
interface Cleaner { user_id: string; full_name: string; rating_avg: string; jobs_completed: number; reliability_pct: number | null; comunas: string[]; invited_by: string | null }

export function BookingForm({ properties, cleaners, defaultDate, action, initialProperty, fixedCleanerId }: {
  /** frequent clients (Plus/Pro): their usual cleaner, proposed by default */
  fixedCleanerId?: string;
  properties: Prop[];
  cleaners: Cleaner[];
  defaultDate: string;
  initialProperty?: string;
  action: (f: FormData) => Promise<void>;
}) {
  const [propertyId, setPropertyId] = useState(initialProperty ?? properties[0]?.id ?? '');
  const [date, setDate] = useState(defaultDate);
  const [time, setTime] = useState('11:00');
  const [type, setType] = useState<'turnover' | 'deep'>('turnover');
  const [extras, setExtras] = useState<ExtraKey[]>([]);
  const fixed = cleaners.find((c) => c.user_id === fixedCleanerId && !c.invited_by);
  const [mode, setMode] = useState<'market' | 'direct' | 'byoc'>(fixed ? 'direct' : 'market');
  const [cleanerId, setCleanerId] = useState(fixed?.user_id ?? '');
  const [q, setQ] = useState<PriceSnapshot | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const prop = properties.find((p) => p.id === propertyId);
  const usage = prop?.usage ?? 'short_rental';
  const home = usage === 'home';
  const office = usage === 'office';
  const allowedExtras = extrasFor(usage);
  useEffect(() => setExtras((x) => x.filter((k) => extrasFor(usage).includes(k))), [usage]);
  const [equipmentBy, setEquipmentBy] = useState(prop?.equipment_by ?? 'cleaner');
  useEffect(() => setEquipmentBy(prop?.equipment_by ?? 'cleaner'), [prop?.equipment_by]);

  const eligible = cleaners.filter((c) => (mode === 'byoc' ? c.invited_by : !c.invited_by) && (!prop || c.comunas.includes(prop.comuna) || mode === 'byoc'));

  useEffect(() => {
    if (!propertyId || !date || !time) return;
    const ctrl = new AbortController();
    const t = setTimeout(async () => {
      try {
        const r = await fetch('/api/quote', { method: 'POST', signal: ctrl.signal, headers: { 'content-type': 'application/json' }, body: JSON.stringify({ propertyId, date, time, type, extras, equipmentBy, mode }) });
        const j = await r.json();
        if (!r.ok) throw new Error(j.error);
        setQ(j);
        setErr(null);
      } catch (e) {
        if ((e as Error).name !== 'AbortError') setErr((e as Error).message || 'No se pudo calcular el precio');
      }
    }, 200);
    return () => {
      clearTimeout(t);
      ctrl.abort();
    };
  }, [propertyId, date, time, type, extras, equipmentBy, mode]);

  return (
    <form action={async (f) => { setPending(true); await action(f); setPending(false); }} className="grid items-start gap-5 lg:grid-cols-[1fr_340px]">
      <div className="space-y-5">
        <section className="card space-y-4">
          <h2 className="font-semibold">¿Dónde y cuándo?</h2>
          <label className="label">Propiedad
            <select className="input" name="propertyId" value={propertyId} onChange={(e) => setPropertyId(e.target.value)} required>
              {properties.map((p) => <option key={p.id} value={p.id}>{p.name} · {p.comuna} · {p.beds}D/{p.baths}B · {p.sqm} m²</option>)}
            </select>
          </label>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <label className="label">Fecha<input className="input" type="date" name="date" value={date} min={defaultDate} onChange={(e) => setDate(e.target.value)} required /></label>
            <label className="label">Hora de inicio<input className="input" type="time" name="time" value={time} step={900} onChange={(e) => setTime(e.target.value)} required /></label>
            <label className="label col-span-2 sm:col-span-1">Debe terminar antes de<input className="input" type="time" name="deadline" step={900} placeholder={usage === 'short_rental' ? 'Check-in del huésped' : 'Opcional'} /></label>
          </div>
        </section>

        <section className="card space-y-4">
          <h2 className="font-semibold">Tipo de limpieza</h2>
          <div className="grid gap-2 sm:grid-cols-2">
            {([['turnover', office ? 'Limpieza de oficina' : home ? 'Limpieza regular' : 'Entre huéspedes', office ? 'Puestos de trabajo, salas, cocina, baños y áreas comunes.' : home ? 'Cocina, baños, dormitorios, living y pisos.' : 'Cocina, baños, camas, pisos y basura.'], ['deep', 'Profunda', 'Incluye horno, juntas, bajo camas. ~1,7× el tiempo.']] as const).map(([v, t, d]) => (
              <label key={v} className="flex cursor-pointer gap-3 rounded-xl border-2 border-slate-200 p-3 has-[:checked]:border-brand-600 has-[:checked]:bg-brand-50">
                <input type="radio" name="type" value={v} checked={type === v} onChange={() => setType(v)} />
                <span><span className="block text-sm font-semibold">{t}</span><span className="text-xs text-slate-500">{d}</span></span>
              </label>
            ))}
          </div>
          <fieldset>
            <legend className="label mb-2">Extras</legend>
            <div className="grid gap-2 sm:grid-cols-2">
              {(Object.entries(EXTRAS) as [ExtraKey, { label: string; price: number }][]).filter(([k]) => allowedExtras.includes(k)).map(([k, e]) => (
                <label key={k} className="flex cursor-pointer items-center gap-2 rounded-xl border border-slate-200 px-3 py-2 text-sm has-[:checked]:border-brand-600 has-[:checked]:bg-brand-50">
                  <input type="checkbox" name="extras" value={k} checked={extras.includes(k)} onChange={(ev) => setExtras((x) => (ev.target.checked ? [...x, k] : x.filter((y) => y !== k)))} />
                  <span className="flex-1">{e.label}</span>
                  <span className="text-slate-500">+{formatCLP(e.price)}</span>
                </label>
              ))}
            </div>
          </fieldset>
          <label className="label">Equipo y productos
            <select className="input" name="equipmentBy" value={equipmentBy} onChange={(e) => setEquipmentBy(e.target.value)}>
              <option value="cleaner">Los trae el limpiador (+10%)</option>
              <option value="client">Están en la propiedad</option>
            </select>
          </label>
          <label className="label">Instrucciones para esta limpieza
            <textarea className="input min-h-20" name="notes" maxLength={2000} placeholder={office ? 'Ej: entrar después de las 19:00; no mover documentos de los escritorios.' : home ? 'Ej: hay un gato en casa; no mover los papeles del escritorio.' : 'Ej: el huésped deja la llave en la mesa; reponer 2 rollos de papel.'} />
          </label>
        </section>

        <section className="card space-y-4">
          <h2 className="font-semibold">¿Quién limpia?</h2>
          <div className="grid gap-2 sm:grid-cols-3">
            {([['market', 'Cualquier verificado', 'Publicamos a limpiadores de la comuna.'], ['direct', 'Uno en particular', 'Solicitud directa a quien elijas.'], ['byoc', 'Mi propio limpiador', 'Tarifa reducida (4%).']] as const).map(([v, t, d]) => (
              <label key={v} className="flex cursor-pointer gap-2 rounded-xl border-2 border-slate-200 p-3 has-[:checked]:border-brand-600 has-[:checked]:bg-brand-50">
                <input type="radio" name="mode" value={v} checked={mode === v} onChange={() => { setMode(v); setCleanerId(''); }} />
                <span><span className="block text-sm font-semibold">{t}</span><span className="text-xs text-slate-500">{d}</span></span>
              </label>
            ))}
          </div>
          {fixed && mode === 'direct' && cleanerId === fixed.user_id && (
            <p className="rounded-xl bg-brand-50 p-3 text-xs text-brand-700">Se la pedimos primero a {fixed.full_name}. Si no puede, la publicamos para otros limpiadores verificados con prioridad.</p>
          )}
          {mode !== 'market' && (
            eligible.length ? (
              <label className="label">Limpiador
                <select className="input" name="cleanerId" value={cleanerId} onChange={(e) => setCleanerId(e.target.value)} required>
                  <option value="">Elige…</option>
                  {eligible.map((c) => <option key={c.user_id} value={c.user_id}>{c.user_id === fixed?.user_id ? '⭐ Tu limpiadora fija: ' : ''}{c.full_name} · {Number(c.rating_avg).toFixed(1)}★ · {c.reliability_pct == null ? 'nuevo' : `${c.reliability_pct}% cumplimiento`} · {c.jobs_completed} trabajos</option>)}
                </select>
              </label>
            ) : (
              <p className="rounded-xl bg-slate-50 p-3 text-sm text-slate-600">{mode === 'byoc' ? 'Aún no has invitado a tu limpiador. Pídele que cree su cuenta y escríbenos a soporte para vincularlo.' : 'No hay limpiadores verificados en esta comuna todavía.'}</p>
            )
          )}
        </section>
      </div>

      <aside className="card space-y-2 lg:sticky lg:top-24">
        <h2 className="font-semibold">Resumen</h2>
        {err && <p className="text-sm text-red-700">{err}</p>}
        {q ? (
          <>
            <Line label={`Servicio (${q.durationHours.toString().replace('.', ',')} h estimadas)`} value={q.base} />
            {q.extras > 0 && <Line label="Extras" value={q.extras} />}
            {q.urgent && <Line label="Recargo por urgencia (< 24 h)" value={q.urgency} />}
            <Line label={`Tarifa de servicio Brillo (${Math.round(q.feePct * 100)}%)`} value={q.fee} />
            <div className="flex justify-between border-t border-dashed border-slate-300 pt-2 text-lg font-bold"><span>Total</span><span>{formatCLP(q.total)}</span></div>
            <p className="rounded-xl bg-brand-50 p-3 text-xs text-brand-700">
              🔒 No cobramos ahora: el proveedor de pagos retiene {formatCLP(q.total)} y solo se cobra cuando apruebas la limpieza (o a las 24 h si no respondes). Cancelación gratis hasta 24 h antes.
            </p>
            <p className="text-xs text-slate-500">Reemplazo garantizado: si tu limpiador cancela, enviamos otro verificado con el mismo checklist; si nadie puede, te devolvemos el 100%.</p>
          </>
        ) : (
          <p className="muted text-sm">Calculando…</p>
        )}
        <button className="btn-primary w-full py-3" disabled={pending || !q || (mode !== 'market' && !cleanerId)}>
          {pending ? 'Creando…' : 'Continuar al pago'}
        </button>
      </aside>
    </form>
  );
}

function Line({ label, value }: { label: string; value: number }) {
  return (
    <div className="flex justify-between gap-3 text-sm">
      <span className="text-slate-600">{label}</span>
      <span className="tabular-nums">{formatCLP(value)}</span>
    </div>
  );
}
