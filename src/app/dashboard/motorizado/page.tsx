'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { AlertTriangle, CheckCircle2, Clock, Lock, MapPin, MessageCircle, Navigation, Power, ShieldAlert, Upload, Wallet } from 'lucide-react';
import { apiFetch, authBoot, postJson } from '@/lib/client/api-fetch';
import { getRealtimeClient } from '@/lib/supabase/client';
import { DashboardShell } from '@/components/layout/DashboardShell';
import { IdleSessionGuard } from '@/components/security/IdleSessionGuard';
import { LogisticsMap, MapMarkerPoint } from '@/components/maps/LogisticsMap';
import type { CourierInfo, OrderView, ProfileSummary } from '@/lib/types';

interface SettleRow { id: string; settlement_date: string; orders_count: number; courier_earnings_60: number; rain_bonus_total: number; platform_due_40: number; status: string; }
interface TripRow { id: string; order_code: string; pickup_name: string; distance_km: number; courier_share: number; }

function chime() {
  try {
    const C = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext; if (!C) return;
    const c = new C(), o = c.createOscillator(), g = c.createGain();
    o.frequency.setValueAtTime(880, c.currentTime); o.frequency.exponentialRampToValueAtTime(1174, c.currentTime + 0.14);
    g.gain.setValueAtTime(0.08, c.currentTime); g.gain.exponentialRampToValueAtTime(0.001, c.currentTime + 0.35);
    o.connect(g); g.connect(c.destination); o.start(); o.stop(c.currentTime + 0.36);
  } catch { /* ignore */ }
}

