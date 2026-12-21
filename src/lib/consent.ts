/**
 * Cookie consent (shared by server and browser code).
 *
 * - Necessary cookies (session, demo login, language, this consent itself) are always on.
 * - Metric cookies ("naki_vid") are set only after the visitor says yes, as Ley 21.719
 *   and the GDPR-style practice it follows require for non-essential tracking.
 *
 * Bump CONSENT_VERSION when the cookie policy changes materially: everyone is asked again.
 */
export const CONSENT_COOKIE = 'naki_consent';
export const VISITOR_COOKIE = 'naki_vid';
export const CONSENT_VERSION = 'v1';
export const CONSENT_MAX_AGE = 60 * 60 * 24 * 180; // 6 months, then we ask again
export const VISITOR_MAX_AGE = 60 * 60 * 24 * 365;

export type Consent = { analytics: boolean } | null;

export function parseConsent(value: string | undefined | null): Consent {
  if (!value) return null;
  const m = /^(v\d+):a([01])$/.exec(value);
  if (!m || m[1] !== CONSENT_VERSION) return null;
  return { analytics: m[2] === '1' };
}

export function consentValue(analytics: boolean) {
  return `${CONSENT_VERSION}:a${analytics ? 1 : 0}`;
}

/** Events the browser may send. Anything else is dropped by /api/m. */
export const CLIENT_EVENTS = ['page_view', 'cta_click', 'consent_given', 'consent_denied'] as const;
