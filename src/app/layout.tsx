import type { Metadata, Viewport } from 'next';
import { Archivo, Gabarito, Onest, Schibsted_Grotesk, Young_Serif } from 'next/font/google';
import { DesignSwitcher } from '@/components/design-switcher';
import { getDesign } from '@/lib/design-server';
import { LangProvider } from '@/lib/i18n/client';
import { getLang } from '@/lib/i18n/server';
import './globals.css';

const gabarito = Gabarito({ subsets: ['latin'], variable: '--font-gabarito' });
const onest = Onest({ subsets: ['latin'], variable: '--font-onest' });
const young = Young_Serif({ subsets: ['latin'], weight: '400', variable: '--font-young', preload: false });
const archivo = Archivo({ subsets: ['latin'], axes: ['wdth'], variable: '--font-archivo', preload: false });
const schibsted = Schibsted_Grotesk({ subsets: ['latin'], variable: '--font-schibsted', preload: false });

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? 'https://naki.cl';
const COPY = {
  es: {
    title: 'Naki · Limpieza de propiedades con pago en garantía',
    description:
      'Marketplace de limpieza para anfitriones de Airbnb, administradores de propiedades y hogares en Chile. Limpiadores verificados, checklist con fotos y pago retenido en garantía hasta que apruebes el trabajo.',
    locale: 'es_CL',
  },
  en: {
    title: 'Naki · Property cleaning with escrow payment',
    description:
      'Cleaning marketplace for Airbnb hosts, property managers and homes in Chile. Verified cleaners, photo checklists and payment held in escrow until you approve the work.',
    locale: 'en_US',
  },
};

export async function generateMetadata(): Promise<Metadata> {
  const c = COPY[await getLang()];
  return {
    metadataBase: new URL(SITE_URL),
    applicationName: 'Naki',
    title: { default: c.title, template: '%s · Naki' },
    description: c.description,
    openGraph: { type: 'website', locale: c.locale, siteName: 'Naki', url: '/', title: c.title, description: c.description },
    twitter: { card: 'summary', site: '@nakichile' },
  };
}

export const viewport: Viewport = { themeColor: '#b5def5', width: 'device-width', initialScale: 1 };

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const lang = await getLang();
  const design = await getDesign();
  return (
    <html lang={lang === 'en' ? 'en' : 'es-CL'} className={`${gabarito.variable} ${onest.variable} ${young.variable} ${archivo.variable} ${schibsted.variable}`} data-design={design}>
      <body className="min-h-dvh">
        <LangProvider lang={lang}>{children}<DesignSwitcher current={design} /></LangProvider>
      </body>
    </html>
  );
}
