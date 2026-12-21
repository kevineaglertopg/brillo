import type { Metadata, Viewport } from 'next';
import './globals.css';
import { CookieConsent } from '@/components/cookie-consent';

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? 'https://naki.cl';
const DESCRIPTION =
  'Marketplace de limpieza para anfitriones de Airbnb, administradores de propiedades y hogares en Chile. Limpiadores verificados, checklist con fotos y pago retenido en garantía hasta que apruebes el trabajo.';

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  applicationName: 'Naki',
  title: { default: 'Naki · Limpieza de propiedades con pago en garantía', template: '%s · Naki' },
  description: DESCRIPTION,
  openGraph: {
    type: 'website',
    locale: 'es_CL',
    siteName: 'Naki',
    url: '/',
    title: 'Naki · Limpieza de propiedades con pago en garantía',
    description: DESCRIPTION,
  },
  twitter: { card: 'summary', site: '@nakichile' },
};

export const viewport: Viewport = { themeColor: '#0a1020', width: 'device-width', initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es-CL">
      <body className="min-h-dvh">
        {children}
        <CookieConsent />
      </body>
    </html>
  );
}
