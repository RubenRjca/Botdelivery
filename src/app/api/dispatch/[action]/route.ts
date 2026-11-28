import { NextRequest } from 'next/server';
import { z } from 'zod';
import { createSupabaseAdminClient } from '@/lib/supabase/server';
import { calculatePickupCountdownSeconds, haversineKm } from '@/lib/geo/routing';
import { writeAuditLog } from '@/lib/security/audit';
import { broadcastOffersToCouriers, err, guardAuth, ok, parseJson } from '@/lib/api/helpers';

const acceptSch = z.object({ orderId: z.string().uuid(), lat: z.coerce.number().min(-90).max(90).optional(), lng: z.coerce.number().min(-180).max(180).optional() });

export async function POST(req: NextRequest, ctx: { params: Promise<{ action: string }> }) {
  const { action } = await ctx.params, admin = createSupabaseAdminClient();

  if (action === 'accept') {
    const { auth, res } = await guardAuth(req, 'dispatch_accept', 30, ['motorizado'], 180); if (!auth) return res!;
    const p = acceptSch.safeParse(await parseJson(req)); if (!p.success) return err('ID inválido.');
    const c = (await admin.from('couriers').select('*').eq('user_id', auth.userId).single()).data;
    if (!c) return err('Motorizado no encontrado.', 404);
    if (c.kyc_status !== 'active') return err('En verificación documental.', 403);
    if (c.mora_blocked) return err('Cuenta bloqueada por mora 60/40.', 403);
    if (c.availability !== 'disponible') return err('Cambia tu estado a Disponible.', 409);

    const [{ data: ord }, { data: cfg }] = await Promise.all([admin.from('orders').select('*').eq('id', p.data.orderId).single(), admin.from('tariff_config').select('*').eq('id', 1).single()]);
    if (!ord || ord.status !== 'searching_courier') return err('Servicio ya tomado.', 409);
    if ((ord.rejected_courier_ids ?? []).includes(c.id)) return err('Reasignado por tiempo vencido.', 403);

    const lat = p.data.lat ?? c.current_lat ?? ord.pickup_lat, lng = p.data.lng ?? c.current_lng ?? ord.pickup_lng;
    const dist = haversineKm(lat, lng, ord.pickup_lat, ord.pickup_lng);
    const eta = calculatePickupCountdownSeconds(dist, Number(cfg?.pickup_speed_kmh ?? 28), Number(cfg?.pickup_grace_seconds ?? 120));
    const now = new Date(), nowIso = now.toISOString(), deadlineAt = new Date(now.getTime() + eta * 1000).toISOString();

    const { data: updatedOrder, error: aErr } = await admin.from('orders').update({ courier_id: c.id, status: 'assigned', pickup_eta_seconds: eta, pickup_deadline_at: deadlineAt, assigned_at: nowIso, updated_at: nowIso })
      .eq('id', ord.id).eq('status', 'searching_courier').is('courier_id', null).select('id,order_code,status,pickup_eta_seconds,pickup_deadline_at').maybeSingle();
    if (aErr || !updatedOrder) return err('Tomado por otro motorizado.', 409);

    await admin.from('couriers').update({ availability: 'en_ruta', current_lat: lat, current_lng: lng, last_location_at: nowIso, last_turn_assigned_at: nowIso, updated_at: nowIso }).eq('id', c.id);
    await admin.from('courier_offers').update({ status: 'won', responded_at: nowIso }).eq('order_id', ord.id).eq('courier_id', c.id);
    await admin.from('courier_offers').update({ status: 'lost' }).eq('order_id', ord.id).neq('courier_id', c.id);
    await admin.from('order_live_tracking').upsert({
      order_id: ord.id, courier_id: c.id, courier_display_name: `${auth.profile.full_name.split(' ')[0] || 'Motorizado'} (Flota Verificada)`,
      vehicle_summary: `${c.vehicle_brand_model} • ${c.vehicle_plate}`, current_lat: lat, current_lng: lng, eta_seconds: eta, updated_at: nowIso,
    });
    await writeAuditLog({ actorId: auth.userId, actorRole: 'motorizado', action: 'ORDER_ASSIGNED_TO_COURIER', entityType: 'order', entityId: ord.id, request: req, metadata: { distance_to_pickup_km: +dist.toFixed(2), pickup_eta_seconds: eta } });
    return ok({ success: true, order: updatedOrder, assignmentMode: cfg?.assignment_mode ?? 'gps_proximity' });
  }

  if (action === 'check-timeouts') {
    const { auth, res } = await guardAuth(req, 'dispatch_timeout_check', 60); if (!auth) return res!;
    const nowIso = new Date().toISOString();
    const { data: exp } = await admin.from('orders').select('*').eq('status', 'assigned').is('arrived_pickup_at', null).lt('pickup_deadline_at', nowIso);
    if (!exp?.length) return ok({ reassignedCount: 0 });
    const spd = Number((await admin.from('tariff_config').select('pickup_speed_kmh').eq('id', 1).single()).data?.pickup_speed_kmh ?? 28);
    let reassignedCount = 0;

    for (const ord of exp) {
      const prev = ord.courier_id as string | null;
      const rej = Array.from(new Set([...(ord.rejected_courier_ids ?? []), ...(prev ? [prev] : [])]));
      await admin.from('orders').update({ courier_id: null, status: 'searching_courier', pickup_eta_seconds: null, pickup_deadline_at: null, assigned_at: null, reassignment_count: (ord.reassignment_count ?? 0) + 1, rejected_courier_ids: rej, updated_at: nowIso }).eq('id', ord.id).eq('status', 'assigned');
      if (prev) {
        await admin.from('couriers').update({ availability: 'disponible', updated_at: nowIso }).eq('id', prev);
        await admin.from('courier_offers').update({ status: 'revoked' }).eq('order_id', ord.id).eq('courier_id', prev);
      }
      await admin.from('order_live_tracking').delete().eq('order_id', ord.id);
      await broadcastOffersToCouriers(admin, ord.id, ord.pickup_lat, ord.pickup_lng, spd, rej);
      await writeAuditLog({ actorId: auth.userId, actorRole: auth.profile.role, action: 'PICKUP_TIMEOUT_AUTO_REASSIGNED', entityType: 'order', entityId: ord.id, request: req, metadata: { revoked_courier_id: prev } });
      reassignedCount++;
    }
    return ok({ reassignedCount });
  }
  return err('Not found', 404);
}
