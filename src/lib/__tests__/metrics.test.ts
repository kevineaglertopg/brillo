import { describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));

import { deviceOf, isBot, normalizePath, referrerHost } from '../analytics';
import { consentValue, parseConsent } from '../consent';

describe('cookie consent', () => {
  it('round-trips and ignores other versions or garbage', () => {
    expect(parseConsent(consentValue(true))).toEqual({ analytics: true });
    expect(parseConsent(consentValue(false))).toEqual({ analytics: false });
    expect(parseConsent('v0:a1')).toBeNull();
    expect(parseConsent('yes')).toBeNull();
    expect(parseConsent(undefined)).toBeNull();
  });
});

describe('metrics privacy helpers', () => {
  it('never stores ids or query strings in paths', () => {
    expect(normalizePath('/app/reservas/3f2b8c1e-1234-4abc-9def-0123456789ab/pagar?x=1')).toBe('/app/reservas/[id]/pagar');
    expect(normalizePath('/r/123456#top')).toBe('/r/[n]');
  });
  it('keeps only the referring host and drops our own', () => {
    expect(referrerHost('https://www.instagram.com/p/abc?igsh=1', 'naki.cl')).toBe('instagram.com');
    expect(referrerHost('https://naki.cl/precios', 'naki.cl')).toBeNull();
    expect(referrerHost('not a url')).toBeNull();
  });
  it('classifies devices and skips bots', () => {
    expect(deviceOf('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0)')).toBe('mobile');
    expect(deviceOf('Mozilla/5.0 (iPad; CPU OS 17_0)')).toBe('tablet');
    expect(deviceOf('Mozilla/5.0 (Macintosh; Intel Mac OS X)')).toBe('desktop');
    expect(isBot('Googlebot/2.1')).toBe(true);
    expect(isBot(null)).toBe(true);
    expect(isBot('Mozilla/5.0 (iPhone)')).toBe(false);
  });
});
