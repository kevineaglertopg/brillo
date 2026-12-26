'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useI18n } from '@/lib/i18n/client';
import { CONSENT_COOKIE, CONSENT_MAX_AGE, consentValue, parseConsent, type Consent } from '@/lib/consent';

export const OPEN_COOKIE_SETTINGS = 'naki:cookie-settings';

function readConsent(): Consent {
  const m = document.cookie.match(new RegExp(`(?:^|; )${CONSENT_COOKIE}=([^;]*)`));
  return parseConsent(m ? decodeURIComponent(m[1]) : null);
}

function writeConsent(analytics: boolean) {
  const secure = location.protocol === 'https:' ? '; Secure' : '';
  document.cookie = `${CONSENT_COOKIE}=${consentValue(analytics)}; Max-Age=${CONSENT_MAX_AGE}; Path=/; SameSite=Lax${secure}`;
}

function send(name: string, path: string) {
  const sp = new URLSearchParams(location.search);
  const body = JSON.stringify({
    name,
    path,
    referrer: document.referrer || null,
    utm: { source: sp.get('utm_source'), medium: sp.get('utm_medium'), campaign: sp.get('utm_campaign') },
  });
  if (navigator.sendBeacon?.('/api/m', new Blob([body], { type: 'application/json' }))) return;
  fetch('/api/m', { method: 'POST', body, headers: { 'content-type': 'application/json' }, keepalive: true }).catch(() => undefined);
}

/**
 * Cookie banner + first-party metrics. Nothing is measured until the visitor
 * accepts; "Rechazar" is as easy as "Aceptar", and the choice can be changed
 * at any time from "Preferencias de cookies" in the footer.
 */
export function CookieConsent() {
  const [consent, setConsent] = useState<Consent | undefined>(undefined); // undefined: not read yet
  const [open, setOpen] = useState(false);
  const [custom, setCustom] = useState(false);
  const [analytics, setAnalytics] = useState(true);
  const pathname = usePathname();
  const last = useRef<string | null>(null);
  const { t } = useI18n();

  useEffect(() => {
    const c = readConsent();
    setConsent(c);
    setOpen(c === null);
    const show = () => {
      setAnalytics(readConsent()?.analytics ?? true);
      setCustom(true);
      setOpen(true);
    };
    window.addEventListener(OPEN_COOKIE_SETTINGS, show);
    return () => window.removeEventListener(OPEN_COOKIE_SETTINGS, show);
  }, []);

  // page views (only with consent)
  useEffect(() => {
    if (!consent?.analytics || last.current === pathname) return;
    last.current = pathname;
    send('page_view', pathname);
  }, [consent, pathname]);

  // clicks on main buttons: <a data-track="reservar">
  useEffect(() => {
    if (!consent?.analytics) return;
    const onClick = (ev: MouseEvent) => {
      const el = (ev.target as HTMLElement | null)?.closest<HTMLElement>('[data-track]');
      if (el) send('cta_click', `/cta/${el.dataset.track}`);
    };
    document.addEventListener('click', onClick);
    return () => document.removeEventListener('click', onClick);
  }, [consent]);

  const choose = useCallback((yes: boolean) => {
    writeConsent(yes);
    setConsent({ analytics: yes });
    setOpen(false);
    setCustom(false);
    send(yes ? 'consent_given' : 'consent_denied', location.pathname);
  }, []);

  // leave room below the page, so the banner never covers its last buttons on a phone
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open || !box.current) return;
    document.body.style.paddingBottom = `${box.current.offsetHeight + 24}px`;
    return () => void (document.body.style.paddingBottom = '');
  }, [open, custom]);

  if (!open || consent === undefined) return null;
  return (
    <div ref={box} role="dialog" aria-modal="false" aria-labelledby="cookie-title" className="fixed inset-x-3 bottom-3 z-50 mx-auto max-w-xl rounded-2xl border border-slate-200 bg-white p-4 text-sm shadow-xl sm:inset-x-auto sm:right-4">
      <h2 id="cookie-title" className="h2">{t('Cookies en Naki', 'Cookies on Naki')}</h2>
      <p className="mt-1 text-slate-600">
        {t('Usamos cookies necesarias para que puedas ingresar y reservar. Con tu permiso, también usamos cookies de métricas para saber qué páginas se visitan y mejorar el servicio. No las usamos para publicidad ni las compartimos.', 'We use necessary cookies so you can sign in and book. With your permission, we also use analytics cookies to learn which pages are visited and improve the service. We do not use them for advertising or share them.')}{' '}
        <Link href="/privacidad#cookies" className="underline">{t('Más información', 'Learn more')}</Link>
      </p>
      {custom && (
        <div className="mt-3 space-y-2 rounded-xl bg-slate-50 p-3">
          <label className="flex items-start gap-2">
            <input type="checkbox" checked disabled className="mt-1" />
            <span><b>{t('Necesarias', 'Necessary')}</b> · {t('siempre activas. Sesión, seguridad y esta misma preferencia.', 'always on. Session, security and this preference itself.')}</span>
          </label>
          <label className="flex items-start gap-2">
            <input type="checkbox" checked={analytics} onChange={(e) => setAnalytics(e.target.checked)} className="mt-1" />
            <span><b>{t('Métricas', 'Analytics')}</b> · {t('un identificador aleatorio por 12 meses y las páginas que visitas. Sin dirección IP.', 'a random identifier for 12 months and the pages you visit. No IP address.')}</span>
          </label>
        </div>
      )}
      <div className="mt-3 flex flex-wrap gap-2">
        {custom ? (
          <button type="button" className="btn-primary btn-sm" onClick={() => choose(analytics)}>{t('Guardar preferencias', 'Save preferences')}</button>
        ) : (
          <>
            <button type="button" className="btn-primary btn-sm" onClick={() => choose(true)}>{t('Aceptar', 'Accept')}</button>
            <button type="button" className="btn btn-sm" onClick={() => choose(false)}>{t('Rechazar', 'Reject')}</button>
            <button type="button" className="btn btn-sm border-0 shadow-none" onClick={() => setCustom(true)}>{t('Configurar', 'Settings')}</button>
          </>
        )}
      </div>
    </div>
  );
}

export function CookieSettingsLink({ className }: { className?: string }) {
  const { t } = useI18n();
  return (
    <button type="button" className={className ?? 'hover:underline'} onClick={() => window.dispatchEvent(new Event(OPEN_COOKIE_SETTINGS))}>
      {t('Preferencias de cookies', 'Cookie preferences')}
    </button>
  );
}
