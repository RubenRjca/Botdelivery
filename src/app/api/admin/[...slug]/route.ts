import { NextRequest } from 'next/server';
import { z } from 'zod';
import { requireRole } from '@/lib/auth/session';
import { getServerEnv } from '@/lib/env';
import { createSupabaseAdminClient, createSupabaseServerClient } from '@/lib/supabase/server';
import { encryptPII, maskPhone, safeCompare } from '@/lib/security/crypto';
import { normalizePhoneE164, sanitizeText } from '@/lib/security/sanitize';
import { writeAuditLog } from '@/lib/security/audit';
import { guardMutation } from '@/lib/security/api-guard';
import { err, guardAuth, ok, parseJson } from '@/lib/api/helpers';

const bootstrapSch = z.object({
  bootstrapKey: z.string().min(16).max(128), email: z.string().trim().email().max(180),
  password: z.string().min(10, 'Mínimo 10 caracteres').max(128), fullName: z.string().trim().min(2).max(120),
  phone: z.string().trim().min(7).max(25), acceptedTerms: z.literal(true),
});
const tariffSch = z.object({
  base_fee: z.coerce.number().min(0.5).max(100), per_km_fee: z.coerce.number().min(0.1).max(50),
  bcv_rate: z.coerce.number().min(1).max(10000), rain_mode_active: z.boolean(), rain_multiplier: z.coerce.number().min(1).max(3),
  assignment_mode: z.enum(['gps_proximity', 'rotative_turns']), pickup_speed_kmh: z.coerce.number().min(10).max(80).default(28),
  pickup_grace_seconds: z.coerce.number().int().min(30).max(900).default(120),
});
const zoneSch = z.object({
  action: z.enum(['create_zone', 'toggle_zone']), zoneId: z.string().uuid().optional(), isActive: z.boolean().optional(),
  name: z.string().trim().min(2).max(120).optional(), fixed_fee: z.coerce.number().min(0.5).max(100).optional(),
  center_lat: z.coerce.number().min(-90).max(90).optional(), center_lng: z.coerce.number().min(-180).max(180).optional(),
  radius_km: z.coerce.number().min(0.5).max(25).optional(),
});
const modSch = z.object({
  action: z.enum(['approve_courier', 'suspend_courier', 'block_mora_courier', 'unblock_mora_courier', 'approve_merchant', 'suspend_merchant', 'approve_settlement', 'reject_settlement']),
  targetId: z.string().uuid(), reason: z.string().trim().max(240).optional(),
});

export async function GET(_req: NextRequest, ctx: { params: Promise<{ slug: string[] }> }) {
  const path = (await ctx.params).slug.join('/'), admin = createSupabaseAdminClient();
  if (path === 'bootstrap') return ok({ bootstrapAvailable: ((await admin.from('profiles').select('id', { count: 'exact', head: true }).eq('role', 'admin')).count ?? 0) === 0 });
  if (path !== 'overview') return err('Not found', 404);
  const { auth, errorResponse } = await requireRole(['admin']); if (!auth) return errorResponse!;

  const [{ data: config }, { data: zones }, { data: couriers }, { data: merchants }, { data: orders }, { data: settlements }, { data: auditLogs }] = await Promise.all([
    admin.from('tariff_config').select('*').eq('id', 1).single(),
    admin.from('tariff_zones').select('*').order('name'),
    admin.from('couriers').select('id,user_id,cedula_masked,vehicle_brand_model,vehicle_year,vehicle_plate,doc_cedula_path,doc_license_path,doc_insurance_path,doc_selfie_path,kyc_status,availability,current_lat,current_lng,last_location_at,total_completed_deliveries,mora_blocked,mora_reason,created_at,profiles(full_name,email,phone_masked,status)').order('created_at', { ascending: false }),
    admin.from('merchants').select('id,owner_id,business_name,category,written_address,latitude,longitude,map_link,pago_movil_bank,pago_movil_phone,pago_movil_doc_masked,is_profile_complete,is_approved,total_dispatches,created_at,profiles(full_name,email,phone_masked,status)').order('created_at', { ascending: false }),
    admin.from('orders').select('id,order_code,source_type,service_route,client_id,merchant_id,courier_id,status,package_count,confirmed_package_count,discrepancy_reported,discrepancy_status,discrepancy_note,pickup_name,pickup_address,pickup_lat,pickup_lng,customer_name,customer_phone_masked,delivery_address_masked,delivery_lat,delivery_lng,distance_km,base_delivery_fee,rain_bonus_fee,total_delivery_fee,courier_share,platform_share,payment_verified_by_merchant,created_at,order_live_tracking(*)').order('created_at', { ascending: false }).limit(60),
    admin.from('courier_settlements').select('*, couriers(vehicle_plate, profiles(full_name))').order('settlement_date', { ascending: false }).limit(40),
    admin.from('audit_logs').select('id,created_at,actor_role,action,entity_type,entity_id,ip_address').order('id', { ascending: false }).limit(60),
  ]);

  const allOrders = orders ?? [], del = allOrders.filter((o) => o.status === 'delivered');
  const sum = (k: 'total_delivery_fee' | 'platform_share' | 'courier_share') => +del.reduce((a, o) => a + Number(o[k] || 0), 0).toFixed(2);
  return ok({
    metrics: {
      activeOrdersCount: allOrders.filter((o) => ['searching_courier', 'assigned', 'arrived_pickup', 'discrepancy_check', 'in_transit'].includes(o.status)).length,
      deliveredOrdersCount: del.length, discrepancyCount: allOrders.filter((o) => o.discrepancy_reported).length,
      totalGross: sum('total_delivery_fee'), totalPlatform40: sum('platform_share'), totalCourier60: sum('courier_share'),
      activeCouriersCount: (couriers ?? []).filter((c) => c.kyc_status === 'active' && c.availability !== 'ocupado').length,
      pendingKycCount: (couriers ?? []).filter((c) => c.kyc_status === 'pending_verification').length,
      pendingMerchantsCount: (merchants ?? []).filter((m) => !m.is_approved).length,
    },
    config, zones: zones ?? [], couriers: couriers ?? [], merchants: merchants ?? [], orders: allOrders, settlements: settlements ?? [], auditLogs: auditLogs ?? [],
  });
}

