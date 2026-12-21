import Link from 'next/link';
import { Logo } from '@/components/ui';
import { devAuth, requireMe } from '@/lib/auth';
import { signOut } from '../ingresar/actions';
import { NavLinks } from './nav-links';
import { LangToggle } from '@/components/lang-toggle';
import { getI18n } from '@/lib/i18n/server';

export const dynamic = 'force-dynamic';

const NAV = {
  client: [
    ['/app', 'Inicio', 'Home'],
    ['/app/reservas', 'Reservas', 'Bookings'],
    ['/app/reservas/nueva', 'Nueva limpieza', 'New cleaning'],
    ['/app/propiedades', 'Propiedades', 'Properties'],
  ],
  cleaner: [
    ['/app', 'Inicio', 'Home'],
    ['/app/trabajos', 'Trabajos disponibles', 'Available jobs'],
    ['/app/reservas', 'Mi agenda', 'My schedule'],
    ['/app/perfil', 'Mi perfil', 'My profile'],
  ],
  support: [
    ['/app', 'Inicio', 'Home'],
    ['/app/casos', 'Casos', 'Cases'],
    ['/app/reservas', 'Reservas', 'Bookings'],
  ],
  admin: [
    ['/app', 'Inicio', 'Home'],
    ['/app/casos', 'Casos', 'Cases'],
    ['/app/admin', 'Administración', 'Admin'],
    ['/app/reservas', 'Reservas', 'Bookings'],
  ],
} as const;

const ROLE: Record<string, [string, string]> = { client: ['Anfitrión', 'Host'], cleaner: ['Limpiador(a)', 'Cleaner'], support: ['Soporte', 'Support'], admin: ['Administración', 'Admin'] };

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const me = await requireMe();
  const { t } = await getI18n();
  const links = NAV[me.role].map(([href, es, en]) => ({ href, label: t(es, en) }));
  return (
    <div className="min-h-dvh">
      {devAuth() && (
        <div className="bg-amber-400 px-4 py-1 text-center text-xs font-semibold text-amber-950">
          {t('Demostración: datos de prueba y pagos simulados. No ingreses información real.', 'Demo: test data and simulated payments. Don’t enter real information.')}
        </div>
      )}
      <header className="sticky top-0 z-40 border-b border-slate-200 bg-white/90 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center gap-3 px-4 py-3 sm:px-6">
          <Link href="/app"><Logo /></Link>
          <nav className="hidden flex-1 md:block">
            <NavLinks links={links} />
          </nav>
          <span className="flex-1 md:hidden" />
          <Link href="/app/notificaciones" className="relative rounded-full p-2 hover:bg-slate-100" aria-label={t(`Notificaciones (${me.unread} sin leer)`, `Notifications (${me.unread} unread)`)}>
            <svg viewBox="0 0 24 24" className="size-5 fill-none stroke-current stroke-2"><path d="M6 8a6 6 0 0 1 12 0c0 7 3 8 3 8H3s3-1 3-8M10 21h4" strokeLinecap="round" strokeLinejoin="round" /></svg>
            {me.unread > 0 && <span className="absolute -right-0.5 -top-0.5 rounded-full bg-red-500 px-1.5 text-[10px] font-bold text-white">{me.unread > 99 ? '99+' : me.unread}</span>}
          </Link>
          <div className="hidden text-right text-xs sm:block">
            <div className="font-semibold">{me.fullName || me.email}</div>
            <div className="text-slate-500">{t(...ROLE[me.role])}</div>
          </div>
          <LangToggle />
          <form action={signOut}>
            <button className="btn btn-sm">{t('Salir', 'Sign out')}</button>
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
