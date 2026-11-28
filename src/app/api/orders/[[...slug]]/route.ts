import { NextRequest } from 'next/server';
import { z } from 'zod';
import { requireRole } from '@/lib/auth/session';
import { createSupabaseAdminClient } from '@/lib/supabase/server';
import { calculateOfficialFare, fetchRouteDistanceAndGeometry } from '@/lib/geo/routing';
import { decryptPII, encryptPII, generateOrderCode, maskAddress, maskPhone } from '@/lib/security/crypto';
import { normalizePhoneE164, sanitizeText } from '@/lib/security/sanitize';
import { writeAuditLog } from '@/lib/security/audit';
import { buildWhatsappPrealertUrl, dispatchMakeWebhook } from '@/lib/integrations/make-whatsapp';
import { broadcastOffersToCouriers, err, guardAuth, ok, parseJson } from '@/lib/api/helpers';
import type { TariffConfig, TariffZone } from '@/lib/types';

const num = (a: number, b: number) => z.coerce.number().min(a).max(b);
const str = (a: number, b: number) => z.string().trim().min(a).max(b);
const quoteSch = z.object({ pickupLat: num(-90, 90), pickupLng: num(-180, 180), deliveryLat: num(-90, 90), deliveryLng: num(-180, 180), packageCount: z.coerce.number().int().min(1).max(20).default(1) });
const stopSch = z.object({ customerName: str(2, 120), customerPhone: str(7, 25), deliveryAddress: str(4, 300), deliveryLat: num(-90, 90).optional(), deliveryLng: num(-180, 180).optional(), deliveryNotes: z.string().trim().max(250).optional() });
const createSch = z.object({
  sourceType: z.enum(['client_app', 'merchant_bot']),
  serviceRoute: z.enum(['compras', 'comida_rapida', 'encomiendas', 'consultas']).default('comida_rapida'),
  merchantId: z.string().uuid().optional().nullable(), pickupName: str(2, 140).optional(), pickupAddress: str(4, 300).optional(),
  pickupLat: num(-90, 90).optional(), pickupLng: num(-180, 180).optional(), packageCount: z.coerce.number().int().min(1).max(20).default(1),
  deliveryLat: num(-90, 90), deliveryLng: num(-180, 180), deliveryAddress: str(4, 300),
  deliveryNotes: z.string().trim().max(400).optional(), itemsDescription: z.string().trim().max(400).optional(),
  customerName: z.string().trim().max(120).optional(), customerPhone: z.string().trim().max(25).optional(),
  paymentMethodToMerchant: z.enum(['pago_movil', 'transferencia', 'efectivo', 'acordado']).default('pago_movil'),
  paymentProofPath: z.string().trim().max(300).optional().nullable(), stops: z.array(stopSch).max(20).optional(),
});
const actSch = z.object({ action: z.enum(['arrived_pickup', 'pickup_confirm_yes', 'pickup_confirm_no', 'mark_delivered']), note: z.string().trim().max(240).optional() });
const resSch = z.object({ resolution: z.enum(['confirm_one', 'confirm_original']) });
const getTariffs = async (admin: ReturnType<typeof createSupabaseAdminClient>) => {
  const [{ data: cfg }, { data: zones }] = await Promise.all([admin.from('tariff_config').select('*').eq('id', 1).single(), admin.from('tariff_zones').select('*').eq('is_active', true)]);
  return { cfg: cfg as TariffConfig, zones: (zones ?? []) as TariffZone[] };
};

