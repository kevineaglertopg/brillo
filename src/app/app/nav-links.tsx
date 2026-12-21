'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Icon, type IconName } from '@/components/icon';

export interface NavLink { href: string; label: string; short: string; icon: IconName }

function useActive(links: NavLink[]) {
  const path = usePathname();
  return (href: string) => (href === '/app' ? path === '/app' : path === href || (path.startsWith(href + '/') && !links.some((l) => l.href !== href && l.href.startsWith(href) && path.startsWith(l.href))));
}

export function NavLinks({ links }: { links: NavLink[] }) {
  const active = useActive(links);
  return (
    <ul className="flex gap-1 whitespace-nowrap">
      {links.map((l) => (
        <li key={l.href}>
          <Link
            href={l.href}
            aria-current={active(l.href) ? 'page' : undefined}
            className="block rounded-lg px-3 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-100 aria-[current=page]:bg-brand-100 aria-[current=page]:text-brand-700"
          >
            {l.label}
          </Link>
        </li>
      ))}
    </ul>
  );
}

/** Phone navigation, within thumb reach. */
export function TabBar({ links }: { links: NavLink[] }) {
  const active = useActive(links);
  return (
    <ul className="flex">
      {links.map((l) => (
        <li key={l.href} className="flex-1">
          <Link
            href={l.href}
            aria-current={active(l.href) ? 'page' : undefined}
            className="group flex flex-col items-center gap-0.5 pb-2 pt-1.5 text-xs font-semibold text-slate-500 aria-[current=page]:text-brand-700"
          >
            <span className="rounded-full px-4 py-1 group-aria-[current=page]:bg-brand-100"><Icon name={l.icon} /></span>
            {l.short}
          </Link>
        </li>
      ))}
    </ul>
  );
}
