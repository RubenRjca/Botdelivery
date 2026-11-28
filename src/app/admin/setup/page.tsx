'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft, KeyRound, Lock, ShieldCheck } from 'lucide-react';
import { apiFetch } from '@/lib/client/api-fetch';
import { SecurityShieldNotice } from '@/components/security/SecurityShieldNotice';

export default function AdminSetupPage() {
  const router = useRouter();
  const [available, setAvailable] = useState<boolean | null>(null);
  const [bootstrapKey, setBootstrapKey] = useState('');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    fetch('/api/admin/bootstrap', { cache: 'no-store' })
      .then((r) => r.json())
      .then((d) => setAvailable(Boolean(d.bootstrapAvailable)))
      .catch(() => setAvailable(false));
  }, []);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const r = await apiFetch<{ redirectTo: string }>('/api/admin/bootstrap', {
        method: 'POST',
        body: JSON.stringify({ bootstrapKey, fullName, email, phone, password, acceptedTerms: true }),
      });
      router.push(r.redirectTo);
    } catch (ex) {
      setError(ex instanceof Error ? ex.message : 'Error en activación');
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-tech-grid text-white flex flex-col">
      <header className="border-b border-neutral-800 px-6 py-4">
        <div className="mx-auto flex max-w-4xl items-center justify-between">
          <Link href="/" className="inline-flex items-center gap-2 text-xs font-semibold text-neutral-300 hover:text-white"><ArrowLeft className="h-4 w-4" /> Inicio</Link>
          <img src="/brand/logo.png" alt="BOT" className="h-8 w-auto" />
        </div>
      </header>
      <main className="mx-auto flex w-full max-w-lg flex-1 flex-col justify-center px-4 py-10">
        <div className="rounded-3xl border border-neutral-800 bg-[#262626] p-7 shadow-2xl space-y-5">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#0056A4]"><ShieldCheck className="h-6 w-6" /></div>
            <div><h1 className="text-lg font-extrabold">Torre de Control — Alta Admin</h1><p className="text-xs text-neutral-400">Uso único y cierre automático</p></div>
          </div>
          {available === null && <p className="text-sm text-neutral-300">Verificando estado...</p>}
          {available === false && (
            <div className="space-y-4">
              <div className="rounded-2xl border border-[#0056A4]/40 bg-[#030303] p-4 text-sm text-neutral-300">
                <p className="font-bold text-white flex items-center gap-2"><Lock className="h-4 w-4 text-[#0056A4]" /> Administrador ya configurado</p>
                <p className="mt-1 text-xs text-neutral-400">Activación bloqueada permanentemente. Inicia sesión con tu cuenta admin.</p>
              </div>
              <Link href="/acceso?mode=login" className="bd-btn w-full text-sm">Ir a Iniciar Sesión</Link>
            </div>
          )}
          {available === true && (
            <form onSubmit={submit} className="space-y-3">
              <div>
                <label className="text-xs font-semibold text-neutral-300 flex items-center gap-1.5 mb-1"><KeyRound className="h-3.5 w-3.5 text-[#0056A4]" /> Llave `ADMIN_BOOTSTRAP_KEY`</label>
                <input type="password" required placeholder="Llave de activación" value={bootstrapKey} onChange={(e) => setBootstrapKey(e.target.value)} className="bd-dark-inp" />
              </div>
              <input type="text" required placeholder="Nombre completo" value={fullName} onChange={(e) => setFullName(e.target.value)} className="bd-dark-inp" />
              <input type="email" required placeholder="Correo Administrador" value={email} onChange={(e) => setEmail(e.target.value)} className="bd-dark-inp" />
              <input type="tel" required placeholder="WhatsApp (ej. 04121234567)" value={phone} onChange={(e) => setPhone(e.target.value)} className="bd-dark-inp" />
              <input type="password" required minLength={10} placeholder="Contraseña maestra (mín. 10 car.)" value={password} onChange={(e) => setPassword(e.target.value)} className="bd-dark-inp" />
              <label className="flex items-center gap-2 text-xs text-neutral-300"><input type="checkbox" checked={acceptedTerms} onChange={(e) => setAcceptedTerms(e.target.checked)} /> Acepto Seguridad y Auditoría Inmutable.</label>
              {error && <div className="rounded-xl border border-red-500/40 bg-red-950/50 p-3 text-xs text-red-300">{error}</div>}
              <button type="submit" disabled={loading || !acceptedTerms} className="bd-btn w-full text-sm">{loading ? 'Activando...' : 'Activar Super Administrador'}</button>
            </form>
          )}
          <SecurityShieldNotice variant="registration" dark />
        </div>
      </main>
    </div>
  );
}
