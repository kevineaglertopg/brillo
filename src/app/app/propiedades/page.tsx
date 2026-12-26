import Link from 'next/link';
import { Flash, flashFrom } from '@/components/ui';
import { conductTexts } from '@/core/conduct';
import { requireMe } from '@/lib/auth';
import { COMUNAS } from '@/lib/comunas';
import { myProperties } from '@/lib/queries';
import { archivePropertyAction, savePropertyAction } from './actions';
import { Icon } from '@/components/icon';
import { getI18n } from '@/lib/i18n/server';

export async function generateMetadata() {
  const { t } = await getI18n();
  return { title: t('Propiedades', 'Properties') };
}


export default async function Properties({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const me = await requireMe('client');
  const sp = await searchParams;
  const { t, tr, lang } = await getI18n();
  const hostTips = conductTexts(lang).hostTips;
  const props = await myProperties(me.id);
  const editing = props.find((p) => p.id === sp.editar);
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="h1">{t('Propiedades', 'Properties')}</h1>
        <div className="flex flex-wrap gap-2">
          {props.some((p) => p.usage === 'short_rental') && <Link href="/app/calendario" className="btn">{t('Conectar calendario de Airbnb', 'Connect Airbnb calendar')}</Link>}
          {/* on phones the form is below the whole list */}
          {props.length > 0 && <a href="#formulario" className="btn lg:hidden">+ {t('Agregar propiedad', 'Add property')}</a>}
        </div>
      </div>
      <Flash {...await flashFrom(Promise.resolve(sp))} />
      <details className="card border-brand-200 bg-brand-50 text-sm">
        <summary className="cursor-pointer font-semibold"><Icon name="lock" />{t('Cómo cuidar tu propiedad en cada limpieza', 'How to protect your property at every cleaning')}</summary>
        <ul className="mt-2 list-disc space-y-1 pl-5 text-slate-700">
          {hostTips.map((tip) => <li key={tip}>{tip}</li>)}
          <li>{t('Cada limpiador verificó su identidad y referencias y aceptó nuestro', 'Every cleaner verified their identity and references and accepted our')} <Link href="/conducta" className="underline">{t('código de conducta', 'code of conduct')}</Link>.</li>
        </ul>
      </details>
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_380px]">
        <div className="grid content-start gap-3 sm:grid-cols-2">
          {props.map((p) => (
            <article key={p.id} className="card flex flex-col gap-2">
              <div className="flex items-start gap-2">
                <div className="min-w-0 flex-1">
                  <h2 className="truncate font-semibold">{p.name}</h2>
                  <p className="text-xs text-slate-600">{p.usage === 'home' ? t('Hogar', 'Home') : p.usage === 'office' ? t('Oficina', 'Office') : t('Arriendo corto', 'Short-term rental')} · {tr(p.kind)} · {p.comuna} · {p.beds}{t('D', 'bd')}/{p.baths}{t('B', 'ba')} · {p.sqm} m²</p>
                </div>
              </div>
              <p className="flex items-center gap-1.5 text-sm text-slate-600"><Icon name="pin" className="size-4" /> {p.address ?? t('Sin dirección', 'No address')}</p>
              <p className="text-xs text-slate-500">{p.bookings} {t('reservas', 'bookings')} · {t('productos', 'products')}: {p.equipment_by === 'client' ? t('en la propiedad', 'at the property') : t('los trae el limpiador', 'the cleaner brings them')}</p>
              <div className="mt-auto flex flex-wrap gap-2 pt-2">
                <Link href={`/app/reservas/nueva?propiedad=${p.id}`} className="btn-primary btn-sm flex-1 sm:flex-none">{t('Programar limpieza', 'Schedule cleaning')}</Link>
                <Link href={`?editar=${p.id}#formulario`} className="btn btn-sm">{t('Editar', 'Edit')}</Link>
                {p.active === 0 && (
                  <form action={archivePropertyAction}><input type="hidden" name="id" value={p.id} /><button className="btn btn-sm">{t('Archivar', 'Archive')}</button></form>
                )}
              </div>
            </article>
          ))}
          {!props.length && <p className="muted text-sm sm:col-span-2">{t('Agrega tu primera propiedad para poder programar limpiezas.', 'Add your first property to start scheduling cleanings.')}</p>}
        </div>

        <form id="formulario" action={savePropertyAction} className="card scroll-mt-24 space-y-3 self-start lg:sticky lg:top-24" key={editing?.id ?? 'new'}>
          <h2 className="h2">{editing ? t('Editar propiedad', 'Edit property') : t('Agregar propiedad', 'Add property')}</h2>
          {editing && <input type="hidden" name="id" value={editing.id} />}
          <fieldset className="grid grid-cols-3 gap-2">
            <legend className="label mb-1">{t('Uso', 'Use')}</legend>
            {([['short_rental', t('Arriendo corto', 'Short-term rental'), 'Airbnb, Booking…'], ['home', t('Vivienda', 'Home'), t('Mi casa o depto', 'My house or apartment')], ['office', t('Oficina', 'Office'), t('Oficina o local', 'Office or shop')]] as const).map(([v, title, d]) => (
              <label key={v} className="flex cursor-pointer flex-col rounded-lg border-2 border-slate-200 p-2 has-[:checked]:border-brand-600 has-[:checked]:bg-brand-50">
                <input type="radio" name="usage" value={v} defaultChecked={(editing?.usage ?? 'short_rental') === v} className="sr-only" />
                <span className="text-sm font-semibold">{title}</span>
                <span className="text-xs text-slate-500">{d}</span>
              </label>
            ))}
          </fieldset>
          <label className="label">{t('Nombre', 'Name')}<input name="name" className="input" required minLength={2} maxLength={120} defaultValue={editing?.name} placeholder={t('Depto Providencia Centro o Mi casa', 'Providencia apartment or My house')} /></label>
          <div className="grid grid-cols-2 gap-3">
            <label className="label">{t('Comuna', 'Area (comuna)')}
              <select name="comuna" className="input" defaultValue={editing?.comuna ?? 'Providencia'}>{COMUNAS.map((c) => <option key={c}>{c}</option>)}</select>
            </label>
            <label className="label">{t('Tipo', 'Type')}
              <select name="kind" className="input" defaultValue={editing?.kind ?? 'Departamento'}>{['Departamento', 'Casa', 'Loft', 'Estudio', 'Oficina'].map((c) => <option key={c} value={c}>{tr(c)}</option>)}</select>
            </label>
          </div>
          <div className="grid grid-cols-3 items-end gap-3">
            <label className="label">m²<input name="sqm" type="number" min={10} max={2000} className="input" required defaultValue={editing?.sqm ?? 50} /></label>
            <label className="label">{t('Dormitorios / salas', 'Bedrooms / rooms')}<input name="beds" type="number" min={0} max={20} className="input" required defaultValue={editing?.beds ?? 1} /></label>
            <label className="label">{t('Baños', 'Bathrooms')}<input name="baths" type="number" min={0} max={20} className="input" required defaultValue={editing?.baths ?? 1} /></label>
          </div>
          <label className="label">{t('Dirección exacta', 'Exact address')}<input name="address" className="input" required maxLength={300} defaultValue={editing?.address ?? ''} placeholder={t('Calle, número, depto', 'Street, number, apartment')} /></label>
          <label className="label">{t('Acceso (códigos, conserjería, llaves)', 'Access (codes, concierge, keys)')}
            <textarea name="instructions" className="input min-h-20" maxLength={2000} defaultValue={editing?.instructions ?? ''} placeholder={t('Caja de llaves #3, código 4821', 'Key box #3, code 4821')} />
          </label>
          <p className="flex gap-1.5 text-xs text-slate-500"><Icon name="lock" className="size-4" /> {t('La dirección y el acceso solo los ve el limpiador asignado, desde 48 h antes del servicio.', 'Only the assigned cleaner sees the address and access details, starting 48 h before the service.')}</p>
          <label className="label">{t('Notas para el limpiador', 'Notes for the cleaner')}<textarea name="notes" className="input min-h-16" maxLength={2000} defaultValue={editing?.notes ?? ''} placeholder={t('No usar cloro en el piso de madera', "Don't use bleach on the wooden floor")} /></label>
          <label className="label">{t('Productos y equipo', 'Products and equipment')}
            <select name="equipmentBy" className="input" defaultValue={editing?.equipment_by ?? 'cleaner'}>
              <option value="cleaner">{t('Los trae el limpiador', 'The cleaner brings them')}</option>
              <option value="client">{t('Están en la propiedad', 'They are at the property')}</option>
            </select>
          </label>
          <div className="flex gap-2">
            <button className="btn-primary flex-1">{editing ? t('Guardar cambios', 'Save changes') : t('Agregar', 'Add')}</button>
            {editing && <Link href="/app/propiedades" className="btn">{t('Cancelar', 'Cancel')}</Link>}
          </div>
        </form>
      </div>
    </div>
  );
}
