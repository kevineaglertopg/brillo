/** Design options under review. This branch is a preview only: the chosen option gets ported and this file goes away. */
export const DESIGN_COOKIE = 'naki_diseno';
export const DESIGNS = ['a', 'b', 'c', 'd'] as const;
export type Design = (typeof DESIGNS)[number];
export const isDesign = (v: unknown): v is Design => DESIGNS.includes(v as Design);
