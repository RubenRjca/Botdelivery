import crypto from 'crypto';
import { cookies } from 'next/headers';
import { NextRequest, NextResponse } from 'next/server';
import { getServerEnv } from '@/lib/env';
import { safeCompare } from '@/lib/security/crypto';

export const CSRF_COOKIE_NAME = 'bd_csrf_nonce';

export function signCsrfNonce(nonce: string): string {
  const { csrfSecret } = getServerEnv();
  const sig = crypto.createHmac('sha256', csrfSecret).update(nonce).digest('hex');
  return `${nonce}.${sig}`;
}

export async function issueCsrfToken(): Promise<{ nonce: string; token: string }> {
  const cookieStore = await cookies();
  let nonce = cookieStore.get(CSRF_COOKIE_NAME)?.value;
  if (!nonce || !/^[a-f0-9]{32}$/.test(nonce)) {
    nonce = crypto.randomBytes(16).toString('hex');
  }
  return {
    nonce,
    token: signCsrfNonce(nonce),
  };
}

export function getAllowedOrigins(request: NextRequest): string[] {
  const origins = new Set<string>();
  const host = request.headers.get('x-forwarded-host') || request.headers.get('host');
  const proto = request.headers.get('x-forwarded-proto') || (host?.includes('localhost') ? 'http' : 'https');
  if (host) {
    origins.add(`${proto}://${host}`);
    origins.add(`https://${host}`);
  }
  if (process.env.VERCEL_URL) {
    origins.add(`https://${process.env.VERCEL_URL}`);
  }
  if (process.env.VERCEL_PROJECT_PRODUCTION_URL) {
    origins.add(`https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`);
  }
  if (process.env.NEXT_PUBLIC_SITE_URL) {
    origins.add(process.env.NEXT_PUBLIC_SITE_URL);
  }
  if (process.env.NODE_ENV !== 'production') {
    origins.add('http://localhost:3000');
    origins.add('http://127.0.0.1:3000');
  }
  return Array.from(origins);
}

export async function verifyOriginAndCsrf(request: NextRequest): Promise<NextResponse | null> {
  const method = request.method.toUpperCase();
  if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') {
    return null;
  }

  const allowed = getAllowedOrigins(request);
  const origin = request.headers.get('origin');
  const referer = request.headers.get('referer');

  if (origin) {
    if (!allowed.includes(origin)) {
      return NextResponse.json(
        { error: 'Solicitud bloqueada por política CORS/Origin (Zero-Trust).' },
        { status: 403 }
      );
    }
  } else if (referer) {
    try {
      const refOrigin = new URL(referer).origin;
      if (!allowed.includes(refOrigin)) {
        return NextResponse.json(
          { error: 'Origen Referer no autorizado.' },
          { status: 403 }
        );
      }
    } catch {
      return NextResponse.json({ error: 'Referer inválido.' }, { status: 403 });
    }
  } else {
    return NextResponse.json(
      { error: 'Cabecera Origin requerida para operaciones mutables.' },
      { status: 403 }
    );
  }

  const headerToken = request.headers.get('x-csrf-token');
  const cookieStore = await cookies();
  const cookieNonce = cookieStore.get(CSRF_COOKIE_NAME)?.value;

  if (!headerToken || !cookieNonce) {
    return NextResponse.json(
      { error: 'Token anti-CSRF faltante o expirado. Recarga la sesión.' },
      { status: 403 }
    );
  }

  const parts = headerToken.split('.');
  if (parts.length !== 2) {
    return NextResponse.json({ error: 'Token anti-CSRF malformado.' }, { status: 403 });
  }

  const [tokenNonce] = parts;
  if (!safeCompare(tokenNonce, cookieNonce)) {
    return NextResponse.json({ error: 'Validación anti-CSRF fallida.' }, { status: 403 });
  }

  const expected = signCsrfNonce(cookieNonce);
  if (!safeCompare(headerToken, expected)) {
    return NextResponse.json({ error: 'Firma anti-CSRF inválida.' }, { status: 403 });
  }

  return null;
}

export function attachCsrfCookie(res: NextResponse, nonce: string): NextResponse {
  res.cookies.set(CSRF_COOKIE_NAME, nonce, {
    httpOnly: true,
    sameSite: 'strict',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 60 * 60 * 12,
  });
  return res;
}
