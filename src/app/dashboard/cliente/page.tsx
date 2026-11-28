'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { CheckCircle2, Clock, CloudRain, CreditCard, MapPin, MessageSquareMore, Navigation, Package, ShoppingBag, Upload, Utensils } from 'lucide-react';
import { apiFetch, authBoot, postJson } from '@/lib/client/api-fetch';
import { getRealtimeClient } from '@/lib/supabase/client';
import { DashboardShell } from '@/components/layout/DashboardShell';
import { LogisticsMap, MapMarkerPoint } from '@/components/maps/LogisticsMap';
import { SecurityShieldNotice } from '@/components/security/SecurityShieldNotice';
import type { MerchantInfo, OrderView, ProfileSummary, ServiceRoute } from '@/lib/types';

const ROUTES: { id: ServiceRoute; label: string; desc: string; icon: typeof ShoppingBag }[] = [
  { id: 'comida_rapida', label: 'Comida Rápida', desc: 'Restaurantes', icon: Utensils },
  { id: 'compras', label: 'Compras', desc: 'Mercado/farmacia', icon: ShoppingBag },
  { id: 'encomiendas', label: 'Encomiendas', desc: 'Agencias/envíos', icon: Package },
  { id: 'consultas', label: 'Consultas', desc: 'Mandados', icon: MessageSquareMore },
];

