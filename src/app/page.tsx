'use client';

import { useState } from 'react';
import Link from 'next/link';
import { ArrowRight, Bike, CheckCircle2, ChevronDown, Clock, CloudRain, Lock, MapPin, Menu, MessageSquareMore, Package, ShieldCheck, ShoppingBag, Smartphone, Store, Utensils, X } from 'lucide-react';

const FAQS = [
  ['¿Cómo funciona el pago Zero-Touch?', 'Pagas tus compras directo al Pago Móvil del Comercio Aliado y adjuntas el comprobante privado. El envío se cotiza antes de confirmar.'],
  ['¿Cómo protege Bot Domicilio 1.0 mis datos?', 'Protocolo Escudo cifra teléfonos y direcciones en AES-256. El motorizado solo ve tu entrega activa y al completarse se sella automáticamente.'],
  ['¿Cómo opera el Bot Interactivo para Comercios?', 'Despachas en 3 clics guiados sin errores de escritura, activas el Candado Anti-Fuga y ves métricas en vivo.'],
  ['¿Cómo funcionan las ganancias 60/40 y Bot Rain?', 'El motorizado gana 60% base y 100% del recargo Bot Rain en lluvia, corte 12:00 AM y liquidación 40% hasta 12:00 PM.'],
];

const ROUTES = [
  { icon: ShoppingBag, t: 'Compras', d: 'Supermercado, farmacia y encargos.' },
  { icon: Utensils, t: 'Comida Rápida', d: 'Aliados verificados pago directo.' },
  { icon: Package, t: 'Encomiendas', d: 'Agencias y entregas trazables.' },
  { icon: MessageSquareMore, t: 'Consultas', d: 'Diligencias y consultas en sitio.' },
];

