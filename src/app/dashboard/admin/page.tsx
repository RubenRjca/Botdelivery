'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Activity, AlertTriangle, Bike, CheckCircle2, CloudRain, Eye, Lock, RefreshCw, Settings, ShieldAlert, ShieldCheck, Store, Wallet } from 'lucide-react';
import { apiFetch, authBoot, postJson } from '@/lib/client/api-fetch';
import { getRealtimeClient } from '@/lib/supabase/client';
import { DashboardShell } from '@/components/layout/DashboardShell';
import { IdleSessionGuard } from '@/components/security/IdleSessionGuard';
import { LogisticsMap, MapMarkerPoint } from '@/components/maps/LogisticsMap';
import type { OrderView, ProfileSummary, TariffConfig, TariffZone } from '@/lib/types';

interface Overview {
  metrics: { activeOrdersCount: number; deliveredOrdersCount: number; discrepancyCount: number; totalGross: number; totalPlatform40: number; totalCourier60: number; activeCouriersCount: number; pendingKycCount: number; pendingMerchantsCount: number; };
  config: TariffConfig; zones: TariffZone[];
  couriers: Array<{ id: string; cedula_masked: string; vehicle_brand_model: string; vehicle_year: number; vehicle_plate: string; doc_cedula_path: string | null; doc_license_path: string | null; doc_insurance_path: string | null; doc_selfie_path: string | null; kyc_status: string; availability: string; current_lat: number | null; current_lng: number | null; mora_blocked: boolean; profiles?: { full_name: string }; }>;
  merchants: Array<{ id: string; business_name: string; category: string; written_address: string | null; is_profile_complete: boolean; is_approved: boolean; total_dispatches: number; }>;
  orders: OrderView[];
  settlements: Array<{ id: string; settlement_date: string; orders_count: number; platform_due_40: number; payment_reference: string | null; proof_path: string | null; status: string; couriers?: { vehicle_plate: string; profiles?: { full_name: string } }; }>;
  auditLogs: Array<{ id: number; created_at: string; actor_role: string | null; action: string; entity_type: string; ip_address: string | null; }>;
}

