'use server';

import { cookies, headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import { DEV_COOKIE, devAuth, supabaseAuth } from '@/lib/auth';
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
  if (!parsed.success) back('Completa todos los campos y acepta los términos (contraseña de al menos 8 caracteres)', '&registro=1');
  const { email, password, fullName, role } = parsed.data!;
  if (DEMO_EMAILS.includes(email.toLowerCase())) back('Ese correo está reservado', '&registro=1');
  const origin = (await headers()).get('origin') ?? process.env.NEXT_PUBLIC_SITE_URL ?? '';
  const { supabaseServer } = await import('@/lib/supabase/server');
  const { error } = await (await supabaseServer()).auth.signUp({
    email,
    password,
    options: { data: { full_name: fullName, role, terms_version: '2026-12-borrador' }, emailRedirectTo: `${origin}/auth/callback` },
  });
  if (error) back('No pudimos crear la cuenta. ¿Ya estás registrado?', '&registro=1');
  redirect('/ingresar?ok=' + encodeURIComponent('Te enviamos un correo para confirmar tu cuenta.'));
}

export async function signOut() {
  (await cookies()).delete(DEV_COOKIE);
  if (supabaseAuth()) {
    const { supabaseServer } = await import('@/lib/supabase/server');
    await (await supabaseServer()).auth.signOut();
  }
  redirect('/');
}
