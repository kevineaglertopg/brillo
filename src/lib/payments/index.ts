import { MercadoPagoProvider } from './mercadopago';
import { MockProvider } from './mock';
import type { PaymentProvider } from './types';

let provider: PaymentProvider | null = null;

/** PAYMENT_PROVIDER=mock|mercadopago (default mock; production must set mercadopago). */
export function getPaymentProvider(): PaymentProvider {
  if (provider) return provider;
  const kind = process.env.PAYMENT_PROVIDER ?? 'mock';
  if (kind === 'mercadopago') {
    const token = process.env.MP_ACCESS_TOKEN;
    if (!token) throw new Error('MP_ACCESS_TOKEN no está configurado');
    const site = process.env.NEXT_PUBLIC_SITE_URL;
    provider = new MercadoPagoProvider(token, { siteUrl: site, notificationUrl: site ? `${site}/api/webhooks/mercadopago` : undefined });
  } else {
    if (process.env.NODE_ENV === 'production' && process.env.ALLOW_MOCK_PAYMENTS !== 'true')
      throw new Error('El proveedor de pagos simulado no está permitido en producción');
    provider = new MockProvider({ lenient: true });
  }
  return provider;
}

export function setPaymentProviderForTests(p: PaymentProvider) {
  provider = p;
}

export * from './types';
