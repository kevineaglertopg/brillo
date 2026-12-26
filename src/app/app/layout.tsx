import Link from 'next/link';
import { Logo } from '@/components/ui';
import { devAuth, requireMe } from '@/lib/auth';
import { signOut } from '../ingresar/actions';
import { NavLinks, TabBar } from './nav-links';
import { Icon } from '@/components/icon';
import { LangToggle } from '@/components/lang-toggle';
import { getI18n } from '@/lib/i18n/server';

export const dynamic = 'force-dynamic';

const NAV = {
  client: [
    ['/app', 'Inicio', 'Home', 'home', 'Inicio', 'Home'],
    ['/app/reservas', 'Reservas', 'Bookings', 'calendar', 'Reservas', 'Bookings'],
    ['/app/reservas/nueva', 'Nueva limpieza', 'New cleaning', 'plus', 'Reservar', 'Book'],
    ['/app/propiedades', 'Propiedades', 'Properties', 'building', 'Propiedades', 'Properties'],
    ['/app/ayuda', 'Ayuda', 'Help', 'chat', 'Ayuda', 'Help'],
  ],
  cleaner: [
    ['/app', 'Inicio', 'Home', 'home', 'Inicio', 'Home'],
    ['/app/trabajos', 'Trabajos disponibles', 'Available jobs', 'search', 'Trabajos', 'Jobs'],
    ['/app/reservas', 'Mi agenda', 'My schedule', 'calendar', 'Agenda', 'Schedule'],
    ['/app/perfil', 'Mi perfil', 'My profile', 'user', 'Perfil', 'Profile'],
    ['/app/ayuda', 'Ayuda', 'Help', 'chat', 'Ayuda', 'Help'],
  ],
  support: [
    ['/app', 'Inicio', 'Home', 'home', 'Inicio', 'Home'],
    ['/app/casos', 'Casos', 'Cases', 'case', 'Casos', 'Cases'],
    ['/app/ayuda', 'Consultas', 'Questions', 'chat', 'Consultas', 'Questions'],
    ['/app/reservas', 'Reservas', 'Bookings', 'calendar', 'Reservas', 'Bookings'],
  ],
  admin: [
    ['/app', 'Inicio', 'Home', 'home', 'Inicio', 'Home'],
    ['/app/casos', 'Casos', 'Cases', 'case', 'Casos', 'Cases'],
    ['/app/ayuda', 'Consultas', 'Questions', 'chat', 'Consultas', 'Questions'],
    ['/app/admin', 'Administración', 'Admin', 'sliders', 'Admin', 'Admin'],
    ['/app/reservas', 'Reservas', 'Bookings', 'calendar', 'Reservas', 'Bookings'],
  ],
} as const;

const ROLE: Record<string, [string, string]> = { client: ['Anfitrión', 'Host'], cleaner: ['Limpiador(a)', 'Cleaner'], support: ['Soporte', 'Support'], admin: ['Administración', 'Admin'] };

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const me = await requireMe();
  const { t } = await getI18n();
  const links = NAV[me.role].map(([href, es, en, icon, sEs, sEn]) => ({ href, label: t(es, en), icon, short: t(sEs, sEn) }));
  return (
    <div className="min-h-dvh">
      {devAuth() && (
        <div className="bg-forest-900 px-4 py-1.5 text-center text-xs font-medium text-forest-100">
          {t('Demostración: datos de prueba y pagos simulados. No ingreses información real.', 'Demo: test data and simulated payments. Don’t enter real information.')}
        </div>
      )}
      <header className="sticky top-0 z-40 border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl items-center gap-3 px-4 py-3 sm:px-6">
          <Link href="/app"><Logo /></Link>
          <nav className="hidden flex-1 md:block">
            <NavLinks links={links} />
          </nav>
          <span className="flex-1 md:hidden" />
          <Link href="/app/notificaciones" className="relative rounded-full p-2 hover:bg-slate-100" aria-label={t(`Notificaciones (${me.unread} sin leer)`, `Notifications (${me.unread} unread)`)}>
            <Icon name="bell" />
            {me.unread > 0 && <span className="absolute -right-0.5 -top-0.5 rounded-full bg-brand-600 px-1.5 text-[11px] font-bold text-white">{me.unread > 99 ? '99+' : me.unread}</span>}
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
      </header>
      <main className="mx-auto max-w-6xl px-4 pb-28 pt-6 sm:px-6 md:pb-12 md:pt-9">{children}</main>
      <nav aria-label={t('Menú principal', 'Main menu')} className="fixed inset-x-0 bottom-0 z-40 border-t border-slate-200 bg-white pb-[env(safe-area-inset-bottom)] md:hidden">
        <TabBar links={links} />
      </nav>
    </div>
  );
}
