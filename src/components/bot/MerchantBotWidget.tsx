'use client';

import { useEffect, useRef, useState } from 'react';
import { CheckCircle2, MapPin, Minus, Plus, Send, Sparkles, X } from 'lucide-react';
import { postJson } from '@/lib/client/api-fetch';

interface StopDraft { customerName: string; customerPhone: string; deliveryAddress: string; deliveryLat: number; deliveryLng: number; deliveryNotes: string; }

const SECTORS = [
  { label: 'Centro / Casco', lat: 10.491, lng: -66.902 },
  { label: 'Zona Este (Chacao)', lat: 10.496, lng: -66.852 },
  { label: 'Zona Oeste (Catia)', lat: 10.489, lng: -66.935 },
  { label: 'Sureste (Las Mercedes)', lat: 10.478, lng: -66.86 },
];

const emptyStop = (lat: number, lng: number): StopDraft => ({
  customerName: '', customerPhone: '', deliveryAddress: '', deliveryLat: +(lat + 0.008).toFixed(5), deliveryLng: +(lng + 0.008).toFixed(5), deliveryNotes: '',
});

export function MerchantBotWidget({ enabled, merchantName, merchantLat, merchantLng, onOrderDispatched }: { enabled: boolean; merchantName: string; merchantLat: number; merchantLng: number; onOrderDispatched: () => void }) {
  const [expanded, setExpanded] = useState(false);
  const [open, setOpen] = useState(false);
  const widgetRef = useRef<HTMLDivElement>(null);
  const [step, setStep] = useState<1 | 2 | 3 | 4 | 5>(1);
  const [count, setCount] = useState(1);
  const [custom, setCustom] = useState(false);
  const [details, setDetails] = useState(true);
  const [stops, setStops] = useState<StopDraft[]>([emptyStop(merchantLat, merchantLng)]);
  const [noteAddr, setNoteAddr] = useState('');
  const [noteInst, setNoteInst] = useState('');
  const [secIdx, setSecIdx] = useState(0);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [okInfo, setOkInfo] = useState<{ orderCode: string; offersSent: number; totalFee: number } | null>(null);

  const reset = () => {
    setStep(1); setCount(1); setCustom(false); setDetails(true);
    setStops([emptyStop(merchantLat, merchantLng)]); setNoteAddr(''); setNoteInst(''); setErr(''); setOkInfo(null);
  };

  const selectCount = (n: number) => {
    const safe = Math.max(1, Math.min(20, n));
    setCount(safe); setStops(Array.from({ length: safe }, () => emptyStop(merchantLat, merchantLng))); setStep(3);
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setErr(''); setBusy(true);
    try {
      const payload = details
        ? { sourceType: 'merchant_bot', serviceRoute: 'comida_rapida', packageCount: count, deliveryAddress: stops[0].deliveryAddress, deliveryLat: stops[0].deliveryLat, deliveryLng: stops[0].deliveryLng, deliveryNotes: stops[0].deliveryNotes || undefined, stops: stops.map((s) => ({ ...s, deliveryNotes: s.deliveryNotes || undefined })) }
        : { sourceType: 'merchant_bot', serviceRoute: 'comida_rapida', packageCount: count, deliveryAddress: noteAddr || SECTORS[secIdx].label, deliveryLat: SECTORS[secIdx].lat, deliveryLng: SECTORS[secIdx].lng, deliveryNotes: noteInst };
      const r = await postJson<{ orderCode: string; offersSent: number; quote: { totalDeliveryFee: number } }>('/api/orders/create', payload);
      setOkInfo({ orderCode: r.orderCode, offersSent: r.offersSent, totalFee: r.quote.totalDeliveryFee }); setStep(5); onOrderDispatched();
    } catch (ex) { setErr(ex instanceof Error ? ex.message : 'Error'); } finally { setBusy(false); }
  };

  useEffect(() => {
    if (!expanded || open) return;
    const handleOutsidePointer = (e: PointerEvent) => {
      if (widgetRef.current && !widgetRef.current.contains(e.target as Node)) {
        if (!enabled) return;
        reset();
        setExpanded(false);
        setOpen(true);
      }
    };
    document.addEventListener('pointerdown', handleOutsidePointer);
    return () => document.removeEventListener('pointerdown', handleOutsidePointer);
  }, [expanded, open, enabled]);

  const handleBotButtonClick = () => {
    if (!enabled) return;
    if (open) {
      setOpen(false);
      setExpanded(false);
      return;
    }
    if (!expanded) {
      setExpanded(true);
    } else {
      setExpanded(false);
    }
  };

  const displayName = merchantName?.trim() || 'Comercio';

  return (
    <>
      <div
        ref={widgetRef}
        className="fixed bottom-20 right-4 z-50 flex items-center gap-2 md:bottom-6 md:right-6"
      >
        {expanded && !open && (
          <button
            type="button"
            onClick={() => {
              if (!enabled) return;
              reset();
              setExpanded(false);
              setOpen(true);
            }}
            className="touch-manipulation rounded-2xl border border-[#0056A4]/30 bg-[#030303] px-4 py-2.5 text-left text-xs font-bold text-white shadow-2xl transition-all duration-200 hover:bg-[#0056A4]"
          >
            Hola {displayName} ¿Comenzamos un Chat?
          </button>
        )}

        <button
          type="button"
          onClick={handleBotButtonClick}
          disabled={!enabled}
          aria-label={enabled ? 'Asistente Bot Domicilio' : 'Bot Bloqueado'}
          className={`touch-manipulation select-none flex h-14 w-14 items-center justify-center rounded-full border-2 shadow-2xl transition-all duration-200 ${
            enabled
              ? 'animate-bot-float border-[#0056A4] bg-[#030303] text-white hover:bg-[#0056A4]'
              : 'border-neutral-300 bg-neutral-200 text-neutral-500 opacity-75 cursor-not-allowed'
          }`}
        >
          <img
            src="/brand/isotipo.png"
            alt="Bot Domicilio"
            draggable={false}
            className="pointer-events-none h-10 w-10 rounded-full bg-white p-1 object-contain select-none"
          />
        </button>
      </div>

      {open && (
        <div className="bd-modal items-end sm:items-center sm:p-4 backdrop-blur-sm">
          <div className="flex max-h-[90vh] w-full max-w-xl flex-col overflow-hidden rounded-t-3xl border border-[#0056A4]/30 bg-white shadow-2xl sm:rounded-3xl">
            <div className="bd-row bg-[#030303] px-5 py-4 text-white">
              <div className="flex items-center gap-3">
                <img src="/brand/isotipo.png" alt="Bot" className="h-11 w-11 rounded-2xl bg-white p-1 object-contain" />
                <div><h3 className="text-sm font-bold">Bot Domicilio — {merchantName}</h3><p className="text-xs text-neutral-400">Paso {Math.min(step, 4)} de 4</p></div>
              </div>
              <button type="button" onClick={() => setOpen(false)} className="p-1.5 text-neutral-400 hover:text-white"><X className="h-5 w-5" /></button>
            </div>

            <div className="overflow-y-auto p-5 sm:p-6">
              {step === 1 && (
                <div className="space-y-5 text-center py-4">
                  <img src="/brand/isotipo.png" alt="Bot" className="mx-auto h-20 w-20 rounded-3xl bg-[#0056A4]/10 p-2 object-contain" />
                  <h4 className="text-xl font-extrabold text-[#030303]">¿Requiere un motorizado?</h4>
                  <div className="grid grid-cols-2 gap-3 pt-2">
                    <button type="button" onClick={() => setStep(2)} className="bd-btn py-4 text-base">Sí, solicitar</button>
                    <button type="button" onClick={() => setOpen(false)} className="rounded-2xl border bg-neutral-50 py-4 text-base font-semibold">No</button>
                  </div>
                </div>
              )}

              {step === 2 && (
                <div className="space-y-5 py-2 text-center">
                  <h4 className="text-xl font-extrabold text-[#030303]">¿Cuántos pedidos enviará?</h4>
                  <p className="bd-sub">Activa el Candado Anti-Fuga al retirar en tu local.</p>
                  {!custom ? (
                    <div className="grid grid-cols-3 gap-3">
                      {[1, 2, 3, 4, 5].map((n) => <button key={n} type="button" onClick={() => selectCount(n)} className="rounded-2xl border-2 py-5 text-2xl font-black hover:border-[#0056A4] hover:bg-[#0056A4] hover:text-white">{n}</button>)}
                      <button type="button" onClick={() => setCustom(true)} className="rounded-2xl border-2 border-dashed border-[#0056A4] bg-[#0056A4]/5 py-5 text-2xl font-black text-[#0056A4]">+</button>
                    </div>
                  ) : (
                    <div className="bd-box space-y-4">
                      <div className="flex items-center justify-center gap-5">
                        <button type="button" onClick={() => setCount((c) => Math.max(1, c - 1))} className="rounded-xl border p-3"><Minus className="h-5 w-5" /></button>
                        <span className="text-4xl font-black text-[#0056A4]">{count}</span>
                        <button type="button" onClick={() => setCount((c) => Math.min(20, c + 1))} className="rounded-xl border p-3"><Plus className="h-5 w-5" /></button>
                      </div>
                      <button type="button" onClick={() => selectCount(count)} className="bd-btn w-full">Continuar con {count}</button>
                    </div>
                  )}
                </div>
              )}

              {step === 3 && (
                <div className="space-y-5 py-3 text-center">
                  <span className="rounded-full bg-[#0056A4]/10 px-3 py-1 text-xs font-bold text-[#0056A4]">{count} {count === 1 ? 'pedido' : 'pedidos'}</span>
                  <h4 className="text-xl font-extrabold text-[#030303]">¿Agregar datos aquí o indicarlos en nota?</h4>
                  <div className="bd-grid2 text-left">
                    <button type="button" onClick={() => { setDetails(true); setStep(4); }} className="rounded-2xl bg-[#0056A4] p-4 text-white"><span className="block font-bold">Sí, agregar aquí</span><span className="text-xs text-blue-100">Bloques #1{count > 1 ? `..#${count}` : ''} + WhatsApp.</span></button>
                    <button type="button" onClick={() => { setDetails(false); setStep(4); }} className="bd-box border-2 bg-neutral-50 text-left"><span className="block font-bold">No, en nota</span><span className="bd-sub">Nota rápida para el motorizado.</span></button>
                  </div>
                </div>
              )}

              {step === 4 && (
                <form onSubmit={submit} className="space-y-4">
                  {err && <div className="rounded-xl bg-red-50 border border-red-200 p-3 text-xs text-red-700">{err}</div>}
                  {details ? (
                    <div className="space-y-4">
                      {stops.map((st, i) => (
                        <div key={i} className="bd-box bg-neutral-50 space-y-2.5">
                          <div className="bd-row">
                            <span className="rounded-lg bg-[#0056A4] px-2.5 py-1 text-xs font-bold text-white">Pedido #{i + 1}</span>
                            <select value="" onChange={(e) => { const p = SECTORS[Number(e.target.value)]; if (p) setStops((prev) => prev.map((it, idx) => idx === i ? { ...it, deliveryLat: p.lat, deliveryLng: p.lng } : it)); }} className="bd-inp-sm w-auto">
                              <option value="">Sector GPS...</option>
                              {SECTORS.map((p, pi) => <option key={p.label} value={pi}>{p.label}</option>)}
                            </select>
                          </div>
                          <div className="bd-grid2">
                            <input type="text" required placeholder="Nombre" value={st.customerName} onChange={(e) => setStops((p) => p.map((it, idx) => idx === i ? { ...it, customerName: e.target.value } : it))} className="bd-inp" />
                            <input type="tel" required placeholder="WhatsApp" value={st.customerPhone} onChange={(e) => setStops((p) => p.map((it, idx) => idx === i ? { ...it, customerPhone: e.target.value } : it))} className="bd-inp" />
                          </div>
                          <input type="text" required placeholder="Dirección exacta" value={st.deliveryAddress} onChange={(e) => setStops((p) => p.map((it, idx) => idx === i ? { ...it, deliveryAddress: e.target.value } : it))} className="bd-inp" />
                          <p className="text-[11px] text-[#404040] bd-in"><MapPin className="h-3.5 w-3.5 text-[#0056A4]" /> {st.deliveryLat.toFixed(4)}, {st.deliveryLng.toFixed(4)}</p>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="bd-box bg-neutral-50 space-y-3">
                      <select value={secIdx} onChange={(e) => setSecIdx(Number(e.target.value))} className="bd-inp">{SECTORS.map((s, i) => <option key={s.label} value={i}>{s.label}</option>)}</select>
                      <input type="text" required placeholder="Zona aproximada" value={noteAddr} onChange={(e) => setNoteAddr(e.target.value)} className="bd-inp" />
                      <textarea rows={3} required placeholder="Detalles en nota..." value={noteInst} onChange={(e) => setNoteInst(e.target.value)} className="bd-inp" />
                    </div>
                  )}
                  <div className="flex gap-3">
                    <button type="button" onClick={() => setStep(3)} className="rounded-xl border px-4 py-2.5 text-xs font-semibold">Atrás</button>
                    <button type="submit" disabled={busy} className="bd-btn flex-1 text-sm"><Send className="h-4 w-4" /> {busy ? 'Enviando...' : 'Solicitar Bot'}</button>
                  </div>
                </form>
              )}

              {step === 5 && okInfo && (
                <div className="space-y-4 py-6 text-center">
                  <div className="relative mx-auto w-24 h-24">
                    <img src="/brand/isotipo.png" alt="Bot" className="h-24 w-24 rounded-3xl bg-[#0056A4]/10 p-2 object-contain" />
                    <span className="absolute -right-1 -top-1 flex h-8 w-8 items-center justify-center rounded-full bg-emerald-500 text-white"><CheckCircle2 className="h-5 w-5" /></span>
                  </div>
                  <span className="bd-in rounded-full bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-700"><Sparkles className="h-3.5 w-3.5" /> {okInfo.orderCode}</span>
                  <h4 className="text-xl font-extrabold text-[#030303]">¡Listo! Bot Delivery enviado de inmediato</h4>
                  <p className="text-sm text-[#404040]">Radar enviado a <strong>{okInfo.offersSent}</strong> motorizado(s). Tarifa: <strong className="text-[#0056A4]">${okInfo.totalFee.toFixed(2)}</strong></p>
                  <button type="button" onClick={() => setOpen(false)} className="bd-btn-dark w-full text-sm">Ver Historial</button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
