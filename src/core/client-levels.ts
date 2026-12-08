/**
 * Client levels: earned by booking, free, and not advertised up front. There is a
 * single public offer (pay per turn, every guarantee included); frequent clients
 * later get extras as a surprise, never something they feel they were missing.
 */
import { DEFAULT_SETTINGS, type PlatformSettings } from './settings';
import type { ClientLevel } from './types';

const RANK: Record<ClientLevel, number> = { basic: 0, plus: 1, pro: 2 };
export const CLIENT_LEVEL_LABEL: Record<ClientLevel, string> = { basic: 'Básico', plus: 'Plus', pro: 'Pro' };

export const levelAtLeast = (l: ClientLevel | undefined, min: ClientLevel) => RANK[l ?? 'basic'] >= RANK[min];

function levelFor(turns: number, s: PlatformSettings): ClientLevel {
  return turns >= s.clientProTurns ? 'pro' : turns >= s.clientPlusTurns ? 'plus' : 'basic';
}

export interface ClientUsage {
  /** completed turns in the last `clientLevelWindowDays` */
  recentTurns: number;
  /** completed turns in the last `clientLevelKeepDays` */
  keepTurns: number;
  /** office contracts and property managers prepaying by transfer start at Plus */
  prepayEnabled: boolean;
}

/**
 * New level: goes up as soon as the client reaches a threshold in the recent window;
 * comes down only when they no longer reach it over the longer window (quietly).
 */
export function nextClientLevel(current: ClientLevel, u: ClientUsage, s: PlatformSettings = DEFAULT_SETTINGS): ClientLevel {
  const floor: ClientLevel = u.prepayEnabled ? 'plus' : 'basic';
  const earned = levelFor(u.recentTurns, s);
  const kept = levelFor(u.keepTurns, s);
  let level = RANK[earned] > RANK[current] ? earned : RANK[kept] < RANK[current] ? kept : current;
  if (RANK[floor] > RANK[level]) level = floor;
  return level;
}

/** The message a client gets when they move up: a thank-you, not a sales pitch. */
export function levelUpMessage(level: ClientLevel): string | null {
  if (level === 'plus')
    return '🎁 Gracias por reservar seguido con nosotros. Desde hoy tienes limpiadora fija (te proponemos a quien más te ha atendido) y prioridad si hay que reemplazarla. No tienes que hacer nada.';
  if (level === 'pro')
    return '🎁 Eres uno de nuestros clientes más frecuentes. Desde hoy tienes, además de limpiadora fija, el primer lugar en reemplazos, un reporte con fotos al terminar cada turno y soporte prioritario. No tienes que hacer nada.';
  return null;
}

/** Hours before the start at which an unassigned paid turn triggers the replacement guarantee. */
export function replacementBoostHoursFor(level: ClientLevel | undefined, s: PlatformSettings = DEFAULT_SETTINGS): number {
  return level === 'pro' ? s.replacementBoostHoursPro : level === 'plus' ? s.replacementBoostHoursPlus : s.replacementBoostHours;
}
