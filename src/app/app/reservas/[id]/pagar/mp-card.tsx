'use client';

import { useRouter } from 'next/navigation';
import Script from 'next/script';
import { useEffect, useRef, useState } from 'react';
import { useI18n } from '@/lib/i18n/client';

declare global {
  interface Window {
    MercadoPago?: new (key: string, opts: { locale: string }) => {
      bricks: () => { create: (type: string, container: string, settings: unknown) => Promise<{ unmount: () => void }> };
    };
  }
}

/**
 * Mercado Pago Card Payment Brick: card data goes straight from the browser to
 * Mercado Pago, which returns a one-time token. Our server only sees the token.
 */
export function MercadoPagoCard({ bookingId, amount, publicKey }: { bookingId: string; amount: number; publicKey: string }) {
  const router = useRouter();
  const { t, tr, lang } = useI18n();
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const mounted = useRef(false);

  useEffect(() => {
    if (!ready || mounted.current || !window.MercadoPago) return;
    if (!publicKey) {
      setError(t('Falta configurar NEXT_PUBLIC_MP_PUBLIC_KEY', 'NEXT_PUBLIC_MP_PUBLIC_KEY is not configured'));
      return;
    }
    mounted.current = true;
    const mp = new window.MercadoPago(publicKey, { locale: lang === 'en' ? 'en-US' : 'es-CL' });
    let ctrl: { unmount: () => void } | undefined;
    mp.bricks()
      .create('cardPayment', 'mp-card-brick', {
        initialization: { amount },
        customization: { paymentMethods: { maxInstallments: 1 } },
        callbacks: {
          onReady: () => undefined,
          onError: () => setError(t('No se pudo cargar el formulario de pago', 'Could not load the payment form')),
          onSubmit: async (data: { token: string; payment_method_id: string; issuer_id?: string }) => {
            setError(null);
            const r = await fetch('/api/payments/authorize', {
              method: 'POST',
              headers: { 'content-type': 'application/json' },
              body: JSON.stringify({ bookingId, token: data.token, paymentMethodId: data.payment_method_id, issuerId: data.issuer_id }),
            });
            const j = await r.json().catch(() => ({}));
            if (!r.ok) {
              setError(j.error ? tr(j.error) : t('El pago fue rechazado', 'The payment was declined'));
              throw new Error('rejected');
            }
            router.push(`/app/reservas/${bookingId}?ok=${encodeURIComponent(j.state === 'authorized' || j.state === 'captured' ? 'Pago retenido en garantía.' : 'Tu banco está revisando el pago. Te avisaremos apenas se confirme.')}`);
          },
        },
      })
      .then((c) => (ctrl = c));
    return () => ctrl?.unmount();
  }, [ready, amount, bookingId, publicKey, router, t, tr, lang]);

  return (
    <div className="card">
      <Script src="https://sdk.mercadopago.com/js/v2" onReady={() => setReady(true)} />
      <div id="mp-card-brick" />
      {error && <p className="mt-2 text-sm text-red-700">{error}</p>}
    </div>
  );
}
