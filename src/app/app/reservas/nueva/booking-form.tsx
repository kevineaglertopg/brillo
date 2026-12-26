'use client';

import { useEffect, useRef, useState } from 'react';
import { EXTRAS, extrasFor, type ExtraKey, type PriceSnapshot } from '@/core/types';
import { formatCLP, withKnownCleaner } from '@/core/pricing';
import { feeLabel } from '@/components/fee';
import { RollingPrice } from '@/components/rolling-price';
import { TotalBar } from './total-bar';
import { Icon } from '@/components/icon';
import { useI18n } from '@/lib/i18n/client';
import { isPayLater } from '@/core/pay-later';
import { ownCleanerNotice } from '@/core/damage-policy';
import { chileToUtc } from '@/lib/services/time';

interface Prop { id: string; name: string; comuna: string; sqm: number; beds: number; baths: number; equipment_by: string; usage: 'short_rental' | 'home' | 'office' }
interface Cleaner { user_id: string; full_name: string; rating_avg: string; jobs_completed: number; reliability_pct: number | null; comunas: string[]; invited_by: string | null; record_checked?: boolean }

export function BookingForm({ properties, cleaners, defaultDate, minDate, maxDate, action, initialProperty, fixedCleanerId, payDaysBefore, byocFeePct }: {
  /** cleanings further ahead than this are scheduled now and paid later */
  payDaysBefore: number;
  /** client fee, in %, when the host brings their own cleaner */
  byocFeePct: number;
  /** frequent clients (Plus/Pro): their usual cleaner, proposed by default */
  fixedCleanerId?: string;
  properties: Prop[];
  cleaners: Cleaner[];
  defaultDate: string;
  /** from today (at least 2 hours ahead) up to 120 days */
  minDate: string;
  maxDate: string;
  initialProperty?: string;
  action: (f: FormData) => Promise<void>;
}) {
  const { t, tr, lang } = useI18n();
  const [propertyId, setPropertyId] = useState(initialProperty ?? properties[0]?.id ?? '');
  const [date, setDate] = useState(defaultDate);
  const [time, setTime] = useState('11:00');
  const [type, setType] = useState<'turnover' | 'deep'>('turnover');
  const [extras, setExtras] = useState<ExtraKey[]>([]);
  const fixed = cleaners.find((c) => c.user_id === fixedCleanerId && !c.invited_by);
  const fixedCovers = !!fixed?.comunas.includes(properties.find((p) => p.id === propertyId)?.comuna ?? '');
  const [mode, setMode] = useState<'market' | 'direct' | 'byoc'>(fixedCovers ? 'direct' : 'market');
  const [chosenId, setCleanerId] = useState(fixedCovers ? fixed!.user_id : '');
  const [q, setQ] = useState<PriceSnapshot | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const summary = useRef<HTMLElement>(null);
  const prop = properties.find((p) => p.id === propertyId);
  const usage = prop?.usage ?? 'short_rental';
  const home = usage === 'home';
  const office = usage === 'office';
  const allowedExtras = extrasFor(usage);
  useEffect(() => setExtras((x) => x.filter((k) => extrasFor(usage).includes(k))), [usage]);
  const [equipmentBy, setEquipmentBy] = useState(prop?.equipment_by ?? 'cleaner');
  useEffect(() => setEquipmentBy(prop?.equipment_by ?? 'cleaner'), [prop?.equipment_by]);

  const payLater = !!date && !!time && isPayLater(chileToUtc(date, time), new Date(), { authorizeDaysBefore: payDaysBefore });

  const eligible = cleaners.filter((c) => (mode === 'byoc' ? c.invited_by : !c.invited_by) && (!prop || c.comunas.includes(prop.comuna) || mode === 'byoc'));
  // the chosen cleaner may not work in the comuna of the property picked afterwards
  const cleanerId = eligible.some((c) => c.user_id === chosenId) ? chosenId : '';

  useEffect(() => {
    if (!propertyId || !date || !time) return;
    const ctrl = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const r = await fetch('/api/quote', { method: 'POST', signal: ctrl.signal, headers: { 'content-type': 'application/json' }, body: JSON.stringify({ propertyId, date, time, type, extras, equipmentBy, mode, cleanerId: cleanerId || undefined }) });
        const j = await r.json();
        if (!r.ok) throw new Error(j.error ? tr(j.error) : '');
        setQ(j);
        setErr(null);
      } catch (e) {
        if ((e as Error).name !== 'AbortError') setErr((e as Error).message || t('No se pudo calcular el precio', 'Could not calculate the price'));
      }
    }, 200);
    return () => {
      clearTimeout(timer);
      ctrl.abort();
    };
  }, [propertyId, date, time, type, extras, equipmentBy, mode, cleanerId, t, tr]);

  return (
    <form action={async (f) => { setPending(true); await action(f); setPending(false); }} className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
      <div className="space-y-5">
        <section className="card space-y-4">
          <h2 className="h2">{t('¿Dónde y cuándo?', 'Where and when?')}</h2>
          <label className="label">{t('Propiedad', 'Property')}
            <select className="input" name="propertyId" value={propertyId} onChange={(e) => setPropertyId(e.target.value)} required>
              {properties.map((p) => <option key={p.id} value={p.id}>{p.name} · {p.comuna} · {p.beds}{t('D', 'bd')}/{p.baths}{t('B', 'ba')} · {p.sqm} m²</option>)}
            </select>
          </label>
          <div className="grid gap-3 min-[360px]:grid-cols-2 sm:grid-cols-3">
            <label className="label">{t('Fecha', 'Date')}<input className="input" type="date" name="date" value={date} min={minDate} max={maxDate} onChange={(e) => setDate(e.target.value)} required /></label>
            <label className="label">{t('Hora de inicio', 'Start time')}<input className="input" type="time" name="time" value={time} step={900} onChange={(e) => setTime(e.target.value)} required /></label>
            <label className="label min-[360px]:col-span-2 sm:col-span-1">{t('Debe terminar antes de', 'Must finish by')}<input className="input" type="time" name="deadline" step={900} placeholder={usage === 'short_rental' ? t('Check-in del huésped', 'Guest check-in') : t('Opcional', 'Optional')} /></label>
          </div>
        </section>

        <section className="card space-y-4">
          <h2 className="h2">{t('Tipo de limpieza', 'Type of cleaning')}</h2>
          <div className="grid gap-2 sm:grid-cols-2">
            {([
              ['turnover', office ? t('Limpieza de oficina', 'Office cleaning') : home ? t('Limpieza regular', 'Regular cleaning') : t('Entre huéspedes', 'Between guests'), office ? t('Puestos de trabajo, salas, cocina, baños y áreas comunes.', 'Workstations, rooms, kitchen, bathrooms and common areas.') : home ? t('Cocina, baños, dormitorios, living y pisos.', 'Kitchen, bathrooms, bedrooms, living room and floors.') : t('Cocina, baños, camas, pisos y basura.', 'Kitchen, bathrooms, beds, floors and trash.')],
              ['deep', t('Profunda', 'Deep'), t('Incluye horno, juntas, bajo camas. ~1,7× el tiempo.', 'Includes oven, grout, under beds. ~1.7× the time.')],
            ] as const).map(([v, title, d]) => (
              <label key={v} className="flex cursor-pointer gap-3 rounded-lg border-2 border-slate-200 p-3 has-[:checked]:border-brand-600 has-[:checked]:bg-brand-50">
                <input type="radio" name="type" value={v} checked={type === v} onChange={() => setType(v)} />
                <span><span className="block text-sm font-semibold">{title}</span><span className="text-xs text-slate-500">{d}</span></span>
              </label>
            ))}
          </div>
          <fieldset>
            <legend className="label mb-2">Extras</legend>
            <div className="grid gap-2 sm:grid-cols-2">
              {(Object.entries(EXTRAS) as [ExtraKey, { label: string; price: number }][]).filter(([k]) => allowedExtras.includes(k)).map(([k, e]) => (
                <label key={k} className="flex min-h-11 cursor-pointer items-center gap-2.5 rounded-xl border border-slate-200 px-3 py-2 text-sm transition-colors has-[:checked]:border-brand-600 has-[:checked]:bg-brand-50">
                  <input type="checkbox" name="extras" value={k} checked={extras.includes(k)} onChange={(ev) => setExtras((x) => (ev.target.checked ? [...x, k] : x.filter((y) => y !== k)))} />
                  <span className="flex-1">{tr(e.label)}</span>
                  <span className="text-slate-500">+{formatCLP(e.price)}</span>
                </label>
              ))}
            </div>
          </fieldset>
          <label className="label">{t('Equipo y productos', 'Equipment and products')}
            <select className="input" name="equipmentBy" value={equipmentBy} onChange={(e) => setEquipmentBy(e.target.value)}>
              <option value="cleaner">{t('Los trae el limpiador (+10%)', 'The cleaner brings them (+10%)')}</option>
              <option value="client">{t('Están en la propiedad', 'They are at the property')}</option>
            </select>
          </label>
          <label className="label">{t('Instrucciones para esta limpieza', 'Instructions for this cleaning')}
            <textarea className="input min-h-20" name="notes" maxLength={2000} placeholder={office ? t('Ej: entrar después de las 19:00; no mover documentos de los escritorios.', "E.g. come in after 7 pm; don't move documents on the desks.") : home ? t('Ej: hay un gato en casa; no mover los papeles del escritorio.', "E.g. there's a cat at home; don't move the papers on the desk.") : t('Ej: el huésped deja la llave en la mesa; reponer 2 rollos de papel.', 'E.g. the guest leaves the key on the table; restock 2 rolls of paper.')} />
          </label>
        </section>

        <section className="card space-y-4">
          <h2 className="h2">{t('¿Quién limpia?', 'Who cleans?')}</h2>
          <div className="grid gap-2 sm:grid-cols-3">
            {([
              ['market', t('Cualquier verificado', 'Any verified cleaner'), t('Publicamos a limpiadores de la comuna.', 'We post it to cleaners in the area.')],
              ['direct', t('Uno en particular', 'A specific one'), t('Solicitud directa a quien elijas.', 'A direct request to whoever you choose.')],
              ['byoc', t('Mi propio limpiador', 'My own cleaner'), t(`Tarifa reducida (${byocFeePct}%), sin cobertura de daños.`, `Reduced fee (${byocFeePct}%), no damage cover.`)],
            ] as const).map(([v, title, d]) => (
              <label key={v} className="flex cursor-pointer gap-2 rounded-lg border-2 border-slate-200 p-3 has-[:checked]:border-brand-600 has-[:checked]:bg-brand-50">
                <input type="radio" name="mode" value={v} checked={mode === v} onChange={() => { setMode(v); setCleanerId(''); }} />
                <span><span className="block text-sm font-semibold">{title}</span><span className="text-xs text-slate-500">{d}</span></span>
              </label>
            ))}
          </div>
          {fixed && mode === 'direct' && cleanerId === fixed.user_id && (
            <p className="rounded-xl bg-brand-50 p-3 text-xs text-brand-700">{t(`Se la pedimos primero a ${fixed.full_name}. Si no puede, la publicamos para otros limpiadores verificados con prioridad.`, `We ask ${fixed.full_name} first. If they can't, we post it to other verified cleaners with priority.`)}</p>
          )}
          {mode === 'byoc' && <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900">{ownCleanerNotice(lang)}</p>}
          {mode !== 'market' && (
            eligible.length ? (
              <label className="label">{t('Limpiador', 'Cleaner')}
                <select className="input" name="cleanerId" value={cleanerId} onChange={(e) => setCleanerId(e.target.value)} required>
                  <option value="">{t('Elige…', 'Choose…')}</option>
                  {eligible.map((c) => <option key={c.user_id} value={c.user_id}>{c.user_id === fixed?.user_id ? t('⭐ Tu limpiadora fija: ', '⭐ Your regular cleaner: ') : ''}{c.full_name} · {Number(c.rating_avg) > 0 && `${Number(c.rating_avg).toFixed(1)}★ · `}{c.reliability_pct == null ? t('nuevo', 'new') : `${c.reliability_pct}% ${t('cumplimiento', 'reliability')}`} · {c.jobs_completed} {t('trabajos', 'jobs')}{c.record_checked ? t(' · 🛡️ antecedentes verificados', ' · 🛡️ record checked') : ''}</option>)}
                </select>
              </label>
            ) : (
              <p className="rounded-xl bg-slate-50 p-3 text-sm text-slate-600">{mode === 'byoc' ? t('Aún no has invitado a tu limpiador. Pídele que cree su cuenta y escríbenos a soporte para vincularlo.', "You haven't invited your cleaner yet. Ask them to create an account and write to support so we can link them.") : t('No hay limpiadores verificados en esta comuna todavía.', 'There are no verified cleaners in this area yet.')}</p>
            )
          )}
        </section>
      </div>

      <TotalBar total={q?.total} summary={summary} />
      <aside ref={summary} className="card space-y-2 lg:sticky lg:top-24">
        <h2 className="h2">{t('Resumen', 'Summary')}</h2>
        {err && <p className="text-sm text-red-700">{err}</p>}
        {q ? (
          <>
            <Line label={t(`Servicio (${q.durationHours.toString().replace('.', ',')} h estimadas)`, `Service (${q.durationHours} h estimated)`)} value={q.base} />
            {q.extras > 0 && <Line label="Extras" value={q.extras} />}
            {q.urgent && <Line label={t('Recargo por urgencia (< 24 h)', 'Urgency surcharge (< 24 h)')} value={q.urgency} />}
            <Line label={feeLabel(q, t)} value={q.fee} />
            {q.newPair && <FirstCleaningsNote q={q} open={mode === 'market'} />}
            <div className="flex justify-between border-t border-dashed border-slate-300 pt-2 font-display text-2xl font-bold tabular-nums"><span>Total</span><RollingPrice value={q.total} /></div>
            <p className="flex gap-2 rounded-lg bg-hold-100 p-3 text-[13px] leading-snug">
              <Icon name="lock" /> {payLater ? t(`Prográmala sin pagar. Te pediremos el pago ${payDaysBefore} días antes y ahí la verán los limpiadores. Si no la pagas a tiempo, se libera sin costo.`, `Schedule it without paying. We'll ask for the payment ${payDaysBefore} days before, and cleaners will see it then. If you don't pay in time, it's released at no cost.`) : t(`No cobramos ahora: el proveedor de pagos retiene ${formatCLP(q.total)} y solo se cobra cuando apruebas la limpieza (o a las 24 h si no respondes). Cancelación gratis hasta 24 h antes.`, `We don't charge now: the payment provider holds ${formatCLP(q.total)} and it's only charged when you approve the cleaning (or after 24 h if you don't respond). Free cancellation up to 24 h before.`)}
            </p>
            <p className="text-xs text-slate-500">{t('Reemplazo garantizado: si tu limpiador cancela, enviamos otro verificado con el mismo checklist; si nadie puede, te devolvemos el 100%.', "Guaranteed replacement: if your cleaner cancels, we send another verified one with the same checklist; if nobody can, you get 100% back.")}</p>
          </>
        ) : (
          <p className="muted text-sm">{t('Calculando…', 'Calculating…')}</p>
        )}
        <button className="btn-primary btn-lg w-full" disabled={pending || !q || (mode !== 'market' && !cleanerId)}>
          {pending ? t('Creando…', 'Creating…') : payLater ? t('Programar limpieza', 'Schedule cleaning') : t('Continuar al pago', 'Continue to payment')}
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

/** Why the fee is higher now, and what it will be later. */
function FirstCleaningsNote({ q, open }: { q: PriceSnapshot; open: boolean }) {
  const { t } = useI18n();
  const { jobs } = q.newPair!;
  const later = formatCLP(withKnownCleaner(q).fee);
  return (
    <p className="text-xs text-slate-600">
      {t(`Es la tarifa de tus ${jobs} primeras limpiezas con cada limpiador: cubre su verificación y la garantía. Desde la siguiente con la misma persona sería ${later}.`, `This is the fee for your first ${jobs} cleanings with each cleaner: it covers their vetting and the guarantee. After that, with the same person, it would be ${later}.`)}
      {open && ` ${t('Si la toma alguien con quien ya las hiciste, te la bajamos al confirmar.', "If someone you've already had them with takes this job, we lower it when they confirm.")}`}
    </p>
  );
}
