import { Lock, ShieldCheck } from 'lucide-react';

export function SecurityShieldNotice({
  variant = 'registration',
  dark = false,
}: {
  variant?: 'registration' | 'checkout';
  dark?: boolean;
}) {
  if (variant === 'checkout') {
    return (
      <div
        className={`flex items-start gap-3 rounded-2xl border p-3.5 text-xs leading-relaxed ${
          dark
            ? 'border-[#0056A4]/40 bg-[#262626] text-neutral-200'
            : 'border-[#0056A4]/20 bg-[#0056A4]/[0.04] text-[#262626]'
        }`}
      >
        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#0056A4]" />
        <div>
          <p className="font-semibold text-[#0056A4]">Validación Segura & Monitoreo en Tiempo Real</p>
          <p className={dark ? 'text-neutral-300' : 'text-[#404040]'}>
            Esta plataforma opera bajo validación antifraude, cálculo de tarifa verificado en servidor,
            comprobantes en almacén privado (URLs de 60s) y monitoreo GPS en vivo.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div
      className={`flex items-start gap-3 rounded-2xl border p-3.5 text-xs leading-relaxed ${
        dark
          ? 'border-[#0056A4]/40 bg-[#262626] text-neutral-200'
          : 'border-[#0056A4]/25 bg-[#0056A4]/[0.04] text-[#262626]'
      }`}
    >
      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#0056A4]/15 text-[#0056A4]">
        <Lock className="h-4 w-4" />
      </div>
      <p className={dark ? 'text-neutral-200' : 'text-[#404040]'}>
        <span className={`font-semibold ${dark ? 'text-white' : 'text-[#030303]'}`}>
          Protocolo de Privacidad Escudo:
        </span>{' '}
        Conexión cifrada de extremo a extremo (SSL/TLS). Tus datos personales y documentos están
        protegidos bajo nuestro Protocolo de Privacidad Escudo y nunca serán compartidos con terceros
        no autorizados.
      </p>
    </div>
  );
}
