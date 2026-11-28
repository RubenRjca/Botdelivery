'use client';

import { FileText, ShieldCheck, X } from 'lucide-react';

export function LegalModal({ doc, onClose }: { doc: 'privacy' | 'terms' | null; onClose: () => void }) {
  if (!doc) return null;
  const isP = doc === 'privacy';
  return (
    <div className="bd-modal backdrop-blur-sm">
      <div className="flex max-h-[85vh] w-full max-w-2xl flex-col overflow-hidden rounded-3xl border bg-white shadow-2xl">
        <div className="flex items-center justify-between bg-[#030303] px-6 py-4 text-white">
          <div className="flex items-center gap-2.5">
            {isP ? <ShieldCheck className="h-5 w-5 text-[#0056A4]" /> : <FileText className="h-5 w-5 text-[#0056A4]" />}
            <h2 className="text-base font-bold">{isP ? 'Política de Privacidad (Protocolo Escudo)' : 'Términos y Condiciones — Bot Domicilio 1.0'}</h2>
          </div>
          <button type="button" onClick={onClose} className="rounded-lg p-1 text-neutral-400 hover:text-white"><X className="h-5 w-5" /></button>
        </div>
        <div className="overflow-y-auto p-6 text-sm text-[#404040] space-y-3">
          {isP ? (
            <>
              <p><strong>1. Zero-Trust & AES-256:</strong> Conexión SSL/TLS. Teléfonos, cédulas y direcciones exactas se cifran en AES-256-GCM.</p>
              <p><strong>2. RBAC + RLS:</strong> Motorizados solo ven la entrega activa; al entregarse, los datos se ocultan automáticamente.</p>
              <p><strong>3. Bóveda Privada:</strong> Cédulas, licencias, RCV, selfies y comprobantes viven en buckets privados accesibles solo con URLs firmadas de 60 segundos.</p>
              <p><strong>4. Auditoría Inmutable:</strong> Toda acción crítica queda registrada de forma append-only.</p>
            </>
          ) : (
            <>
              <p><strong>1. Zero-Touch:</strong> El producto se paga directo al Comercio Aliado y el envío se calcula en servidor según GPS, zonas o Bot Rain.</p>
              <p><strong>2. Comercios & Anti-Fuga:</strong> Requiere dirección, GPS, pago directo y alta admin. Se valida cantidad exacta en cada retiro.</p>
              <p><strong>3. Flota & 60/40:</strong> Moto ≤ 2 años y KYC activo. Reloj de retiro automático. Reparto 60% motorizado / 40% plataforma (+100% Bot Rain), corte 12:00 AM / 12:00 PM.</p>
            </>
          )}
        </div>
        <div className="border-t bg-neutral-50 px-6 py-3.5 text-right">
          <button type="button" onClick={onClose} className="bd-btn px-5 py-2">Entendido</button>
        </div>
      </div>
    </div>
  );
}