export async function GET(_req: NextRequest, ctx: { params: Promise<{ slug?: string[] }> }) {
  if (((await ctx.params).slug ?? []).length > 0) return err('Not found', 404);
  const { auth, errorResponse } = await requireRole();
  if (!auth) return errorResponse!;

  const admin = createSupabaseAdminClient();
  const bcvRate = Number((await admin.from('tariff_config').select('bcv_rate').eq('id', 1).single()).data?.bcv_rate ?? 45);
  let q = admin.from('orders').select('*, order_stops(*), order_live_tracking(*)').order('created_at', { ascending: false }).limit(50);
  let cid: string | null = null;
  const role = auth.profile.role;

  if (role === 'cliente') q = q.eq('client_id', auth.userId);
  else if (role === 'comercio') {
    const m = (await admin.from('merchants').select('id').eq('owner_id', auth.userId).maybeSingle()).data;
    if (!m) return ok({ orders: [], bcvRate });
    q = q.eq('merchant_id', m.id);
  } else if (role === 'motorizado') {
    const c = (await admin.from('couriers').select('id,kyc_status,mora_blocked,availability').eq('user_id', auth.userId).maybeSingle()).data;
    if (!c || c.kyc_status !== 'active' || c.mora_blocked) return ok({ orders: [], bcvRate });
    cid = c.id;
    q = c.availability === 'disponible'
      ? q.or(`and(courier_id.eq.${cid},status.in.(assigned,arrived_pickup,discrepancy_check,in_transit)),status.eq.searching_courier`)
      : q.eq('courier_id', cid).in('status', ['assigned', 'arrived_pickup', 'discrepancy_check', 'in_transit']);
  }

  const { data: rows, error } = await q;
  if (error) return err('Error consultando pedidos.', 500);

  const orders = (rows ?? [])
    .filter((r) => !(role === 'motorizado' && r.status === 'searching_courier' && cid && (r.rejected_courier_ids ?? []).includes(cid)))
    .map((r) => {
      const act = role === 'motorizado' && r.courier_id === cid && ['assigned', 'arrived_pickup', 'discrepancy_check', 'in_transit'].includes(r.status);
      const srch = role === 'motorizado' && r.status === 'searching_courier';
      const pii = role !== 'motorizado' || act;
      const ph = pii ? decryptPII(r.customer_phone_encrypted) : null;
      const addr = pii ? decryptPII(r.delivery_address_encrypted) : null;
      const fee = Number(r.total_delivery_fee), bs = +(fee * bcvRate).toFixed(2), pkg = r.confirmed_package_count ?? r.package_count;
      const wa = (p: string | null, nm: string) => act && r.status === 'in_transit' && p && !p.includes('0000000000')
        ? buildWhatsappPrealertUrl({ customerPhoneE164: p, customerName: nm, merchantName: r.pickup_name, orderCode: r.order_code, totalFeeUsd: fee, totalFeeBs: bs, packageCount: pkg }) : null;
      const stops = (r.order_stops ?? []).sort((a: { stop_index: number }, b: { stop_index: number }) => a.stop_index - b.stop_index).map((s: Record<string, unknown>) => {
        const sp = pii ? decryptPII(String(s.customer_phone_encrypted || '')) : null;
        return {
          id: String(s.id), stop_index: Number(s.stop_index), customer_name: srch ? 'Cliente Protegido' : String(s.customer_name),
          customer_phone_masked: String(s.customer_phone_masked), customer_phone: srch ? null : sp,
          delivery_address_masked: String(s.delivery_address_masked), delivery_address: srch ? null : pii ? decryptPII(String(s.delivery_address_encrypted || '')) : null,
          delivery_lat: s.delivery_lat != null ? Number(s.delivery_lat) : null, delivery_lng: s.delivery_lng != null ? Number(s.delivery_lng) : null,
          delivery_notes: s.delivery_notes ? String(s.delivery_notes) : null, stop_fee: Number(s.stop_fee ?? 0), status: String(s.status),
          whatsapp_prealert_url: wa(sp, String(s.customer_name)),
        };
      });
      const tr = Array.isArray(r.order_live_tracking) ? r.order_live_tracking[0] ?? null : r.order_live_tracking ?? null;
      return {
        ...r, customer_phone_encrypted: undefined, delivery_address_encrypted: undefined, order_stops: undefined, order_live_tracking: undefined,
        customer_name: srch ? 'Cliente Protegido (Zero-Trust)' : r.customer_name, customer_phone: srch ? null : ph,
        delivery_address: srch ? null : addr, delivery_notes: srch ? null : r.delivery_notes,
        distance_km: Number(r.distance_km), base_delivery_fee: Number(r.base_delivery_fee), rain_bonus_fee: Number(r.rain_bonus_fee),
        total_delivery_fee: fee, courier_share: Number(r.courier_share), platform_share: Number(r.platform_share),
        stops, tracking: tr, pii_sealed_for_courier: role === 'motorizado' && (srch || !pii), whatsapp_prealert_url: wa(ph, r.customer_name),
      };
    });

  return ok({ orders, bcvRate });
}

