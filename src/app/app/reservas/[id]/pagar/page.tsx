import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { Flash, flashFrom } from '@/components/ui';
import { formatCLP } from '@/core/pricing';
import { requireMe } from '@/lib/auth';
import { getPaymentProvider } from '@/lib/payments';
import { bookingDetail, clientPerks } from '@/lib/queries';
import { isMinimumFee, isPayLater, withPrepay } from '@/core';
import { feeLabel } from '@/components/fee';
import { formatChile } from '@/lib/services/time';
import { payMockAction, payTransferAction } from '../../actions';
import { MercadoPagoCard } from './mp-card';
import { SubmitButton } from '@/components/submit-button';
import { Icon } from '@/components/icon';
import { getI18n } from '@/lib/i18n/server';

export async function generateMetadata() {
  const { t } = await getI18n();
  return { title: t('Pago en garantía', 'Escrow payment') };
}

export default async function PayPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const { id } = await params;
  const me = await requireMe('client');
  const { t, locale } = await getI18n();
  const d = await bookingDetail(me.id, id);
  if (!d || d.b.client_id !== me.id) notFound();
  const { b } = d;
  if (b.payment_state !== 'pending') redirect(`/app/reservas/${id}`);
  const provider = getPaymentProvider();
  // prepay discount: only accounts enabled by an admin see it
  const { prepayEnabled, settings } = await clientPerks(me.id);
  const prepaid = prepayEnabled ? withPrepay(b.price, true, settings) : null;
  const prepaidFee = prepaid && (isMinimumFee(prepaid) ? formatCLP(prepaid.fee) : `${Math.round(prepaid.feePct * 100)}%`);
  // a card always pays the list fee (the booking may carry the prepay price from an abandoned transfer)
  const card = withPrepay(b.price, false, settings);
  const cardTotal = card.total;
  const early = isPayLater(b.starts_at, new Date(), settings);
  const days = settings.authorizeDaysBefore;

  return (
    <div className="mx-auto max-w-lg space-y-5">
      <Link href={`/app/reservas/${id}`} className="inline-flex min-h-9 items-center gap-1 text-sm text-slate-600 hover:underline"><Icon name="back" className="size-4" />{t('Volver a la reserva', 'Back to the booking')}</Link>
      <h1 className="h1">{t('Garantizar el pago', 'Secure the payment')}</h1>
      <Flash {...await flashFrom(searchParams)} />
      <section className="card space-y-2 text-sm">
        <div className="flex justify-between gap-4 *:last:text-right"><span className="text-slate-500">{t('Reserva', 'Booking')}</span><span>{b.code} · {b.property_name}</span></div>
        <div className="flex justify-between gap-4 *:last:text-right"><span className="text-slate-500">{t('Fecha', 'Date')}</span><span>{formatChile(b.starts_at, undefined, locale)}</span></div>
        <div className="flex justify-between gap-4 *:last:text-right"><span className="text-slate-500">{t('Servicio', 'Service')}</span><span>{formatCLP(card.service)}</span></div>
        <div className="flex justify-between gap-4 *:last:text-right"><span className="text-slate-500">{feeLabel(card, t)}</span><span>{formatCLP(card.fee)}</span></div>
        <div className="flex justify-between border-t border-dashed border-slate-300 pt-2 font-display text-2xl font-bold tabular-nums"><span>Total</span><span>{formatCLP(cardTotal)}</span></div>
      </section>
      <section className="card space-y-2 bg-brand-50/60 text-sm text-slate-700">
        <p className="flex items-center gap-2 font-semibold text-ink"><Icon name="lock" /> {t('Cómo funciona la garantía', 'How the guarantee works')}</p>
        {!early ? (
          <p>{t('Tu tarjeta queda', 'Your card is')} <b>{t('autorizada', 'authorized')}</b> {t('por', 'for')} {formatCLP(cardTotal)}{t(', pero no se cobra. Se cobra cuando apruebas la limpieza (o 24 h después de terminada si no respondes). Si cancelas con más de 24 h, la autorización se libera. Si hay un reclamo largo, se cobra antes de que venza la retención y cualquier reembolso sale de ese cobro.', ", but not charged. It's charged when you approve the cleaning (or 24 h after it's done if you don't respond). If you cancel more than 24 h ahead, the authorization is released. If a claim takes long, it's charged before the hold expires and any refund comes from that charge.")}</p>
        ) : (
          <p>{t(`No necesitas pagar todavía: puedes esperar hasta ${days} días antes. Si pagas hoy, el proveedor de pagos`, `You don't need to pay yet: you can wait until ${days} days before. If you pay today, the payment provider`)} <b>{t('cobra ahora', 'charges now')}</b> {t('y retiene el monto hasta que el servicio se complete. Si cancelas con más de 24 h, se reembolsa el 100%. Si hay un reclamo, el reembolso se hace desde ese cobro.', 'and holds the amount until the service is completed. If you cancel more than 24 h ahead, you get 100% back. If there is a claim, the refund comes from that charge.')}</p>
        )}
        <p className="text-xs text-slate-500">{t('Naki no almacena los datos de tu tarjeta. El pago lo procesa', "Naki doesn't store your card details. The payment is processed by")} {provider.name === 'mercadopago' ? 'Mercado Pago' : t('el proveedor de pagos', 'the payment provider')}.</p>
      </section>
      <section className="space-y-3">
        <h2 className="h2">{t('Pagar con tarjeta', 'Pay by card')}</h2>
        {provider.needsCardForm ? (
          <MercadoPagoCard bookingId={id} amount={cardTotal} publicKey={process.env.NEXT_PUBLIC_MP_PUBLIC_KEY ?? ''} />
        ) : (
          <form action={payMockAction} className="card space-y-3">
            <input type="hidden" name="bookingId" value={id} />
            <p className="rounded-xl bg-amber-50 p-3 text-xs text-amber-800">{t('Entorno de prueba: el pago es simulado (no se usa ninguna tarjeta real).', 'Test environment: the payment is simulated (no real card is used).')}</p>
            <SubmitButton className="btn-primary btn-lg w-full">{t('Autorizar', 'Authorize')} {formatCLP(cardTotal)} {t('(simulado)', '(simulated)')}</SubmitButton>
          </form>
        )}
        <p className="text-xs text-slate-500">{t('La reserva se publica al instante.', 'The booking is published instantly.')}</p>
      </section>
      {settings.transferPayments && <section className="space-y-3">
        <h2 className="h2">{t('O pagar por transferencia bancaria', 'Or pay by bank transfer')}</h2>
        <form action={payTransferAction} className="card space-y-2 text-sm">
          <input type="hidden" name="bookingId" value={id} />
          <p className="text-slate-600">{t('Te mostraremos los datos de la cuenta. Publicamos la reserva cuando confirmemos que llegó el dinero (normalmente el mismo día hábil).', "We'll show you the account details. We publish the booking once we confirm the money arrived (usually the same business day).")}</p>
          {prepaid && prepaid.total < cardTotal && (
            <p className="rounded-xl bg-green-50 p-2 text-xs text-green-800">{t(`Tu cuenta tiene prepago: por transferencia la tarifa baja a ${prepaidFee} y pagas ${formatCLP(prepaid.total)}.`, `Your account has prepay: by transfer the fee drops to ${prepaidFee} and you pay ${formatCLP(prepaid.total)}.`)}</p>
          )}
          <p className="text-xs text-slate-500">{t(early ? 'Si la transferencia no llega en 24 h, la limpieza sigue programada y podrás pagarla más adelante.' : 'Si la transferencia no llega en 24 h, o 3 h antes del servicio, la reserva se cancela.', early ? "If the transfer doesn't arrive within 24 h, the cleaning stays scheduled and you can pay later." : "If the transfer doesn't arrive within 24 h, or 3 h before the service, the booking is cancelled.")}</p>
          <button className="btn w-full">{t('Pagar por transferencia', 'Pay by transfer')}</button>
        </form>
      </section>}
    </div>
  );
}
