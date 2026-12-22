import { acceptConductAction } from '@/app/app/perfil/actions';
import { getSql } from '@/lib/db/postgres';
import { asService } from '@/lib/db/sql';
import { getI18n } from '@/lib/i18n/server';
import { loadSettings } from '@/lib/services/bookings';
import { Icon } from './icon';
import { ConductRules } from './conduct';
import { ConductForm } from './conduct-form';
import { DamagePolicyTable } from './vetting';

export async function ConductCard({ accepted, at, back }: { accepted: boolean; at: string | null; back: string }) {
  const { t, locale } = await getI18n();
  const settings = await asService(getSql(), loadSettings);
  if (accepted)
    return (
      <details className="card">
        <summary className="cursor-pointer text-sm font-semibold"><Icon name="check" className="inline size-4 stroke-[2.6] text-forest-500" /> {t('Compromiso aceptado', 'Commitment accepted')}{at && ` ${t('el', 'on')} ${new Date(at).toLocaleDateString(locale)}`} · {t('ver reglas y política de daños', 'see rules and damage policy')}</summary>
        <div className="mt-4 space-y-5">
          <ConductRules />
          <div>
            <h3 className="font-semibold">{t('Si algo se daña o falta', 'If something gets damaged or goes missing')}</h3>
            <div className="mt-2"><DamagePolicyTable capClp={settings.damageGuaranteeCapClp} forCleaner /></div>
          </div>
        </div>
      </details>
    );
  return (
    <section id="conducta" className="card scroll-mt-20 border-hold">
      <h2 className="h2">{t('Antes de tu primer trabajo: compromiso Naki', 'Before your first job: the Naki commitment')}</h2>
      <p className="muted mt-1 text-sm">{t('Los clientes te abren la puerta de su casa. Estas reglas cuidan esa confianza y también te protegen ante reclamos injustos. Toma unos 5 minutos.', 'Clients open the door of their home to you. These rules protect that trust and also protect you from unfair claims. It takes about 5 minutes.')}</p>
      <h3 className="mt-5 font-semibold">1. {t('Código de conducta', 'Code of conduct')}</h3>
      <div className="mt-3"><ConductRules /></div>
      <h3 className="mt-6 font-semibold">2. {t('Si algo se daña o falta: quién responde', 'If something gets damaged or goes missing: who answers')}</h3>
      <div className="mt-3"><DamagePolicyTable capClp={settings.damageGuaranteeCapClp} forCleaner /></div>
      <h3 className="mt-6 font-semibold">3. {t('Casos prácticos y compromiso', 'Practical cases and commitment')}</h3>
      <div className="mt-3"><ConductForm action={acceptConductAction} back={back} /></div>
    </section>
  );
}
