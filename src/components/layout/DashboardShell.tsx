'use client';

import { ReactNode, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Camera, CheckCircle2, LogOut, Menu, ShieldCheck, Smartphone, X } from 'lucide-react';
import { apiFetch } from '@/lib/client/api-fetch';
import { AssistantBotWidget } from '@/components/bot/AssistantBotWidget';
import type { ProfileSummary } from '@/lib/types';

function UserAvatar({
  name,
  avatarUrl,
  size = 'sm',
}: {
  name: string;
  avatarUrl?: string | null;
  size?: 'sm' | 'md';
}) {
  const initials = name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((n) => n[0]?.toUpperCase())
    .join('') || 'BD';
  const dim = size === 'md' ? 'h-12 w-12 text-sm' : 'h-9 w-9 text-xs';

  if (avatarUrl) {
    return (
      <img
        src={avatarUrl}
        alt={name}
        className={`${dim} rounded-full object-cover border-2 border-[#0056A4]/50 shrink-0 bg-white`}
      />
    );
  }

  return (
    <div
      className={`${dim} rounded-full bg-[#0056A4] text-white font-extrabold flex items-center justify-center border-2 border-white/20 shrink-0`}
    >
      {initials}
    </div>
  );
}

export function DashboardShell({
  profile,
  roleLabel,
  darkHeader = true,
  children,
  onProfileRefresh,
  menuItems,
  bottomNav,
}: {
  profile: ProfileSummary;
  roleLabel: string;
  darkHeader?: boolean;
  children: ReactNode;
  onProfileRefresh?: () => void;
  menuItems?: ReactNode;
  bottomNav?: ReactNode;
}) {
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [openOtp, setOpenOtp] = useState(false);
  const [code, setCode] = useState('');
  const [sbOtp, setSbOtp] = useState<string | null>(null);
  const [waUrl, setWaUrl] = useState<string | null>(null);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [localAvatar, setLocalAvatar] = useState<string | null>(null);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);

  const displayAvatar = localAvatar ?? profile.avatar_url ?? null;

  const logout = async () => {
    try {
      await apiFetch('/api/auth/logout', { method: 'POST' });
    } catch {
      /* ignore */
    }
    setDrawerOpen(false);
    router.replace('/app');
  };

  const reqOtp = async () => {
    setBusy(true);
    setMsg('');
    try {
      const r = await apiFetch<{ sandboxCode?: string; whatsappVerifyUrl?: string }>('/api/auth/otp', {
        method: 'POST',
        body: '{}',
      });
      setSbOtp(r.sandboxCode ?? null);
      setWaUrl(r.whatsappVerifyUrl ?? null);
      setDrawerOpen(false);
      setOpenOtp(true);
    } catch (ex) {
      setMsg(ex instanceof Error ? ex.message : 'Error');
    } finally {
      setBusy(false);
    }
  };

  const verifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setMsg('');
    try {
      await apiFetch('/api/auth/otp', { method: 'PUT', body: JSON.stringify({ code }) });
      setOpenOtp(false);
      onProfileRefresh?.();
    } catch (ex) {
      setMsg(ex instanceof Error ? ex.message : 'Código incorrecto');
    } finally {
      setBusy(false);
    }
  };

  const handleAvatarChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingAvatar(true);
    try {
      const previewUrl = URL.createObjectURL(file);
      setLocalAvatar(previewUrl);
      const fd = new FormData();
      fd.append('file', file);
      fd.append('bucket', 'avatars');
      await fetch('/api/storage/upload', { method: 'POST', body: fd }).catch(() => null);
      onProfileRefresh?.();
    } finally {
      setUploadingAvatar(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F5F7FA] text-[#262626] flex flex-col">
      <header
        className={`${
          darkHeader
            ? 'bg-tech-grid text-white border-neutral-800'
            : 'bg-white text-[#030303] border-neutral-200'
        } border-b sticky top-0 z-30`}
      >
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-2.5 sm:px-6">
          <div className="flex items-center gap-3 min-w-0">
            <Link href="/app" className="shrink-0">
              <img src="/brand/logo.png" alt="BOT" className="h-8 w-auto object-contain" />
            </Link>
            <span className="hidden sm:inline-flex items-center gap-1 rounded-full bg-[#0056A4]/20 border border-[#0056A4]/40 px-2.5 py-0.5 text-[11px] font-bold text-[#4DA3FF] shrink-0">
              <ShieldCheck className="h-3.5 w-3.5" /> {roleLabel}
            </span>
          </div>

          <div className="flex items-center gap-3 min-w-0">
            <div className="flex items-center gap-2.5 min-w-0">
              <UserAvatar name={profile.full_name} avatarUrl={displayAvatar} size="sm" />
              <div className="text-right hidden sm:block min-w-0">
                <p className="text-xs font-bold leading-tight truncate max-w-[140px]">
                  {profile.full_name}
                </p>
                <p className="text-[11px] text-neutral-400 truncate">
                  {profile.phone_masked || profile.email}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              aria-label="Abrir menú"
              className={`inline-flex items-center justify-center rounded-xl p-2 transition ${
                darkHeader
                  ? 'border border-neutral-700 bg-[#262626] text-white hover:bg-neutral-700'
                  : 'border border-neutral-200 bg-neutral-50 text-[#030303] hover:bg-neutral-100'
              }`}
            >
              <Menu className="h-5 w-5" />
            </button>
          </div>
        </div>
      </header>

      <main className={`mx-auto w-full max-w-7xl flex-1 px-4 py-5 sm:px-6 lg:py-7 ${bottomNav ? 'pb-24' : ''}`}>
        {children}
      </main>

      {bottomNav}

      {(profile.role === 'cliente' || profile.role === 'comercio' || profile.role === 'motorizado') && (
        <AssistantBotWidget userName={profile.full_name} role={profile.role} />
      )}

      <footer className={`border-t bg-white py-3 text-xs text-[#404040] ${bottomNav ? 'mb-16' : ''}`}>
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2 px-4 sm:px-6">
          <span>Bot Domicilio 1.0 • Zero-Trust & Escudo</span>
          <div className="flex gap-4">
            <Link href="/privacidad" className="hover:text-[#0056A4] underline">
              Privacidad
            </Link>
            <Link href="/terminos" className="hover:text-[#0056A4] underline">
              Términos
            </Link>
          </div>
        </div>
      </footer>

      {/* Hamburger Drawer */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/50 backdrop-blur-sm">
          <div
            className="flex-1"
            onClick={() => setDrawerOpen(false)}
            aria-hidden="true"
          />
          <aside className="flex h-full w-80 max-w-[85vw] flex-col bg-white text-[#262626] shadow-2xl">
            <div className="flex items-center justify-between border-b px-5 py-4">
              <span className="text-sm font-extrabold text-[#030303]">Menú de Cuenta</span>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                aria-label="Cerrar menú"
                className="rounded-lg p-1.5 text-neutral-500 hover:bg-neutral-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-5">
              {/* Profile + Avatar Upload */}
              <div className="flex items-center gap-3.5 rounded-2xl border bg-neutral-50 p-3.5">
                <UserAvatar name={profile.full_name} avatarUrl={displayAvatar} size="md" />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-extrabold text-[#030303] truncate">
                    {profile.full_name}
                  </p>
                  <p className="text-xs text-neutral-500 truncate">{roleLabel}</p>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    onChange={handleAvatarChange}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={uploadingAvatar}
                    className="mt-1.5 inline-flex items-center gap-1 text-[11px] font-bold text-[#0056A4] hover:underline"
                  >
                    <Camera className="h-3.5 w-3.5" />
                    {uploadingAvatar ? 'Subiendo...' : 'Cambiar foto de perfil'}
                  </button>
                </div>
              </div>

              {/* OTP Verification */}
              <div className="space-y-2">
                <p className="text-[11px] font-bold uppercase tracking-wider text-neutral-400">
                  Seguridad
                </p>
                {!profile.phone_verified ? (
                  <button
                    type="button"
                    onClick={reqOtp}
                    disabled={busy}
                    className="flex w-full items-center gap-2.5 rounded-2xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs font-bold text-amber-800 hover:bg-amber-100 transition"
                  >
                    <Smartphone className="h-4 w-4 text-amber-600" />
                    Verificación OTP (Pendiente)
                  </button>
                ) : (
                  <div className="flex items-center gap-2.5 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-bold text-emerald-800">
                    <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                    Teléfono Verificado (OTP)
                  </div>
                )}
              </div>

              {/* Role-specific operational options */}
              {menuItems && (
                <div className="space-y-2" onClick={() => setDrawerOpen(false)}>
                  <p className="text-[11px] font-bold uppercase tracking-wider text-neutral-400">
                    Gestión Operativa
                  </p>
                  <div className="space-y-1.5">{menuItems}</div>
                </div>
              )}
            </div>

            <div className="border-t p-4">
              <button
                type="button"
                onClick={logout}
                className="flex w-full items-center justify-center gap-2 rounded-2xl bg-red-600 px-4 py-3 text-xs font-bold text-white hover:bg-red-700 transition"
              >
                <LogOut className="h-4 w-4" />
                Salir
              </button>
            </div>
          </aside>
        </div>
      )}

      {openOtp && (
        <div className="bd-modal backdrop-blur-sm">
          <div className="w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl">
            <h3 className="text-lg font-extrabold text-[#030303]">Verificación OTP</h3>
            <p className="mt-1 text-xs text-[#404040]">
              Tel: <strong>{profile.phone_masked}</strong>
            </p>
            {sbOtp && (
              <div className="mt-3 bd-info">
                <p>Código Verificador:</p>
                <p className="mt-1 text-2xl font-black tracking-widest text-[#030303]">{sbOtp}</p>
                {waUrl && (
                  <a href={waUrl} target="_blank" rel="noreferrer" className="mt-1 inline-block underline">
                    Abrir en WhatsApp
                  </a>
                )}
              </div>
            )}
            <form onSubmit={verifyOtp} className="mt-4 space-y-3">
              <input
                type="text"
                maxLength={6}
                required
                placeholder="6 dígitos"
                value={code}
                onChange={(e) => setCode(e.target.value)}
                className="bd-inp text-center text-lg font-bold tracking-widest"
              />
              {msg && <p className="text-xs font-medium text-red-600">{msg}</p>}
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setOpenOtp(false)}
                  className="flex-1 rounded-xl border py-2.5 text-xs font-semibold"
                >
                  Cancelar
                </button>
                <button type="submit" disabled={busy} className="bd-btn flex-1">
                  {busy ? '...' : 'Confirmar'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