export async function POST(req: NextRequest, ctx: { params: Promise<{ slug: string[] }> }) {
  const path = (await ctx.params).slug.join('/'), admin = createSupabaseAdminClient();

  if (path === 'bootstrap') {
    const blk = await guardMutation(req, { scope: 'admin_bootstrap', limit: 5, windowSeconds: 600 }); if (blk) return blk;
    const { adminBootstrapKey } = getServerEnv();
    if (!adminBootstrapKey) return err('Bootstrap no configurado.', 403);
    if (((await admin.from('profiles').select('id', { count: 'exact', head: true }).eq('role', 'admin')).count ?? 0) > 0) return err('Bootstrap ya cerrado.', 403);
    const p = bootstrapSch.safeParse(await parseJson(req)); if (!p.success) return err(p.error.issues[0]?.message || 'Datos inválidos');
    if (!safeCompare(p.data.bootstrapKey.trim(), adminBootstrapKey)) {
      await writeAuditLog({ action: 'ADMIN_BOOTSTRAP_INVALID_KEY', entityType: 'auth', request: req });
      return err('Llave inválida.', 403);
    }
    const phone = normalizePhoneE164(p.data.phone); if (!phone) return err('Teléfono inválido.');
    const email = p.data.email.toLowerCase(), cleanName = sanitizeText(p.data.fullName, 120);
    const { data: created, error: authErr } = await admin.auth.admin.createUser({ email, password: p.data.password, email_confirm: true, app_metadata: { system_role: 'admin' }, user_metadata: { full_name: cleanName } });
    if (authErr || !created.user) return err('No se pudo crear cuenta.');
    const now = new Date().toISOString();
    await admin.from('profiles').insert({ id: created.user.id, email, full_name: cleanName, phone_e164: encryptPII(phone), phone_masked: maskPhone(phone), phone_verified: true, role: 'admin', status: 'active', accepted_terms_at: now, accepted_privacy_at: now });
    await (await createSupabaseServerClient()).auth.signInWithPassword({ email, password: p.data.password });
    await writeAuditLog({ actorId: created.user.id, actorRole: 'admin', action: 'ADMIN_BOOTSTRAPPED', entityType: 'profile', entityId: created.user.id, request: req });
    return ok({ success: true, redirectTo: '/dashboard/admin' });
  }

  if (path === 'tariffs') {
    const { auth, res } = await guardAuth(req, 'admin_zones', 30, ['admin']); if (!auth) return res!;
    const p = zoneSch.safeParse(await parseJson(req)); if (!p.success) return err('Datos inválidos.');
    if (p.data.action === 'toggle_zone' && p.data.zoneId) {
      await admin.from('tariff_zones').update({ is_active: Boolean(p.data.isActive) }).eq('id', p.data.zoneId);
      return ok({ success: true });
    }
    if (!p.data.name || !p.data.fixed_fee || p.data.center_lat == null || p.data.center_lng == null) return err('Completa todos los campos.');
    const { data: zone } = await admin.from('tariff_zones').insert({ name: sanitizeText(p.data.name, 120), fixed_fee: p.data.fixed_fee, center_lat: p.data.center_lat, center_lng: p.data.center_lng, radius_km: p.data.radius_km ?? 2.5, is_active: true }).select('*').single();
    await writeAuditLog({ actorId: auth.userId, actorRole: 'admin', action: 'TARIFF_ZONE_CREATED', entityType: 'tariff_zones', entityId: zone?.id, request: req });
    return ok({ success: true, zone });
  }

  if (path === 'users/moderate') {
    const { auth, res } = await guardAuth(req, 'admin_moderate', 60, ['admin']); if (!auth) return res!;
    const p = modSch.safeParse(await parseJson(req)); if (!p.success) return err('Acción inválida.');
    const { action, targetId, reason } = p.data, cleanReason = reason ? sanitizeText(reason, 240) : null, now = new Date().toISOString();

    if (action === 'approve_courier' || action === 'suspend_courier') {
      const kyc = action === 'approve_courier' ? 'active' : 'suspended';
      const { data: c } = await admin.from('couriers').update({ kyc_status: kyc, availability: action === 'suspend_courier' ? 'ocupado' : undefined, updated_at: now }).eq('id', targetId).select('user_id').single();
      if (c) await admin.from('profiles').update({ status: kyc }).eq('id', c.user_id);
    } else if (action === 'block_mora_courier' || action === 'unblock_mora_courier') {
      const mora = action === 'block_mora_courier';
      await admin.from('couriers').update({ mora_blocked: mora, mora_reason: mora ? cleanReason || 'Mora en cierre 60/40.' : null, availability: mora ? 'ocupado' : undefined, updated_at: now }).eq('id', targetId);
    } else if (action === 'approve_merchant' || action === 'suspend_merchant') {
      const app = action === 'approve_merchant';
      const { data: m } = await admin.from('merchants').update({ is_approved: app, updated_at: now }).eq('id', targetId).select('owner_id').single();
      if (m) await admin.from('profiles').update({ status: app ? 'active' : 'suspended' }).eq('id', m.owner_id);
    } else {
      const app = action === 'approve_settlement';
      const { data: s } = await admin.from('courier_settlements').update({ status: app ? 'approved' : 'rejected', verified_by: auth.userId, verified_at: now, notes: cleanReason, updated_at: now }).eq('id', targetId).select('courier_id').single();
      if (s && app) await admin.from('couriers').update({ mora_blocked: false, mora_reason: null, updated_at: now }).eq('id', s.courier_id);
    }
    await writeAuditLog({ actorId: auth.userId, actorRole: 'admin', action: `ADMIN_${action.toUpperCase()}`, entityType: action.includes('settlement') ? 'courier_settlement' : action.includes('merchant') ? 'merchant' : 'courier', entityId: targetId, request: req, metadata: { reason: cleanReason } });
    return ok({ success: true });
  }
  return err('Not found', 404);
}

export async function PATCH(req: NextRequest, ctx: { params: Promise<{ slug: string[] }> }) {
  if ((await ctx.params).slug.join('/') !== 'tariffs') return err('Not found', 404);
  const { auth, res } = await guardAuth(req, 'admin_tariffs', 30, ['admin']); if (!auth) return res!;
  const p = tariffSch.safeParse(await parseJson(req)); if (!p.success) return err('Valores inválidos.');
  const { data: updated, error } = await createSupabaseAdminClient().from('tariff_config').update({ ...p.data, updated_by: auth.userId, updated_at: new Date().toISOString() }).eq('id', 1).select('*').single();
  if (error) return err('Error actualizando tarifas.', 500);
  await writeAuditLog({ actorId: auth.userId, actorRole: 'admin', action: 'TARIFF_RULES_UPDATED', entityType: 'tariff_config', entityId: '1', request: req, metadata: p.data });
  return ok({ success: true, config: updated });
}