export default function ClienteDashboardPage() {
  const router = useRouter();
  const [profile, setProfile] = useState<ProfileSummary | null>(null);
  const [rtToken, setRtToken] = useState<string | null>(null);
  const [merchants, setMerchants] = useState<MerchantInfo[]>([]);
  const [orders, setOrders] = useState<(OrderView & { tracking?: { current_lat?: number; current_lng?: number; courier_display_name?: string; vehicle_summary?: string } | null })[]>([]);
  const [loading, setLoading] = useState(true);
  const [serviceRoute, setServiceRoute] = useState<ServiceRoute>('comida_rapida');
  const [merchantId, setMerchantId] = useState('');
  const [pickupName, setPickupName] = useState('');
  const [pickupAddress, setPickupAddress] = useState('');
  const [pLat, setPLat] = useState(10.491);
  const [pLng, setPLng] = useState(-66.902);
  const [deliveryAddress, setDeliveryAddress] = useState('');
  const [dLat, setDLat] = useState(10.498);
  const [dLng, setDLng] = useState(-66.885);
  const [itemsDesc, setItemsDesc] = useState('');
  const [notes, setNotes] = useState('');
  const [payMethod, setPayMethod] = useState<'pago_movil' | 'transferencia' | 'efectivo'>('pago_movil');
  const [proofPath, setProofPath] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [pickMode, setPickMode] = useState<'pickup' | 'delivery'>('delivery');
  const [quote, setQuote] = useState<{ distanceKm: number; matchedZone: string | null; baseDeliveryFee: number; rainBonusFee: number; totalDeliveryFee: number; totalBs: number; rainModeActive: boolean } | null>(null);
  const [routeGeom, setRouteGeom] = useState<[number, number][]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [fb, setFb] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const loadData = useCallback(async () => {
    const [mRes, oRes] = await Promise.all([apiFetch<{ merchants: MerchantInfo[] }>('/api/merchants/directory'), apiFetch<{ orders: OrderView[] }>('/api/orders')]);
    setMerchants(mRes.merchants); setOrders(oRes.orders);
  }, []);

  const bootstrap = useCallback(async () => {
    try {
      const me = await authBoot<{ authenticated: boolean; csrfToken: string; realtimeToken?: string; user: ProfileSummary }>('cliente', router);
      if (!me) return;
      setProfile(me.user); setRtToken(me.realtimeToken ?? null); await loadData();
    } catch { router.replace('/acceso?mode=login'); } finally { setLoading(false); }
  }, [router, loadData]);

  useEffect(() => { void bootstrap(); }, [bootstrap]);

  useEffect(() => {
    if (!rtToken || !profile) return;
    const c = getRealtimeClient(rtToken); if (!c) return;
    const ch = c.channel(`cl-${profile.id}`).on('postgres_changes', { event: '*', schema: 'public', table: 'orders' }, () => void loadData()).on('postgres_changes', { event: '*', schema: 'public', table: 'order_live_tracking' }, () => void loadData()).subscribe();
    return () => { void c.removeChannel(ch); };
  }, [rtToken, profile, loadData]);

  const merchant = useMemo(() => merchants.find((m) => m.id === merchantId) ?? null, [merchants, merchantId]);
  useEffect(() => { if (merchant) { setPickupName(merchant.business_name); setPickupAddress(merchant.written_address || ''); if (merchant.latitude && merchant.longitude) { setPLat(merchant.latitude); setPLng(merchant.longitude); } } }, [merchant]);

  const refreshQuote = useCallback(async () => {
    if (!profile) return;
    try { const r = await postJson<{ quote: typeof quote; route: { geometry: [number, number][] } }>('/api/orders/quote', { pickupLat: pLat, pickupLng: pLng, deliveryLat: dLat, deliveryLng: dLng, packageCount: 1 }); setQuote(r.quote); setRouteGeom(r.route.geometry); } catch { /* ignore */ }
  }, [profile, pLat, pLng, dLat, dLng]);

  useEffect(() => { const t = setTimeout(() => void refreshQuote(), 350); return () => clearTimeout(t); }, [refreshQuote]);

  const uploadProof = async (file: File) => {
    setUploading(true); setFb(null);
    try { const fd = new FormData(); fd.append('file', file); fd.append('bucket', 'payment-proofs'); setProofPath((await apiFetch<{ path: string }>('/api/storage/upload', { method: 'POST', body: fd })).path); setFb({ type: 'ok', text: 'Comprobante privado listo.' }); }
    catch (ex) { setFb({ type: 'err', text: ex instanceof Error ? ex.message : 'Error' }); } finally { setUploading(false); }
  };

  const submitOrder = async (e: React.FormEvent) => {
    e.preventDefault(); setSubmitting(true); setFb(null);
    try {
      const r = await postJson<{ orderCode: string; status: string }>('/api/orders/create', { sourceType: 'client_app', serviceRoute, merchantId: merchantId || null, pickupName: pickupName || 'Recogida', pickupAddress: pickupAddress || 'Mapa', pickupLat: pLat, pickupLng: pLng, deliveryAddress, deliveryLat: dLat, deliveryLng: dLng, itemsDescription: itemsDesc, deliveryNotes: notes, paymentMethodToMerchant: payMethod, paymentProofPath: proofPath });
      setFb({ type: 'ok', text: `Pedido ${r.orderCode} (${r.status === 'pending_payment_review' ? 'Validando pago' : 'Buscando motorizado'}).` }); setItemsDesc(''); setProofPath(null); await loadData();
    } catch (ex) { setFb({ type: 'err', text: ex instanceof Error ? ex.message : 'Error' }); } finally { setSubmitting(false); }
  };

  const markers: MapMarkerPoint[] = useMemo(() => {
    const a = orders.find((o) => o.status !== 'delivered' && o.status !== 'cancelled');
    if (a) {
      const pts: MapMarkerPoint[] = [{ id: 'p', lat: a.pickup_lat, lng: a.pickup_lng, type: 'pickup', label: a.pickup_name, sublabel: 'Recogida' }, { id: 'd', lat: a.delivery_lat, lng: a.delivery_lng, type: 'delivery', label: 'Destino', sublabel: a.delivery_address || a.delivery_address_masked }];
      if (a.tracking?.current_lat && a.tracking?.current_lng) pts.push({ id: 'c', lat: a.tracking.current_lat, lng: a.tracking.current_lng, type: 'courier_route', label: a.tracking.courier_display_name || 'Motorizado', sublabel: a.tracking.vehicle_summary || 'Flota' });
      return pts;
    }
    return [{ id: 'p', lat: pLat, lng: pLng, type: 'pickup', label: pickupName || 'Recogida' }, { id: 'd', lat: dLat, lng: dLng, type: 'delivery', label: 'Entrega' }];
  }, [orders, pLat, pLng, dLat, dLng, pickupName]);

  if (loading || !profile) return <div className="bd-load">Cargando Portal Cliente...</div>;

  return (
    <DashboardShell profile={profile} roleLabel="Portal Cliente" onProfileRefresh={bootstrap}>
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="lg:col-span-7 space-y-5">
          <div className="bd-hero">
            <h1 className="text-xl font-extrabold">Solicitar Bot Delivery</h1>
            <p className="mt-1 text-xs text-neutral-300">Selecciona ruta y mira la tarifa oficial antes de confirmar.</p>
            <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              {ROUTES.map((r) => (
                <button key={r.id} type="button" onClick={() => setServiceRoute(r.id)} className={`rounded-2xl border p-3 text-left transition ${serviceRoute === r.id ? 'border-[#0056A4] bg-[#0056A4] text-white' : 'border-neutral-700 bg-[#262626] text-neutral-200'}`}>
                  <r.icon className="h-5 w-5" /><p className="mt-2 text-xs font-extrabold">{r.label}</p><p className="text-[10px] opacity-80">{r.desc}</p>
                </button>
              ))}
            </div>
          </div>

          <form onSubmit={submitOrder} className="bd-card sm:p-6 space-y-4">
            <div className="space-y-2">
              <label className="block text-xs font-extrabold uppercase text-[#404040]">1. Comercio Aliado o Punto</label>
              <select value={merchantId} onChange={(e) => setMerchantId(e.target.value)} className="bd-inp font-medium">
                <option value="">-- Punto personalizado --</option>
                {merchants.map((m) => <option key={m.id} value={m.id}>{m.business_name} ({m.category})</option>)}
              </select>
              {!merchantId && (
                <div className="bd-grid2">
                  <input type="text" required placeholder="Local / punto" value={pickupName} onChange={(e) => setPickupName(e.target.value)} className="bd-inp" />
                  <input type="text" required placeholder="Dirección recogida" value={pickupAddress} onChange={(e) => setPickupAddress(e.target.value)} className="bd-inp" />
                </div>
              )}
            </div>

            <div className="space-y-2">
              <div className="bd-row flex-wrap">
                <label className="text-xs font-extrabold uppercase text-[#404040]">2. Entrega y Pin GPS</label>
                <div className="flex gap-1.5">
                  {(['pickup', 'delivery'] as const).map((m) => <button key={m} type="button" onClick={() => setPickMode(m)} className={`rounded-lg px-2.5 py-1 text-[11px] font-bold ${pickMode === m ? 'bg-[#0056A4] text-white' : 'bg-neutral-100 text-[#404040]'}`}>{m === 'pickup' ? 'Recogida' : 'Entrega'}</button>)}
                </div>
              </div>
              <input type="text" required placeholder="Dirección exacta de entrega" value={deliveryAddress} onChange={(e) => setDeliveryAddress(e.target.value)} className="bd-inp" />
              <textarea rows={2} required placeholder="Detalle del pedido / encargo" value={itemsDesc} onChange={(e) => setItemsDesc(e.target.value)} className="bd-inp" />
              <input type="text" placeholder="Notas (opcional)" value={notes} onChange={(e) => setNotes(e.target.value)} className="bd-inp" />
            </div>

            <div className="bd-box bg-neutral-50 space-y-3">
              <div className="bd-row">
                <span className="bd-in text-xs font-extrabold uppercase"><CreditCard className="h-4 w-4 text-[#0056A4]" /> 3. Pago Zero-Touch</span>
                <select value={payMethod} onChange={(e) => setPayMethod(e.target.value as 'pago_movil' | 'transferencia' | 'efectivo')} className="bd-inp-sm w-auto font-bold"><option value="pago_movil">Pago Móvil</option><option value="transferencia">Transferencia</option><option value="efectivo">Efectivo</option></select>
              </div>
              {merchant && <div className="rounded-xl border border-[#0056A4]/20 bg-white p-3 text-xs space-y-1"><p className="font-bold text-[#0056A4]">{merchant.business_name}:</p><p><strong>{merchant.pago_movil_bank}</strong> • {merchant.pago_movil_phone} • {merchant.pago_movil_doc_masked}</p>{merchant.bank_transfer_info && <p className="text-[#404040]">{merchant.bank_transfer_info}</p>}</div>}
              {payMethod !== 'efectivo' && (
                <div className="flex flex-wrap items-center gap-3">
                  <label className="bd-in cursor-pointer rounded-xl border border-dashed border-[#0056A4] bg-white px-3.5 py-2 text-xs font-bold text-[#0056A4]">
                    <Upload className="h-4 w-4" /> {uploading ? 'Subiendo...' : proofPath ? 'Comprobante ✓' : 'Adjuntar Comprobante'}
                    <input type="file" accept="image/*,application/pdf" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) void uploadProof(f); }} />
                  </label>
                  <span className="text-[11px] text-[#404040]">Bóveda privada (60s).</span>
                </div>
              )}
            </div>

            {quote && (
              <div className="bd-row flex-wrap rounded-2xl bg-[#262626] p-4 text-white">
                <div>
                  <div className="flex items-center gap-2 text-xs text-neutral-300">
                    <span><strong>{quote.distanceKm} km</strong></span>
                    {quote.matchedZone && <span className="rounded-full bg-[#0056A4] px-2 py-0.5 text-[10px] font-bold">{quote.matchedZone}</span>}
                    {quote.rainModeActive && <span className="bd-in rounded-full bg-amber-500/20 px-2 py-0.5 text-[10px] font-bold text-amber-300"><CloudRain className="h-3 w-3" /> Bot Rain</span>}
                  </div>
                  <p className="mt-1 text-[11px] text-neutral-400">Base ${quote.baseDeliveryFee.toFixed(2)}{quote.rainBonusFee > 0 ? ` + Lluvia $${quote.rainBonusFee.toFixed(2)}` : ''}</p>
                </div>
                <div className="text-right"><span className="block text-xl font-black">${quote.totalDeliveryFee.toFixed(2)}</span><span className="block text-[11px] text-blue-300">Bs {quote.totalBs.toFixed(2)}</span></div>
              </div>
            )}

            <SecurityShieldNotice variant="checkout" />
            {fb && <div className={`rounded-xl p-3 text-xs font-semibold border ${fb.type === 'ok' ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-red-50 text-red-700 border-red-200'}`}>{fb.text}</div>}
            <button type="submit" disabled={submitting} className="bd-btn w-full py-4 text-sm shadow-lg"><Navigation className="h-4 w-4" /> {submitting ? 'Confirmando...' : 'Solicitar Bot Delivery'}</button>
          </form>
        </div>

        <div className="lg:col-span-5 space-y-5">
          <div className="bd-card p-4 space-y-3">
            <div className="bd-row"><h2 className="bd-h2 bd-in"><MapPin className="h-4 w-4 text-[#0056A4]" /> Radar GPS en Vivo</h2><span className="text-[11px] text-[#404040]">Clic = {pickMode === 'pickup' ? 'Recogida' : 'Entrega'}</span></div>
            <LogisticsMap markers={markers} routeCoordinates={routeGeom} pickMode={pickMode} onPickLocation={(lat, lng) => { if (pickMode === 'pickup' && !merchantId) { setPLat(lat); setPLng(lng); } else { setDLat(lat); setDLng(lng); } }} className="h-72 w-full rounded-2xl" />
          </div>

          <div className="bd-card space-y-3">
            <h2 className="bd-h2">Mis Pedidos</h2>
            {orders.length === 0 ? <p className="bd-sub py-4 text-center">Sin envíos aún.</p> : (
              <div className="space-y-3 max-h-[420px] overflow-y-auto pr-1">
                {orders.map((o) => (
                  <div key={o.id} className="bd-box space-y-1.5">
                    <div className="bd-row"><span className="text-xs font-black text-[#0056A4]">{o.order_code}</span><span className="bd-pill">{o.status.replace(/_/g, ' ')}</span></div>
                    <p className="text-xs font-bold text-[#030303]">{o.pickup_name} → {o.delivery_address || o.delivery_address_masked}</p>
                    <div className="bd-row text-[11px] text-[#404040]">
                      <span className="bd-in">{o.status === 'delivered' ? <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" /> : <Clock className="h-3.5 w-3.5 text-[#0056A4]" />} {o.tracking?.courier_display_name || 'Radar Zero-Touch'}</span>
                      <span className="font-extrabold text-[#030303]">${o.total_delivery_fee.toFixed(2)}</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </DashboardShell>
  );
}
