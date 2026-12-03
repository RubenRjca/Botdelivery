'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { AlertTriangle, CheckCircle2, Eye, Home, Lock, MapPin, PackageCheck, ShieldAlert, Store } from 'lucide-react';
import { apiFetch, authBoot, postJson } from '@/lib/client/api-fetch';
import { getRealtimeClient } from '@/lib/supabase/client';
import { DashboardShell } from '@/components/layout/DashboardShell';
import { LogisticsMap } from '@/components/maps/LogisticsMap';
import { MerchantBotWidget } from '@/components/bot/MerchantBotWidget';
import type { MerchantInfo, OrderView, ProfileSummary } from '@/lib/types';

export default function ComercioDashboardPage() {
  const router = useRouter();
  const [profile, setProfile] = useState<ProfileSummary | null>(null);
  const [merchant, setMerchant] = useState<MerchantInfo | null>(null);
  const [rtToken, setRtToken] = useState<string | null>(null);
  const [orders, setOrders] = useState<OrderView[]>([]);
  const [loading, setLoading] = useState(true);
  const [f, setF] = useState({ businessName: '', category: 'Comida Rápida', writtenAddress: '', latitude: 10.491, longitude: -66.902, mapLink: '', pagoMovilBank: 'Banesco', pagoMovilPhone: '', pagoMovilDoc: '', bankTransferInfo: '' });
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState('');
  const [proofUrl, setProofUrl] = useState<string | null>(null);

  const loadOrders = useCallback(async () => { setOrders((await apiFetch<{ orders: OrderView[] }>('/api/orders')).orders); }, []);

  const bootstrap = useCallback(async () => {
    try {
      const me = await authBoot<{ authenticated: boolean; csrfToken: string; realtimeToken?: string; user: ProfileSummary; merchant: MerchantInfo | null }>('comercio', router);
      if (!me) return;
      setProfile(me.user); setMerchant(me.merchant); setRtToken(me.realtimeToken ?? null);
      if (me.merchant) {
        const m = me.merchant;
        setF((p) => ({ ...p, businessName: m.business_name, category: m.category, writtenAddress: m.written_address || '', latitude: m.latitude ?? p.latitude, longitude: m.longitude ?? p.longitude, mapLink: m.map_link || '', pagoMovilBank: m.pago_movil_bank || 'Banesco', pagoMovilPhone: m.pago_movil_phone || '', bankTransferInfo: m.bank_transfer_info || '' }));
      }
      await loadOrders();
    } catch { router.replace('/app'); } finally { setLoading(false); }
  }, [router, loadOrders]);

  useEffect(() => { void bootstrap(); }, [bootstrap]);

  useEffect(() => {
    if (!rtToken || !profile) return;
    const c = getRealtimeClient(rtToken); if (!c) return;
    const ch = c.channel(`co-${profile.id}`).on('postgres_changes', { event: '*', schema: 'public', table: 'orders' }, () => void loadOrders()).subscribe();
    return () => { void c.removeChannel(ch); };
  }, [rtToken, profile, loadOrders]);

  const run = async (fn: () => Promise<void>) => { setMsg(''); try { await fn(); } catch (ex) { setMsg(ex instanceof Error ? ex.message : 'Error'); } };
  const inp = (k: keyof typeof f, ph: string, type = 'text', req = true) => (
    <input type={type} required={req} placeholder={ph} value={String(f[k])} onChange={(e) => setF((p) => ({ ...p, [k]: e.target.value }))} className="bd-inp" />
  );

  const disc = useMemo(() => orders.filter((o) => o.status === 'discrepancy_check'), [orders]);
  const today = useMemo(() => { const d = new Date().toISOString().slice(0, 10); return orders.filter((o) => o.created_at.slice(0, 10) === d).length; }, [orders]);
  const botOn = Boolean(merchant?.is_profile_complete && merchant?.is_approved);

  if (loading || !profile || !merchant) return <div className="bd-load">Cargando Panel Comercio...</div>;

  return (
    <DashboardShell
      profile={profile}
      roleLabel="Comercio Aliado"
      onProfileRefresh={bootstrap}
      menuItems={
        <>
          <a
            href="#sede-gps"
            className="flex items-center gap-2.5 rounded-2xl border border-neutral-200 bg-neutral-50 px-3.5 py-2.5 text-xs font-bold text-[#030303] hover:bg-neutral-100 transition"
          >
            <Store className="h-4 w-4 text-[#0056A4]" />
            Sede GPS &amp; Pago Móvil
          </a>
          <a
            href="#despachos-comercio"
            className="flex items-center gap-2.5 rounded-2xl border border-neutral-200 bg-neutral-50 px-3.5 py-2.5 text-xs font-bold text-[#030303] hover:bg-neutral-100 transition"
          >
            <PackageCheck className="h-4 w-4 text-[#0056A4]" />
            Despachos &amp; Comprobantes ({orders.length})
          </a>
          <div className="flex items-center justify-between rounded-2xl border border-neutral-200 bg-neutral-50 px-3.5 py-2.5 text-xs font-bold">
            <span className="text-[#404040]">Estado del Bot</span>
            <span className={botOn ? 'text-emerald-600' : 'text-amber-600'}>
              {botOn ? 'ACTIVO' : 'PENDIENTE'}
            </span>
          </div>
        </>
      }
      bottomNav={
        <nav
          aria-label="Navegación Comercio"
          className="fixed bottom-0 left-0 right-0 z-30 border-t border-neutral-200 bg-white/95 backdrop-blur-md"
        >
          <div className="mx-auto flex max-w-7xl items-center justify-around py-2">
            <button
              type="button"
              onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
              className="flex flex-col items-center gap-0.5 px-4 py-1 text-[#0056A4]"
            >
              <Home className="h-5 w-5" />
              <span className="text-[11px] font-bold">Home</span>
            </button>
          </div>
        </nav>
      }
    >
      <div className="mb-5 grid grid-cols-1 gap-4 md:grid-cols-4">
        <div className="md:col-span-2 bd-hero bd-row">
          <div>
            <span className="text-[11px] font-bold uppercase text-blue-300">Aliado Comercial</span>
            <h1 className="text-xl font-extrabold">{merchant.business_name}</h1>
            <p className="mt-1 text-xs text-neutral-300">{botOn ? 'Bot Activo • Toca el botón flotante.' : !merchant.is_profile_complete ? 'Completa GPS y Pago Móvil.' : 'Esperando alta Admin.'}</p>
          </div>
          <span className={`shrink-0 rounded-2xl px-3 py-1.5 text-xs font-extrabold border ${botOn ? 'bg-emerald-500/20 text-emerald-300 border-emerald-400/40' : 'bg-amber-500/20 text-amber-300 border-amber-400/40'}`}>{botOn ? 'BOT ACTIVO' : 'PENDIENTE'}</span>
        </div>
        <div className="bd-card"><p className="bd-sub font-bold">Domicilios Hoy</p><p className="mt-1 text-3xl font-black text-[#0056A4]">{today}</p></div>
        <div className="bd-card"><p className="bd-sub font-bold">Despachos Mes</p><p className="mt-1 text-3xl font-black text-[#030303]">{orders.length}</p></div>
      </div>

      {disc.length > 0 && (
        <div className="mb-6 space-y-3">
          {disc.map((o) => (
            <div key={o.id} className="rounded-3xl border-2 border-red-500 bg-red-50 p-5 shadow-lg space-y-3">
              <div className="flex items-start gap-3">
                <ShieldAlert className="h-6 w-6 shrink-0 text-red-600" />
                <div><h2 className="text-base font-extrabold text-red-900">CANDADO ANTI-FUGA — {o.order_code}</h2><p className="text-sm text-red-800">Registraste <strong>{o.package_count}</strong> pedido(s), motorizado reportó diferencia:</p></div>
              </div>
              <div className="flex flex-wrap gap-3">
                <button type="button" onClick={() => void run(async () => { await postJson(`/api/orders/${o.id}/discrepancy-resolve`, { resolution: 'confirm_one' }); await loadOrders(); })} className="bd-btn-no px-4 py-2.5">Confirmar solo 1</button>
                <button type="button" onClick={() => void run(async () => { await postJson(`/api/orders/${o.id}/discrepancy-resolve`, { resolution: 'confirm_original' }); await loadOrders(); })} className="bd-btn-dark">Ratificar {o.package_count}</button>
              </div>
            </div>
          ))}
        </div>
      )}

      <div id="despachos-comercio" className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <form id="sede-gps" onSubmit={(e) => { e.preventDefault(); setSaving(true); void run(async () => { const r = await postJson<{ merchant: MerchantInfo }>('/api/merchant/profile', f, 'PATCH'); setMerchant(r.merchant); setMsg('Sede y Pago Móvil guardados.'); }).finally(() => setSaving(false)); }} className="lg:col-span-5 bd-card space-y-3 h-fit">
          <div className="bd-row"><h2 className="bd-h2 bd-in"><Store className="h-4 w-4 text-[#0056A4]" /> Sede GPS & Pago</h2>{merchant.is_profile_complete && <CheckCircle2 className="h-4 w-4 text-emerald-600" />}</div>
          <div className="grid grid-cols-2 gap-2">{inp('businessName', 'Nombre comercial')}{inp('category', 'Rubro')}</div>
          {inp('writtenAddress', 'Dirección exacta')}
          <LogisticsMap markers={[{ id: 'm', lat: f.latitude, lng: f.longitude, type: 'pickup', label: f.businessName || 'Local' }]} pickMode="pickup" onPickLocation={(a, b) => setF((p) => ({ ...p, latitude: a, longitude: b }))} className="h-48 w-full rounded-2xl" />
          <p className="text-[11px] text-[#404040] bd-in"><MapPin className="h-3.5 w-3.5 text-[#0056A4]" /> {f.latitude.toFixed(5)}, {f.longitude.toFixed(5)}</p>
          {inp('mapLink', 'Google Maps (opcional)', 'url', false)}
          <div className="border-t pt-3 space-y-2">
            <p className="text-xs font-bold text-[#0056A4]">Pago Móvil / Transferencia</p>
            <div className="grid grid-cols-2 gap-2">{inp('pagoMovilBank', 'Banco')}{inp('pagoMovilPhone', 'Tel. Pago Móvil', 'tel')}</div>
            {inp('pagoMovilDoc', 'Cédula o RIF')}{inp('bankTransferInfo', 'Cuenta / Zelle (opcional)', 'text', false)}
          </div>
          {msg && <div className="bd-info">{msg}</div>}
          <button type="submit" disabled={saving} className="bd-btn-dark w-full">{saving ? 'Guardando...' : 'Guardar Sede'}</button>
        </form>

        <div className="lg:col-span-7 bd-card space-y-4 h-fit">
          <div className="bd-row"><h2 className="bd-h2 bd-in"><PackageCheck className="h-4 w-4 text-[#0056A4]" /> Despachos Zero-Touch</h2><span className="bd-sub">En vivo</span></div>
          {orders.length === 0 ? <div className="bd-box border-dashed p-8 text-center bd-sub">Sin despachos. Usa el botón flotante Bot Domicilio.</div> : (
            <div className="space-y-3">
              {orders.map((o) => (
                <div key={o.id} className="bd-box space-y-2">
                  <div className="bd-row flex-wrap">
                    <div className="bd-in"><span className="text-xs font-black text-[#0056A4]">{o.order_code}</span><span className="rounded-lg bg-neutral-100 px-2 py-0.5 text-[11px] font-bold">{o.package_count} paq.</span></div>
                    <span className="bd-pill">{o.status.replace(/_/g, ' ')}</span>
                  </div>
                  <p className="text-xs"><strong>{o.customer_name}</strong> • {o.delivery_address || o.delivery_address_masked}</p>
                  {o.discrepancy_note && <p className="text-xs text-amber-700 bg-amber-50 rounded-xl p-2 bd-in"><AlertTriangle className="h-3.5 w-3.5 shrink-0" /> {o.discrepancy_note}</p>}
                  <div className="bd-row flex-wrap pt-1">
                    <span className="text-xs font-bold">${o.total_delivery_fee.toFixed(2)} ({o.distance_km} km)</span>
                    <div className="flex flex-wrap gap-2">
                      {o.payment_proof_path && <button type="button" onClick={() => void run(async () => setProofUrl((await postJson<{ signedUrl: string }>('/api/storage/signed-url', { bucket: 'payment-proofs', path: o.payment_proof_path })).signedUrl))} className="bd-in rounded-xl border px-2.5 py-1.5 text-[11px] font-bold"><Eye className="h-3.5 w-3.5 text-[#0056A4]" /> Comprobante</button>}
                      {o.status === 'pending_payment_review' && <button type="button" onClick={() => void run(async () => { await postJson(`/api/orders/${o.id}/verify-payment`); await loadOrders(); })} className="bd-btn py-1.5 px-3 text-[11px]">Aprobar Pago</button>}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {proofUrl && (
        <div className="bd-modal">
          <div className="max-w-md w-full rounded-3xl bg-white p-5 space-y-3">
            <div className="bd-row"><span className="text-xs font-bold text-[#0056A4] bd-in"><Lock className="h-3.5 w-3.5" /> URL Firmada (60s)</span><button type="button" onClick={() => setProofUrl(null)} className="bd-sub font-bold">Cerrar</button></div>
            <img src={proofUrl} alt="Comprobante" className="max-h-96 w-full rounded-2xl object-contain bg-neutral-100" />
          </div>
        </div>
      )}

      <MerchantBotWidget enabled={botOn} merchantName={merchant.business_name} merchantLat={f.latitude} merchantLng={f.longitude} onOrderDispatched={() => void loadOrders()} />
    </DashboardShell>
  );
}
