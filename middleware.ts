import { NextResponse, type NextRequest } from 'next/server';
import { COOKIE_SESION, sesionValida } from '@/lib/admin-auth';

// Todo /admin requiere sesión, salvo la página de login.
export async function middleware(req: NextRequest) {
  if (req.nextUrl.pathname === '/admin/login') return NextResponse.next();
  if (await sesionValida(req.cookies.get(COOKIE_SESION)?.value)) return NextResponse.next();
  return NextResponse.redirect(new URL('/admin/login', req.url));
}

export const config = { matcher: ['/admin', '/admin/:path*'] };
