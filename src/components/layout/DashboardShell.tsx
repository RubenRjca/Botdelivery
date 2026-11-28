'use client';

import { ReactNode, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { CheckCircle2, LogOut, ShieldCheck, Smartphone } from 'lucide-react';
import { apiFetch } from '@/lib/client/api-fetch';
import type { ProfileSummary } from '@/lib/types';

export function DashboardShell({ profile, roleLabel, darkHeader = true, children, onProfileRefresh }: { profile: ProfileSummary; roleLabel: string; darkHeader?: boolean; children: ReactNode; onProfileRefresh?: () => void }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [code, setCode] = useState('');
  const [sbOtp, setSbOtp] = useState<string | null>(null);
  const [waUrl, setWaUrl] = useState<string | null>(null);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);

  const logout = async () => {
    try { await apiFetch('/api/auth/logout', { method: 'POST' }); } catch { /* ignore */ }
    router.replace('/acceso');
  };

  const reqOtp = async () => {
    setBusy(true); setMsg('');
    try {
      const r = await apiFetch<{ sandboxCode?: string; whatsappVerifyUrl?: string }>('/api/auth/otp', { method: 'POST', body: '{}' });
      setSbOtp(r.sandboxCode ?? null); setWaUrl(r.whatsappVerifyUrl ?? null); setOpen(true);
    } catch (ex) { setMsg(ex instanceof Error ? ex.message : 'Error'); } finally { setBusy(false); }
  };

  const verifyOtp = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true); setMsg('');
    try { await apiFetch('/api/auth/otp', { method: 'PUT', body: JSON.stringify({ code }) }); setOpen(false); onProfileRefresh?.(); }
    catch (ex) { setMsg(ex instanceof Error ? ex.message : 'Código incorrecto'); } finally { setBusy(false); }
  };

  return (
    <div className="min-h-screen bg-[#F5F7FA] text-[#262626] flex flex-col">
      <header className={`${darkHeader ? 'bg-tech-grid text-white border-neutral-800' : 'bg-white text-[#030303] border-neutral-200'} border-b sticky top-0 z-30`}>
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <Link href="/"><img src="/brand/logo.png" alt="BOT" className="h-8 w-auto object-contain" /></Link>
            <span className="hidden sm:inline-flex items-center gap-1 rounded-full bg-[#0056A4]/20 border border-[#0056A4]/40 px-2.5 py-0.5 text-[11px] font-bold text-[#4DA3FF]"><ShieldCheck className="h-3.5 w-3.5" /> {roleLabel}</span>
          </div>
          <div className="flex items-center gap-2.5 sm:gap-3">
            {!profile.phone_verified ? (
              <button type="button" onClick={reqOtp} disabled={busy} className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500/20 border border-amber-400/40 px-2.5 py-1.5 text-xs font-semibold text-amber-300">
                <Smartphone className="h-3.5 w-3.5" /><span className="hidden sm:inline">Verificar Tel.</span>
              </button>
            ) : (
              <span className="hidden md:inline-flex items-center gap-1 rounded-full bg-emerald-500/15 border border-emerald-500/30 px-2.5 py-1 text-[11px] font-semibold text-emerald-400"><CheckCircle2 className="h-3.5 w-3.5" /> Verificado</span>
            )}
            <div className="text-right hidden sm:block"><p className="text-xs font-bold leading-tight">{profile.full_name}</p><p className="text-[11px] text-neutral-400">{profile.phone_masked}</p></div>
            <button type="button" onClick={logout} className="inline-flex items-center gap-1.5 rounded-xl border border-neutral-700 bg-[#262626] px-3 py-1.5 text-xs font-semibold text-white"><LogOut className="h-3.5 w-3.5" /><span className="hidden sm:inline">Salir</span></button>
          </div>
        </div>
      </header>
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-5 sm:px-6 lg:py-7">{children}</main>
      <footer className="border-t bg-white py-3 text-xs text-[#404040]">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2 px-4 sm:px-6">
          <span>Bot Domicilio 1.0 • Zero-Trust & Escudo</span>
          <div className="flex gap-4"><Link href="/privacidad" className="hover:text-[#0056A4] underline">Privacidad</Link><Link href="/terminos" className="hover:text-[#0056A4] underline">Términos</Link></div>
        </div>
      </footer>
      {open && (
        <div className="bd-modal backdrop-blur-sm">
          <div className="w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl">
            <h3 className="text-lg font-extrabold text-[#030303]">Verificación OTP</h3>
            <p className="mt-1 text-xs text-[#404040]">Tel: <strong>{profile.phone_masked}</strong></p>
            {sbOtp && (
              <div className="mt-3 bd-info">
                <p>Código Verificador:</p><p className="mt-1 text-2xl font-black tracking-widest text-[#030303]">{sbOtp}</p>
                {waUrl && <a href={waUrl} target="_blank" rel="noreferrer" className="mt-1 inline-block underline">Abrir en WhatsApp</a>}
              </div>
            )}
            <form onSubmit={verifyOtp} className="mt-4 space-y-3">
              <input type="text" maxLength={6} required placeholder="6 dígitos" value={code} onChange={(e) => setCode(e.target.value)} className="bd-inp text-center text-lg font-bold tracking-widest" />
              {msg && <p className="text-xs font-medium text-red-600">{msg}</p>}
              <div className="flex gap-2">
                <button type="button" onClick={() => setOpen(false)} className="flex-1 rounded-xl border py-2.5 text-xs font-semibold">Cancelar</button>
                <button type="submit" disabled={busy} className="bd-btn flex-1">{busy ? '...' : 'Confirmar'}</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
