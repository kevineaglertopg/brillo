import Link from 'next/link';
import { ConductRules } from '@/components/conduct';
import { DamagePolicyTable, VettingSteps } from '@/components/vetting';
import { getSql } from '@/lib/db/postgres';
import { asService } from '@/lib/db/sql';
import { loadSettings } from '@/lib/services/bookings';
import { Logo } from '@/components/ui';
import { CONDUCT_VERSION, conductTexts } from '@/core/conduct';
import { getI18n } from '@/lib/i18n/server';

export async function generateMetadata() {
  const { t } = await getI18n();
  return {
    title: t('Verificación, conducta y daños', 'Vetting, conduct and damage'),
    description: t('Cómo verificamos a cada limpiador de Naki, las reglas que acepta y quién responde si algo se daña o falta.', 'How we vet every Naki cleaner, the rules they accept and who answers if something gets damaged or goes missing.'),
  };
}

export default async function ConductPage() {
  const { t, lang } = await getI18n();
  const settings = await asService(getSql(), loadSettings);
  return (
    <main className="mx-auto max-w-3xl px-4 py-10 sm:px-6">
      <Link href="/"><Logo /></Link>
      <article className="mt-6 space-y-5">
        <h1 className="h1">{t('Quién entra a tu casa', 'Who comes into your home')}</h1>
        <p className="text-slate-600">{t('Cada limpiador de Naki pasa por cinco verificaciones obligatorias, acepta un código de conducta y sabe qué hacer si algo se daña. Así los clientes pueden confiar en quien entra a su casa, y quienes hacen bien su trabajo quedan protegidos ante reclamos injustos.', 'Every Naki cleaner goes through five required checks, accepts a code of conduct and knows what to do if something gets damaged. That way clients can trust whoever comes into their home, and people who do good work are protected from unfair claims.')}</p>
        <section id="verificacion" className="space-y-3">
          <h2 className="font-display text-2xl font-bold tracking-tight">{t('1. Cómo verificamos a cada limpiador', '1. How we vet every cleaner')}</h2>
          <VettingSteps />
        </section>
        <section id="codigo" className="space-y-3">
          <h2 className="font-display text-2xl font-bold tracking-tight">{t('2. Código de conducta', '2. Code of conduct')}</h2>
          <ConductRules />
        </section>
        <section id="danos" className="space-y-3">
          <h2 className="font-display text-2xl font-bold tracking-tight">{t('3. Si algo se daña o falta: quién responde', '3. If something gets damaged or goes missing: who answers')}</h2>
          <DamagePolicyTable capClp={settings.damageGuaranteeCapClp} />
        </section>
        <section className="card">
          <h2 className="h2">{t('Para clientes: cómo cuidar tu propiedad', 'For clients: how to look after your property')}</h2>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-slate-600">
            {conductTexts(lang).hostTips.map((x) => <li key={x}>{x}</li>)}
          </ul>
        </section>
        <p className="text-xs text-slate-400">{t('Versión', 'Version')} {CONDUCT_VERSION}. {t('BORRADOR: debe revisarlo el abogado junto con los términos y condiciones.', 'DRAFT: to be reviewed by the lawyer together with the terms and conditions.')}</p>
      </article>
    </main>
  );
}
