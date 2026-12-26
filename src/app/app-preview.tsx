import { Icon } from '@/components/icon';
import { RoomWindow } from '@/components/apartment-art';
import { DoorLeaf } from '@/components/door';
import { formatCLP } from '@/core/pricing';
import { getI18n } from '@/lib/i18n/server';

/**
 * What the app shows at each step, drawn with the same pieces as the real screens. The motion (typing in, ticking,
 * pressing approve) is in globals.css and starts when the step is scrolled or swiped to.
 */
export async function StepScreen({ step, total }: { step: number; total: number }) {
  const { t } = await getI18n();
  const price = formatCLP(total);
  return (
    <div aria-hidden className="phone mt-5 h-67 overflow-hidden rounded-t-[1.75rem] border-x-[6px] border-t-[6px] border-ink bg-slate-50 px-3 pt-4 text-[13px] leading-snug">
      {step === 0 && (
        <>
          <p className="font-display text-base font-bold">{t('Programar una limpieza', 'Schedule a cleaning')}</p>
          <Field k={t('Propiedad', 'Property')} v={t('Depto Providencia', 'Providencia apartment')} n={0} />
          <Field k={t('Fecha', 'Date')} v={t('Viernes, 11:00', 'Friday, 11:00')} n={1} />
          <Field k={t('Tipo', 'Type')} v={t('Entre huéspedes', 'Between guests')} n={2} />
          <p className="act flex items-baseline justify-between pt-3 font-display font-bold" style={{ '--n': 3 } as React.CSSProperties}><span className="text-base">Total</span><span className="text-2xl tabular-nums">{price}</span></p>
        </>
      )}
      {step === 1 && (
        <>
          <div className="act rounded-xl bg-hold p-3.5" style={{ '--n': 0 } as React.CSSProperties}>
            <p className="flex items-center gap-1.5 font-semibold"><Icon name="lock" className="lock-close size-5" />{t('Retenido en garantía', 'Held in escrow')}</p>
            <p className="mt-1 font-display text-3xl font-bold tabular-nums">{price}</p>
          </div>
          <div className="act mt-3 rounded-xl border border-slate-200 bg-white p-3.5" style={{ '--n': 2 } as React.CSSProperties}>
            <p className="font-semibold">{t('Marta tomó tu limpieza', 'Marta took your cleaning')}</p>
            <p className="mt-0.5 text-slate-600">{t('Verificada, 5,0 de calificación', 'Verified, rated 5.0')}</p>
          </div>
        </>
      )}
      {step === 2 && (
        <>
          <RoomWindow at={[80, 50]} zoom={2.7} ratio={2} className="rounded-xl" sizes="700px" />
          <ul className="mt-3 space-y-2">
            {[t('Cambiar y hacer la cama', 'Change and make the bed'), t('Quitar polvo de superficies', 'Dust surfaces'), t('Aspirar piso', 'Vacuum the floor')].map((x, i) => (
              <li key={x} className="flex items-center gap-2">
                <span className="grid size-5 place-items-center rounded bg-white ring-2 ring-inset ring-slate-300"><span className="act-tick grid size-5 place-items-center rounded bg-forest-600 text-white" style={{ '--n': i } as React.CSSProperties}><Icon name="check" className="size-4 stroke-[3]" /></span></span>
                {x}
              </li>
            ))}
          </ul>
        </>
      )}
      {step === 3 && (
        <div className="relative h-full">
          <p className="font-display text-base font-bold">{t('Revisa la limpieza', 'Review the cleaning')}</p>
          <p className="mt-1 text-slate-600">{t('14 de 14 tareas listas y 3 fotos.', '14 of 14 tasks done and 3 photos.')}</p>
          <div className="act-press mt-3 rounded-xl bg-brand-600 py-3 text-center font-semibold text-white">{t('Aprobar y liberar pago', 'Approve and release payment')}</div>
          <div className="act-sheet absolute -inset-x-3 bottom-0 flex items-center gap-3 rounded-t-2xl bg-forest-600 p-4 text-white">
            <svg viewBox="9 8 24 42" className="h-16 w-auto shrink-0"><path d="M11 42V20a9.500 9.500 0 0 1 19 0V42Z" className="fill-lamp" /><DoorLeaf className="fill-hero" knob="fill-brand-900" /></svg>
            <div>
              <p className="font-display text-lg font-bold leading-tight">{t('Pago liberado', 'Payment released')}</p>
              <p className="mt-0.5 text-forest-100">{t('Marta ya lo sabe.', 'Marta has been told.')}</p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function Field({ k, v, n }: { k: string; v: string; n: number }) {
  return (
    <div className="mt-2.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5">
      <p className="text-[11px] text-slate-500">{k}</p>
      <p className="act font-semibold" style={{ '--n': n } as React.CSSProperties}>{v}</p>
    </div>
  );
}
