import Link from 'next/link';
import { Flash, Logo, flashFrom } from '@/components/ui';
import { devAuth, supabaseAuth } from '@/lib/auth';
import { getSql } from '@/lib/db/postgres';
import { asService } from '@/lib/db/sql';
import { DEMO_EMAILS } from '@/lib/demo-users';
import { devLogin, signIn, signUp } from './actions';

export const metadata = { title: 'Ingresar' };
export const dynamic = 'force-dynamic';

const ROLE_LABEL: Record<string, string> = { client: 'Anfitrión', cleaner: 'Limpiador(a)', support: 'Soporte', admin: 'Administración' };

export default async function LoginPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const flash = await flashFrom(Promise.resolve(sp));
  const register = sp.registro === '1';
  const dev = devAuth();
  const real = supabaseAuth();
  const demoUsers = dev
    ? await asService(getSql(), (tx) =>
        tx.query<{ id: string; full_name: string; role: string; email: string }>(
          `select p.id, p.full_name, p.role, u.email from public.profiles p join public.user_directory u on u.id = p.id
            where u.email = any($1::text[])
            order by array_position(array['client','cleaner','support','admin'], p.role), p.created_at`,
          [DEMO_EMAILS],
        ),
      )
    : [];

  return (
    <main className="grid min-h-dvh lg:grid-cols-[1.1fr_1fr]">
      <section className="relative hidden overflow-hidden bg-night p-10 text-white lg:flex lg:flex-col lg:justify-end">
        <div aria-hidden className="absolute inset-0 bg-[radial-gradient(circle_at_30%_20%,#17306b,transparent_65%)]" />
        <div className="relative max-w-md">
          <Logo dark />
          <h1 className="mt-6 text-4xl font-extrabold leading-tight">Tu dinero queda en garantía hasta que la limpieza esté bien hecha.</h1>
          <p className="mt-3 text-slate-300">Checklist por ambiente, fotos del resultado y soporte humano si algo sale mal.</p>
        </div>
      </section>

      <section className="mx-auto flex w-full max-w-md flex-col justify-center gap-5 px-4 py-10">
        <Link href="/" className="lg:hidden"><Logo /></Link>
        <Flash {...flash} />

        {real && (register ? (
          <>
            <div>
              <h2 className="h1">Crear cuenta</h2>
              <p className="muted mt-1 text-sm">
                ¿Ya tienes cuenta? <Link href="/ingresar" className="font-semibold text-indigo-600">Ingresa</Link>
              </p>
            </div>
            <form action={signUp} className="flex flex-col gap-3">
              <fieldset className="grid grid-cols-2 gap-2">
                <legend className="label mb-1">Quiero…</legend>
                {[
                  ['client', 'Contratar limpiezas', 'Anfitrión o administrador'],
                  ['cleaner', 'Trabajar limpiando', 'Limpiador(a) independiente'],
                ].map(([v, t, d]) => (
                  <label key={v} className="flex cursor-pointer flex-col rounded-xl border-2 border-slate-200 bg-white p-3 has-[:checked]:border-brand-600 has-[:checked]:bg-brand-50">
                    <input type="radio" name="role" value={v} defaultChecked={(sp.rol ?? 'client') === v} className="sr-only" />
                    <span className="text-sm font-semibold">{t}</span>
                    <span className="text-xs text-slate-500">{d}</span>
                  </label>
                ))}
              </fieldset>
              <label className="label">Nombre completo<input className="input" name="fullName" required maxLength={120} autoComplete="name" /></label>
              <label className="label">Correo<input className="input" name="email" type="email" required autoComplete="email" /></label>
              <label className="label">Contraseña (mínimo 8 caracteres)<input className="input" name="password" type="password" minLength={8} required autoComplete="new-password" /></label>
              <label className="flex items-start gap-2 text-sm">
                <input type="checkbox" name="terms" required className="mt-1" />
                <span>Acepto los <Link href="/terminos" className="text-indigo-600 underline">Términos</Link> y la <Link href="/privacidad" className="text-indigo-600 underline">Política de privacidad</Link>.</span>
              </label>
              <button className="btn-primary mt-1 py-3">Crear cuenta</button>
            </form>
          </>
        ) : (
          <>
            <div>
              <h2 className="h1">Ingresar</h2>
              <p className="muted mt-1 text-sm">
                ¿Nuevo en Brillo? <Link href="/ingresar?registro=1" className="font-semibold text-indigo-600">Crea tu cuenta</Link>
              </p>
            </div>
            <form action={signIn} className="flex flex-col gap-3">
              <label className="label">Correo<input className="input" name="email" type="email" required autoComplete="email" /></label>
              <label className="label">Contraseña<input className="input" name="password" type="password" required autoComplete="current-password" /></label>
              <button className="btn-primary mt-1 py-3">Ingresar</button>
            </form>
          </>
        ))}

        {dev && (
          <details open={!real} className="rounded-2xl border border-amber-300 bg-amber-50 p-4">
            <summary className="cursor-pointer font-semibold">Probar con usuarios de demostración</summary>
            <p className="mt-1 text-sm text-slate-600">Entra con un clic a cuentas de prueba con datos ya cargados. Los pagos son simulados.</p>
            <form action={devLogin} className="mt-3 flex flex-col gap-2">
              {demoUsers.map((u) => (
                <button key={u.id} name="userId" value={u.id} className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white p-3 text-left transition hover:border-brand-600 hover:shadow">
                  <span className="grid size-9 shrink-0 place-items-center rounded-full bg-gradient-to-br from-brand-500 to-indigo-500 text-sm font-bold text-white">
                    {u.full_name.slice(0, 1)}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold">{u.full_name}</span>
                    <span className="block truncate text-xs text-slate-500">{u.email}</span>
                  </span>
                  <span className="text-xs font-semibold text-brand-700">{ROLE_LABEL[u.role]}</span>
                </button>
              ))}
            </form>
          </details>
        )}
      </section>
    </main>
  );
}
