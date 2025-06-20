import { NextRequest, NextResponse } from 'next/server';
import jwt from 'jsonwebtoken';

const JWT_SECRET = process.env.JWT_SECRET || 'changeme';

export function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;
  if (pathname.startsWith('/admin')) {
    const token = req.cookies.get('token')?.value;
    if (!token) {
      console.log('[Middleware] Token not found. Redirecting to login.');
      const loginUrl = req.nextUrl.clone();
      loginUrl.pathname = '/login';
      return NextResponse.redirect(loginUrl);
    }
    try {
      console.log('[Middleware] Token found. Verifying...');
      jwt.verify(token, JWT_SECRET);
      console.log('[Middleware] Token is valid. Allowing access.');
      return NextResponse.next();
    } catch (e: any) {
      console.error('[Middleware] Token verification failed:', e.message);
      const loginUrl = req.nextUrl.clone();
      loginUrl.pathname = '/login';
      return NextResponse.redirect(loginUrl);
    }
  }
  return NextResponse.next();
}

export const config = {
  matcher: ['/admin/:path*'],
};

export const runtime = 'nodejs'; 