export default function LandingPage() {
  const [faq, setFaq] = useState<number | null>(0);
  const [menu, setMenu] = useState(false);

  return (
    <div className="min-h-screen bg-white text-[#262626]">
      <header className="sticky top-0 z-40 border-b bg-white/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3 sm:px-6">
          <Link href="/"><img src="/brand/logotipo.png" alt="BOT DOMICILIOS" className="h-10 w-auto object-contain" /></Link>
          <nav className="hidden items-center gap-7 text-sm font-semibold text-[#404040] lg:flex">
            <a href="#servicios" className="hover:text-[#0056A4]">Servicios</a>
            <a href="#como-funciona" className="hover:text-[#0056A4]">Cómo Funciona</a>
            <a href="#comercios" className="hover:text-[#0056A4]">Comercios</a>
            <a href="#flota" className="hover:text-[#0056A4]">Flota</a>
            <a href="#faq" className="hover:text-[#0056A4]">FAQ</a>
          </nav>
          <div className="hidden items-center gap-3 md:flex">
            <Link href="/acceso?mode=login" className="rounded-xl border border-neutral-300 px-4 py-2 text-xs font-bold">Iniciar Sesión</Link>
            <Link href="/acceso?role=cliente&mode=register" className="bd-btn">Registrarme <ArrowRight className="h-3.5 w-3.5" /></Link>
          </div>
          <button type="button" onClick={() => setMenu(!menu)} className="rounded-xl border p-2 md:hidden" aria-label="Menú">{menu ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}</button>
        </div>
        {menu && (
          <div className="border-t bg-white px-4 py-4 space-y-3 md:hidden">
            <div className="flex flex-col gap-2 text-sm font-semibold">
              {[['#servicios', 'Servicios'], ['#como-funciona', 'Cómo Funciona'], ['#comercios', 'Comercios'], ['#flota', 'Flota'], ['#faq', 'FAQ']].map(([h, l]) => <a key={h} href={h} onClick={() => setMenu(false)}>{l}</a>)}
            </div>
            <div className="grid grid-cols-2 gap-2 pt-2">
              <Link href="/acceso?mode=login" className="rounded-xl border py-2.5 text-center text-xs font-bold">Iniciar Sesión</Link>
              <Link href="/acceso?role=cliente&mode=register" className="bd-btn">Registrarme</Link>
            </div>
          </div>
        )}
      </header>

      <section className="bg-gradient-to-b from-white via-[#F5F8FC] to-white py-12 sm:py-16">
        <div className="mx-auto grid max-w-7xl grid-cols-1 items-center gap-10 px-4 sm:px-6 lg:grid-cols-12">
          <div className="lg:col-span-6 space-y-5">
            <span className="bd-in rounded-full border border-[#0056A4]/25 bg-[#0056A4]/5 px-3.5 py-1.5 text-xs font-bold text-[#0056A4]"><ShieldCheck className="h-4 w-4" /> Logística PWA • Zero-Trust</span>
            <h1 className="text-3xl font-extrabold tracking-tight text-[#030303] sm:text-5xl lg:leading-[1.1]">Envíos y domicilios con <span className="text-[#0056A4]">precisión automatizada</span>.</h1>
            <p className="max-w-xl text-base text-[#404040]">Clientes, Comercios Aliados y Flota Verificada bajo modelo <strong className="text-[#030303]">Zero-Touch</strong>: tarifa previa transparente, pago directo al aliado, radar GPS y respaldo WhatsApp.</p>
            <div className="flex flex-col gap-3 sm:flex-row">
              <Link href="/acceso?role=cliente&mode=register" className="bd-btn px-6 py-4 text-sm shadow-xl"><Smartphone className="h-4 w-4" /> Solicitar Envío <ArrowRight className="h-4 w-4" /></Link>
              <Link href="/acceso?role=comercio&mode=register" className="inline-flex items-center justify-center rounded-2xl border-2 border-[#262626] bg-white px-6 py-4 text-sm font-bold text-[#030303]">Comercio / Motorizado</Link>
            </div>
            <div className="flex flex-wrap gap-5 pt-1 text-xs font-semibold text-[#404040]">
              <span className="bd-in"><Lock className="h-4 w-4 text-[#0056A4]" /> SSL + AES-256</span>
              <span className="bd-in"><Clock className="h-4 w-4 text-[#0056A4]" /> Reloj Anti-Retrasos</span>
              <span className="bd-in"><CheckCircle2 className="h-4 w-4 text-[#0056A4]" /> PWA Instalable</span>
            </div>
          </div>

          <div className="lg:col-span-6">
            <div className="mx-auto max-w-md rounded-[2.2rem] border bg-white p-3 shadow-2xl">
              <div className="rounded-[1.75rem] bg-tech-grid p-5 text-white space-y-4">
                <div className="bd-row">
                  <div className="flex items-center gap-3">
                    <img src="/brand/isotipo.png" alt="Bot Domicilio" className="h-11 w-11 rounded-2xl bg-white p-1.5 object-contain" />
                    <div><p className="text-[11px] uppercase text-blue-300 font-bold">Radar Activo</p><p className="text-base font-extrabold">Hola, Bot Domicilio 👋</p></div>
                  </div>
                  <span className="rounded-full bg-emerald-500/20 border border-emerald-400/40 px-2.5 py-1 text-[10px] font-bold text-emerald-300">EN VIVO</span>
                </div>
                <div className="bd-box bg-white text-[#262626] shadow-lg space-y-3">
                  <div className="bd-row">
                    <div><span className="text-[11px] font-bold text-[#0056A4]">BOT-2611-A4F2</span><h3 className="bd-h2">Restaurante Mario → Zona Este</h3></div>
                    <span className="rounded-full bg-[#0056A4] px-2.5 py-1 text-[10px] font-bold text-white">En Tránsito</span>
                  </div>
                  <div className="flex items-center gap-1.5"><span className="h-3 w-3 rounded-full bg-[#0056A4]" /><span className="h-1 flex-1 rounded-full bg-[#0056A4]" /><span className="h-3 w-3 rounded-full bg-[#0056A4]" /><span className="h-1 flex-1 rounded-full bg-[#0056A4]/30" /><span className="h-3 w-3 rounded-full border-2 border-[#0056A4] bg-white" /></div>
                  <div className="bd-row text-[11px] font-semibold text-[#404040]"><span>Comercio</span><span className="text-[#0056A4]">ETA 6 min</span><span>Entrega Segura</span></div>
                </div>
                <div className="bd-row rounded-2xl bg-[#262626] p-3.5 border border-neutral-700">
                  <div className="flex items-center gap-2.5"><span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#0056A4]"><MapPin className="h-4 w-4" /></span><div><p className="text-xs font-bold">Flota Verificada</p><p className="text-[11px] text-neutral-400">Candado Anti-Fuga OK</p></div></div>
                  <span className="text-sm font-extrabold">$2.25</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section id="servicios" className="py-14 bg-white border-t">
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          <span className="text-xs font-extrabold uppercase text-[#0056A4]">4 Rutas • Delivery · Mototaxi · Flete</span>
          <h2 className="mt-1 text-2xl font-extrabold text-[#030303] sm:text-3xl">Todo lo que necesitas mover</h2>
          <div className="mt-7 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {ROUTES.map((s) => (
              <div key={s.t} className="bd-card hover:border-[#0056A4] transition">
                <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#0056A4]/10 text-[#0056A4]"><s.icon className="h-5 w-5" /></div>
                <h3 className="mt-3 text-base font-extrabold text-[#030303]">{s.t}</h3>
                <p className="mt-1 text-sm text-[#404040]">{s.d}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section id="como-funciona" className="py-14 bg-[#F5F8FC]">
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          <h2 className="text-center text-2xl font-extrabold text-[#030303] sm:text-3xl">Cómo funciona Zero-Touch</h2>
          <div className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-3">
            {[['01', 'Solicitas en segundos', 'Elige ruta o comercio, fija pin GPS y mira la tarifa oficial antes de confirmar.'], ['02', 'Pagas directo al aliado', 'Copia el Pago Móvil del comercio, transfiere directo y sube comprobante privado.'], ['03', 'Rastreo y entrega', 'Radar asigna motorizado cercano, recibes prealerta WhatsApp y pagas envío al recibir.']].map(([n, t, d]) => (
              <div key={n} className="bd-card"><span className="inline-flex h-9 w-9 items-center justify-center rounded-2xl bg-[#0056A4] text-sm font-black text-white">{n}</span><h3 className="mt-3 text-base font-extrabold text-[#030303]">{t}</h3><p className="mt-1.5 text-sm text-[#404040]">{d}</p></div>
            ))}
          </div>
        </div>
      </section>

      <section id="comercios" className="py-14 bg-white">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 grid grid-cols-1 gap-8 lg:grid-cols-2">
          <div className="bd-card p-7 flex flex-col justify-between space-y-4">
            <div className="space-y-2.5">
              <span className="bd-in rounded-full bg-[#0056A4]/10 px-3 py-1 text-xs font-bold text-[#0056A4]"><Store className="h-4 w-4" /> Comercios Aliados</span>
              <h3 className="text-2xl font-extrabold text-[#030303]">Despacha en 3 clics con el Bot Interactivo</h3>
              <p className="text-sm text-[#404040]">Candado Anti-Fuga, 0% retención de ventas y conteo diario/mensual.</p>
            </div>
            <Link href="/acceso?role=comercio&mode=register" className="bd-btn-dark py-3.5 text-sm">Registrar mi Comercio <ArrowRight className="h-4 w-4" /></Link>
          </div>
          <div id="flota" className="bd-hero p-7 flex flex-col justify-between space-y-4">
            <div className="space-y-2.5">
              <span className="bd-in rounded-full bg-[#0056A4]/25 px-3 py-1 text-xs font-bold text-blue-300"><Bike className="h-4 w-4" /> Flota Verificada</span>
              <h3 className="text-2xl font-extrabold">Ganancias 60/40 e incentivo Bot Rain 100%</h3>
              <p className="text-sm text-neutral-300 bd-in"><CloudRain className="h-4 w-4 text-blue-400" /> Corte 12:00 AM / 12:00 PM • Motos ≤ 2 años.</p>
            </div>
            <Link href="/acceso?role=motorizado&mode=register" className="bd-btn py-3.5 text-sm">Postularme como Motorizado <ArrowRight className="h-4 w-4" /></Link>
          </div>
        </div>
      </section>

      <section id="faq" className="py-14 bg-[#F5F8FC]">
        <div className="mx-auto max-w-3xl px-4 sm:px-6 space-y-3">
          <h2 className="text-center text-2xl font-extrabold text-[#030303] mb-5">Preguntas Frecuentes</h2>
          {FAQS.map(([q, a], i) => (
            <div key={q} className="rounded-2xl border bg-white overflow-hidden">
              <button type="button" onClick={() => setFaq(faq === i ? null : i)} className="bd-row w-full px-5 py-4 text-left text-sm font-bold text-[#030303]">
                <span>{q}</span><ChevronDown className={`h-4 w-4 text-[#0056A4] transition-transform ${faq === i ? 'rotate-180' : ''}`} />
              </button>
              {faq === i && <div className="border-t px-5 py-3.5 text-sm text-[#404040]">{a}</div>}
            </div>
          ))}
        </div>
      </section>

      <footer className="bg-[#030303] text-neutral-300 border-t border-neutral-800">
        <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 grid grid-cols-1 gap-8 md:grid-cols-4">
          <div className="md:col-span-2 space-y-2.5">
            <img src="/brand/logotipo.png" alt="BOT DOMICILIOS" className="h-11 w-auto" />
            <p className="max-w-md text-xs text-neutral-400">Logística inteligente Zero-Trust y Protocolo Escudo.</p>
            <span className="bd-in rounded-xl bg-[#262626] px-3 py-1.5 text-xs"><Lock className="h-3.5 w-3.5 text-[#0056A4]" /> SSL/TLS • RLS • Storage Privado</span>
          </div>
          <div>
            <h4 className="text-xs font-extrabold uppercase text-white">Accesos</h4>
            <ul className="mt-2.5 space-y-1.5 text-xs">
              <li><Link href="/acceso?role=cliente">Portal Cliente</Link></li>
              <li><Link href="/acceso?role=comercio">Comercio Aliado</Link></li>
              <li><Link href="/acceso?role=motorizado">Flota Motorizada</Link></li>
              <li><Link href="/admin/setup">Torre Control Admin</Link></li>
            </ul>
          </div>
          <div>
            <h4 className="text-xs font-extrabold uppercase text-white">Legal</h4>
            <ul className="mt-2.5 space-y-1.5 text-xs">
              <li><Link href="/privacidad">Privacidad</Link></li>
              <li><Link href="/terminos">Términos de Uso</Link></li>
            </ul>
          </div>
        </div>
        <div className="border-t border-neutral-800 py-4 text-center text-xs text-neutral-500">© {new Date().getFullYear()} Bot Domicilio 1.0 • Delivery · Mototaxi · Flete</div>
      </footer>
    </div>
  );
}
