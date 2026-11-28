'use client';

import { useEffect, useState } from 'react';
import { Download, X } from 'lucide-react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

export function ServiceWorkerRegister() {
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(() => {
        // Ignore registration errors in restricted contexts
      });
    }

    const handler = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e as BeforeInstallPromptEvent);
    };
    window.addEventListener('beforeinstallprompt', handler);
    return () => window.removeEventListener('beforeinstallprompt', handler);
  }, []);

  if (!installPrompt || dismissed) return null;

  return (
    <div className="fixed bottom-4 left-4 right-4 z-50 mx-auto max-w-md rounded-2xl border border-[#0056A4]/30 bg-[#030303] p-3.5 text-white shadow-2xl md:left-auto md:right-6">
      <div className="flex items-center gap-3">
        <img
          src="/brand/isotipo.png"
          alt="Bot Domicilio"
          className="h-10 w-10 rounded-xl bg-[#262626] p-1 object-contain"
        />
        <div className="flex-1 min-w-0">
          <p className="text-sm font-semibold text-white">Instalar Bot Domicilio PWA</p>
          <p className="text-xs text-neutral-300 truncate">
            Acceso instantáneo en móvil o escritorio
          </p>
        </div>
        <button
          type="button"
          onClick={async () => {
            await installPrompt.prompt();
            await installPrompt.userChoice;
            setInstallPrompt(null);
          }}
          className="inline-flex items-center gap-1.5 rounded-xl bg-[#0056A4] px-3 py-2 text-xs font-semibold text-white hover:bg-[#0A6FD1] transition"
        >
          <Download className="h-3.5 w-3.5" />
          Instalar
        </button>
        <button
          type="button"
          onClick={() => setDismissed(true)}
          aria-label="Cerrar"
          className="rounded-lg p-1 text-neutral-400 hover:text-white"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
