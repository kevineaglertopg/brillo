import { acceptConductAction } from '@/app/app/perfil/actions';
import { ConductRules } from './conduct';

export function ConductCard({ accepted, at, back }: { accepted: boolean; at: string | null; back: string }) {
  if (accepted)
    return (
      <details className="card">
        <summary className="cursor-pointer text-sm font-semibold">✅ Código de conducta aceptado{at && ` el ${new Date(at).toLocaleDateString('es-CL')}`} · ver reglas</summary>
        <div className="mt-4"><ConductRules /></div>
      </details>
    );
  return (
    <section id="conducta" className="card border-amber-300">
      <h2 className="font-semibold">Antes de tu primer trabajo: código de conducta</h2>
      <p className="muted mt-1 text-sm">Los clientes te abren la puerta de su casa. Estas reglas cuidan esa confianza y también te protegen a ti ante reclamos injustos.</p>
      <div className="mt-4"><ConductRules /></div>
      <form action={acceptConductAction} className="mt-4 space-y-3">
        <input type="hidden" name="back" value={back} />
        <label className="flex items-start gap-2 text-sm"><input type="checkbox" name="accept" required className="mt-1" />Leí el código de conducta, lo entiendo y me comprometo a cumplirlo en cada trabajo.</label>
        <button className="btn-primary">Acepto el código de conducta</button>
      </form>
    </section>
  );
}
