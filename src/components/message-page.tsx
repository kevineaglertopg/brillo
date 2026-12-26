import Link from 'next/link';
import { ApartmentArt } from '@/components/apartment-art';

/** A short message with one way forward: page not found, something failed. The apartment is still messy. */
export function MessagePage({ title, text, href, cta, children }: { title: string; text: string; href: string; cta: string; children?: React.ReactNode }) {
  return (
    <div className="mx-auto flex max-w-md flex-col items-center px-4 py-10 text-center sm:py-16">
      <div className="mb-8 w-full max-w-xs rounded-2xl bg-hero p-5"><ApartmentArt clean={[]} sizes="280px" /></div>
      <h1 className="h1">{title}</h1>
      <p className="mt-2 text-slate-600">{text}</p>
      <div className="mt-6 flex flex-wrap justify-center gap-2">
        {children}
        <Link href={href} className="btn">{cta}</Link>
      </div>
    </div>
  );
}
