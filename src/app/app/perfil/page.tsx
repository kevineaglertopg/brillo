import { Badge, Flash, flashFrom } from '@/components/ui';
import { requireMe } from '@/lib/auth';
import { COMUNAS } from '@/lib/comunas';
import { cleanerProfile } from '@/lib/queries';
import { saveCleanerProfileAction } from './actions';

export const metadata = { title: 'Mi perfil' };

const VERIF: Record<string, [string, string]> = {
  pending: ['Pendiente', 'bg-slate-200 text-slate-700'],
  in_review: ['En revisión', 'bg-amber-100 text-amber-800'],
  verified: ['Verificado', 'bg-green-100 text-green-800'],
  rejected: ['Rechazado', 'bg-red-100 text-red-800'],
};
const EQUIPMENT = ['Aspiradora', 'Mopa y balde', 'Productos ecológicos', 'Plancha de vapor', 'Lavadora portátil', 'Escalera'];

export default async function Profile({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const me = await requireMe('cleaner');
  const p = await cleanerProfile(me.id);
  const [label, cls] = VERIF[p?.verification_status ?? 'pending'];
  const steps = [
    ['Cédula de identidad', p?.id_verified],
    ['Selfie de verificación', p?.selfie_verified],
    ['Certificado de antecedentes', p?.background_checked],
    ['Cuenta para recibir pagos y RUT', p?.payout_ready],
  ] as const;
  return (
    <div className="space-y-5">
      <h1 className="h1">Mi perfil</h1>
      <Flash {...await flashFrom(searchParams)} />
      <div className="grid gap-5 lg:grid-cols-2">
        <section className="card space-y-3">
          <div className="flex items-center justify-between"><h2 className="font-semibold">Verificación</h2><Badge className={cls}>{label}</Badge></div>
          <ul className="space-y-2 text-sm">
            {steps.map(([t, ok]) => <li key={t} className="flex items-center gap-2"><span>{ok ? '✅' : '⬜'}</span>{t}</li>)}
          </ul>
          <p className="rounded-xl bg-slate-50 p-3 text-xs text-slate-600">
            La verificación la hace el equipo de Brillo. Para avanzar, envía tus documentos al canal de verificación (por ahora: soporte@brillo.cl). La integración con un proveedor de verificación de identidad está planificada.
          </p>
        </section>
        <form action={saveCleanerProfileAction} className="card space-y-3">
          <h2 className="font-semibold">Datos del perfil</h2>
          <label className="label">Sobre ti<textarea name="bio" className="input min-h-20" maxLength={1000} defaultValue={p?.bio ?? ''} placeholder="Experiencia, especialidades, disponibilidad…" /></label>
          <div className="grid grid-cols-2 gap-3">
            <label className="label">Teléfono<input name="phone" className="input" maxLength={30} defaultValue={p?.phone ?? ''} placeholder="+56 9 …" /></label>
            <label className="label">RUT (para boletas)<input name="rut" className="input" maxLength={12} defaultValue={p?.rut ?? ''} placeholder="12345678-5" /></label>
          </div>
          <fieldset>
            <legend className="label mb-1">Comunas donde trabajas</legend>
            <div className="flex flex-wrap gap-2">
              {COMUNAS.map((c) => (
                <label key={c} className="cursor-pointer rounded-full border border-slate-200 px-3 py-1 text-xs font-semibold has-[:checked]:border-brand-600 has-[:checked]:bg-brand-50">
                  <input type="checkbox" name="comunas" value={c} defaultChecked={p?.comunas?.includes(c)} className="sr-only" />{c}
                </label>
              ))}
            </div>
          </fieldset>
          <fieldset>
            <legend className="label mb-1">Equipo propio</legend>
            <div className="flex flex-wrap gap-2">
              {EQUIPMENT.map((c) => (
                <label key={c} className="cursor-pointer rounded-full border border-slate-200 px-3 py-1 text-xs font-semibold has-[:checked]:border-brand-600 has-[:checked]:bg-brand-50">
                  <input type="checkbox" name="equipment" value={c} defaultChecked={p?.equipment?.includes(c)} className="sr-only" />{c}
                </label>
              ))}
            </div>
          </fieldset>
          <button className="btn-primary">Guardar</button>
        </form>
      </div>
    </div>
  );
}
