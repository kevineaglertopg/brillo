import Link from 'next/link';
import { ConductRules } from '@/components/conduct';
import { Logo } from '@/components/ui';
import { CONDUCT_VERSION, HOST_SAFETY_TIPS } from '@/core/conduct';

export const metadata = { title: 'Código de conducta', description: 'Las reglas que acepta cada limpiador de Naki antes de su primer trabajo.' };

export default function ConductPage() {
  return (
    <main className="mx-auto max-w-3xl px-4 py-10 sm:px-6">
      <Link href="/"><Logo /></Link>
      <article className="mt-6 space-y-5">
        <h1 className="h1">Código de conducta</h1>
        <p className="text-slate-600">Cada limpiador de Naki lo lee y lo acepta antes de tomar su primer trabajo. Existe para que los clientes confíen en quien entra a su casa y para que quienes hacen bien su trabajo estén protegidos ante reclamos injustos.</p>
        <ConductRules />
        <section className="card">
          <h2 className="font-semibold">Para clientes: cómo cuidar tu propiedad</h2>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-slate-600">
            {HOST_SAFETY_TIPS.map((t) => <li key={t}>{t}</li>)}
          </ul>
        </section>
        <p className="text-xs text-slate-400">Versión {CONDUCT_VERSION}. BORRADOR: debe revisarlo el abogado junto con los términos y condiciones.</p>
      </article>
    </main>
  );
}
