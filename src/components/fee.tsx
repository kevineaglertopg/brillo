import { isMinimumFee } from '@/core/pricing';
import type { PriceSnapshot } from '@/core/types';

type T = (es: string, en: string) => string;
const pct = (n: number) => `${Math.round(n * 100)}%`;

/** "Tarifa Naki (15%)", or that it is the minimum when the percentage gives less. */
export function feeLabel(p: Pick<PriceSnapshot, 'service' | 'feePct' | 'fee'>, t: T): string {
  return `${t('Tarifa Naki', 'Naki fee')} (${isMinimumFee(p) ? t('mínimo por limpieza', 'minimum per cleaning') : pct(p.feePct)})`;
}
