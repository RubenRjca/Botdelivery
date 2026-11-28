import { NextRequest, NextResponse } from 'next/server';
import { createSupabaseAdminClient } from '@/lib/supabase/server';

export function getClientIp(request: NextRequest): string {
  const fwd = request.headers.get('x-forwarded-for');
  if (fwd) return fwd.split(',')[0].trim();
  const realIp = request.headers.get('x-real-ip');
  if (realIp) return realIp.trim();
  return '0.0.0.0';
}

export async function enforceRateLimit(
  request: NextRequest,
  scope: string,
  limit: number,
  windowSeconds: number,
  extraIdentifier?: string
): Promise<NextResponse | null> {
  try {
    const ip = getClientIp(request);
    const key = extraIdentifier ? `${scope}:${ip}:${extraIdentifier}` : `${scope}:${ip}`;
    const admin = createSupabaseAdminClient();
    const { data, error } = await admin.rpc('check_rate_limit', {
      p_key: key,
      p_limit: limit,
      p_window_seconds: windowSeconds,
    });

    if (error || !data || data.length === 0) {
      return null;
    }

    const row = data[0] as { allowed: boolean; remaining: number; retry_after_seconds: number };
    if (!row.allowed) {
      return NextResponse.json(
        {
          error: `Demasiadas solicitudes. Por seguridad anti-spam, intenta nuevamente en ${row.retry_after_seconds}s.`,
        },
        {
          status: 429,
          headers: {
            'Retry-After': String(row.retry_after_seconds),
          },
        }
      );
    }
    return null;
  } catch {
    return null;
  }
}
