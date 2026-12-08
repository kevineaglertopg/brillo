import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { Flash, flashFrom } from '@/components/ui';
import { formatCLP } from '@/core/pricing';
import { requireMe } from '@/lib/auth';
import { getPaymentProvider } from '@/lib/payments';
import { bookingDetail, clientPerks } from '@/lib/queries';
import { withPrepay } from '@/core';
import { formatChile } from '@/lib/services/time';
import { payMockAction, payTransferAction } from '../../actions';
import { MercadoPagoCard } from './mp-card';

export const metadata = { title: 'Pago en garantía' };

export default async function PayPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const { id } = await params;
  const me = await requireMe('client');
  const d = await bookingDetail(me.id, id);
  if (!d || d.b.client_id !== me.id) notFound();
  const { b } = d;
  if (b.payment_state !== 'pending') redirect(`/app/reservas/${id}`);
  const provider = getPaymentProvider();
  // prepay discount: only accounts enabled by an admin see it
  const { prepayEnabled, settings } = await clientPerks(me.id);
  const prepaid = prepayEnabled ? withPrepay(b.price, true, settings) : null;
  // a card always pays the list fee (the booking may carry the prepay price from an abandoned transfer)
  const cardTotal = withPrepay(b.price, false, settings).total;
  const daysAhead = (new Date(b.starts_at).getTime() - Date.now()) / 864e5;

  return (
    <div className="mx-auto max-w-lg space-y-5">
      <Link href={`/app/reservas/${id}`} className="text-sm text-slate-500 hover:underline">← Volver a la reserva</Link>
      <h1 className="h1">Garantizar el pago</h1>
      <Flash {...await flashFrom(searchParams)} />
      <section className="card space-y-2 text-sm">
        <div className="flex justify-between"><span className="text-slate-500">Reserva</span><span>{b.code} · {b.property_name}</span></div>
        <div className="flex justify-between"><span className="text-slate-500">Fecha</span><span>{formatChile(b.starts_at)}</span></div>
        <div className="flex justify-between text-lg font-bold"><span>Total</span><span>{formatCLP(cardTotal)}</span></div>
      </section>
      <section className="card space-y-2 bg-brand-50/60 text-sm text-slate-700">
        <p className="font-semibold text-ink">🔒 Cómo funciona la garantía</p>
        {daysAhead <= 5 ? (
          <p>Tu tarjeta queda <b>autorizada</b> por {formatCLP(cardTotal)}, pero no se cobra. Se cobra cuando apruebas la limpieza (o 24 h después de terminada si no respondes). Si cancelas con más de 24 h, la autorización se libera.</p>
        ) : (
          <p>Como faltan más de 5 días, el proveedor de pagos <b>cobra ahora</b> y retiene el monto hasta que el servicio se complete. Si cancelas con más de 24 h, se reembolsa el 100%. Si hay un reclamo, el reembolso se hace desde ese cobro.</p>
        )}
        <p className="text-xs text-slate-500">Brillo no almacena los datos de tu tarjeta. El pago lo procesa {provider.name === 'mercadopago' ? 'Mercado Pago' : 'el proveedor de pagos'}.</p>
      </section>
      <section className="space-y-3">
        <h2 className="font-semibold">Pagar con tarjeta</h2>
        {provider.needsCardForm ? (
          <MercadoPagoCard bookingId={id} amount={cardTotal} publicKey={process.env.NEXT_PUBLIC_MP_PUBLIC_KEY ?? ''} />
        ) : (
          <form action={payMockAction} className="card space-y-3">
            <input type="hidden" name="bookingId" value={id} />
            <p className="rounded-xl bg-amber-50 p-3 text-xs text-amber-800">Entorno de prueba: el pago es simulado (no se usa ninguna tarjeta real).</p>
            <button className="btn-primary w-full py-3">Autorizar {formatCLP(cardTotal)} (simulado)</button>
          </form>
        )}
        <p className="text-xs text-slate-500">Recomendado: la reserva se publica al instante.</p>
      </section>
      <section className="space-y-3">
        <h2 className="font-semibold">O pagar por transferencia bancaria</h2>
        <form action={payTransferAction} className="card space-y-2 text-sm">
          <input type="hidden" name="bookingId" value={id} />
          <p className="text-slate-600">Te mostraremos los datos de la cuenta. Publicamos la reserva cuando confirmemos que llegó el dinero (normalmente el mismo día hábil).</p>
          {prepaid && prepaid.total < cardTotal && (
            <p className="rounded-xl bg-green-50 p-2 text-xs text-green-800">Tu cuenta tiene prepago: por transferencia la tarifa baja a {Math.round(prepaid.feePct * 100)}% y pagas {formatCLP(prepaid.total)}.</p>
          )}
          <p className="text-xs text-slate-500">Si la transferencia no llega en 24 h, o 3 h antes del servicio, la reserva se cancela.</p>
          <button className="btn w-full">Pagar por transferencia</button>
        </form>
      </section>
    </div>
  );
}
