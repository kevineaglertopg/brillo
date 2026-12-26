'use server';

import { cookies, headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import { DEV_COOKIE, RESET_COOKIE, devAuth, supabaseAuth } from '@/lib/auth';
import { getSql } from '@/lib/db/postgres';
import { asService } from '@/lib/db/sql';
import { DEMO_EMAILS } from '@/lib/demo-users';

const back = (msg: string, extra = '') => redirect(`/ingresar?error=${encodeURIComponent(msg)}${extra}`);

export async function devLogin(formData: FormData) {
  if (!devAuth()) back('Modo demo desactivado');
  const id = String(formData.get('userId') ?? '');
  // only the seeded demo accounts can be entered without a password
  const [u] = await asService(getSql(), (tx) =>
    tx.query('select id from public.user_directory where id = $1::uuid and email = any($2::text[])', [id, DEMO_EMAILS]),
  ).catch(() => []);
  if (!u) back('Usuario no encontrado');
  (await cookies()).set(DEV_COOKIE, id, { httpOnly: true, sameSite: 'lax', path: '/', maxAge: 60 * 60 * 24 * 7 });
  redirect('/app');
}

/** Where Supabase emails send people back to. */
const callbackUrl = async () => `${(await headers()).get('origin') ?? process.env.NEXT_PUBLIC_SITE_URL ?? ''}/auth/callback`;

const Credentials = z.object({ email: z.string().email().max(120), password: z.string().min(8).max(72) });

export async function signIn(formData: FormData) {
  const parsed = Credentials.safeParse({ email: formData.get('email'), password: formData.get('password') });
  if (!parsed.success) back('Correo o contraseña inválidos');
  const { supabaseServer } = await import('@/lib/supabase/server');
  const { error } = await (await supabaseServer()).auth.signInWithPassword(parsed.data!);
  if (error) back(/confirm/i.test(error.message) ? 'Confirma tu correo antes de ingresar (revisa tu bandeja de entrada).' : 'Correo o contraseña incorrectos');
  (await cookies()).delete(DEV_COOKIE); // a real session replaces any demo login
  redirect('/app');
}

const SignUp = Credentials.extend({
  fullName: z.string().trim().min(2).max(120),
  role: z.enum(['client', 'cleaner']),
  terms: z.literal('on'),
});

export async function signUp(formData: FormData) {
  const parsed = SignUp.safeParse(Object.fromEntries(formData));
  // keep what the person chose if there is something to fix
  const again = `&registro=1&rol=${formData.get('role') === 'cleaner' ? 'cleaner' : 'client'}`;
  if (!parsed.success) back('Completa todos los campos y acepta los términos (contraseña de al menos 8 caracteres)', again);
  const { email, password, fullName, role } = parsed.data!;
  if (DEMO_EMAILS.includes(email.toLowerCase())) back('Ese correo está reservado', again);
  const { supabaseServer } = await import('@/lib/supabase/server');
  const { error } = await (await supabaseServer()).auth.signUp({
    email,
    password,
    options: { data: { full_name: fullName, role, terms_version: '2026-12-borrador' }, emailRedirectTo: await callbackUrl() },
  });
  if (error) back('No pudimos crear la cuenta. ¿Ya estás registrado?', again);
  redirect('/ingresar?ok=' + encodeURIComponent('Te enviamos un correo para confirmar tu cuenta.'));
}

export async function requestPasswordReset(formData: FormData) {
  if (!supabaseAuth()) redirect('/ingresar');
  const email = z.string().trim().email().max(120).safeParse(formData.get('email'));
  if (!email.success) redirect('/ingresar/recuperar?error=' + encodeURIComponent('Escribe un correo válido'));
  const { supabaseServer } = await import('@/lib/supabase/server');
  const { error } = await (await supabaseServer()).auth.resetPasswordForEmail(email.data, { redirectTo: await callbackUrl() });
  if (error) {
    console.error('password reset', error.message);
    if (error.status === 429) redirect('/ingresar/recuperar?error=' + encodeURIComponent('Ya pediste varios enlaces. Espera unos minutos e intenta de nuevo.'));
  }
  (await cookies()).set(RESET_COOKIE, '1', { httpOnly: true, sameSite: 'lax', path: '/', maxAge: 60 * 60 });
  // the same answer whether or not the account exists
  redirect('/ingresar/recuperar?ok=' + encodeURIComponent('Si ese correo tiene una cuenta, te enviamos un enlace para crear una nueva contraseña. Revisa también el spam.'));
}

export async function setNewPassword(formData: FormData) {
  if (!supabaseAuth()) redirect('/ingresar');
  const password = Credentials.shape.password.safeParse(formData.get('password'));
  if (!password.success) redirect('/ingresar/nueva-clave?error=' + encodeURIComponent('La contraseña debe tener entre 8 y 72 caracteres'));
  const { supabaseServer } = await import('@/lib/supabase/server');
  const { error } = await (await supabaseServer()).auth.updateUser({ password: password.data });
  if (error) redirect('/ingresar/nueva-clave?error=' + encodeURIComponent('No pudimos guardar la contraseña. Usa una distinta de la anterior o pide otro enlace.'));
  (await cookies()).delete(RESET_COOKIE);
  redirect('/app');
}

export async function signOut() {
  (await cookies()).delete(DEV_COOKIE);
  if (supabaseAuth()) {
    const { supabaseServer } = await import('@/lib/supabase/server');
    await (await supabaseServer()).auth.signOut();
  }
  redirect('/');
}
