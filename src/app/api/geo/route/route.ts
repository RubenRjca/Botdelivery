import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { requireRole } from '@/lib/auth/session';
import { fetchRouteDistanceAndGeometry } from '@/lib/geo/routing';

const querySchema = z.object({
  pickupLat: z.coerce.number().min(-90).max(90),
  pickupLng: z.coerce.number().min(-180).max(180),
  deliveryLat: z.coerce.number().min(-90).max(90),
  deliveryLng: z.coerce.number().min(-180).max(180),
});

export async function GET(request: NextRequest) {
  const { auth, errorResponse } = await requireRole();
  if (!auth) return errorResponse!;

  const sp = request.nextUrl.searchParams;
  const parsed = querySchema.safeParse({
    pickupLat: sp.get('pickupLat'),
    pickupLng: sp.get('pickupLng'),
    deliveryLat: sp.get('deliveryLat'),
    deliveryLng: sp.get('deliveryLng'),
  });

  if (!parsed.success) {
    return NextResponse.json({ error: 'Coordenadas inválidas.' }, { status: 400 });
  }

  const route = await fetchRouteDistanceAndGeometry(
    parsed.data.pickupLat,
    parsed.data.pickupLng,
    parsed.data.deliveryLat,
    parsed.data.deliveryLng,
    process.env.MAPBOX_ACCESS_TOKEN
  );

  return NextResponse.json(route);
}
