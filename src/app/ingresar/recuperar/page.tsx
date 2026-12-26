import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Flash, Logo, flashFrom } from '@/components/ui';
import { supabaseAuth } from '@/lib/auth';
import { getI18n } from '@/lib/i18n/server';
import { requestPasswordReset } from '../actions';

export async function generateMetadata() {
  const { t } = await getI18n();
  return { title: t('Recuperar contraseña', 'Reset password') };
}

export default async function RecoverPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  if (!supabaseAuth()) redirect('/ingresar');
  const { t } = await getI18n();
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col justify-center gap-5 px-4 py-10">
      <Link href="/"><Logo /></Link>
      <Flash {...await flashFrom(searchParams)} />
      <div>
        <h1 className="h1">{t('Recupera tu contraseña', 'Reset your password')}</h1>
        <p className="muted mt-1 text-sm">{t('Te enviamos un enlace a tu correo para crear una nueva. Ábrelo en este mismo dispositivo.', "We'll email you a link to create a new one. Open it on this same device.")}</p>
      </div>
      <form action={requestPasswordReset} className="flex flex-col gap-3">
        <label className="label">{t('Correo', 'Email')}<input className="input" name="email" type="email" required maxLength={120} autoComplete="email" /></label>
        <button className="btn-primary py-3">{t('Enviar enlace', 'Send link')}</button>
      </form>
      <Link href="/ingresar" className="link text-sm">{t('Volver a ingresar', 'Back to sign in')}</Link>
    </main>
  );
}
