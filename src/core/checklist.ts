import { EXTRAS, RENTAL_ONLY_EXTRAS, type CleaningType, type ExtraKey, type PropertySpec, type PropertyUsage } from './types';

export interface ChecklistItem {
  zone: string;
  label: string;
}

/** Room-by-room checklist the cleaner must complete before submitting. */
export function buildChecklist(p: PropertySpec, type: CleaningType, extras: ExtraKey[], usage: PropertyUsage = 'short_rental'): ChecklistItem[] {
  const deep = type === 'deep';
  const home = usage === 'home';
  const zones: [string, string[]][] = [];
  zones.push([
    'Cocina',
    [
      'Limpiar mesones y electrodomésticos',
      'Lavar loza o cargar lavavajillas',
      'Limpiar lavaplatos y grifería',
      'Sacar la basura',
      ...(home ? ['Limpiar exterior de muebles y refrigerador'] : []),
      ...(deep ? ['Interior de horno y microondas'] : []),
    ],
  ]);
  for (let i = 1; i <= p.baths; i++)
    zones.push([
      `Baño ${i}`,
      [
        'Desinfectar WC',
        'Limpiar ducha/tina y grifería',
        'Espejo y lavamanos',
        home ? 'Ordenar toallas y artículos' : 'Reponer toallas y papel',
        ...(deep ? ['Sellos y juntas de cerámica'] : []),
      ],
    ]);
  for (let i = 1; i <= p.beds; i++)
    zones.push([
      `Dormitorio ${i}`,
      [
        home ? 'Hacer la cama y ordenar' : 'Cambiar y hacer la cama',
        'Quitar polvo de superficies',
        'Aspirar piso',
        ...(deep ? ['Limpiar bajo la cama'] : []),
      ],
    ]);
  zones.push(['Living', ['Quitar polvo', 'Aspirar y trapear pisos', home ? 'Ordenar superficies' : 'Ordenar cojines y controles']]);
  const uniq = [...new Set(extras)].filter((k) => !(home && RENTAL_ONLY_EXTRAS.includes(k)));
  if (uniq.length) zones.push(['Extras', uniq.map((k) => EXTRAS[k].label)]);
  return zones.flatMap(([zone, labels]) => labels.map((label) => ({ zone, label })));
}
