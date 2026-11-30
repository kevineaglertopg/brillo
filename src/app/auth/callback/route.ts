import { NextResponse, type NextRequest } from 'next/server';

/** Supabase email confirmation / magic link landing. */
export async function GET(req: NextRequest) {
  const code = req.nextUrl.searchParams.get('code');
  if (code) {
    const { supabaseServer } = await import('@/lib/supabase/server');
    await (await supabaseServer()).auth.exchangeCodeForSession(code);
  }
  return NextResponse.redirect(new URL('/app', req.url));
}
