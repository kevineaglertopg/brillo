import { cookies } from 'next/headers';
import { NextResponse, type NextRequest } from 'next/server';
import { DEV_COOKIE, RESET_COOKIE } from '@/lib/auth';

/** Landing of the links in Supabase emails: account confirmation and password recovery. */
export async function GET(req: NextRequest) {
  const store = await cookies();
  const recovering = store.has(RESET_COOKIE);
  const code = req.nextUrl.searchParams.get('code');
  if (code) {
    const { supabaseServer } = await import('@/lib/supabase/server');
    const { error } = await (await supabaseServer()).auth.exchangeCodeForSession(code);
    if (!error) {
      store.delete(DEV_COOKIE); // a real session replaces any demo login
      return NextResponse.redirect(new URL(recovering ? '/ingresar/nueva-clave' : '/app', req.url));
    }
  }
  // expired or used link, or opened in a different browser from the one that asked for it
  const [page, message] = recovering
    ? ['/ingresar/recuperar', 'El enlace venció o ya se usó. Pide uno nuevo.']
    : ['/ingresar', 'No pudimos abrir tu sesión con ese enlace. Si estabas confirmando tu correo, intenta ingresar con tu contraseña.'];
  return NextResponse.redirect(new URL(`${page}?error=${encodeURIComponent(message)}`, req.url));
}
