'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ShieldAlert, Timer } from 'lucide-react';
import { apiFetch } from '@/lib/client/api-fetch';

export function IdleSessionGuard({
  role,
  timeoutMinutes,
}: {
  role: string;
  timeoutMinutes: number;
}) {
  const router = useRouter();
  const [showWarning, setShowWarning] = useState(false);
  const [countdown, setCountdown] = useState(60);
  const lastActivityRef = useRef<number>(Date.now());

  const performLogout = useCallback(async () => {
    try {
      await apiFetch('/api/auth/logout', { method: 'POST' });
    } catch {
      // Proceed to redirect even if session already expired
    }
    router.replace('/acceso?reason=inactivity');
  }, [router]);

  const resetTimer = useCallback(() => {
    lastActivityRef.current = Date.now();
    setShowWarning(false);
    setCountdown(60);
  }, []);

  useEffect(() => {
    const events = ['mousemove', 'mousedown', 'keydown', 'touchstart', 'scroll'];
    const handleActivity = () => {
      if (!showWarning) {
        lastActivityRef.current = Date.now();
      }
    };
    events.forEach((ev) => window.addEventListener(ev, handleActivity, { passive: true }));

    const timeoutMs = timeoutMinutes * 60 * 1000;
    const warningMs = Math.max(30_000, timeoutMs - 60_000);

    const interval = setInterval(() => {
      const elapsed = Date.now() - lastActivityRef.current;
      if (elapsed >= timeoutMs) {
        clearInterval(interval);
        void performLogout();
      } else if (elapsed >= warningMs) {
        const secsLeft = Math.max(1, Math.ceil((timeoutMs - elapsed) / 1000));
        setShowWarning(true);
        setCountdown(secsLeft);
      }
    }, 1000);

    return () => {
      events.forEach((ev) => window.removeEventListener(ev, handleActivity));
      clearInterval(interval);
    };
  }, [timeoutMinutes, showWarning, performLogout]);

  if (!showWarning) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
      <div className="w-full max-w-md rounded-3xl border border-[#0056A4]/40 bg-[#030303] p-6 text-white shadow-2xl">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#0056A4]/20 text-[#0056A4]">
            <ShieldAlert className="h-6 w-6" />
          </div>
          <div>
            <h3 className="text-base font-bold">Cierre Automático por Seguridad</h3>
            <p className="text-xs text-neutral-400">Sesión de {role} inactiva</p>
          </div>
        </div>
        <p className="mt-4 text-sm text-neutral-300 leading-relaxed">
          Para proteger los datos confidenciales de la plataforma, tu sesión se cerrará automáticamente
          en <span className="font-bold text-[#0A6FD1]">{countdown}s</span>.
        </p>
        <div className="mt-5 flex items-center justify-end gap-3">
          <button
            type="button"
            onClick={() => void performLogout()}
            className="rounded-xl border border-neutral-700 px-4 py-2 text-xs font-semibold text-neutral-300 hover:bg-neutral-800"
          >
            Cerrar Ahora
          </button>
          <button
            type="button"
            onClick={resetTimer}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#0056A4] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0A6FD1]"
          >
            <Timer className="h-4 w-4" />
            Mantener Sesión Activa
          </button>
        </div>
      </div>
    </div>
  );
}
