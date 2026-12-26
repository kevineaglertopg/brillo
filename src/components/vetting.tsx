import { VETTING_STEPS, damagePolicy, cleanerPromise, ownCleanerNotice, type VettingKey } from '@/core';
import { Icon } from './icon';
import { getI18n } from '@/lib/i18n/server';

/** The checks every cleaner goes through. With `done`, shows each step's status (cleaner's own profile). */
export async function VettingSteps({ done, expired, compact }: { done?: Partial<Record<VettingKey, boolean>>; expired?: boolean; compact?: boolean }) {
  const { lang, t } = await getI18n();
  return (
    <ol className="space-y-3">
      {VETTING_STEPS.map((s, i) => {
        const x = s[lang];
        const ok = done?.[s.key];
        const mark = done ? (ok ? '✓' : s.key === 'background' && expired ? '!' : s.optional ? '·' : '○') : String(i + 1);
        const cls = done ? (ok ? 'bg-green-100 text-green-800' : s.key === 'background' && expired ? 'bg-amber-100 text-amber-800' : 'bg-slate-100 text-slate-500') : s.optional ? 'bg-slate-100 text-slate-500' : 'bg-brand-50 text-brand-700';
        return (
          <li key={s.key} className="flex gap-3">
            <span className={`grid size-6 shrink-0 place-items-center rounded-full text-xs font-bold ${cls}`}>{mark}</span>
            <div>
              <p className="font-semibold">
                {x.title}
                {s.key === 'background' && expired && <span className="ml-2 text-xs font-normal text-amber-700">{t('Vencido: renuévalo para recuperar la insignia', 'Expired: renew it to get the badge back')}</span>}
                {s.key === 'background' && done && ok && <span className="ml-2"><RecordBadge /></span>}
              </p>
              {!compact && <p className="text-sm text-slate-600">{x.detail}</p>}
              <p className="mt-0.5 flex gap-1.5 text-xs text-slate-500"><Icon name="lock" className="size-4" />{x.keeps}</p>
            </div>
          </li>
        );
      })}
    </ol>
  );
}

/** "If something gets damaged or goes missing": who answers for what. */
export async function DamagePolicyTable({ capClp, forCleaner }: { capClp: number; forCleaner?: boolean }) {
  const { lang, t } = await getI18n();
  const rows = damagePolicy(lang, capClp);
  return (
    <div className="space-y-3">
      {forCleaner && <p className="rounded-xl bg-green-50 p-3 text-sm font-medium text-green-900">{cleanerPromise(lang)}</p>}
      {/* on phones each situation is its own block */}
      <dl className="divide-y divide-slate-200 border-y border-slate-200 text-sm sm:hidden">
        {rows.map((r) => (
          <div key={r.situation} className="space-y-2 py-4">
            <dt className="text-base font-semibold">{r.situation}</dt>
            <dd className="text-slate-700"><b className="block text-xs text-slate-500">{t('Para el cliente', 'For the client')}</b>{r.client}</dd>
            <dd className="text-slate-700"><b className="block text-xs text-slate-500">{t('Para el limpiador', 'For the cleaner')}</b>{r.cleaner}</dd>
          </div>
        ))}
      </dl>
      <div className="hidden sm:block">
        <table className="w-full text-left text-sm">
          <thead className="text-xs text-slate-500">
            <tr>
              <th className="py-2 pr-3 font-semibold">{t('Situación', 'Situation')}</th>
              <th className="py-2 pr-3 font-semibold">{t('Para el cliente', 'For the client')}</th>
              <th className="py-2 font-semibold">{t('Para el limpiador', 'For the cleaner')}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 align-top">
            {rows.map((r) => (
              <tr key={r.situation}>
                <td className="py-2 pr-3 font-medium">{r.situation}</td>
                <td className="py-2 pr-3 text-slate-600">{r.client}</td>
                <td className="py-2 text-slate-600">{r.cleaner}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900">
        {forCleaner
          ? t('Si un cliente te invitó como su propio limpiador, en sus limpiezas la Garantía Naki no aplica: los daños los resuelven entre ustedes.', "If a client invited you as their own cleaner, the Naki guarantee doesn't apply to their cleanings: you sort out any damage between you.")
          : <><b>{t('Si traes a tu propio limpiador:', 'If you bring your own cleaner:')}</b> {ownCleanerNotice(lang)}</>}
      </p>
      <p className="text-xs text-slate-500">
        {t(
          'Con un limpiador de Naki, el cliente siempre trata con Naki y no tiene que cobrarle a nadie. La Garantía Naki es un fondo propio de Naki; hoy no hay una póliza de seguro contratada. Ningún reporte castiga a nadie por sí solo: Soporte decide con las fotos, la hora de llegada, el checklist y el chat.',
          'With a Naki cleaner, the client always deals with Naki and never has to chase anyone for payment. The Naki guarantee is Naki’s own fund; there is no insurance policy in place today. No report punishes anyone on its own: Support decides with the photos, the arrival time, the checklist and the chat.',
        )}
      </p>
    </div>
  );
}

/** Shown to clients next to a cleaner who shared a valid criminal record certificate. */
export async function RecordBadge() {
  const { t } = await getI18n();
  return <span title={t('Mostró un certificado de antecedentes vigente (validado por Naki)', 'Showed a valid criminal record certificate (checked by Naki)')} className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-semibold text-emerald-800"><Icon name="shield" className="size-3.5 stroke-[2.4]" />{t('Antecedentes verificados', 'Record checked')}</span>;
}
