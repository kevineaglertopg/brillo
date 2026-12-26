import 'server-only';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { cache } from 'react';
import { asService } from './db/sql';
import { getSql } from './db/postgres';
import { DEMO_EMAILS } from './demo-users';
import { conductAccepted } from '@/core/conduct';

export const DEV_COOKIE = 'brillo_dev_user';
/** set while a password recovery is under way, so the email link leads to the new-password page */
export const RESET_COOKIE = 'naki_reset';

/**
 * Two ways to sign in, which can be enabled together:
 * - demo logins (AUTH_MODE=dev): one-click demo users, for local development or a
 *   public demo site that opts in with PUBLIC_DEMO=true;
 * - real accounts with Supabase Auth (when NEXT_PUBLIC_SUPABASE_URL is set).
 */
export function devAuth(): boolean {
  if (process.env.AUTH_MODE !== 'dev') return false;
  // A public demo site (fake data, simulated payments) must opt in explicitly.
  if (process.env.VERCEL_ENV === 'production' && process.env.PUBLIC_DEMO !== 'true')
    throw new Error('AUTH_MODE=dev no puede usarse en producción');
  return true;
}

export function supabaseAuth(): boolean {
  return !!process.env.NEXT_PUBLIC_SUPABASE_URL && !!process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
}

export const currentUserId = cache(async (): Promise<string | null> => {
  if (devAuth()) {
    const demo = (await cookies()).get(DEV_COOKIE)?.value;
    // The cookie is not signed: accept it only if it names one of the seeded demo accounts,
    // so it can never be used to impersonate a real user.
    if (demo && /^[0-9a-f-]{36}$/i.test(demo)) {
      const [ok] = await asService(getSql(), (tx) =>
        tx.query('select 1 from public.user_directory where id = $1::uuid and email = any($2::text[])', [demo, DEMO_EMAILS]),
      );
      if (ok) return demo;
    }
  }
  if (!supabaseAuth()) return null;
  const { supabaseServer } = await import('./supabase/server');
  const { data } = await (await supabaseServer()).auth.getUser();
  return data.user?.id ?? null;
});

export interface Me {
  id: string;
  role: 'client' | 'cleaner' | 'support' | 'admin';
  fullName: string;
  email: string;
  verification: string | null;
  /** cleaners: accepted the current conduct code */
  conductOk: boolean;
  unread: number;
}

const loadAccount = cache(async (): Promise<(Me & { suspended: boolean }) | null> => {
  const id = await currentUserId();
  if (!id) return null;
  const [row] = await asService(getSql(), (tx) =>
    tx.query<{ role: Me['role']; full_name: string; email: string; verification_status: string | null; conduct_version: string | null; suspended: boolean; unread: number }>(
      `select p.role, p.full_name, u.email, c.verification_status, c.conduct_version, p.suspended,
              (select count(*)::int from public.notifications n where n.user_id = p.id and n.read_at is null) unread
         from public.profiles p join public.user_directory u on u.id = p.id
         left join public.cleaner_profiles c on c.user_id = p.id where p.id = $1`,
      [id],
    ),
  );
  if (!row) return null;
  return { id, suspended: row.suspended, role: row.role, fullName: row.full_name, email: row.email, verification: row.verification_status, conductOk: conductAccepted(row.conduct_version), unread: row.unread };
});

export async function getMe(): Promise<Me | null> {
  const me = await loadAccount();
  return me?.suspended ? null : me;
}

export async function requireMe(...roles: Me['role'][]): Promise<Me> {
  const me = await getMe();
  if (!me) redirect((await loadAccount())?.suspended ? `/ingresar?error=${encodeURIComponent('Tu cuenta está suspendida. Contacta a Soporte.')}` : '/ingresar');
  if (roles.length && !roles.includes(me.role)) redirect('/app');
  return me;
}
