import Link from 'next/link';
import { Flash, flashFrom } from '@/components/ui';
import { HOST_SAFETY_TIPS } from '@/core/conduct';
import { requireMe } from '@/lib/auth';
import { COMUNAS } from '@/lib/comunas';
import { myProperties } from '@/lib/queries';
import { archivePropertyAction, savePropertyAction } from './actions';

export const metadata = { title: 'Propiedades' };


export default async function Properties({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const me = await requireMe('client');
  const sp = await searchParams;
  const props = await myProperties(me.id);
  const editing = props.find((p) => p.id === sp.editar);
  return (
    <div className="space-y-5">
      <h1 className="h1">Propiedades</h1>
      <Flash {...await flashFrom(Promise.resolve(sp))} />
      <details className="card border-indigo-200 bg-indigo-50/50 text-sm">
        <summary className="cursor-pointer font-semibold">🔒 Cómo cuidar tu propiedad en cada limpieza</summary>
        <ul className="mt-2 list-disc space-y-1 pl-5 text-slate-700">
          {HOST_SAFETY_TIPS.map((t) => <li key={t}>{t}</li>)}
          <li>Cada limpiador verificó identidad y antecedentes y aceptó nuestro <Link href="/conducta" className="underline">código de conducta</Link>.</li>
        </ul>
      </details>
      <div className="grid gap-5 lg:grid-cols-[1fr_380px]">
        <div className="grid content-start gap-3 sm:grid-cols-2">
          {props.map((p) => (
            <article key={p.id} className="card flex flex-col gap-2">
              <div className="flex items-start gap-2">
                <div className="min-w-0 flex-1">
                  <h2 className="truncate font-semibold">{p.name}</h2>
                  <p className="text-xs text-slate-500">{p.usage === 'home' ? 'Hogar' : p.usage === 'office' ? 'Oficina' : 'Arriendo corto'} · {p.kind} · {p.comuna} · {p.beds}D/{p.baths}B · {p.sqm} m²</p>
                </div>
              </div>
              <p className="truncate text-sm text-slate-600">📍 {p.address ?? 'Sin dirección'}</p>
              <p className="text-xs text-slate-500">{p.bookings} reservas · productos: {p.equipment_by === 'client' ? 'en la propiedad' : 'los trae el limpiador'}</p>
              <div className="mt-auto flex flex-wrap gap-2 pt-2">
                <Link href={`/app/reservas/nueva?propiedad=${p.id}`} className="btn-primary btn-sm">Programar limpieza</Link>
                <Link href={`?editar=${p.id}`} className="btn btn-sm">Editar</Link>
                {p.bookings === 0 && (
                  <form action={archivePropertyAction}><input type="hidden" name="id" value={p.id} /><button className="btn btn-sm">Archivar</button></form>
                )}
              </div>
            </article>
          ))}
          {!props.length && <p className="muted text-sm sm:col-span-2">Agrega tu primera propiedad para poder programar limpiezas.</p>}
        </div>

        <form action={savePropertyAction} className="card space-y-3 self-start lg:sticky lg:top-24" key={editing?.id ?? 'new'}>
          <h2 className="font-semibold">{editing ? 'Editar propiedad' : 'Agregar propiedad'}</h2>
          {editing && <input type="hidden" name="id" value={editing.id} />}
          <fieldset className="grid grid-cols-3 gap-2">
            <legend className="label mb-1">Uso</legend>
            {([['short_rental', 'Arriendo corto', 'Airbnb, Booking…'], ['home', 'Vivienda', 'Mi casa o depto'], ['office', 'Oficina', 'Oficina o local']] as const).map(([v, t, d]) => (
              <label key={v} className="flex cursor-pointer flex-col rounded-xl border-2 border-slate-200 p-2 has-[:checked]:border-brand-600 has-[:checked]:bg-brand-50">
                <input type="radio" name="usage" value={v} defaultChecked={(editing?.usage ?? 'short_rental') === v} className="sr-only" />
                <span className="text-sm font-semibold">{t}</span>
                <span className="text-xs text-slate-500">{d}</span>
              </label>
            ))}
          </fieldset>
          <label className="label">Nombre<input name="name" className="input" required minLength={2} maxLength={120} defaultValue={editing?.name} placeholder="Depto Providencia Centro o Mi casa" /></label>
          <div className="grid grid-cols-2 gap-3">
            <label className="label">Comuna
              <select name="comuna" className="input" defaultValue={editing?.comuna ?? 'Providencia'}>{COMUNAS.map((c) => <option key={c}>{c}</option>)}</select>
            </label>
            <label className="label">Tipo
              <select name="kind" className="input" defaultValue={editing?.kind ?? 'Departamento'}>{['Departamento', 'Casa', 'Loft', 'Estudio', 'Oficina'].map((c) => <option key={c}>{c}</option>)}</select>
            </label>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <label className="label">m²<input name="sqm" type="number" min={10} max={2000} className="input" required defaultValue={editing?.sqm ?? 50} /></label>
            <label className="label">Dormitorios / salas<input name="beds" type="number" min={0} max={20} className="input" required defaultValue={editing?.beds ?? 1} /></label>
            <label className="label">Baños<input name="baths" type="number" min={0} max={20} className="input" required defaultValue={editing?.baths ?? 1} /></label>
          </div>
          <label className="label">Dirección exacta<input name="address" className="input" required maxLength={300} defaultValue={editing?.address ?? ''} placeholder="Calle, número, depto" /></label>
          <label className="label">Acceso (códigos, conserjería, llaves)
            <textarea name="instructions" className="input min-h-20" maxLength={2000} defaultValue={editing?.instructions ?? ''} placeholder="Caja de llaves #3, código 4821" />
          </label>
          <p className="text-xs text-slate-500">🔒 La dirección y el acceso solo los ve el limpiador asignado, desde 48 h antes del servicio.</p>
          <label className="label">Notas para el limpiador<textarea name="notes" className="input min-h-16" maxLength={2000} defaultValue={editing?.notes ?? ''} placeholder="No usar cloro en el piso de madera" /></label>
          <label className="label">Productos y equipo
            <select name="equipmentBy" className="input" defaultValue={editing?.equipment_by ?? 'cleaner'}>
              <option value="cleaner">Los trae el limpiador</option>
              <option value="client">Están en la propiedad</option>
            </select>
          </label>
          <div className="flex gap-2">
            <button className="btn-primary flex-1">{editing ? 'Guardar cambios' : 'Agregar'}</button>
            {editing && <Link href="/app/propiedades" className="btn">Cancelar</Link>}
          </div>
        </form>
      </div>
    </div>
  );
}
