'use client';

import { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { ArrowLeft, Bike, CheckCircle2, Lock, Store, User } from 'lucide-react';
import { apiFetch, setClientCsrfToken } from '@/lib/client/api-fetch';
import { SecurityShieldNotice } from '@/components/security/SecurityShieldNotice';
import { LegalModal } from '@/components/security/LegalModals';

type Role = 'cliente' | 'comercio' | 'motorizado';

function AccesoContent() {
  const router = useRouter(), params = useSearchParams(), reason = params.get('reason');
  const [mode, setMode] = useState<'login' | 'register'>(params.get('mode') === 'login' ? 'login' : 'register');
  const [role, setRole] = useState<Role>((['cliente', 'comercio', 'motorizado'].includes(params.get('role') || '') ? params.get('role') : 'cliente') as Role);
  const [f, setF] = useState({ email: '', password: '', fullName: '', phone: '', businessName: '', category: 'Comida Rápida', cedula: '', vehicleBrandModel: '', vehicleYear: String(new Date().getFullYear()), vehiclePlate: '' });
  const [terms, setTerms] = useState(false);
  const [legal, setLegal] = useState<'privacy' | 'terms' | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  useEffect(() => {
    apiFetch<{ authenticated: boolean; csrfToken: string; user?: { role: string } }>('/api/auth/me')
      .then((r) => { setClientCsrfToken(r.csrfToken); if (r.authenticated && r.user?.role) router.replace(`/dashboard/${r.user.role}`); })
      .catch(() => {});
  }, [router]);

  const inp = (k: keyof typeof f, ph: string, type = 'text', extra?: Record<string, unknown>) => (
    <input type={type} required placeholder={ph} value={f[k]} onChange={(e) => setF((p) => ({ ...p, [k]: e.target.value }))} className="bd-inp" {...extra} />
  );

  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setErr(''); setBusy(true);
    try {
      const res = mode === 'login'
        ? await apiFetch<{ redirectTo: string }>('/api/auth/login', { method: 'POST', body: JSON.stringify({ email: f.email, password: f.password }) })
        : !terms ? (() => { throw new Error('Acepta Privacidad y Términos de Uso.'); })()
        : await apiFetch<{ redirectTo: string }>('/api/auth/register', {
            method: 'POST',
            body: JSON.stringify({
              role, email: f.email, password: f.password, fullName: f.fullName, phone: f.phone, acceptedTerms: true,
              ...(role === 'comercio' ? { businessName: f.businessName, category: f.category } : {}),
              ...(role === 'motorizado' ? { cedula: f.cedula, vehicleBrandModel: f.vehicleBrandModel, vehicleYear: Number(f.vehicleYear), vehiclePlate: f.vehiclePlate } : {}),
            }),
          });
      router.push(res.redirectTo);
    } catch (ex) { setErr(ex instanceof Error ? ex.message : 'Error de autenticación'); setBusy(false); }
  };

  return (
    <div className="min-h-screen bg-[#F5F7FA] flex flex-col">
      <header className="bg-[#030303] text-white py-3.5 px-4 sm:px-6">
        <div className="bd-row mx-auto max-w-5xl">
          <Link href="/" className="bd-in text-xs font-semibold hover:text-blue-300"><ArrowLeft className="h-4 w-4" /> Inicio</Link>
          <img src="/brand/logo.png" alt="BOT" className="h-8 w-auto" />
          <span className="bd-in text-[11px] font-semibold text-blue-300"><Lock className="h-3.5 w-3.5" /> Zero-Trust SSL</span>
        </div>
      </header>
      <main className="mx-auto flex w-full max-w-xl flex-1 flex-col justify-center px-4 py-8">
        {reason === 'inactivity' && <div className="mb-4 rounded-2xl border border-amber-300 bg-amber-50 p-3.5 text-xs font-medium text-amber-800">Sesión cerrada por inactividad.</div>}
        <div className="overflow-hidden rounded-3xl border bg-white shadow-xl">
          <div className="grid grid-cols-2 border-b bg-neutral-50">
            {(['register', 'login'] as const).map((m) => (
              <button key={m} type="button" onClick={() => { setMode(m); setErr(''); }} className={`py-4 text-sm font-extrabold ${mode === m ? 'bg-white text-[#0056A4] border-b-2 border-[#0056A4]' : 'text-[#404040]'}`}>{m === 'register' ? 'Crear Cuenta' : 'Iniciar Sesión'}</button>
            ))}
          </div>
          <div className="p-6 sm:p-8 space-y-5">
            {mode === 'register' && (
              <div className="grid grid-cols-3 gap-2">
                {[{ id: 'cliente', l: 'Cliente', icon: User }, { id: 'comercio', l: 'Comercio', icon: Store }, { id: 'motorizado', l: 'Motorizado', icon: Bike }].map((r) => (
                  <button key={r.id} type="button" onClick={() => setRole(r.id as Role)} className={`flex flex-col items-center gap-1.5 rounded-2xl border-2 p-3 text-xs font-bold ${role === r.id ? 'border-[#0056A4] bg-[#0056A4]/5 text-[#0056A4]' : 'text-[#404040]'}`}><r.icon className="h-4 w-4" /> {r.l}</button>
                ))}
              </div>
            )}
            <form onSubmit={submit} className="space-y-3.5">
              {mode === 'register' && <>{inp('fullName', 'Nombre y Apellido')}{inp('phone', 'WhatsApp (ej. 04121234567)', 'tel')}</>}
              {mode === 'register' && role === 'comercio' && (
                <div className="bd-box bg-neutral-50 bd-grid2">
                  {inp('businessName', 'Nombre Comercial')}
                  <select value={f.category} onChange={(e) => setF((p) => ({ ...p, category: e.target.value }))} className="bd-inp">
                    {['Comida Rápida', 'Compras', 'Farmacia', 'Encomiendas'].map((c) => <option key={c} value={c}>{c}</option>)}
                  </select>
                </div>
              )}
              {mode === 'register' && role === 'motorizado' && (
                <div className="bd-box bg-neutral-50 space-y-2.5">
                  <p className="text-[11px] font-bold text-[#0056A4]">Flota Verificada (Moto ≤ 2 años):</p>
                  <div className="grid grid-cols-2 gap-2.5">
                    {inp('cedula', 'Cédula (V-25123456)')}{inp('vehiclePlate', 'Placa')}{inp('vehicleBrandModel', 'Marca / Modelo')}
                    {inp('vehicleYear', 'Año Moto', 'number', { min: new Date().getFullYear() - 2, max: new Date().getFullYear() + 1 })}
                  </div>
                </div>
              )}
              {inp('email', 'Correo electrónico', 'email')}
              {inp('password', 'Contraseña (mín. 8)', 'password', { minLength: mode === 'register' ? 8 : 6 })}
              {mode === 'register' && (
                <label className="flex items-start gap-2.5 pt-1 text-xs text-[#404040] cursor-pointer">
                  <input type="checkbox" checked={terms} onChange={(e) => setTerms(e.target.checked)} className="mt-0.5 h-4 w-4" />
                  <span>Acepto <button type="button" onClick={() => setLegal('privacy')} className="font-bold text-[#0056A4] underline">Privacidad</button> y <button type="button" onClick={() => setLegal('terms')} className="font-bold text-[#0056A4] underline">Términos</button>.</span>
                </label>
              )}
              {err && <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs font-semibold text-red-700">{err}</div>}
              <button type="submit" disabled={busy} className="bd-btn w-full py-3.5 text-sm shadow-lg"><CheckCircle2 className="h-4 w-4" /> {busy ? 'Validando...' : mode === 'login' ? 'Ingresar' : 'Registrarme'}</button>
            </form>
            <SecurityShieldNotice variant="registration" />
          </div>
        </div>
      </main>
      <LegalModal doc={legal} onClose={() => setLegal(null)} />
    </div>
  );
}

export default function AccesoPage() {
  return <Suspense fallback={<div className="min-h-screen bg-[#F5F7FA]" />}><AccesoContent /></Suspense>;
}
