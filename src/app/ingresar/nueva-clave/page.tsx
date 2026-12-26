import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Flash, Logo, flashFrom } from '@/components/ui';
import { currentUserId, supabaseAuth } from '@/lib/auth';
import { getI18n } from '@/lib/i18n/server';
import { setNewPassword } from '../actions';

export async function generateMetadata() {
  const { t } = await getI18n();
  return { title: t('Nueva contraseña', 'New password') };
}

/** Reached from the link in the recovery email, which signs the person in. */
export default async function NewPasswordPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  if (!supabaseAuth() || !(await currentUserId())) redirect('/ingresar/recuperar');
  const { t } = await getI18n();
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col justify-center gap-5 px-4 py-10">
      <Link href="/"><Logo /></Link>
      <Flash {...await flashFrom(searchParams)} />
      <h1 className="h1">{t('Crea tu nueva contraseña', 'Create your new password')}</h1>
      <form action={setNewPassword} className="flex flex-col gap-3">
        <label className="label">{t('Contraseña (mínimo 8 caracteres)', 'Password (at least 8 characters)')}<input className="input" name="password" type="password" minLength={8} maxLength={72} required autoComplete="new-password" /></label>
        <button className="btn-primary py-3">{t('Guardar y entrar', 'Save and sign in')}</button>
      </form>
    </main>
  );
}
