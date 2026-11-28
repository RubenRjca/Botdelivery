import { NextRequest, NextResponse } from 'next/server';
import { verifyOriginAndCsrf } from '@/lib/security/csrf';
import { enforceRateLimit } from '@/lib/security/rate-limit';

export async function guardMutation(
  request: NextRequest,
  rateLimit?: { scope: string; limit: number; windowSeconds: number; extraId?: string }
): Promise<NextResponse | null> {
  const csrfErr = await verifyOriginAndCsrf(request);
  if (csrfErr) return csrfErr;

  if (rateLimit) {
    const rlErr = await enforceRateLimit(
      request,
      rateLimit.scope,
      rateLimit.limit,
      rateLimit.windowSeconds,
      rateLimit.extraId
    );
    if (rlErr) return rlErr;
  }

  return null;
}