export default function AdminDashboardPage() {
  const router = useRouter();
  const [profile, setProfile] = useState<ProfileSummary | null>(null);
  const [rtToken, setRtToken] = useState<string | null>(null);
  const [data, setData] = useState<Overview | null>(null);
  const [tab, setTab] = useState<'radar' | 'tariffs' | 'users' | 'settlements' | 'audit'>('radar');
  const [loading, setLoading] = useState(true);
  const [msg, setMsg] = useState('');
  const [preview, setPreview] = useState<{ title: string; url: string } | null>(null);
  const [cfg, setCfg] = useState({ base: '1.5', km: '0.5', bcv: '45', rain: false, rainM: '1.35', mode: 'gps_proximity' as 'gps_proximity' | 'rotative_turns', zName: '', zFee: '2.0', zLat: '10.491', zLng: '-66.902' });

  const loadOverview = useCallback(async () => {
    const r = await apiFetch<Overview>('/api/admin/overview'); setData(r);
    if (r.config) setCfg((p) => ({ ...p, base: String(r.config.base_fee), km: String(r.config.per_km_fee), bcv: String(r.config.bcv_rate), rain: r.config.rain_mode_active, rainM: String(r.config.rain_multiplier), mode: r.config.assignment_mode }));
  }, []);

  const bootstrap = useCallback(async () => {
    try {
      const me = await authBoot<{ authenticated: boolean; csrfToken: string; realtimeToken?: string; user: ProfileSummary }>('admin', router);
      if (!me) return;
      setProfile(me.user); setRtToken(me.realtimeToken ?? null); await loadOverview();
    } catch { router.replace('/acceso?mode=login'); } finally { setLoading(false); }
  }, [router, loadOverview]);

  useEffect(() => { void bootstrap(); }, [bootstrap]);

  useEffect(() => {
    if (!rtToken || !profile) return;
    const c = getRealtimeClient(rtToken); if (!c) return;
    const ch = c.channel('adm-tower').on('postgres_changes', { event: '*', schema: 'public', table: 'orders' }, () => void loadOverview()).on('postgres_changes', { event: '*', schema: 'public', table: 'couriers' }, () => void loadOverview()).subscribe();
    return () => { void c.removeChannel(ch); };
  }, [rtToken, profile, loadOverview]);

  const run = async (fn: () => Promise<void>, okMsg?: string) => {
    setMsg(''); try { await fn(); if (okMsg) setMsg(okMsg); await loadOverview(); } catch (ex) { setMsg(ex instanceof Error ? ex.message : 'Error'); }
  };

  const openSigned = async (bucket: 'kyc-documents' | 'payment-proofs', path: string, title: string) => {
    try { setPreview({ title, url: (await postJson<{ signedUrl: string }>('/api/storage/signed-url', { bucket, path })).signedUrl }); }
    catch (ex) { setMsg(ex instanceof Error ? ex.message : 'Error'); }
  };

  const markers: MapMarkerPoint[] = useMemo(() => {
    if (!data) return [];
    const pts: MapMarkerPoint[] = [];
    data.couriers.forEach((c) => { if (c.current_lat != null && c.current_lng != null) pts.push({ id: `c-${c.id}`, lat: c.current_lat, lng: c.current_lng, type: c.availability === 'disponible' ? 'courier_available' : c.availability === 'en_ruta' ? 'courier_route' : 'courier_busy', label: c.profiles?.full_name || c.vehicle_plate, sublabel: c.availability }); });
    data.orders.filter((o) => o.status !== 'delivered' && o.status !== 'cancelled').forEach((o) => {
      pts.push({ id: `p-${o.id}`, lat: o.pickup_lat, lng: o.pickup_lng, type: 'pickup', label: `${o.order_code} (${o.pickup_name})`, sublabel: o.status }, { id: `d-${o.id}`, lat: o.delivery_lat, lng: o.delivery_lng, type: 'delivery', label: `Entrega ${o.order_code}`, sublabel: o.delivery_address_masked });
    });
    return pts;
  }, [data]);

  if (loading || !profile || !data) return <div className="bd-load bg-[#030303] text-white">Inicializando Torre...</div>;

  return (
    <DashboardShell profile={profile} roleLabel="Torre de Control Admin" onProfileRefresh={bootstrap}>
      <IdleSessionGuard role="Administrador" timeoutMinutes={15} />
      <div className="mb-6 bd-hero sm:p-6 shadow-xl space-y-5">
        <div className="bd-row flex-wrap">
          <div><span className="text-[11px] font-bold uppercase tracking-widest text-blue-300">Torre de Control • TV & Desktop</span><h1 className="text-2xl font-extrabold">Bot Domicilio 1.0</h1></div>
          <div className="flex flex-wrap gap-2.5">
            <button type="button" onClick={() => void run(async () => { const r = await postJson<{ reassignedCount: number }>('/api/dispatch/check-timeouts'); setMsg(`Reasignadas: ${r.reassignedCount}`); })} className="bd-in rounded-xl border border-neutral-700 bg-[#262626] px-3.5 py-2 text-xs font-bold"><RefreshCw className="h-3.5 w-3.5 text-[#0056A4]" /> Relojes</button>
            <span className={`rounded-xl px-3 py-2 text-xs font-extrabold ${data.config?.rain_mode_active ? 'bg-amber-500/20 text-amber-300 border border-amber-400/40' : 'bg-[#262626] text-neutral-300'}`}>{data.config?.rain_mode_active ? '🌧️ BOT RAIN' : 'Normal'}</span>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {[['Activos', data.metrics.activeOrdersCount, 'text-white'], ['Flota', data.metrics.activeCouriersCount, 'text-emerald-400'], ['Comisión 40%', `$${data.metrics.totalPlatform40.toFixed(2)}`, 'text-[#4DA3FF]'], ['Pendientes', data.metrics.pendingKycCount + data.metrics.pendingMerchantsCount, 'text-amber-400']].map(([k, v, cls]) => (
            <div key={String(k)} className="rounded-2xl bg-[#262626] p-4 border border-neutral-800"><p className="text-xs text-neutral-400">{k}</p><p className={`mt-1 text-2xl font-black ${cls}`}>{v}</p></div>
          ))}
        </div>
      </div>

      <div className="mb-5 flex flex-wrap gap-2">
        {[{ id: 'radar', l: 'Radar', i: Activity }, { id: 'tariffs', l: 'Tarifas & Lluvia', i: Settings }, { id: 'users', l: 'KYC & Comercios', i: ShieldCheck }, { id: 'settlements', l: '60/40', i: Wallet }, { id: 'audit', l: 'Auditoría', i: Lock }].map((t) => (
          <button key={t.id} type="button" onClick={() => setTab(t.id as typeof tab)} className={`bd-in rounded-2xl px-4 py-2.5 text-xs font-extrabold ${tab === t.id ? 'bg-[#0056A4] text-white shadow-md' : 'bg-white border text-[#404040]'}`}><t.i className="h-4 w-4" /> {t.l}</button>
        ))}
      </div>

      {msg && <div className="mb-4 bd-info">{msg}</div>}

      {tab === 'radar' && (
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
          <div className="xl:col-span-7 bd-card p-4"><h2 className="mb-3 bd-h2">Mapa Global</h2><LogisticsMap markers={markers} dark className="h-[460px] w-full rounded-2xl" /></div>
          <div className="xl:col-span-5 bd-card space-y-3">
            <h2 className="bd-h2">Órdenes & Anti-Fuga</h2>
            <div className="space-y-2.5 max-h-[460px] overflow-y-auto pr-1">
              {data.orders.map((o) => (
                <div key={o.id} className={`rounded-2xl border p-3.5 text-xs space-y-1 ${o.discrepancy_reported ? 'border-red-400 bg-red-50' : 'bg-white'}`}>
                  <div className="bd-row"><span className="font-black text-[#0056A4]">{o.order_code}</span><span className="bd-pill">{o.status.replace(/_/g, ' ')}</span></div>
                  <p className="font-bold text-[#030303]">{o.pickup_name} → {o.customer_name} ({o.package_count})</p>
                  <p className="text-[#404040]">${o.total_delivery_fee.toFixed(2)} • 60%: ${o.courier_share.toFixed(2)} • 40%: ${o.platform_share.toFixed(2)}</p>
                  {o.discrepancy_note && <p className="text-red-700 font-semibold bd-in"><AlertTriangle className="h-3.5 w-3.5" /> {o.discrepancy_note}</p>}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {tab === 'tariffs' && (
        <div className="bd-grid2 gap-6">
          <form onSubmit={(e) => { e.preventDefault(); void run(() => postJson('/api/admin/tariffs', { base_fee: +cfg.base, per_km_fee: +cfg.km, bcv_rate: +cfg.bcv, rain_mode_active: cfg.rain, rain_multiplier: +cfg.rainM, assignment_mode: cfg.mode }, 'PATCH'), 'Tarifas actualizadas.'); }} className="bd-card p-6 space-y-4">
            <h2 className="text-base font-extrabold text-[#030303]">Tarifas & Asignación</h2>
            <div className="grid grid-cols-2 gap-3">
              {[['Base USD', 'base', '0.05'], ['Por KM USD', 'km', '0.05'], ['Tasa Bs/USD', 'bcv', '0.1']].map(([l, k, s]) => (
                <div key={k}><label className="block text-xs font-bold mb-1">{l}</label><input type="number" step={s} value={String(cfg[k as keyof typeof cfg])} onChange={(e) => setCfg((p) => ({ ...p, [k]: e.target.value }))} className="bd-inp" /></div>
              ))}
              <div><label className="block text-xs font-bold mb-1">Asignación</label><select value={cfg.mode} onChange={(e) => setCfg((p) => ({ ...p, mode: e.target.value as 'gps_proximity' | 'rotative_turns' }))} className="bd-inp"><option value="gps_proximity">Cercanía GPS</option><option value="rotative_turns">Turnos</option></select></div>
            </div>
            <div className="bd-box border-[#0056A4]/25 bg-[#0056A4]/5 space-y-3">
              <label className="bd-row cursor-pointer text-sm font-extrabold"><span className="bd-in"><CloudRain className="h-4 w-4 text-[#0056A4]" /> Bot Rain (100% motorizado)</span><input type="checkbox" checked={cfg.rain} onChange={(e) => setCfg((p) => ({ ...p, rain: e.target.checked }))} className="h-5 w-5" /></label>
              <input type="number" step="0.05" min="1" max="3" value={cfg.rainM} onChange={(e) => setCfg((p) => ({ ...p, rainM: e.target.value }))} className="bd-inp" />
            </div>
            <button type="submit" className="bd-btn w-full text-sm">Guardar Reglas</button>
          </form>

          <div className="bd-card p-6 space-y-4">
            <h2 className="text-base font-extrabold text-[#030303]">Zonas Fijas</h2>
            <div className="space-y-2 max-h-56 overflow-y-auto">
              {data.zones.map((z) => (
                <div key={z.id} className="bd-row rounded-xl border px-3.5 py-2.5 text-xs">
                  <div><p className="font-bold">{z.name}</p><p className="text-[#404040]">${Number(z.fixed_fee).toFixed(2)} • {z.radius_km} km</p></div>
                  <button type="button" onClick={() => void run(() => postJson('/api/admin/tariffs', { action: 'toggle_zone', zoneId: z.id, isActive: !z.is_active }))} className={`rounded-lg px-2.5 py-1 font-bold ${z.is_active ? 'bg-emerald-100 text-emerald-800' : 'bg-neutral-200 text-neutral-600'}`}>{z.is_active ? 'Activa' : 'Inactiva'}</button>
                </div>
              ))}
            </div>
            <form onSubmit={(e) => { e.preventDefault(); void run(async () => { await postJson('/api/admin/tariffs', { action: 'create_zone', name: cfg.zName, fixed_fee: +cfg.zFee, center_lat: +cfg.zLat, center_lng: +cfg.zLng, radius_km: 2.5 }); setCfg((p) => ({ ...p, zName: '' })); }); }} className="border-t pt-4 space-y-2.5">
              <p className="text-xs font-bold text-[#0056A4]">Nueva Zona</p>
              <div className="grid grid-cols-2 gap-2">
                {[['Sector', 'zName', 'text', undefined], ['USD', 'zFee', 'number', '0.1'], ['Lat', 'zLat', 'number', '0.0001'], ['Lng', 'zLng', 'number', '0.0001']].map(([ph, k, tp, st]) => (
                  <input key={String(k)} type={tp} step={st} required placeholder={ph} value={String(cfg[k as keyof typeof cfg])} onChange={(e) => setCfg((p) => ({ ...p, [k as string]: e.target.value }))} className="bd-inp-sm" />
                ))}
              </div>
              <button type="submit" className="bd-btn-dark w-full">Crear Zona</button>
            </form>
          </div>
        </div>
      )}

      {tab === 'users' && (
        <div className="bd-grid2 gap-6">
          <div className="bd-card space-y-3">
            <h2 className="bd-h2 bd-in"><Bike className="h-4 w-4 text-[#0056A4]" /> Motorizados</h2>
            {data.couriers.map((c) => (
              <div key={c.id} className="bd-box space-y-2.5 text-xs">
                <div className="bd-row"><div><p className="font-extrabold">{c.profiles?.full_name}</p><p className="text-[#404040]">{c.vehicle_brand_model} ({c.vehicle_year}) • {c.vehicle_plate} • {c.cedula_masked}</p></div><span className="bd-pill h-fit">{c.kyc_status}</span></div>
                <div className="flex flex-wrap gap-1.5">
                  {[['Cédula', c.doc_cedula_path], ['Licencia', c.doc_license_path], ['Seguro', c.doc_insurance_path], ['Selfie', c.doc_selfie_path]].map(([l, p]) => p ? <button key={String(l)} type="button" onClick={() => void openSigned('kyc-documents', String(p), `${l} (60s)`)} className="bd-in rounded-lg border px-2 py-1 text-[11px] font-semibold"><Eye className="h-3 w-3 text-[#0056A4]" /> {l}</button> : null)}
                </div>
                <div className="flex flex-wrap gap-2">
                  {c.kyc_status !== 'active' ? <button type="button" onClick={() => void run(() => postJson('/api/admin/users/moderate', { action: 'approve_courier', targetId: c.id }), 'Acción auditada.')} className="bd-btn-ok">Aprobar</button> : <button type="button" onClick={() => void run(() => postJson('/api/admin/users/moderate', { action: 'suspend_courier', targetId: c.id }), 'Acción auditada.')} className="bd-btn-no">Suspender</button>}
                  <button type="button" onClick={() => void run(() => postJson('/api/admin/users/moderate', { action: c.mora_blocked ? 'unblock_mora_courier' : 'block_mora_courier', targetId: c.id }), 'Acción auditada.')} className="rounded-xl border px-3 py-1.5 font-bold">{c.mora_blocked ? 'Quitar Mora' : 'Bloquear Mora'}</button>
                </div>
              </div>
            ))}
          </div>

          <div className="bd-card space-y-3">
            <h2 className="bd-h2 bd-in"><Store className="h-4 w-4 text-[#0056A4]" /> Comercios Aliados</h2>
            {data.merchants.map((m) => (
              <div key={m.id} className="bd-box space-y-2 text-xs">
                <div className="bd-row"><div><p className="font-extrabold">{m.business_name}</p><p className="text-[#404040]">{m.category} • {m.written_address || 'Sin dirección'}</p></div><span className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase h-fit ${m.is_approved ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'}`}>{m.is_approved ? 'Aprobado' : 'Pendiente'}</span></div>
                <div className="bd-row pt-1">
                  <span className="text-[11px] text-[#404040]">Perfil: {m.is_profile_complete ? 'Sí' : 'No'} • {m.total_dispatches} env.</span>
                  {!m.is_approved ? <button type="button" onClick={() => void run(() => postJson('/api/admin/users/moderate', { action: 'approve_merchant', targetId: m.id }), 'Acción auditada.')} className="bd-btn py-1.5 px-3">Dar Alta</button> : <button type="button" onClick={() => void run(() => postJson('/api/admin/users/moderate', { action: 'suspend_merchant', targetId: m.id }), 'Acción auditada.')} className="rounded-xl border border-red-300 px-3 py-1.5 font-bold text-red-700">Suspender</button>}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'settlements' && (
        <div className="bd-card p-6 space-y-3">
          <h2 className="bd-h2">Conciliación 60/40</h2>
          {data.settlements.length === 0 ? <p className="bd-sub">Sin liquidaciones.</p> : data.settlements.map((s) => (
            <div key={s.id} className="bd-box bd-row flex-wrap text-xs">
              <div><p className="font-extrabold">{s.couriers?.profiles?.full_name || 'Motorizado'} ({s.couriers?.vehicle_plate}) • {s.settlement_date}</p><p className="text-[#404040]">{s.orders_count} ent. • 40%: <strong className="text-[#0056A4]">${Number(s.platform_due_40).toFixed(2)}</strong> • Ref: {s.payment_reference || 'N/A'}</p></div>
              <div className="flex items-center gap-2">
                <span className="rounded-full bg-neutral-100 px-2.5 py-1 font-bold uppercase">{s.status}</span>
                {s.proof_path && <button type="button" onClick={() => void openSigned('payment-proofs', s.proof_path!, 'Comprobante 40% (60s)')} className="bd-in rounded-xl border px-3 py-1.5 font-bold"><Eye className="h-3.5 w-3.5 text-[#0056A4]" /> Ver</button>}
                {s.status !== 'approved' && <button type="button" onClick={() => void run(() => postJson('/api/admin/users/moderate', { action: 'approve_settlement', targetId: s.id }), 'Acción auditada.')} className="bd-btn-ok"><CheckCircle2 className="h-3.5 w-3.5" /> Conciliar</button>}
              </div>
            </div>
          ))}
        </div>
      )}

      {tab === 'audit' && (
        <div className="rounded-3xl bg-[#030303] p-6 text-white shadow-xl space-y-4">
          <div className="bd-row"><h2 className="text-sm font-extrabold bd-in"><ShieldAlert className="h-4 w-4 text-[#0056A4]" /> Auditoría Inmutable</h2><span className="text-[11px] text-neutral-400">Append-Only</span></div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-neutral-800 text-neutral-400"><tr><th className="py-2 pr-3">Fecha</th><th className="py-2 pr-3">Rol</th><th className="py-2 pr-3">Acción</th><th className="py-2 pr-3">Entidad</th><th className="py-2">IP</th></tr></thead>
              <tbody className="divide-y divide-neutral-800">
                {data.auditLogs.map((l) => (
                  <tr key={l.id} className="text-neutral-300"><td className="py-2 pr-3 font-mono text-[11px]">{new Date(l.created_at).toLocaleString('es-VE')}</td><td className="py-2 pr-3 uppercase font-bold text-blue-300">{l.actor_role || 'sistema'}</td><td className="py-2 pr-3 font-semibold text-white">{l.action}</td><td className="py-2 pr-3 text-neutral-400">{l.entity_type}</td><td className="py-2 font-mono text-[11px] text-neutral-500">{l.ip_address || '-'}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {preview && (
        <div className="bd-modal">
          <div className="w-full max-w-lg rounded-3xl bg-white p-5 space-y-3">
            <div className="bd-row"><p className="text-xs font-extrabold text-[#0056A4] bd-in"><Lock className="h-3.5 w-3.5" /> {preview.title}</p><button type="button" onClick={() => setPreview(null)} className="bd-sub font-bold">Cerrar</button></div>
            <img src={preview.url} alt={preview.title} className="max-h-[70vh] w-full rounded-2xl bg-neutral-100 object-contain" />
          </div>
        </div>
      )}
    </DashboardShell>
  );
}
