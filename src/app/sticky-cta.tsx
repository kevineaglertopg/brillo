'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { DoorGlyph } from '@/components/door';
import { useI18n } from '@/lib/i18n/client';

/** Phones only: the main button stays within thumb reach, except where the page already shows a button or form. */
export function StickyCta() {
  const { t } = useI18n();
  const [show, setShow] = useState(false);
  useEffect(() => {
    const seen = new Set<Element>();
    const io = new IntersectionObserver((entries) => {
      for (const e of entries) {
        if (e.isIntersecting) seen.add(e.target);
        else seen.delete(e.target);
      }
      setShow(seen.size === 0);
    });
    document.querySelectorAll('[data-has-cta]').forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, []);
  return (
    <div inert={!show} className={`fixed inset-x-0 bottom-0 z-30 border-t border-slate-200 bg-white px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 transition-transform duration-300 ease-out motion-reduce:transition-none md:hidden ${show ? '' : 'translate-y-full'}`}>
      <Link href="/ingresar?registro=1&rol=client" data-track="reservar" className="btn-primary w-full min-h-13 text-base">{t('Reservar una limpieza', 'Book a cleaning')}<DoorGlyph /></Link>
    </div>
  );
}
