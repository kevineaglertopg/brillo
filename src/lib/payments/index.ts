import { MercadoPagoProvider } from './mercadopago';
import { MockProvider } from './mock';
import { TransferProvider } from './transfer';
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

const registry: Record<string, PaymentProvider> = {};

/** Every configured provider by name (existing payments are settled with the provider that created them). */
export function getPaymentProviders(): Record<string, PaymentProvider> {
  if (!registry.mock) registry.mock = new MockProvider({ lenient: true });
  if (!registry.transfer) registry.transfer = new TransferProvider();
  if (!registry.mercadopago && process.env.MP_ACCESS_TOKEN) {
    const site = process.env.NEXT_PUBLIC_SITE_URL;
    registry.mercadopago = new MercadoPagoProvider(process.env.MP_ACCESS_TOKEN, { siteUrl: site, notificationUrl: site ? `${site}/api/webhooks/mercadopago` : undefined });
  }
  return registry;
}

export function setPaymentProviderForTests(p: PaymentProvider) {
  provider = p;
}

export * from './types';