export async function POST(req: NextRequest, ctx: { params: Promise<{ slug?: string[] }> }) {
  const slug = (await ctx.params).slug ?? [];
  const admin = createSupabaseAdminClient();

  if (slug.length === 1 && slug[0] === 'quote') {
    const { auth, res } = await guardAuth(req, 'orders_quote', 60); if (!auth) return res!;
    const p = quoteSch.safeParse(await parseJson(req)); if (!p.success) return err('Datos inválidos.');
    const { cfg, zones } = await getTariffs(admin);
    const rt = await fetchRouteDistanceAndGeometry(p.data.pickupLat, p.data.pickupLng, p.data.deliveryLat, p.data.deliveryLng, process.env.MAPBOX_ACCESS_TOKEN);
    const quote = calculateOfficialFare({ distanceKm: rt.distanceKm, deliveryLat: p.data.deliveryLat, deliveryLng: p.data.deliveryLng, packageCount: p.data.packageCount, config: cfg, zones });
    return ok({ quote, route: { distanceKm: rt.distanceKm, durationSeconds: rt.durationSeconds, geometry: rt.geometry, provider: rt.provider } });
  }

  if (slug.length === 1 && slug[0] === 'create') {
    const { auth, res } = await guardAuth(req, 'orders_create', 20, ['cliente', 'comercio']); if (!auth) return res!;
    const p = createSch.safeParse(await parseJson(req)); if (!p.success) return err(p.error.issues[0]?.message || 'Pedido inválido.');
    const d = p.data;
    if (d.sourceType === 'merchant_bot' && auth.profile.role !== 'comercio') return err('Solo Comercios.', 403);
    if (d.sourceType === 'client_app' && auth.profile.role !== 'cliente') return err('Usa panel Cliente.', 403);

    let mid = d.merchantId ?? null, pName = sanitizeText(d.pickupName || '', 140), pAddr = sanitizeText(d.pickupAddress || '', 300), pLat = d.pickupLat ?? 10.491, pLng = d.pickupLng ?? -66.902;
    if (d.sourceType === 'merchant_bot') {
      const m = (await admin.from('merchants').select('*').eq('owner_id', auth.userId).single()).data;
      if (!m) return err('Comercio no encontrado.', 404);
      if (!m.is_profile_complete) return err('Completa GPS y Pago Móvil.');
      if (!m.is_approved) return err('Esperando alta del Administrador.', 403);
      mid = m.id; pName = m.business_name; pAddr = m.written_address || 'Sede Aliado'; pLat = m.latitude ?? 10.491; pLng = m.longitude ?? -66.902;
    } else if (mid) {
      const m = (await admin.from('merchants').select('id,business_name,written_address,latitude,longitude,is_approved,is_profile_complete').eq('id', mid).single()).data;
      if (!m || !m.is_approved || !m.is_profile_complete) return err('Comercio no disponible.');
      pName = m.business_name; pAddr = m.written_address || 'Comercio Aliado'; pLat = m.latitude ?? pLat; pLng = m.longitude ?? pLng;
    } else if (!pName || !pAddr) return err('Indica punto de recogida.');

    let cName = sanitizeText(d.customerName || auth.profile.full_name, 120), cPhone = '';
    if (d.sourceType === 'client_app') {
      const pr = (await admin.from('profiles').select('phone_e164').eq('id', auth.userId).single()).data;
      cPhone = pr?.phone_e164 ? decryptPII(pr.phone_e164) : '';
      if (d.customerPhone) cPhone = normalizePhoneE164(d.customerPhone) || cPhone;
    } else if (d.stops?.[0]) {
      cName = sanitizeText(d.stops[0].customerName, 120);
      cPhone = normalizePhoneE164(d.stops[0].customerPhone) || '';
      if (!cPhone) return err('WhatsApp inválido en #1.');
    } else { cName = `Nota (${pName})`; cPhone = '+580000000000'; }
    if (!cPhone) return err('Teléfono requerido.');

    const cleanAddr = sanitizeText(d.stops?.[0]?.deliveryAddress || d.deliveryAddress, 300);
    const { cfg, zones } = await getTariffs(admin);
    const rt = await fetchRouteDistanceAndGeometry(pLat, pLng, d.deliveryLat, d.deliveryLng, process.env.MAPBOX_ACCESS_TOKEN);
    const q = calculateOfficialFare({ distanceKm: rt.distanceKm, deliveryLat: d.deliveryLat, deliveryLng: d.deliveryLng, packageCount: d.packageCount, config: cfg, zones });
    const st0 = d.sourceType === 'client_app' && mid && d.paymentProofPath ? 'pending_payment_review' : 'searching_courier';
    const code = generateOrderCode();

    const { data: order, error: insErr } = await admin.from('orders').insert({
      order_code: code, source_type: d.sourceType, service_route: d.serviceRoute, client_id: d.sourceType === 'client_app' ? auth.userId : null,
      merchant_id: mid, status: st0, package_count: d.packageCount, pickup_name: pName, pickup_address: pAddr, pickup_lat: pLat, pickup_lng: pLng,
      customer_name: cName, customer_phone_encrypted: encryptPII(cPhone), customer_phone_masked: maskPhone(cPhone),
      delivery_address_encrypted: encryptPII(cleanAddr), delivery_address_masked: maskAddress(cleanAddr), delivery_lat: d.deliveryLat, delivery_lng: d.deliveryLng,
      delivery_notes: d.deliveryNotes ? sanitizeText(d.deliveryNotes, 400) : null, items_description: d.itemsDescription ? sanitizeText(d.itemsDescription, 400) : null,
      payment_method_to_merchant: d.paymentMethodToMerchant, payment_proof_path: d.paymentProofPath || null, payment_verified_by_merchant: st0 === 'searching_courier',
      distance_km: q.distanceKm, base_delivery_fee: q.baseDeliveryFee, rain_bonus_fee: q.rainBonusFee, total_delivery_fee: q.totalDeliveryFee, courier_share: q.courierShare, platform_share: q.platformShare,
    }).select('*').single();

    if (insErr || !order) return err('Error registrando pedido.', 500);
    if (d.stops?.length) {
      const sf = +(q.totalDeliveryFee / d.stops.length).toFixed(2);
      await admin.from('order_stops').insert(d.stops.map((st, idx) => {
        const ph = normalizePhoneE164(st.customerPhone) || cPhone, sa = sanitizeText(st.deliveryAddress, 300);
        return { order_id: order.id, stop_index: idx + 1, customer_name: sanitizeText(st.customerName, 120), customer_phone_encrypted: encryptPII(ph), customer_phone_masked: maskPhone(ph), delivery_address_encrypted: encryptPII(sa), delivery_address_masked: maskAddress(sa), delivery_lat: st.deliveryLat ?? d.deliveryLat, delivery_lng: st.deliveryLng ?? d.deliveryLng, delivery_notes: st.deliveryNotes ? sanitizeText(st.deliveryNotes, 250) : null, stop_fee: sf };
      }));
    }
    if (mid && d.sourceType === 'merchant_bot') {
      const mRow = (await admin.from('merchants').select('total_dispatches').eq('id', mid).single()).data;
      await admin.from('merchants').update({ total_dispatches: (mRow?.total_dispatches ?? 0) + 1 }).eq('id', mid);
    }

    const offersSent = st0 === 'searching_courier' ? await broadcastOffersToCouriers(admin, order.id, pLat, pLng, cfg.pickup_speed_kmh) : 0;
    await writeAuditLog({ actorId: auth.userId, actorRole: auth.profile.role, action: 'ORDER_CREATED', entityType: 'order', entityId: order.id, request: req, metadata: { order_code: code, offers_sent: offersSent } });
    void dispatchMakeWebhook('order.created', { order_id: order.id, order_code: code, status: st0, package_count: d.packageCount, total_delivery_fee: q.totalDeliveryFee });
    return ok({ success: true, orderId: order.id, orderCode: code, status: st0, offersSent, quote: q });
  }

  if (slug.length === 2) {
    const [oid, op] = slug;
    const order = (await admin.from('orders').select('*').eq('id', oid).single()).data;
    if (!order) return err('No encontrado.', 404);
    const now = new Date().toISOString();
    const updOrd = (v: Record<string, unknown>) => admin.from('orders').update({ ...v, updated_at: now }).eq('id', oid);

    if (op === 'verify-payment' || op === 'discrepancy-resolve') {
      const { auth, res } = await guardAuth(req, op, 30, ['comercio', 'admin']); if (!auth) return res!;
      if (auth.profile.role === 'comercio') {
        const m = (await admin.from('merchants').select('id').eq('owner_id', auth.userId).single()).data;
        if (!m || m.id !== order.merchant_id) return err('No autorizado.', 403);
      }
      if (op === 'verify-payment') {
        if (order.status !== 'pending_payment_review') return err('Ya validado.');
        await updOrd({ payment_verified_by_merchant: true, status: 'searching_courier' });
        const spd = Number((await admin.from('tariff_config').select('pickup_speed_kmh').eq('id', 1).single()).data?.pickup_speed_kmh ?? 28);
        await broadcastOffersToCouriers(admin, oid, order.pickup_lat, order.pickup_lng, spd);
        await writeAuditLog({ actorId: auth.userId, actorRole: auth.profile.role, action: 'MERCHANT_PAYMENT_VERIFIED', entityType: 'order', entityId: oid, request: req });
        return ok({ success: true, status: 'searching_courier' });
      }
      const p = resSch.safeParse(await parseJson(req));
      if (!p.success || order.status !== 'discrepancy_check') return err('Sin discrepancia activa.');
      const isOne = p.data.resolution === 'confirm_one', cnt = isOne ? 1 : order.package_count;
      await updOrd({ status: 'arrived_pickup', package_count: cnt, confirmed_package_count: cnt, discrepancy_status: isOne ? 'resolved_adjusted_to_1' : 'resolved_confirmed_original', discrepancy_note: isOne ? `Comercio confirmó 1 pedido (desde ${order.package_count}).` : `Comercio ratificó ${order.package_count} pedidos.` });
      await writeAuditLog({ actorId: auth.userId, actorRole: auth.profile.role, action: isOne ? 'DISCREPANCY_ADJUSTED_TO_1' : 'DISCREPANCY_CONFIRMED_ORIGINAL', entityType: 'order', entityId: oid, request: req });
      return ok({ success: true, finalPackageCount: cnt, status: 'arrived_pickup' });
    }

    if (op === 'courier-action') {
      const { auth, res } = await guardAuth(req, 'courier_action', 40, ['motorizado']); if (!auth) return res!;
      const p = actSch.safeParse(await parseJson(req)); if (!p.success) return err('Acción inválida.');
      const c = (await admin.from('couriers').select('*').eq('user_id', auth.userId).single()).data;
      if (!c || order.courier_id !== c.id) return err('No asignada.', 403);
      const { action, note } = p.data;

      if (action === 'arrived_pickup') {
        if (order.status !== 'assigned') return err('No asignada.');
        await updOrd({ status: 'arrived_pickup', arrived_pickup_at: now });
        await writeAuditLog({ actorId: auth.userId, actorRole: 'motorizado', action: 'COURIER_ARRIVED_AT_MERCHANT', entityType: 'order', entityId: oid, request: req });
        return ok({ success: true, status: 'arrived_pickup' });
      }
      if (action === 'pickup_confirm_yes') {
        if (order.status !== 'arrived_pickup') return err('Marca llegada primero.');
        const pkg = order.confirmed_package_count ?? order.package_count;
        await updOrd({ status: 'in_transit', confirmed_package_count: pkg, departed_pickup_at: now });
        await writeAuditLog({ actorId: auth.userId, actorRole: 'motorizado', action: 'COURIER_CONFIRMED_PACKAGES_AND_DEPARTED', entityType: 'order', entityId: oid, request: req });
        void dispatchMakeWebhook('order.in_transit', { order_id: oid, order_code: order.order_code, confirmed_package_count: pkg });
        return ok({ success: true, status: 'in_transit' });
      }
      if (action === 'pickup_confirm_no') {
        if (order.status !== 'arrived_pickup') return err('Solo al llegar.');
        await updOrd({ status: 'discrepancy_check', discrepancy_reported: true, discrepancy_status: 'waiting_merchant', discrepancy_note: note ? sanitizeText(note, 240) : `Diferencia reportada vs ${order.package_count} pedidos.` });
        await writeAuditLog({ actorId: auth.userId, actorRole: 'motorizado', action: 'PICKUP_DISCREPANCY_REPORTED', entityType: 'order', entityId: oid, request: req });
        return ok({ success: true, status: 'discrepancy_check', warning: `Comercio registró ${order.package_count} pedidos. Alerta enviada.` });
      }
      if (action === 'mark_delivered') {
        if (order.status !== 'in_transit') return err('Confirma salida primero.');
        await updOrd({ status: 'delivered', delivered_at: now });
        await admin.from('order_stops').update({ status: 'delivered' }).eq('order_id', oid);
        await admin.from('order_live_tracking').delete().eq('order_id', oid);
        await admin.from('couriers').update({ availability: 'disponible', total_completed_deliveries: (c.total_completed_deliveries ?? 0) + 1, updated_at: now }).eq('id', c.id);

        const sDate = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Caracas', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
        const ex = (await admin.from('courier_settlements').select('*').eq('courier_id', c.id).eq('settlement_date', sDate).maybeSingle()).data;
        const e60 = +(Number(order.base_delivery_fee) - Number(order.platform_share)).toFixed(2), rb = Number(order.rain_bonus_fee), p40 = Number(order.platform_share), gr = Number(order.total_delivery_fee);
        if (ex) {
          await admin.from('courier_settlements').update({ orders_count: ex.orders_count + 1, gross_delivery_total: +(Number(ex.gross_delivery_total) + gr).toFixed(2), courier_earnings_60: +(Number(ex.courier_earnings_60) + e60).toFixed(2), rain_bonus_total: +(Number(ex.rain_bonus_total) + rb).toFixed(2), platform_due_40: +(Number(ex.platform_due_40) + p40).toFixed(2), updated_at: now }).eq('id', ex.id);
        } else {
          const d0 = new Date(`${sDate}T00:00:00-04:00`).getTime();
          await admin.from('courier_settlements').insert({ courier_id: c.id, settlement_date: sDate, orders_count: 1, gross_delivery_total: gr, courier_earnings_60: e60, rain_bonus_total: rb, platform_due_40: p40, cutoff_at: new Date(d0 + 86400e3).toISOString(), deadline_at: new Date(d0 + 129600e3).toISOString(), status: 'pending' });
        }
        await writeAuditLog({ actorId: auth.userId, actorRole: 'motorizado', action: 'ORDER_DELIVERED_PII_SEALED', entityType: 'order', entityId: oid, request: req });
        void dispatchMakeWebhook('order.delivered', { order_id: oid, order_code: order.order_code, delivered_at: now });
        return ok({ success: true, status: 'delivered', securityNotice: 'Entrega completada. PII sellada (Escudo).' });
      }
    }
  }
  return err('Not found', 404);
}
