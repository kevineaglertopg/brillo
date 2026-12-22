import { Badge, Flash, flashFrom } from '@/components/ui';
import { requireMe } from '@/lib/auth';
import { COMUNAS } from '@/lib/comunas';
import { cleanerTier, nextTier, type CleanerTrackRecord } from '@/core/loyalty';
import { formatCLP } from '@/core/pricing';
import { getSql } from '@/lib/db/postgres';
import { asService } from '@/lib/db/sql';
import { cleanerEarnings, cleanerProfile } from '@/lib/queries';
import { loadSettings } from '@/lib/services/bookings';
import { payoutDueAt, payoutPromise } from '@/lib/services/time';
import { saveCleanerProfileAction, savePayoutAccountAction } from './actions';
import { ACCOUNT_TYPES, BANKS } from '@/core/automation';
import { devAuth } from '@/lib/auth';
import { payoutAccount } from '@/lib/services/payouts';
import { ConductCard } from '@/components/conduct-card';
import { conductAccepted } from '@/core/conduct';
import { backgroundExpiresAt, vettingStatus, type VettingProfile } from '@/core/vetting';
import { VettingSteps } from '@/components/vetting';
import { getI18n } from '@/lib/i18n/server';

export async function generateMetadata() {
  const { t } = await getI18n();
  return { title: t('Mi perfil', 'My profile') };
}

const VERIF: Record<string, [string, string, string]> = {
  pending: ['Pendiente', 'Pending', 'bg-slate-200 text-slate-700'],
  in_review: ['En revisión', 'In review', 'bg-amber-100 text-amber-800'],
  verified: ['Verificado', 'Verified', 'bg-green-100 text-green-800'],
  rejected: ['Rechazado', 'Rejected', 'bg-red-100 text-red-800'],
};
const EQUIPMENT = ['Aspiradora', 'Mopa y balde', 'Productos ecológicos', 'Plancha de vapor', 'Lavadora portátil', 'Escalera'];

