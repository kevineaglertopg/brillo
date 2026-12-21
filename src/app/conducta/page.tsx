import Link from 'next/link';
import { ConductRules } from '@/components/conduct';
import { Logo } from '@/components/ui';
import { CONDUCT_VERSION, conductTexts } from '@/core/conduct';
import { getI18n } from '@/lib/i18n/server';

export async function generateMetadata() {
  const { t } = await getI18n();
  return {
    title: t('Código de conducta', 'Code of conduct'),
    description: t('Las reglas que acepta cada limpiador de Naki antes de su primer trabajo.', 'The rules every Naki cleaner accepts before their first job.'),
  };
}

export default async function ConductPage() {
  const { t, lang } = await getI18n();
  return (
    <main className="mx-auto max-w-3xl px-4 py-10 sm:px-6">
      <Link href="/"><Logo /></Link>
      <article className="mt-6 space-y-5">
        <h1 className="h1">{t('Código de conducta', 'Code of conduct')}</h1>
        <p className="text-slate-600">{t('Cada limpiador de Naki lo lee y lo acepta antes de tomar su primer trabajo. Existe para que los clientes confíen en quien entra a su casa y para que quienes hacen bien su trabajo estén protegidos ante reclamos injustos.', 'Every Naki cleaner reads and accepts it before taking their first job. It exists so clients can trust whoever enters their home, and so people who do good work are protected from unfair claims.')}</p>
        <ConductRules />
        <section className="card">
          <h2 className="font-semibold">{t('Para clientes: cómo cuidar tu propiedad', 'For clients: how to look after your property')}</h2>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-slate-600">
            {conductTexts(lang).hostTips.map((x) => <li key={x}>{x}</li>)}
          </ul>
        </section>
        <p className="text-xs text-slate-400">{t('Versión', 'Version')} {CONDUCT_VERSION}. {t('BORRADOR: debe revisarlo el abogado junto con los términos y condiciones.', 'DRAFT: to be reviewed by the lawyer together with the terms and conditions.')}</p>
      </article>
    </main>
  );
}
