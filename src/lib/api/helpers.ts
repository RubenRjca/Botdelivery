import { NextRequest, NextResponse } from 'next/server';
import { createSupabaseAdminClient } from '@/lib/supabase/server';
import { haversineKm } from '@/lib/geo/routing';
import { guardMutation } from '@/lib/security/api-guard';
import { requireRole } from '@/lib/auth/session';
import type { UserRole } from '@/lib/types';

export const ok = (data: unknown, status = 200) => NextResponse.json(data, { status });
export const err = (message: string, status = 400) => NextResponse.json({ error: message }, { status });

export async function guardAuth(req: NextRequest, scope: string, limit: number, roles?: UserRole[], windowSeconds = 300) {
  const blk = await guardMutation(req, { scope, limit, windowSeconds });
  if (blk) return { auth: null, res: blk };
  const { auth, errorResponse } = await requireRole(roles);
  return { auth, res: errorResponse };
}

export async function parseJson<T = Record<string, unknown>>(req: NextRequest): Promise<T | null> {
  try {
    return (await req.json()) as T;
  } catch {
    return null;
  }
}

export async function broadcastOffersToCouriers(
  admin: ReturnType<typeof createSupabaseAdminClient>,
  orderId: string,
  pickupLat: number,
  pickupLng: number,
  speedKmh: number,
  excludeCourierIds: string[] = []
): Promise<number> {
  const { data: candidates } = await admin
    .from('couriers')
    .select('id, current_lat, current_lng')
    .eq('kyc_status', 'active')
    .eq('mora_blocked', false)
    .eq('availability', 'disponible');

  const eligible = (candidates ?? []).filter((c) => !excludeCourierIds.includes(c.id));
  if (eligible.length === 0) return 0;

  const speed = Math.max(15, speedKmh || 28);
  const offers = eligible.map((c) => {
    const dist =
      c.current_lat != null && c.current_lng != null
        ? haversineKm(c.current_lat, c.current_lng, pickupLat, pickupLng)
        : 3.5;
    return {
      order_id: orderId,
      courier_id: c.id,
      status: 'pending',
      distance_to_pickup_km: Number(dist.toFixed(2)),
      estimated_eta_seconds: Math.max(180, Math.round((dist / speed) * 3600)),
    };
  });

  await admin.from('courier_offers').upsert(offers, { onConflict: 'order_id,courier_id' });
  return offers.length;
}
