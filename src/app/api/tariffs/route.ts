import { NextResponse } from 'next/server';
import { createSupabaseAdminClient } from '@/lib/supabase/server';

export async function GET() {
  const admin = createSupabaseAdminClient();
  const [{ data: config }, { data: zones }] = await Promise.all([
    admin
      .from('tariff_config')
      .select(
        'currency_code, bcv_rate, base_fee, per_km_fee, rain_mode_active, rain_multiplier, assignment_mode, pickup_speed_kmh, pickup_grace_seconds'
      )
      .eq('id', 1)
      .single(),
    admin
      .from('tariff_zones')
      .select('id, name, fixed_fee, center_lat, center_lng, radius_km')
      .eq('is_active', true),
  ]);

  return NextResponse.json({
    config: config ?? null,
    zones: zones ?? [],
  });
}
