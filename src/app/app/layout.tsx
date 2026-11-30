import Link from 'next/link';
import { Logo } from '@/components/ui';
import { devAuth, requireMe } from '@/lib/auth';
import { signOut } from '../ingresar/actions';
import { NavLinks } from './nav-links';

export const dynamic = 'force-dynamic';

const NAV = {
  client: [
    ['/app', 'Inicio'],
    ['/app/reservas', 'Reservas'],
    ['/app/reservas/nueva', 'Nueva limpieza'],
    ['/app/propiedades', 'Propiedades'],
  ],
  cleaner: [
    ['/app', 'Inicio'],
    ['/app/trabajos', 'Trabajos disponibles'],
    ['/app/reservas', 'Mi agenda'],
    ['/app/perfil', 'Mi perfil'],
  ],
  support: [
    ['/app', 'Inicio'],
    ['/app/casos', 'Casos'],
    ['/app/reservas', 'Reservas'],
  ],
  admin: [
    ['/app', 'Inicio'],
    ['/app/casos', 'Casos'],
    ['/app/admin', 'Administración'],
    ['/app/reservas', 'Reservas'],
  ],
} as const;

const ROLE: Record<string, string> = { client: 'Anfitrión', cleaner: 'Limpiador(a)', support: 'Soporte', admin: 'Administración' };

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const me = await requireMe();
  const links = NAV[me.role].map(([href, label]) => ({ href, label }));
  return (
    <div className="min-h-dvh">
      {devAuth() && (
        <div className="bg-amber-400 px-4 py-1 text-center text-xs font-semibold text-amber-950">
          Demostración: datos de prueba y pagos simulados. No ingreses información real.
        </div>
      )}
      <header className="sticky top-0 z-40 border-b border-slate-200 bg-white/90 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center gap-3 px-4 py-3 sm:px-6">
          <Link href="/app"><Logo /></Link>
          <nav className="hidden flex-1 md:block">
            <NavLinks links={links} />
          </nav>
          <span className="flex-1 md:hidden" />
          <Link href="/app/notificaciones" className="relative rounded-full p-2 hover:bg-slate-100" aria-label={`Notificaciones (${me.unread} sin leer)`}>
            <svg viewBox="0 0 24 24" className="size-5 fill-none stroke-current stroke-2"><path d="M6 8a6 6 0 0 1 12 0c0 7 3 8 3 8H3s3-1 3-8M10 21h4" strokeLinecap="round" strokeLinejoin="round" /></svg>
            {me.unread > 0 && <span className="absolute -right-0.5 -top-0.5 rounded-full bg-red-500 px-1.5 text-[10px] font-bold text-white">{me.unread > 99 ? '99+' : me.unread}</span>}
          </Link>
          <div className="hidden text-right text-xs sm:block">
            <div className="font-semibold">{me.fullName || me.email}</div>
            <div className="text-slate-500">{ROLE[me.role]}</div>
          </div>
          <form action={signOut}>
            <button className="btn btn-sm">Salir</button>
          </form>
        </div>
        <nav className="overflow-x-auto border-t border-slate-100 px-2 md:hidden">
          <NavLinks links={links} />
        </nav>
      </header>
      <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6 sm:py-8">{children}</main>
    </div>
  );
}
