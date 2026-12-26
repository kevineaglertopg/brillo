import Link from 'next/link';
import { ALL_ROOMS, ApartmentArt } from '@/components/apartment-art';
import { LangToggle } from '@/components/lang-toggle';
import { Logo } from '@/components/ui';

/** The sky with the clean apartment, on top of the sign-in pages. */
export function SkyBand({ className = '' }: { className?: string }) {
  return (
    <section className={`relative h-52 overflow-hidden bg-hero ${className}`}>
      <div className="relative z-10 flex items-center justify-between px-4 py-3">
        <Link href="/"><Logo /></Link>
        <LangToggle />
      </div>
      <ApartmentArt eager clean={ALL_ROOMS} sizes="420px" className="absolute! left-1/2 top-12 w-[25rem] -translate-x-1/2" />
    </section>
  );
}
