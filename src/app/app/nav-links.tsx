'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

export function NavLinks({ links }: { links: { href: string; label: string }[] }) {
  const path = usePathname();
  const active = (href: string) => (href === '/app' ? path === '/app' : path === href || (path.startsWith(href + '/') && !links.some((l) => l.href !== href && l.href.startsWith(href) && path.startsWith(l.href))));
  return (
    <ul className="flex gap-1 whitespace-nowrap py-1">
      {links.map((l) => (
        <li key={l.href}>
          <Link
            href={l.href}
            aria-current={active(l.href) ? 'page' : undefined}
            className="block rounded-lg px-3 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-100 aria-[current=page]:bg-ink aria-[current=page]:text-white"
          >
            {l.label}
          </Link>
        </li>
      ))}
    </ul>
  );
}
