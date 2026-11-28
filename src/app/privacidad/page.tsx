import Link from 'next/link';
import { ArrowLeft, Lock, ShieldCheck } from 'lucide-react';

export default function PrivacidadPage() {
  return (
    <div className="min-h-screen bg-[#F5F7FA] text-[#262626]">
      <header className="bg-[#030303] text-white py-4 px-6">
        <div className="mx-auto flex max-w-4xl items-center justify-between">
          <Link href="/" className="inline-flex items-center gap-2 text-sm font-semibold hover:text-blue-300"><ArrowLeft className="h-4 w-4" /> Volver</Link>
          <img src="/brand/logo.png" alt="BOT" className="h-7 w-auto" />
        </div>
      </header>
      <main className="mx-auto max-w-4xl px-4 py-10">
        <div className="bd-card sm:p-10 space-y-5">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#0056A4]/10 text-[#0056A4]"><ShieldCheck className="h-6 w-6" /></div>
            <div><h1 className="text-2xl font-extrabold text-[#030303]">Política de Privacidad</h1><p className="text-xs text-[#404040]">Protocolo Escudo • Zero-Trust</p></div>
          </div>
          <div className="bd-info flex items-start gap-2.5"><Lock className="h-4 w-4 shrink-0 mt-0.5" /> Conexión cifrada SSL/TLS. Tus datos y documentos nunca se comparten con terceros no autorizados.</div>
          <div className="space-y-3 text-sm text-[#404040]">
            <p><strong>1. Cifrado AES-256-GCM:</strong> Teléfonos, cédulas, RIF y direcciones exactas se cifran antes de guardarse y se enmascaran en listados secundarios.</p>
            <p><strong>2. Aislamiento RLS + RBAC:</strong> Cada rol solo accede a sus propios registros. El motorizado únicamente ve la dirección exacta durante la entrega activa; al entregarse se oculta automáticamente.</p>
            <p><strong>3. Bóveda Privada:</strong> Cédulas, licencias, seguros RCV, selfies y comprobantes viven en buckets privados sin URLs públicas, accesibles solo con enlaces firmados de 60 segundos.</p>
            <p><strong>4. Auditoría Inmutable:</strong> Cierre automático por inactividad y registro append-only de acciones críticas.</p>
          </div>
        </div>
      </main>
    </div>
  );
}
