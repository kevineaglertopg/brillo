import { acceptConductAction } from '@/app/app/perfil/actions';
import { getI18n } from '@/lib/i18n/server';
import { ConductRules } from './conduct';

export async function ConductCard({ accepted, at, back }: { accepted: boolean; at: string | null; back: string }) {
  const { t, locale } = await getI18n();
  if (accepted)
    return (
      <details className="card">
        <summary className="cursor-pointer text-sm font-semibold">✅ {t('Código de conducta aceptado', 'Code of conduct accepted')}{at && ` ${t('el', 'on')} ${new Date(at).toLocaleDateString(locale)}`} · {t('ver reglas', 'see rules')}</summary>
        <div className="mt-4"><ConductRules /></div>
      </details>
    );
  return (
    <section id="conducta" className="card border-amber-300">
      <h2 className="font-semibold">{t('Antes de tu primer trabajo: código de conducta', 'Before your first job: code of conduct')}</h2>
      <p className="muted mt-1 text-sm">{t('Los clientes te abren la puerta de su casa. Estas reglas cuidan esa confianza y también te protegen a ti ante reclamos injustos.', 'Clients open the door of their home to you. These rules protect that trust and also protect you from unfair claims.')}</p>
      <div className="mt-4"><ConductRules /></div>
      <form action={acceptConductAction} className="mt-4 space-y-3">
        <input type="hidden" name="back" value={back} />
        <label className="flex items-start gap-2 text-sm"><input type="checkbox" name="accept" required className="mt-1" />{t('Leí el código de conducta, lo entiendo y me comprometo a cumplirlo en cada trabajo.', 'I have read the code of conduct, I understand it and I commit to following it on every job.')}</label>
        <button className="btn-primary">{t('Acepto el código de conducta', 'I accept the code of conduct')}</button>
      </form>
    </section>
  );
}
