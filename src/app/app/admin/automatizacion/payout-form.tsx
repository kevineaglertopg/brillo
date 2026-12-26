'use client';

import { useState } from 'react';
import { PendingButton } from '@/components/pending-button';
import { RollingPrice } from '@/components/rolling-price';
import { formatCLP } from '@/core/pricing';
import { useI18n } from '@/lib/i18n/client';
import { approvePayoutsAction } from './actions';

export interface PayoutRow { id: string; name: string; detail: string; total: number; ops: string; blocked: string | null; warning: string | null }

/** One tick per person; the button always says how much is about to leave. */
export function PayoutForm({ rows, enabled }: { rows: PayoutRow[]; enabled: boolean }) {
  const { t } = useI18n();
  const [picked, setPicked] = useState(() => new Set(rows.filter((r) => !r.blocked && !r.warning).map((r) => r.id)));
  // rows change after a payment: only what is still on the list counts
  const chosen = rows.filter((r) => !r.blocked && picked.has(r.id));
  const toggle = (id: string) => setPicked((s) => { const n = new Set(s); if (!n.delete(id)) n.add(id); return n; });
  return (
    <form action={approvePayoutsAction} className="mt-3 space-y-3">
      <ul className="space-y-2">
        {rows.map((r) => (
          <li key={r.id}>
            <label className="grid cursor-pointer grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1.5 rounded-xl border border-slate-200 p-3 transition-colors has-[:checked]:border-brand-600 has-[:checked]:bg-brand-50 has-[:disabled]:cursor-default has-[:disabled]:bg-slate-50">
              <input type="checkbox" name="ops" value={r.ops} className="size-5" disabled={!!r.blocked || !enabled} checked={!r.blocked && picked.has(r.id)} onChange={() => toggle(r.id)} />
              <span className="font-semibold">{r.name}</span>
              <b className="tabular-nums">{formatCLP(r.total)}</b>
              <span className="col-span-2 col-start-2 text-xs text-slate-600">{r.detail}</span>
              {(r.blocked || r.warning) && <span className={`col-span-2 col-start-2 text-xs font-semibold ${r.blocked ? 'text-red-700' : 'text-amber-800'}`}>{r.blocked ?? r.warning}</span>}
            </label>
          </li>
        ))}
      </ul>
      <PendingButton className="btn-primary w-full py-3 sm:w-auto" busy={t('Pagando…', 'Paying…')} disabled={!chosen.length || !enabled}>
        {chosen.length ? <>{t('Aprobar y pagar', 'Approve and pay')} <RollingPrice value={chosen.reduce((s, r) => s + r.total, 0)} className="tabular-nums" /></> : t('Marca a quién pagar', 'Tick who to pay')}
      </PendingButton>
    </form>
  );
}
