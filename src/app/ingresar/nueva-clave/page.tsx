import { redirect } from 'next/navigation';
import { Flash, flashFrom } from '@/components/ui';
import { currentUserId, supabaseAuth } from '@/lib/auth';
import { SubmitButton } from '@/components/submit-button';
import { getI18n } from '@/lib/i18n/server';
import { setNewPassword } from '../actions';
import { SkyBand } from '../band';

export async function generateMetadata() {
  const { t } = await getI18n();
  return { title: t('Nueva contraseña', 'New password') };
}

/** Reached from the link in the recovery email, which signs the person in. */
export default async function NewPasswordPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  if (!supabaseAuth() || !(await currentUserId())) redirect('/ingresar/recuperar');
  const { t } = await getI18n();
  return (
    <main className="min-h-dvh">
      <SkyBand />
      <div className="mx-auto flex w-full max-w-md flex-col gap-5 px-4 pb-10 pt-6 sm:pt-10">
        <Flash {...await flashFrom(searchParams)} />
        <h1 className="h1">{t('Crea tu nueva contraseña', 'Create your new password')}</h1>
        <form action={setNewPassword} className="flex flex-col gap-3">
          <label className="label">{t('Contraseña (mínimo 8 caracteres)', 'Password (at least 8 characters)')}<input className="input" name="password" type="password" minLength={8} maxLength={72} required autoComplete="new-password" /></label>
          <SubmitButton className="btn-primary btn-lg">{t('Guardar y entrar', 'Save and sign in')}</SubmitButton>
        </form>
      </div>
    </main>
  );
}
