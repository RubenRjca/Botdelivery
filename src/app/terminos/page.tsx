import Link from 'next/link';
import { ArrowLeft, FileText } from 'lucide-react';

export default function TerminosPage() {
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
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#0056A4]/10 text-[#0056A4]"><FileText className="h-6 w-6" /></div>
            <div><h1 className="text-2xl font-extrabold text-[#030303]">Términos y Condiciones</h1><p className="text-xs text-[#404040]">Bot Domicilio 1.0 • Normativa Zero-Touch</p></div>
          </div>
          <div className="space-y-3 text-sm text-[#404040]">
            <p><strong>1. Zero-Touch:</strong> El pago del producto va directo al Comercio Aliado y el envío se calcula en servidor según distancia GPS, zonas fijas o Bot Rain.</p>
            <p><strong>2. Comercios & Candado Anti-Fuga:</strong> El Bot exige dirección escrita, GPS, pago directo y alta administrativa. En cada retiro se valida la cantidad exacta de paquetes.</p>
            <p><strong>3. Flota & 60/40:</strong> Requiere moto ≤ 2 años y KYC activo. Reloj de retiro automático con reasignación por retraso. Esquema base 60% motorizado / 40% plataforma (+100% Bot Rain al motorizado), corte 12:00 AM y plazo 12:00 PM.</p>
          </div>
        </div>
      </main>
    </div>
  );
}
