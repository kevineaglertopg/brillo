import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';
import { LANG_COOKIE, isLang } from '@/lib/i18n';

/**
 * - `?lang=en` / `?lang=es` on any page saves the language choice (shareable links).
 * - Refresh the Supabase session cookie on every app request (no-op in dev auth mode).
 */
export async function proxy(request: NextRequest) {
  const lang = request.nextUrl.searchParams.get('lang');
  if (isLang(lang)) {
    const url = request.nextUrl.clone();
    url.searchParams.delete('lang');
    const res = NextResponse.redirect(url);
    res.cookies.set(LANG_COOKIE, lang, { path: '/', maxAge: 60 * 60 * 24 * 365, sameSite: 'lax' });
    return res;
  }
  const { pathname } = request.nextUrl;
  const needsSession = pathname.startsWith('/app') || pathname.startsWith('/api') || pathname.startsWith('/ingresar');
  if (!needsSession || !process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) return NextResponse.next();
  let response = NextResponse.next({ request });
  const supabase = createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (list) => {
        list.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        list.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
      },
    },
  });
  await supabase.auth.getUser();
  return response;
}

export const config = {
  // every page except Next's static files and images
  matcher: ['/((?!_next/static|_next/image|favicon.ico|icon.svg|.*\\.(?:png|jpg|jpeg|svg|webp|ico)$).*)'],
};
