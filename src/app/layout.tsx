import type { Metadata, Viewport } from 'next';
import { Plus_Jakarta_Sans } from 'next/font/google';
import './globals.css';
import { ServiceWorkerRegister } from '@/components/pwa/ServiceWorkerRegister';
import { PwaStandaloneDetector } from '@/components/pwa/PwaStandaloneDetector';
import { MediaProtectionGuard } from '@/components/security/MediaProtectionGuard';

const plusJakarta = Plus_Jakarta_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700', '800'],
  variable: '--font-plus-jakarta',
});

export const metadata: Metadata = {
  title: 'Bot Domicilio 1.0 | Logística Inteligente Zero-Touch',
  description:
    'Plataforma PWA de logística inteligente en tiempo real entre Clientes, Comercios Aliados y Flota Verificada con Arquitectura Blindada Zero-Trust.',
  manifest: '/manifest.json',
  icons: {
    icon: '/brand/isotipo.png',
    apple: '/brand/icon-192.png',
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: 'black-translucent',
    title: 'Bot Domicilio',
  },
};

export const viewport: Viewport = {
  themeColor: '#0056A4',
  width: 'device-width',
  initialScale: 1,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="es" className={plusJakarta.variable}>
      <body className="font-sans antialiased bg-white text-[#262626] selection:bg-[#0056A4] selection:text-white">
        {children}
        <MediaProtectionGuard />
        <PwaStandaloneDetector />
        <ServiceWorkerRegister />
      </body>
    </html>
  );
}