export default function MotorizadoDashboardPage() {
  const router = useRouter();
  const [profile, setProfile] = useState<ProfileSummary | null>(null);
  const [courier, setCourier] = useState<(CourierInfo & { doc_cedula_path?: string | null; doc_license_path?: string | null; doc_insurance_path?: string | null; doc_selfie_path?: string | null }) | null>(null);
  const [rtToken, setRtToken] = useState<string | null>(null);
  const [orders, setOrders] = useState<OrderView[]>([]);
  const [wallet, setWallet] = useState<{ anonymizedTrips: TripRow[]; settlements: SettleRow[] }>({ anonymizedTrips: [], settlements: [] });
  const [loading, setLoading] = useState(true);
  const [msg, setMsg] = useState('');
  const [lat, setLat] = useState(10.492);
  const [lng, setLng] = useState(-66.901);
  const [cd, setCd] = useState<string | null>(null);
  const prev = useRef(0);
  const [sRef, setSRef] = useState('');
  const [sProof, setSProof] = useState('');
  const [upDoc, setUpDoc] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    const [oR, wR] = await Promise.all([apiFetch<{ orders: OrderView[] }>('/api/orders'), apiFetch<{ anonymizedTrips: TripRow[]; settlements: SettleRow[] }>('/api/courier/wallet')]);
    const cnt = oR.orders.filter((o) => o.status === 'searching_courier').length;
    if (cnt > prev.current) chime();
    prev.current = cnt; setOrders(oR.orders); setWallet(wR);
  }, []);

  const bootstrap = useCallback(async () => {
    try {
      const me = await authBoot<{ authenticated: boolean; csrfToken: string; realtimeToken?: string; user: ProfileSummary; courier: CourierInfo | null }>('motorizado', router);
      if (!me) return;
      setProfile(me.user); setCourier(me.courier); setRtToken(me.realtimeToken ?? null);
      if (me.courier?.current_lat && me.courier?.current_lng) { setLat(me.courier.current_lat); setLng(me.courier.current_lng); }
      await loadData();
    } catch { router.replace('/acceso?mode=login'); } finally { setLoading(false); }
  }, [router, loadData]);

  useEffect(() => { void bootstrap(); }, [bootstrap]);

  useEffect(() => {
    if (!rtToken || !profile) return;
    const c = getRealtimeClient(rtToken); if (!c) return;
    const ch = c.channel(`mo-${profile.id}`).on('postgres_changes', { event: '*', schema: 'public', table: 'orders' }, () => void loadData()).on('postgres_changes', { event: '*', schema: 'public', table: 'courier_offers' }, () => void loadData()).subscribe();
    return () => { void c.removeChannel(ch); };
  }, [rtToken, profile, loadData]);

  const active = useMemo(() => orders.find((o) => ['assigned', 'arrived_pickup', 'discrepancy_check', 'in_transit'].includes(o.status)) ?? null, [orders]);
  const searching = useMemo(() => orders.filter((o) => o.status === 'searching_courier'), [orders]);

  useEffect(() => {
    if (!active || active.status !== 'assigned' || !active.pickup_deadline_at) return setCd(null);
    const dl = new Date(active.pickup_deadline_at).getTime(); let fired = false;
    const tick = () => {
      const s = Math.max(0, Math.floor((dl - Date.now()) / 1000));
      setCd(`${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`);
      if (s === 0 && !fired) { fired = true; postJson('/api/dispatch/check-timeouts').then(() => bootstrap()).catch(() => {}); }
    };
    tick(); const iv = setInterval(tick, 1000); return () => clearInterval(iv);
  }, [active, bootstrap]);

  const run = async (fn: () => Promise<void>) => { setMsg(''); try { await fn(); } catch (ex) { setMsg(ex instanceof Error ? ex.message : 'Error'); } };
  const ping = (a: number, b: number) => { setLat(a); setLng(b); void run(async () => { await postJson('/api/courier/location', { lat: a, lng: b }); setMsg('GPS actualizado.'); }); };

  const upload = async (bucket: string, file: File, docField?: string) => {
    setUpDoc(docField || 'settlement');
    try {
      const fd = new FormData(); fd.append('file', file); fd.append('bucket', bucket); if (docField) fd.append('docField', docField);
      const r = await apiFetch<{ path: string }>('/api/storage/upload', { method: 'POST', body: fd });
      if (docField) await bootstrap(); else setSProof(r.path);
    } catch (ex) { setMsg(ex instanceof Error ? ex.message : 'Error'); } finally { setUpDoc(null); }
  };

  const markers: MapMarkerPoint[] = useMemo(() => {
    const pts: MapMarkerPoint[] = [{ id: 'me', lat, lng, type: courier?.availability === 'disponible' ? 'courier_available' : courier?.availability === 'en_ruta' ? 'courier_route' : 'courier_busy', label: 'Tu GPS' }];
    if (active) pts.push({ id: 'p', lat: active.pickup_lat, lng: active.pickup_lng, type: 'pickup', label: active.pickup_name, sublabel: active.pickup_address }, { id: 'd', lat: active.delivery_lat, lng: active.delivery_lng, type: 'delivery', label: active.customer_name, sublabel: active.delivery_address || active.delivery_address_masked });
    return pts;
  }, [lat, lng, courier, active]);

  if (loading || !profile || !courier) return <div className="bd-load">Cargando Panel Motorizado...</div>;
  const pend = wallet.settlements.find((s) => (s.status === 'pending' || s.status === 'overdue') && Number(s.platform_due_40) > 0);

  return (
    <DashboardShell profile={profile} roleLabel="Flota Verificada" onProfileRefresh={bootstrap}>
      <IdleSessionGuard role="Motorizado" timeoutMinutes={30} />
      <div className="mb-5 bd-hero bd-row flex-wrap">
        <div>
          <span className="text-[11px] font-bold uppercase text-blue-300">{courier.vehicle_brand_model} ({courier.vehicle_year}) • {courier.vehicle_plate}</span>
          <h1 className="text-xl font-extrabold">Panel Motorizado</h1>
          <p className="text-xs text-neutral-300">Cédula: {courier.cedula_masked} • Entregas: <strong>{courier.total_completed_deliveries}</strong></p>
        </div>
        <div className="flex flex-wrap gap-3">
          <button type="button" onClick={() => navigator.geolocation?.getCurrentPosition((p) => ping(p.coords.latitude, p.coords.longitude), () => setMsg('Activa GPS o toca el mapa.'))} className="bd-in rounded-2xl border border-neutral-700 bg-[#262626] px-3.5 py-2.5 text-xs font-bold"><Navigation className="h-4 w-4 text-[#0056A4]" /> GPS</button>
          <button type="button" onClick={() => void run(async () => { await postJson('/api/courier/availability', { availability: courier.availability === 'disponible' ? 'ocupado' : 'disponible' }); await bootstrap(); })} disabled={courier.kyc_status !== 'active' || courier.mora_blocked || courier.availability === 'en_ruta'} className={`bd-in rounded-2xl px-5 py-3 text-xs font-extrabold ${courier.availability === 'disponible' ? 'bg-emerald-500 text-white' : courier.availability === 'en_ruta' ? 'bg-[#0056A4] text-white' : 'bg-neutral-700 text-neutral-200'} disabled:opacity-50`}>
            <Power className="h-4 w-4" /> {courier.availability === 'disponible' ? 'DISPONIBLE' : courier.availability === 'en_ruta' ? 'EN RUTA' : 'OCUPADO'}
          </button>
        </div>
      </div>

      {msg && <div className="mb-4 bd-info">{msg}</div>}
      {courier.mora_blocked && <div className="mb-5 rounded-3xl border-2 border-red-500 bg-red-50 p-5 text-red-900"><p className="font-extrabold bd-in"><ShieldAlert className="h-5 w-5 text-red-600" /> BLOQUEADO POR MORA 60/40</p><p className="text-xs">{courier.mora_reason}</p></div>}

      {courier.kyc_status !== 'active' && (
        <div className="mb-6 rounded-3xl border border-amber-300 bg-amber-50 p-5 space-y-3">
          <p className="text-sm font-extrabold text-amber-950 bd-in"><Lock className="h-4 w-4" /> Bóveda KYC ({courier.kyc_status})</p>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[['doc_cedula_path', 'Cédula', courier.doc_cedula_path], ['doc_license_path', 'Licencia', courier.doc_license_path], ['doc_insurance_path', 'Seguro', courier.doc_insurance_path], ['doc_selfie_path', 'Selfie', courier.doc_selfie_path]].map(([f, l, d]) => (
              <label key={String(f)} className={`cursor-pointer rounded-2xl border p-3 text-center text-xs font-bold ${d ? 'border-emerald-400 bg-emerald-50 text-emerald-800' : 'border-dashed border-amber-400 bg-white'}`}>
                <Upload className="mx-auto mb-1 h-4 w-4" /> {upDoc === f ? '...' : d ? `${l} ✓` : `Subir ${l}`}
                <input type="file" accept="image/*,application/pdf" className="hidden" onChange={(e) => { const file = e.target.files?.[0]; if (file) void upload('kyc-documents', file, String(f)); }} />
              </label>
            ))}
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="lg:col-span-7 space-y-5">
          {active ? (
            <div className="rounded-3xl border-2 border-[#0056A4] bg-white p-5 shadow-xl space-y-4">
              <div className="bd-row flex-wrap">
                <div><span className="text-xs font-black text-[#0056A4]">{active.order_code}</span><h2 className="text-lg font-extrabold text-[#030303]">{active.pickup_name}</h2><p className="bd-sub">{active.pickup_address}</p></div>
                {cd && active.status === 'assigned' && <div className="rounded-2xl bg-[#030303] px-4 py-2 text-center text-white"><span className="block text-[10px] uppercase text-blue-300 font-bold">Reloj</span><span className="text-xl font-black font-mono">{cd}</span></div>}
              </div>
              <div className="bd-box bg-neutral-50 space-y-1 text-xs">
                <p><strong>Cliente:</strong> {active.customer_name} • <strong>Paq:</strong> {active.confirmed_package_count ?? active.package_count}</p>
                <p><strong>Entrega:</strong> {active.delivery_address || active.delivery_address_masked}</p>
                {active.delivery_notes && <p><strong>Notas:</strong> {active.delivery_notes}</p>}
                <p className="text-[#0056A4] font-bold">Tarifa: ${active.total_delivery_fee.toFixed(2)} • Tu ganancia: ${active.courier_share.toFixed(2)}</p>
              </div>
              {active.status === 'assigned' && <button type="button" onClick={() => void run(async () => { await postJson(`/api/orders/${active.id}/courier-action`, { action: 'arrived_pickup' }); await bootstrap(); })} className="bd-btn w-full py-4 text-sm">Llegué al Comercio</button>}
              {active.status === 'arrived_pickup' && (
                <div className="bd-box border-2 border-amber-400 bg-amber-50 space-y-3">
                  <p className="text-sm font-extrabold text-amber-950 bd-in"><AlertTriangle className="h-5 w-5 text-amber-600" /> ¿Recibiste los {active.package_count} pedidos?</p>
                  {active.discrepancy_note && <p className="text-xs font-semibold text-[#0056A4]">{active.discrepancy_note}</p>}
                  <div className="bd-grid2">
                    {([['pickup_confirm_yes', 'Sí — Salir', 'bd-btn-ok'], ['pickup_confirm_no', 'No — Diferencia', 'bd-btn-no']] as const).map(([a, l, cls]) => (
                      <button key={a} type="button" onClick={() => void run(async () => { const r = await postJson<{ warning?: string }>(`/api/orders/${active.id}/courier-action`, { action: a }); if (r.warning) setMsg(r.warning); await bootstrap(); })} className={`${cls} justify-center py-3`}>{l}</button>
                    ))}
                  </div>
                </div>
              )}
              {active.status === 'discrepancy_check' && <div className="bd-box border-2 border-red-400 bg-red-50 text-xs text-red-900"><strong>Salida Bloqueada:</strong> Esperando al Comercio ({active.package_count} paq.).</div>}
              {active.status === 'in_transit' && (
                <div className="space-y-3">
                  <div className="bd-box border-emerald-200 bg-emerald-50/70 space-y-2">
                    <p className="text-xs font-extrabold text-emerald-900">Prealerta WhatsApp:</p>
                    {active.stops?.length ? active.stops.map((st) => (
                      <div key={st.id} className="bd-row rounded-xl bg-white p-2.5 border text-xs">
                        <div><p className="font-bold">#{st.stop_index} {st.customer_name}</p><p className="text-[11px] text-[#404040]">{st.delivery_address || st.delivery_address_masked}</p></div>
                        {st.whatsapp_prealert_url && <a href={st.whatsapp_prealert_url} target="_blank" rel="noreferrer" className="bd-btn-ok text-[11px]"><MessageCircle className="h-3.5 w-3.5" /> #{st.stop_index}</a>}
                      </div>
                    )) : active.whatsapp_prealert_url && <a href={active.whatsapp_prealert_url} target="_blank" rel="noreferrer" className="bd-btn-ok px-4 py-2.5"><MessageCircle className="h-4 w-4" /> Enviar Prealerta</a>}
                  </div>
                  <button type="button" onClick={() => void run(async () => { const r = await postJson<{ securityNotice?: string }>(`/api/orders/${active.id}/courier-action`, { action: 'mark_delivered' }); if (r.securityNotice) setMsg(r.securityNotice); await bootstrap(); })} className="bd-btn-dark w-full py-4 text-sm"><CheckCircle2 className="h-5 w-5 text-emerald-400" /> Marcar Entregado (Sellar PII)</button>
                </div>
              )}
            </div>
          ) : (
            <div className="bd-card space-y-3">
              <div className="bd-row"><h2 className="bd-h2 bd-in"><Clock className="h-4 w-4 text-[#0056A4]" /> Radar de Servicios</h2><span className="bd-sub">{searching.length}</span></div>
              {courier.availability !== 'disponible' ? <p className="rounded-2xl bg-neutral-100 p-4 text-center text-xs">Activa <strong>DISPONIBLE</strong> para recibir servicios.</p> : searching.length === 0 ? <p className="bd-box border-dashed p-6 text-center bd-sub">Escuchando radar...</p> : (
                <div className="space-y-3">
                  {searching.map((o) => (
                    <div key={o.id} className="bd-box border-2 border-[#0056A4]/30 bg-[#0056A4]/[0.03] space-y-2">
                      <div className="bd-row"><span className="text-xs font-black text-[#0056A4]">{o.order_code}</span><span className="rounded-full bg-[#0056A4] px-2.5 py-0.5 text-[11px] font-bold text-white">Ganas ${o.courier_share.toFixed(2)}</span></div>
                      <p className="text-xs font-bold">{o.pickup_name} ({o.pickup_address})</p>
                      <p className="text-[11px] text-[#404040]">{o.delivery_address_masked} • {o.distance_km} km • {o.package_count} paq.</p>
                      <button type="button" onClick={() => void run(async () => { await postJson('/api/dispatch/accept', { orderId: o.id, lat, lng }); await bootstrap(); })} className="bd-btn w-full">Aceptar (${o.total_delivery_fee.toFixed(2)})</button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          <div className="bd-card space-y-4">
            <h2 className="bd-h2 bd-in"><Wallet className="h-4 w-4 text-[#0056A4]" /> Billetera 60/40 (Corte 12 AM / 12 PM)</h2>
            {pend && (
              <div className="bd-box border-[#0056A4]/30 bg-[#0056A4]/5 space-y-3">
                <div className="bd-row text-xs"><span className="font-bold">Corte {pend.settlement_date}</span><span className="font-extrabold text-[#0056A4]">40% a pagar: ${Number(pend.platform_due_40).toFixed(2)}</span></div>
                <p className="text-[11px] text-[#404040]">60%: ${Number(pend.courier_earnings_60).toFixed(2)} + Lluvia: ${Number(pend.rain_bonus_total).toFixed(2)}</p>
                <div className="bd-grid2">
                  <input type="text" placeholder="Ref. Pago Móvil" value={sRef} onChange={(e) => setSRef(e.target.value)} className="bd-inp-sm" />
                  <label className="cursor-pointer rounded-xl border border-dashed border-[#0056A4] bg-white px-3 py-2 text-center text-xs font-bold text-[#0056A4]">
                    {upDoc === 'settlement' ? '...' : sProof ? 'Comprobante ✓' : 'Comprobante 40%'}
                    <input type="file" accept="image/*,application/pdf" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) void upload('payment-proofs', f); }} />
                  </label>
                </div>
                <button type="button" disabled={!sRef || !sProof} onClick={() => void run(async () => { await postJson('/api/settlements/submit', { settlementId: pend.id, paymentReference: sRef, proofPath: sProof }); setSRef(''); setSProof(''); setMsg('Liquidación 40% enviada.'); await loadData(); })} className="bd-btn-dark w-full">Enviar 40%</button>
              </div>
            )}
            <div className="space-y-2">
              <p className="text-[11px] font-bold text-[#404040]">Historial Anonimizado</p>
              {wallet.anonymizedTrips.length === 0 ? <p className="bd-sub">Sin entregas.</p> : wallet.anonymizedTrips.slice(0, 6).map((t) => (
                <div key={t.id} className="bd-row rounded-xl border px-3 py-2 text-xs"><span><strong>{t.order_code}</strong> • {t.pickup_name} ({t.distance_km} km)</span><span className="font-bold text-emerald-700">+${Number(t.courier_share).toFixed(2)}</span></div>
              ))}
            </div>
          </div>
        </div>

        <div className="lg:col-span-5 bd-card p-4 space-y-2.5 h-fit">
          <h2 className="bd-h2 bd-in"><MapPin className="h-4 w-4 text-[#0056A4]" /> Tu Mapa GPS</h2>
          <LogisticsMap markers={markers} pickMode="pickup" onPickLocation={ping} className="h-80 w-full rounded-2xl" />
        </div>
      </div>
    </DashboardShell>
  );
}
