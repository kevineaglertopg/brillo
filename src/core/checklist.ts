import { EXTRAS, extrasFor, type CleaningType, type ExtraKey, type PropertySpec, type PropertyUsage } from './types';

export interface ChecklistItem {
  zone: string;
  label: string;
}

/** Room-by-room checklist the cleaner must complete before submitting. */
export function buildChecklist(p: PropertySpec, type: CleaningType, extras: ExtraKey[], usage: PropertyUsage = 'short_rental'): ChecklistItem[] {
  const deep = type === 'deep';
  const home = usage === 'home';
  const allowed = extrasFor(usage);
  const zones: [string, string[]][] = [];
  if (usage === 'office') {
    zones.push(['Puestos de trabajo', ['Quitar polvo de escritorios y equipos (sin mover documentos)', 'Vaciar papeleros', 'Ordenar sillas', ...(deep ? ['Limpiar sillas y divisiones'] : [])]]);
    for (let i = 1; i <= p.beds; i++) zones.push([`Sala ${i}`, ['Limpiar mesa y sillas', 'Quitar polvo de superficies', 'Aspirar o trapear piso']]);
    zones.push(['Cocina / comedor', ['Limpiar mesones, mesa y lavaplatos', 'Limpiar exterior de microondas y refrigerador', 'Sacar la basura y reciclaje', ...(deep ? ['Interior de microondas y refrigerador'] : [])]]);
    for (let i = 1; i <= p.baths; i++)
      zones.push([`Baño ${i}`, ['Desinfectar WC y lavamanos', 'Espejo y grifería', 'Reponer papel y jabón', ...(deep ? ['Sellos y juntas de cerámica'] : [])]]);
    zones.push(['Áreas comunes', ['Aspirar y trapear pisos', 'Desinfectar manillas, interruptores y superficies de contacto', 'Limpiar vidrios interiores de acceso']]);
    const ex = [...new Set(extras)].filter((k) => allowed.includes(k));
    if (ex.length) zones.push(['Extras', ex.map((k) => EXTRAS[k].label)]);
    return zones.flatMap(([zone, labels]) => labels.map((label) => ({ zone, label })));
  }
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
  const uniq = [...new Set(extras)].filter((k) => allowed.includes(k));
  if (uniq.length) zones.push(['Extras', uniq.map((k) => EXTRAS[k].label)]);
  return zones.flatMap(([zone, labels]) => labels.map((label) => ({ zone, label })));
}
