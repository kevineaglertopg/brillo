import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Flash, flashFrom } from '@/components/ui';
import { supabaseAuth } from '@/lib/auth';
import { SubmitButton } from '@/components/submit-button';
import { getI18n } from '@/lib/i18n/server';
import { requestPasswordReset } from '../actions';
import { SkyBand } from '../band';

export async function generateMetadata() {
  const { t } = await getI18n();
  return { title: t('Recuperar contraseña', 'Reset password') };
}

export default async function RecoverPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  if (!supabaseAuth()) redirect('/ingresar');
  const { t } = await getI18n();
  return (
    <main className="min-h-dvh">
      <SkyBand />
      <div className="mx-auto flex w-full max-w-md flex-col gap-5 px-4 pb-10 pt-6 sm:pt-10">
        <Flash {...await flashFrom(searchParams)} />
        <div>
          <h1 className="h1">{t('Recupera tu contraseña', 'Reset your password')}</h1>
          <p className="muted mt-1 text-sm">{t('Te enviamos un enlace a tu correo para crear una nueva. Ábrelo en este mismo dispositivo.', "We'll email you a link to create a new one. Open it on this same device.")}</p>
        </div>
        <form action={requestPasswordReset} className="flex flex-col gap-3">
          <label className="label">{t('Correo', 'Email')}<input className="input" name="email" type="email" required maxLength={120} autoComplete="email" /></label>
          <SubmitButton className="btn-primary btn-lg">{t('Enviar enlace', 'Send link')}</SubmitButton>
        </form>
        <Link href="/ingresar" className="link text-sm">{t('Volver a ingresar', 'Back to sign in')}</Link>
      </div>
    </main>
  );
}
