import 'server-only';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { cache } from 'react';
import { asService } from './db/sql';
import { getSql } from './db/postgres';

export const DEV_COOKIE = 'brillo_dev_user';

/**
 * AUTH_MODE=dev: one-click demo users (local development, or a public demo with
 * PUBLIC_DEMO=true). Otherwise Supabase Auth.
 */
export function devAuth(): boolean {
  if (process.env.AUTH_MODE !== 'dev') return false;
  // A public demo site (fake data, simulated payments) must opt in explicitly.
  if (process.env.VERCEL_ENV === 'production' && process.env.PUBLIC_DEMO !== 'true')
    throw new Error('AUTH_MODE=dev no puede usarse en producción');
  return true;
}

export const currentUserId = cache(async (): Promise<string | null> => {
  if (devAuth()) return (await cookies()).get(DEV_COOKIE)?.value ?? null;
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
  unread: number;
}

export const getMe = cache(async (): Promise<Me | null> => {
  const id = await currentUserId();
  if (!id) return null;
  const [row] = await asService(getSql(), (tx) =>
    tx.query<{ role: Me['role']; full_name: string; email: string; verification_status: string | null; suspended: boolean; unread: number }>(
      `select p.role, p.full_name, u.email, c.verification_status, p.suspended,
              (select count(*)::int from public.notifications n where n.user_id = p.id and n.read_at is null) unread
         from public.profiles p join public.user_directory u on u.id = p.id
         left join public.cleaner_profiles c on c.user_id = p.id where p.id = $1`,
      [id],
    ),
  );
  if (!row || row.suspended) return null;
  return { id, role: row.role, fullName: row.full_name, email: row.email, verification: row.verification_status, unread: row.unread };
});

export async function requireMe(...roles: Me['role'][]): Promise<Me> {
  const me = await getMe();
  if (!me) redirect('/ingresar');
  if (roles.length && !roles.includes(me.role)) redirect('/app');
  return me;
}
