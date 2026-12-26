import Link from 'next/link';

/** A short message with one way forward: page not found, something failed. */
export function MessagePage({ title, text, href, cta, children }: { title: string; text: string; href: string; cta: string; children?: React.ReactNode }) {
  return (
    <div className="mx-auto flex max-w-md flex-col items-center px-4 py-20 text-center">
      <h1 className="h1">{title}</h1>
      <p className="mt-2 text-slate-600">{text}</p>
      <div className="mt-6 flex flex-wrap justify-center gap-2">
        {children}
        <Link href={href} className="btn">{cta}</Link>
      </div>
    </div>
  );
}
