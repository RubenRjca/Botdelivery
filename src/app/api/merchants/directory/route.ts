import { NextResponse } from 'next/server';
import { requireRole } from '@/lib/auth/session';
import { createSupabaseAdminClient } from '@/lib/supabase/server';

export async function GET() {
  const { auth, errorResponse } = await requireRole();
  if (!auth) return errorResponse!;

  const admin = createSupabaseAdminClient();
  const { data: merchants, error } = await admin
    .from('merchants')
    .select(
      'id, business_name, category, written_address, latitude, longitude, map_link, pago_movil_bank, pago_movil_phone, pago_movil_doc_masked, bank_transfer_info'
    )
    .eq('is_approved', true)
    .eq('is_profile_complete', true)
    .order('business_name', { ascending: true });

  if (error) {
    return NextResponse.json({ error: 'Error cargando comercios.' }, { status: 500 });
  }

  return NextResponse.json({ merchants: merchants ?? [] });
}
