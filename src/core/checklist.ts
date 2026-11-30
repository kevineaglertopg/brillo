import { EXTRAS, type CleaningType, type ExtraKey, type PropertySpec } from './types';

export interface ChecklistItem {
  zone: string;
  label: string;
}

/** Room-by-room checklist the cleaner must complete before submitting. */
export function buildChecklist(p: PropertySpec, type: CleaningType, extras: ExtraKey[]): ChecklistItem[] {
  const deep = type === 'deep';
  const zones: [string, string[]][] = [];
  zones.push([
    'Cocina',
    [
      'Limpiar mesones y electrodomésticos',
      'Lavar loza o cargar lavavajillas',
      'Limpiar lavaplatos y grifería',
      'Sacar la basura',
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
        'Reponer toallas y papel',
        ...(deep ? ['Sellos y juntas de cerámica'] : []),
      ],
    ]);
  for (let i = 1; i <= p.beds; i++)
    zones.push([
      `Dormitorio ${i}`,
      ['Cambiar y hacer la cama', 'Quitar polvo de superficies', 'Aspirar piso', ...(deep ? ['Limpiar bajo la cama'] : [])],
    ]);
  zones.push(['Living', ['Quitar polvo', 'Aspirar y trapear pisos', 'Ordenar cojines y controles']]);
  const uniq = [...new Set(extras)];
  if (uniq.length) zones.push(['Extras', uniq.map((k) => EXTRAS[k].label)]);
  return zones.flatMap(([zone, labels]) => labels.map((label) => ({ zone, label })));
}
