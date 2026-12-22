'use client';

import { useState } from 'react';
import { CONDUCT_QUIZ } from '@/core/conduct-quiz';
import { useI18n } from '@/lib/i18n/client';

/**
 * The 5 practical cases plus the three commitments. Feedback is instant (a wrong
 * answer shows why) and the server grades the answers again before saving.
 */
export function ConductForm({ action, back }: { action: (fd: FormData) => Promise<void>; back: string }) {
  const { lang, t } = useI18n();
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [checks, setChecks] = useState({ accept: false, damage: false, vetting: false });
  const allRight = CONDUCT_QUIZ.every((q) => answers[q.id] === q.answer);
  const ready = allRight && checks.accept && checks.damage && checks.vetting;
  const answered = CONDUCT_QUIZ.filter((q) => answers[q.id] != null).length;

  return (
    <form action={action} className="space-y-5">
      <input type="hidden" name="back" value={back} />
      <fieldset className="space-y-4">
        <legend className="font-semibold">{t('Casos prácticos', 'Practical cases')} <span className="text-sm font-normal text-slate-500">({answered}/{CONDUCT_QUIZ.length})</span></legend>
        {CONDUCT_QUIZ.map((q, i) => {
          const x = q[lang];
          const picked = answers[q.id];
          const wrong = picked != null && picked !== q.answer;
          return (
            <div key={q.id} className={`rounded-xl border p-3 ${wrong ? 'border-red-300 bg-red-50/60' : picked === q.answer ? 'border-green-300 bg-green-50/60' : 'border-slate-200'}`}>
              <p className="text-sm font-medium">{i + 1}. {x.q}</p>
              <div className="mt-2 space-y-1">
                {x.options.map((o, k) => (
                  <label key={o} className="flex items-start gap-2 text-sm">
                    <input type="radio" name={`q_${q.id}`} value={k} required checked={picked === k} onChange={() => setAnswers((a) => ({ ...a, [q.id]: k }))} className="mt-1" />
                    {o}
                  </label>
                ))}
              </div>
              {wrong && <p role="alert" className="mt-2 text-xs text-red-800">✗ {x.why}</p>}
              {picked === q.answer && <p className="mt-2 text-xs text-green-800">✓ {x.why}</p>}
            </div>
          );
        })}
      </fieldset>

      <fieldset className="space-y-2 rounded-xl bg-slate-50 p-3 text-sm">
        <legend className="sr-only">{t('Compromiso', 'Commitment')}</legend>
        <label className="flex items-start gap-2"><input type="checkbox" name="accept" checked={checks.accept} onChange={(e) => setChecks((c) => ({ ...c, accept: e.target.checked }))} className="mt-1" />{t('Leí el código de conducta y me comprometo a cumplirlo en cada trabajo. Nunca tomaré nada que no sea mío.', 'I have read the code of conduct and commit to following it on every job. I will never take anything that is not mine.')}</label>
        <label className="flex items-start gap-2"><input type="checkbox" name="damage" checked={checks.damage} onChange={(e) => setChecks((c) => ({ ...c, damage: e.target.checked }))} className="mt-1" />{t('Si rompo o daño algo, lo reporto al tiro desde la reserva con una foto. Entiendo que esconder un daño es una falta grave.', 'If I break or damage something, I report it right away from the booking with a photo. I understand that hiding damage is a serious breach.')}</label>
        <label className="flex items-start gap-2"><input type="checkbox" name="vetting" checked={checks.vetting} onChange={(e) => setChecks((c) => ({ ...c, vetting: e.target.checked }))} className="mt-1" />{t('Autorizo a Naki a verificar mi identidad, el registro de inhabilidades y mis referencias (y mi certificado de antecedentes, solo si decido mostrarlo), guardando solo el resultado y la fecha.', 'I authorize Naki to verify my identity, the registry of people barred from working with minors and my references (and my criminal record certificate, only if I choose to show it), keeping only the result and the date.')}</label>
      </fieldset>

      <button className="btn-primary w-full sm:w-auto" disabled={!ready}>{t('Acepto el compromiso', 'I accept the commitment')}</button>
      {!ready && <p className="text-xs text-slate-500">{allRight ? t('Marca las tres casillas para continuar.', 'Tick the three boxes to continue.') : t('Responde bien los 5 casos para continuar. Puedes cambiar tus respuestas.', 'Answer the 5 cases correctly to continue. You can change your answers.')}</p>}
    </form>
  );
}
