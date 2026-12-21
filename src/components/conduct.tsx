import { CONDUCT_CONSEQUENCES, CONDUCT_REMINDERS, CONDUCT_RULES } from '@/core/conduct';

export function ConductRules() {
  return (
    <>
      <ol className="space-y-3">
        {CONDUCT_RULES.map((r, i) => (
          <li key={r.title} className="flex gap-3">
            <span className="grid size-6 shrink-0 place-items-center rounded-full bg-brand-50 text-xs font-bold text-brand-700">{i + 1}</span>
            <div>
              <p className="font-semibold">{r.title}</p>
              <p className="text-sm text-slate-600">{r.detail}</p>
            </div>
          </li>
        ))}
      </ol>
      <div className="mt-5 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-900">
        <p className="font-semibold">Qué pasa si no se cumple</p>
        <ul className="mt-1 list-disc space-y-1 pl-5">
          {CONDUCT_CONSEQUENCES.map((c) => <li key={c}>{c}</li>)}
        </ul>
      </div>
    </>
  );
}

/** Short warning box on the job page (cleaner's view). */
export function ConductReminder() {
  return (
    <div className="mt-3 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
      <p className="font-semibold">Recuerda el código de conducta</p>
      <ul className="mt-1 list-disc space-y-0.5 pl-4">
        {CONDUCT_REMINDERS.map((r) => <li key={r}>{r}</li>)}
      </ul>
    </div>
  );
}
