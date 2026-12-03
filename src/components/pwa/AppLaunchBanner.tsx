'use client';

export function AppLaunchBanner() {
  return (
    <section
      aria-label="Bot Domicilio AppWeb"
      className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#0056A4] via-[#004A8F] to-[#003366] px-6 py-5 sm:px-8 sm:py-6 text-white shadow-xl border border-white/10"
    >
      {/* Subtle low-opacity micro-SVG delivery pattern */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-[0.09]"
      >
        <svg className="h-full w-full" xmlns="http://www.w3.org/2000/svg">
          <defs>
            <pattern
              id="delivery-micro-pattern"
              width="120"
              height="120"
              patternUnits="userSpaceOnUse"
            >
              {/* Delivery Moto */}
              <g transform="translate(12, 14)" stroke="currentColor" strokeWidth="1.5" fill="none" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="5" cy="14" r="3" />
                <circle cx="19" cy="14" r="3" />
                <path d="M8 14h6l2-6h-5l-1 3H7" />
                <path d="M14 8l2-3h3" />
              </g>
              {/* Package / Box */}
              <g transform="translate(72, 16)" stroke="currentColor" strokeWidth="1.5" fill="none" strokeLinecap="round" strokeLinejoin="round">
                <path d="M12 2L3 7v10l9 5 9-5V7l-9-5z" />
                <path d="M3 7l9 5 9-5" />
                <path d="M12 12v10" />
              </g>
              {/* GPS Location Pin */}
              <g transform="translate(44, 62)" stroke="currentColor" strokeWidth="1.5" fill="none" strokeLinecap="round" strokeLinejoin="round">
                <path d="M12 21s-6-5.6-6-10a6 6 0 1112 0c0 4.4-6 10-6 10z" />
                <circle cx="12" cy="11" r="2.2" />
              </g>
              {/* Order Bag */}
              <g transform="translate(14, 78)" stroke="currentColor" strokeWidth="1.5" fill="none" strokeLinecap="round" strokeLinejoin="round">
                <path d="M6 7h12l1 12H5L6 7z" />
                <path d="M9 7V5a3 3 0 016 0v2" />
              </g>
              {/* Express Clock */}
              <g transform="translate(86, 76)" stroke="currentColor" strokeWidth="1.5" fill="none" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="11" cy="11" r="7.5" />
                <path d="M11 7v4l2.5 2" />
              </g>
            </pattern>
          </defs>
          <rect width="100%" height="100%" fill="url(#delivery-micro-pattern)" />
        </svg>
      </div>

      {/* Subtle ambient glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-10 -top-10 h-44 w-44 rounded-full bg-[#38BDF8]/20 blur-3xl"
      />

      <div className="relative z-10 flex flex-col-reverse items-center justify-between gap-4 sm:flex-row sm:gap-6">
        <div className="text-center sm:text-left space-y-2 max-w-sm">
          <span className="inline-flex items-center rounded-full bg-white/15 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-sky-100 backdrop-blur-sm border border-white/15">
            Muy pronto
          </span>
          <h1 className="text-xl sm:text-2xl font-extrabold leading-tight tracking-tight text-white">
            Estamos creando algo especial para ti
          </h1>
        </div>

        {/* 3D Bot Character */}
        <div className="relative flex-shrink-0">
          <div
            aria-hidden="true"
            className="absolute inset-x-4 -bottom-1 h-4 rounded-full bg-black/35 blur-md"
          />
          <img
            src="/brand/bot-3d.png"
            alt="Bot Domicilio 3D"
            className="relative h-24 w-24 sm:h-28 sm:w-28 rounded-2xl object-contain drop-shadow-[0_10px_18px_rgba(0,0,0,0.35)]"
          />
        </div>
      </div>
    </section>
  );
}
