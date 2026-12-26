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
  const current = links.findIndex((l) => active(l.href));
  return (
    <ul className="relative flex">
      {/* one marker that slides to the current screen */}
      <li aria-hidden className={`absolute left-0 top-1.5 grid h-7 place-items-center transition-[translate,opacity] duration-300 ease-out motion-reduce:transition-none ${current < 0 ? 'opacity-0' : ''}`} style={{ width: `${100 / links.length}%`, translate: `${Math.max(0, current) * 100}%` }}>
        <span className="h-7 w-13 rounded-full bg-brand-100" />
      </li>
      {links.map((l) => (
        <li key={l.href} className="min-w-0 flex-1">
          <Link
            href={l.href}
            aria-current={active(l.href) ? 'page' : undefined}
            className="relative flex flex-col items-center gap-0.5 pb-2 pt-1.5 text-[11px] font-semibold tracking-tight text-slate-600 transition-[color,scale] active:scale-94 aria-[current=page]:text-brand-700"
          >
            <span className="grid h-7 place-items-center"><Icon name={l.icon} /></span>
            {l.short}
          </Link>
        </li>
      ))}
    </ul>
  );
}