export default async function Profile({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const me = await requireMe('cleaner');
  const { t, tr, lang, locale } = await getI18n();
  const [p, earnings, settings, payout] = await Promise.all([cleanerProfile(me.id), cleanerEarnings(me.id), asService(getSql(), loadSettings), payoutAccount(getSql(), me.id)]);
  const record: CleanerTrackRecord = {
    jobsCompleted: earnings.record?.jobs_completed ?? 0,
    reliabilityPct: earnings.record?.reliability_pct ?? null,
    ratingAvg: Number(earnings.record?.rating_avg ?? 0),
    ratingCount: earnings.record?.rating_count ?? 0,
    jobsWithClient: 0,
  };
  const tier = cleanerTier(record, settings);
  const next = nextTier(record, settings);
  const now = new Date();
  const [vEs, vEn, cls] = VERIF[p?.verification_status ?? 'pending'];
  const label = t(vEs, vEn);
  const vet = vettingStatus((p ?? {}) as VettingProfile, conductAccepted(p?.conduct_version), now);
  const bgExp = p ? backgroundExpiresAt(p as VettingProfile) : null;
  return (
    <div className="space-y-5">
      <h1 className="h1">{t('Mi perfil', 'My profile')}</h1>
      <Flash {...await flashFrom(searchParams)} />
      <ConductCard accepted={conductAccepted(p?.conduct_version)} at={p?.conduct_accepted_at ?? null} back="/app/perfil" />
      <div className="grid gap-5 lg:grid-cols-2">
        <section className="card space-y-3">
          <div className="flex items-center justify-between"><h2 className="h2">{t('Tu nivel', 'Your level')}</h2><Badge className="bg-brand-50 text-brand-700">{tr(tier.label)} · {t('comisión', 'commission')} {Math.round(tier.commissionPct * 100)}%</Badge></div>
          <p className="text-sm text-slate-600">
            {record.jobsCompleted} {t('trabajos', 'jobs')} · {record.reliabilityPct == null ? t('sin historial de cumplimiento', 'no reliability history') : `${record.reliabilityPct}% ${t('de cumplimiento', 'reliability')}`} · {record.ratingCount ? `${record.ratingAvg.toFixed(1)}★` : t('sin calificaciones', 'no ratings')}
          </p>
          {next ? (
            <p className="rounded-xl bg-slate-50 p-3 text-xs text-slate-600">{t('Para nivel', 'For the')} <b>{tr(next.tier.label)}</b> {t('', 'level ')}({t('comisión', 'commission')} {Math.round(next.tier.commissionPct * 100)}%) {t('te falta', 'you still need')}: {next.missing.map((m) => tr(m)).join(', ')}.</p>
          ) : (
            <p className="rounded-xl bg-green-50 p-3 text-xs text-green-800">{t('Estás en el nivel más alto.', "You're at the highest level.")}</p>
          )}
          <p className="text-xs text-slate-500">{t(`Con clientes que ya atendiste ${settings.repeatClientJobs} veces o más, tu comisión baja a ${Math.round(settings.repeatClientCommissionPct * 100)}%.`, `With clients you've already served ${settings.repeatClientJobs} times or more, your commission drops to ${Math.round(settings.repeatClientCommissionPct * 100)}%.`)}{earnings.savedLast30 > 0 && t(` En los últimos 30 días ahorraste ${formatCLP(earnings.savedLast30)} en comisiones.`, ` In the last 30 days you saved ${formatCLP(earnings.savedLast30)} in commissions.`)}</p>
          {earnings.pending.length > 0 && (
            <div>
              <h3 className="text-sm font-semibold">{t('Pagos en camino', 'Payouts on the way')}</h3>
              <ul className="mt-1 space-y-1 text-xs">
                {earnings.pending.map((x, i) => (
                  <li key={i} className="flex justify-between gap-2"><span>{x.booking_code} · {t('llega', 'arrives')} {payoutPromise(payoutDueAt(x.created_at, settings.payoutCutoffHour), now, lang)}</span><b className="tabular-nums">{formatCLP(x.amount)}</b></li>
                ))}
              </ul>
            </div>
          )}
        </section>
        <section className="card space-y-3">
          <div className="flex items-center justify-between"><h2 className="h2">{t('Verificación', 'Verification')}</h2><Badge className={cls}>{label}</Badge></div>
          <p className="text-xs text-slate-500">{t(`${vet.doneCount} de ${vet.requiredCount} pasos obligatorios listos.`, `${vet.doneCount} of ${vet.requiredCount} required steps done.`)}{bgExp && vet.recordChecked && ` ${t('Tu insignia de antecedentes dura hasta el', 'Your record badge lasts until')} ${bgExp.toLocaleDateString(locale)}.`}</p>
          <VettingSteps done={Object.fromEntries(vet.steps.map((s) => [s.key, s.done]))} expired={vet.expired} compact />
          <p className="rounded-xl bg-slate-50 p-3 text-xs text-slate-600">
            {t('La verificación la hace el equipo de Naki en una videollamada corta: muestras tu cédula y, si quieres, tu certificado de antecedentes, y no se guardan copias. Para agendarla, escribe a soporte@naki.cl. Más adelante se hará con un proveedor de verificación de identidad.', 'The Naki team does the verification in a short video call: you show your ID card and, if you want, your criminal record certificate, and no copies are kept. To book it, write to soporte@naki.cl. Later it will be done with an identity verification provider.')}
          </p>
        </section>
        <form action={saveCleanerProfileAction} className="card space-y-3">
          <h2 className="h2">{t('Datos del perfil', 'Profile details')}</h2>
          <label className="label">{t('Sobre ti', 'About you')}<textarea name="bio" className="input min-h-20" maxLength={1000} defaultValue={p?.bio ?? ''} placeholder={t('Experiencia, especialidades, disponibilidad…', 'Experience, specialties, availability…')} /></label>
          <div className="grid grid-cols-2 gap-3">
            <label className="label">{t('Teléfono', 'Phone')}<input name="phone" className="input" maxLength={30} defaultValue={p?.phone ?? ''} placeholder="+56 9 …" /></label>
            <label className="label">{t('RUT (para boletas)', 'RUT (tax ID, for receipts)')}<input name="rut" className="input" maxLength={12} defaultValue={p?.rut ?? ''} placeholder="12345678-5" /></label>
          </div>
          <fieldset>
            <legend className="label mb-1">{t('Comunas donde trabajas', 'Areas where you work')}</legend>
            <div className="flex flex-wrap gap-2">
              {COMUNAS.map((c) => (
                <label key={c} className="cursor-pointer rounded-full border border-slate-200 px-3 py-1 text-xs font-semibold has-[:checked]:border-brand-600 has-[:checked]:bg-brand-50">
                  <input type="checkbox" name="comunas" value={c} defaultChecked={p?.comunas?.includes(c)} className="sr-only" />{c}
                </label>
              ))}
            </div>
          </fieldset>
          <fieldset>
            <legend className="label mb-1">{t('Equipo propio', 'Your own equipment')}</legend>
            <div className="flex flex-wrap gap-2">
              {EQUIPMENT.map((c) => (
                <label key={c} className="cursor-pointer rounded-full border border-slate-200 px-3 py-1 text-xs font-semibold has-[:checked]:border-brand-600 has-[:checked]:bg-brand-50">
                  <input type="checkbox" name="equipment" value={c} defaultChecked={p?.equipment?.includes(c)} className="sr-only" />{tr(c)}
                </label>
              ))}
            </div>
          </fieldset>
          <button className="btn-primary">{t('Guardar', 'Save')}</button>
        </form>
        {payout.available && (
          <form id="cuenta" action={savePayoutAccountAction} className="card space-y-3 self-start">
            <h2 className="h2">{t('Cuenta para tus pagos', 'Account for your payouts')}</h2>
            {payout.account ? (
              <p className="rounded-xl bg-slate-50 p-3 text-sm">{t('Te pagamos en', 'We pay you at')} <b>{payout.account.bank}</b>, {t(...ACCOUNT_TYPES[payout.account.type]).toLowerCase()} <b className="tabular-nums">{payout.account.masked}</b></p>
            ) : (
              <p className="rounded-xl bg-hold-100 p-3 text-sm">{t('Sin una cuenta no podemos transferirte.', "We can't pay you without an account.")}</p>
            )}
            {devAuth() && <p className="text-xs font-semibold text-amber-800">{t('Esto es una demostración: escribe datos inventados.', 'This is a demo: enter made-up details.')}</p>}
            <label className="label">{t('Banco', 'Bank')}
              <select name="bank" className="input" required defaultValue={payout.account?.bank ?? ''}>
                <option value="" disabled>{t('Elige tu banco', 'Choose your bank')}</option>
                {BANKS.map((b) => <option key={b}>{b}</option>)}
              </select>
            </label>
            <label className="label">{t('Tipo de cuenta', 'Account type')}
              <select name="accountType" className="input" defaultValue={payout.account?.type ?? 'vista'}>
                {Object.entries(ACCOUNT_TYPES).map(([k, v]) => <option key={k} value={k}>{t(...v)}</option>)}
              </select>
            </label>
            <label className="label">{t('Número de cuenta', 'Account number')}<input name="accountNumber" className="input" inputMode="numeric" autoComplete="off" required maxLength={30} /></label>
            <p className="text-xs text-slate-500">{t('Debe estar a tu nombre y con tu RUT. Si es CuentaRUT, el número es tu RUT sin el dígito verificador. Solo lo usamos para pagarte.', 'It must be in your name and RUT. For a CuentaRUT, the number is your RUT without the check digit. We only use it to pay you.')}</p>
            <button className="btn-primary">{payout.account ? t('Cambiar cuenta', 'Change account') : t('Guardar cuenta', 'Save account')}</button>
          </form>
        )}
      </div>
    </div>
  );
}

