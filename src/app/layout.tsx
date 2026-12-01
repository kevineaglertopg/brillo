import type { Metadata, Viewport } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: { default: 'Brillo · Limpieza de propiedades con pago en garantía', template: '%s · Brillo' },
  description:
    'Marketplace de limpieza para anfitriones de Airbnb, administradores de propiedades y hogares en Chile. Limpiadores verificados, checklist con fotos y pago retenido en garantía hasta que apruebes el trabajo.',
};

export const viewport: Viewport = { themeColor: '#0a1020', width: 'device-width', initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es-CL">
      <body className="min-h-dvh">{children}</body>
    </html>
  );
}
