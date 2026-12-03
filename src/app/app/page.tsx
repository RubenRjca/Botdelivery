'use client';

import { Suspense, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Bike, CheckCircle2, Store, User } from 'lucide-react';
import { apiFetch, setClientCsrfToken } from '@/lib/client/api-fetch';
import { createSupabaseBrowserClient } from '@/lib/supabase/browser';
import { AppLaunchBanner } from '@/components/pwa/AppLaunchBanner';
import { SecurityShieldNotice } from '@/components/security/SecurityShieldNotice';
import { LegalModal } from '@/components/security/LegalModals';

type Role = 'cliente' | 'comercio' | 'motorizado';

function GoogleIcon() {
  return (
    <svg className="h-5 w-5" viewBox="0 0 24 24" aria-hidden="true">
      <path
        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
        fill="#4285F4"
      />
      <path
        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
        fill="#34A853"
      />
      <path
        d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
        fill="#FBBC05"
      />
      <path
        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
        fill="#EA4335"
      />
    </svg>
  );
}

function AppEntryContent() {
  const router = useRouter();
  const params = useSearchParams();
  const reason = params.get('reason');
  const oauthError = params.get('error');

  const [mode, setMode] = useState<'login' | 'register'>(
    params.get('mode') === 'login' ? 'login' : 'register'
  );
  const [role, setRole] = useState<Role>(
    (['cliente', 'comercio', 'motorizado'].includes(params.get('role') || '')
      ? params.get('role')
      : 'cliente') as Role
  );
  const [f, setF] = useState({
    email: '',
    password: '',
    fullName: '',
    phone: '',
    businessName: '',
    category: 'Comida Rápida',
    cedula: '',
    vehicleBrandModel: '',
    vehicleYear: String(new Date().getFullYear()),
    vehiclePlate: '',
  });
  const [terms, setTerms] = useState(false);
  const [legal, setLegal] = useState<'privacy' | 'terms' | null>(null);
  const [busy, setBusy] = useState(false);
  const [googleBusy, setGoogleBusy] = useState(false);
  const [err, setErr] = useState('');

  useEffect(() => {
    if (oauthError) {
      setErr('No se pudo completar el acceso con Google. Intenta de nuevo.');
    }
  }, [oauthError]);

  useEffect(() => {
    apiFetch<{ authenticated: boolean; csrfToken: string; user?: { role: string } }>('/api/auth/me')
      .then((r) => {
        setClientCsrfToken(r.csrfToken);
        if (r.authenticated && r.user?.role) {
          router.replace(`/dashboard/${r.user.role}`);
        }
      })
      .catch(() => {});
  }, [router]);

  const inp = (
    k: keyof typeof f,
    ph: string,
    type = 'text',
    extra?: Record<string, unknown>
  ) => (
    <input
      type={type}
      required
      placeholder={ph}
      value={f[k]}
      onChange={(e) => setF((p) => ({ ...p, [k]: e.target.value }))}
      className="bd-inp"
      {...extra}
    />
  );

  const handleGoogleAuth = async () => {
    setErr('');
    setGoogleBusy(true);
    try {
      document.cookie = `bd_oauth_role=${encodeURIComponent(role)}; path=/; max-age=600; SameSite=Lax`;
      const supabase = createSupabaseBrowserClient();
      const redirectTo = `${window.location.origin}/auth/callback?role=${encodeURIComponent(role)}`;
      const { error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo,
          queryParams: {
            access_type: 'offline',
            prompt: 'select_account',
          },
        },
      });
      if (error) {
        throw error;
      }
    } catch (ex) {
      setErr(ex instanceof Error ? ex.message : 'Error al conectar con Google.');
      setGoogleBusy(false);
    }
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr('');
    setBusy(true);
    try {
      const res =
        mode === 'login'
          ? await apiFetch<{ redirectTo: string }>('/api/auth/login', {
              method: 'POST',
              body: JSON.stringify({ email: f.email, password: f.password }),
            })
          : !terms
            ? (() => {
                throw new Error('Acepta Privacidad y Términos de Uso.');
              })()
            : await apiFetch<{ redirectTo: string }>('/api/auth/register', {
                method: 'POST',
                body: JSON.stringify({
                  role,
                  email: f.email,
                  password: f.password,
                  fullName: f.fullName,
                  phone: f.phone,
                  acceptedTerms: true,
                  ...(role === 'comercio'
                    ? { businessName: f.businessName, category: f.category }
                    : {}),
                  ...(role === 'motorizado'
                    ? {
                        cedula: f.cedula,
                        vehicleBrandModel: f.vehicleBrandModel,
                        vehicleYear: Number(f.vehicleYear),
                        vehiclePlate: f.vehiclePlate,
                      }
                    : {}),
                }),
              });
      router.push(res.redirectTo);
    } catch (ex) {
      setErr(ex instanceof Error ? ex.message : 'Error de autenticación');
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F5F7FA] flex flex-col">
      {/* Clean centered logo header — no nav, no promo links */}
      <header className="w-full py-5 px-4 flex justify-center items-center">
        <img
          src="/brand/logotipo.png"
          alt="Bot Domicilio"
          className="h-10 sm:h-11 w-auto object-contain"
        />
      </header>

      <main className="mx-auto flex w-full max-w-xl flex-1 flex-col px-4 pb-10 space-y-5">
        <AppLaunchBanner />

        {reason === 'inactivity' && (
          <div className="rounded-2xl border border-amber-300 bg-amber-50 p-3.5 text-xs font-medium text-amber-800">
            Sesión cerrada por inactividad.
          </div>
        )}

        <div className="overflow-hidden rounded-3xl border bg-white shadow-xl">
          <div className="grid grid-cols-2 border-b bg-neutral-50">
            {(['register', 'login'] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => {
                  setMode(m);
                  setErr('');
                }}
                className={`py-4 text-sm font-extrabold ${
                  mode === m
                    ? 'bg-white text-[#0056A4] border-b-2 border-[#0056A4]'
                    : 'text-[#404040]'
                }`}
              >
                {m === 'register' ? 'Crear Cuenta' : 'Iniciar Sesión'}
              </button>
            ))}
          </div>

          <div className="p-6 sm:p-8 space-y-5">
            {/* 3 Role Selectors */}
            <div className="grid grid-cols-3 gap-2">
              {[
                { id: 'cliente', l: 'Cliente', icon: User },
                { id: 'comercio', l: 'Comercio', icon: Store },
                { id: 'motorizado', l: 'Motorizado', icon: Bike },
              ].map((r) => (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => setRole(r.id as Role)}
                  className={`flex flex-col items-center gap-1.5 rounded-2xl border-2 p-3 text-xs font-bold transition ${
                    role === r.id
                      ? 'border-[#0056A4] bg-[#0056A4]/5 text-[#0056A4]'
                      : 'border-neutral-200 text-[#404040] hover:border-neutral-300'
                  }`}
                >
                  <r.icon className="h-4 w-4" /> {r.l}
                </button>
              ))}
            </div>

            {/* Prominent Google OAuth Button right below the 3 role boxes */}
            <button
              type="button"
              onClick={handleGoogleAuth}
              disabled={googleBusy || busy}
              className="flex w-full items-center justify-center gap-3 rounded-2xl border border-neutral-300 bg-white px-4 py-3 text-sm font-bold text-[#262626] shadow-sm transition hover:bg-neutral-50 active:scale-[0.99] disabled:opacity-60"
            >
              <GoogleIcon />
              {googleBusy ? 'Conectando con Google...' : 'Continuar con Google'}
            </button>

            <div className="relative flex items-center py-1">
              <div className="flex-grow border-t border-neutral-200" />
              <span className="mx-3 flex-shrink text-[11px] font-semibold uppercase tracking-wider text-neutral-400">
                o con tu correo
              </span>
              <div className="flex-grow border-t border-neutral-200" />
            </div>

            <form onSubmit={submit} className="space-y-3.5">
              {mode === 'register' && (
                <>
                  {inp('fullName', 'Nombre y Apellido')}
                  {inp('phone', 'WhatsApp (ej. 04121234567)', 'tel')}
                </>
              )}

              {mode === 'register' && role === 'comercio' && (
                <div className="bd-box bg-neutral-50 bd-grid2">
                  {inp('businessName', 'Nombre Comercial')}
                  <select
                    value={f.category}
                    onChange={(e) => setF((p) => ({ ...p, category: e.target.value }))}
                    className="bd-inp"
                  >
                    {['Comida Rápida', 'Compras', 'Farmacia', 'Encomiendas'].map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {mode === 'register' && role === 'motorizado' && (
                <div className="bd-box bg-neutral-50 space-y-2.5">
                  <p className="text-[11px] font-bold text-[#0056A4]">
                    Flota Verificada (Moto ≤ 2 años):
                  </p>
                  <div className="grid grid-cols-2 gap-2.5">
                    {inp('cedula', 'Cédula (V-25123456)')}
                    {inp('vehiclePlate', 'Placa')}
                    {inp('vehicleBrandModel', 'Marca / Modelo')}
                    {inp('vehicleYear', 'Año Moto', 'number', {
                      min: new Date().getFullYear() - 2,
                      max: new Date().getFullYear() + 1,
                    })}
                  </div>
                </div>
              )}

              {inp('email', 'Correo electrónico', 'email')}
              {inp('password', 'Contraseña (mín. 8)', 'password', {
                minLength: mode === 'register' ? 8 : 6,
              })}

              {mode === 'register' && (
                <label className="flex items-start gap-2.5 pt-1 text-xs text-[#404040] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={terms}
                    onChange={(e) => setTerms(e.target.checked)}
                    className="mt-0.5 h-4 w-4"
                  />
                  <span>
                    Acepto{' '}
                    <button
                      type="button"
                      onClick={() => setLegal('privacy')}
                      className="font-bold text-[#0056A4] underline"
                    >
                      Privacidad
                    </button>{' '}
                    y{' '}
                    <button
                      type="button"
                      onClick={() => setLegal('terms')}
                      className="font-bold text-[#0056A4] underline"
                    >
                      Términos
                    </button>
                    .
                  </span>
                </label>
              )}

              {err && (
                <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700">
                  {err}
                </div>
              )}

              <button
                type="submit"
                disabled={busy || googleBusy}
                className="bd-btn-p w-full py-3.5 text-sm font-bold disabled:opacity-60"
              >
                {busy
                  ? 'Procesando...'
                  : mode === 'register'
                    ? 'Crear Cuenta Segura'
                    : 'Entrar al Panel'}
              </button>
            </form>

            {mode === 'register' && (
              <div className="flex items-center gap-2 rounded-xl bg-emerald-50 px-3 py-2 text-[11px] font-medium text-emerald-800">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                <span>Verificación segura y protección Zero-Trust activa.</span>
              </div>
            )}

            <SecurityShieldNotice />
          </div>
        </div>
      </main>

      {legal && <LegalModal doc={legal} onClose={() => setLegal(null)} />}
    </div>
  );
}

export default function AppEntryPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#F5F7FA] flex items-center justify-center text-sm font-semibold text-[#0056A4]">
          Cargando Bot Domicilio...
        </div>
      }
    >
      <AppEntryContent />
    </Suspense>
  );
}
