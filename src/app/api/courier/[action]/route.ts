import { NextRequest } from 'next/server';
import { z } from 'zod';
import { requireRole } from '@/lib/auth/session';
import { createSupabaseAdminClient } from '@/lib/supabase/server';
import { writeAuditLog } from '@/lib/security/audit';
import { err, guardAuth, ok, parseJson } from '@/lib/api/helpers';

const availSch = z.object({ availability: z.enum(['disponible', 'ocupado']) });
const locSch = z.object({ lat: z.coerce.number().min(-90).max(90), lng: z.coerce.number().min(-180).max(180) });

export async function GET(_req: NextRequest, ctx: { params: Promise<{ action: string }> }) {
  if ((await ctx.params).action !== 'wallet') return err('Not found', 404);
  const { auth, errorResponse } = await requireRole(['motorizado']); if (!auth) return errorResponse!;
  const admin = createSupabaseAdminClient();
  const c = (await admin.from('couriers').select('id,mora_blocked,mora_reason,total_completed_deliveries').eq('user_id', auth.userId).single()).data;
  if (!c) return err('Motorizado no encontrado.', 404);

  const nowIso = new Date().toISOString();
  const { data: overdue } = await admin.from('courier_settlements').select('id,settlement_date,platform_due_40').eq('courier_id', c.id).eq('status', 'pending').gt('platform_due_40', 0).lt('deadline_at', nowIso);
  if (overdue?.length) {
    for (const r of overdue) await admin.from('courier_settlements').update({ status: 'overdue', updated_at: nowIso }).eq('id', r.id);
    await admin.from('couriers').update({ mora_blocked: true, availability: 'ocupado', mora_reason: `Mora automática: corte ${overdue[0].settlement_date} vencido después de 12:00 PM.`, updated_at: nowIso }).eq('id', c.id);
  }

  const [{ data: trips }, { data: settlements }, { data: updatedCourier }] = await Promise.all([
    admin.from('orders').select('id,order_code,pickup_name,distance_km,base_delivery_fee,rain_bonus_fee,total_delivery_fee,courier_share,platform_share,delivered_at').eq('courier_id', c.id).eq('status', 'delivered').order('delivered_at', { ascending: false }).limit(30),
    admin.from('courier_settlements').select('*').eq('courier_id', c.id).order('settlement_date', { ascending: false }).limit(14),
    admin.from('couriers').select('mora_blocked,mora_reason,total_completed_deliveries').eq('id', c.id).single(),
  ]);
  return ok({ courier: updatedCourier, anonymizedTrips: trips ?? [], settlements: settlements ?? [], securityNotice: 'PII de clientes completados enmascarada permanentemente.' });
}

export async function POST(req: NextRequest, ctx: { params: Promise<{ action: string }> }) {
  const { action } = await ctx.params, admin = createSupabaseAdminClient();
  if (action === 'availability') {
    const { auth, res } = await guardAuth(req, 'courier_availability', 30, ['motorizado']); if (!auth) return res!;
    const p = availSch.safeParse(await parseJson(req)); if (!p.success) return err('Estado inválido.');
    const c = (await admin.from('couriers').select('*').eq('user_id', auth.userId).single()).data;
    if (!c) return err('Motorizado no encontrado.', 404);
    if (c.kyc_status !== 'active') return err('En verificación por Admin.', 403);
    if (c.mora_blocked) return err('Cuenta bloqueada por mora 60/40.', 403);
    if (c.availability === 'en_ruta') return err('Finaliza tu servicio en curso.', 409);
    await admin.from('couriers').update({ availability: p.data.availability, updated_at: new Date().toISOString() }).eq('id', c.id);
    await writeAuditLog({ actorId: auth.userId, actorRole: 'motorizado', action: 'COURIER_AVAILABILITY_CHANGED', entityType: 'courier', entityId: c.id, request: req, metadata: { availability: p.data.availability } });
    return ok({ success: true, availability: p.data.availability });
  }
  if (action === 'location') {
    const { auth, res } = await guardAuth(req, 'courier_location', 120, ['motorizado']); if (!auth) return res!;
    const p = locSch.safeParse(await parseJson(req)); if (!p.success) return err('GPS inválido.');
    const nowIso = new Date().toISOString();
    const { data: c } = await admin.from('couriers').update({ current_lat: p.data.lat, current_lng: p.data.lng, last_location_at: nowIso, updated_at: nowIso }).eq('user_id', auth.userId).select('id').single();
    if (c) await admin.from('order_live_tracking').update({ current_lat: p.data.lat, current_lng: p.data.lng, updated_at: nowIso }).eq('courier_id', c.id);
    return ok({ success: true, updatedAt: nowIso });
  }
  return err('Not found', 404);
}
