# Bot Domicilio 1.0

Plataforma PWA de logística inteligente en tiempo real (**Delivery · Mototaxi · Flete**) bajo arquitectura **Zero-Trust** y **Protocolo de Privacidad Escudo**, conectando **Clientes**, **Comercios Aliados**, **Flota Motorizada Verificada** y **Torre de Control Administrativa**.

## Características Principales

- **4 Rutas de Servicio:** Compras, Comida Rápida, Encomiendas y Consultas.
- **Modelo Zero-Touch:** Cotización previa transparente basada en distancia real / zonas fijas, pago directo al Comercio Aliado y validación con comprobantes privados.
- **Bot Interactivo para Comercios + Candado Anti-Fuga:** Despacho guiado en 3 pasos, soporte multi-parada y validación obligatoria de paquetes retirados por el motorizado.
- **Flota Motorizada & Esquema 60/40 + Bot Rain:** Validación KYC documental, reloj automático anti-retrasos con reasignación por GPS, liquidación diaria 60/40 (corte 12:00 AM / 12:00 PM) e incentivo **Bot Rain** 100% para el motorizado.
- **Protocolo Escudo (Zero-Trust):**
  - Cifrado **AES-256-GCM** para PII sensible (teléfonos, cédulas, RIF y direcciones exactas).
  - Bóveda privada en Supabase Storage (`kyc-documents`, `payment-proofs`) con URLs firmadas efímeras de 60 segundos.
  - Protección CSRF (`Double-Submit` HMAC), Rate Limiting distribuido en PostgreSQL, validación de esquemas con Zod, cabeceras CSP/HSTS estrictas, cierre por inactividad y auditoría inmutable (`audit_logs`).

## Stack Tecnológico

- **Frontend / Backend:** Next.js 15 (App Router), React 19, TypeScript, Tailwind CSS v4
- **Base de Datos, Auth, Storage y Realtime:** Supabase (PostgreSQL + RLS + Realtime)
- **Mapas & Rutas:** MapLibre GL + OSRM / Mapbox / fallback Haversine
- **Despliegue:** Vercel

## Variables de Entorno Requeridas

Configura estas variables en `.env.local` (desarrollo) y en **Vercel → Settings → Environment Variables**:

- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`
- `SUPABASE_SERVICE_ROLE_KEY`
- `DATA_ENCRYPTION_KEY` (clave hexadecimal de 64 caracteres para AES-256-GCM)
- `CSRF_SECRET`
- `OTP_HMAC_SECRET`
- `ADMIN_BOOTSTRAP_KEY` (para el alta única inicial en `/admin/setup`)
- Opcionales: `MAPBOX_ACCESS_TOKEN`, `MAKE_WEBHOOK_URL`, `MAKE_WEBHOOK_SECRET`, `NEXT_PUBLIC_SITE_URL`

## Desarrollo Local y Build

```bash
npm install
npm run dev
```

Para validar compilación de producción antes de desplegar:

```bash
npx tsc --noEmit
npm run build
```

## Estructura Principal

- `src/app/page.tsx` — Landing pública
- `src/app/acceso/page.tsx` — Registro e inicio de sesión multi-rol
- `src/app/admin/setup/page.tsx` — Alta inicial única de Super Administrador
- `src/app/dashboard/cliente/page.tsx` — Portal Cliente
- `src/app/dashboard/comercio/page.tsx` — Panel Comercio Aliado + Bot Interactivo
- `src/app/dashboard/motorizado/page.tsx` — Panel Flota Motorizada + Billetera 60/40
- `src/app/dashboard/admin/page.tsx` — Torre de Control Administrativa
- `src/app/api/**` — API Routes seguras con Zod, CSRF, Rate Limit y RBAC
- `src/lib/**` — Cifrado AES-256-GCM, CSRF, sesiones, routing y tarifas

## Sincronización con GitHub y Vercel

```bash
git branch -M main
git remote add origin https://github.com/RubenRjca/Botdelivery.git
git push -u origin main
```

Una vez subida la rama `main`, Vercel compilará automáticamente mediante `npm run build` (`next build`).
