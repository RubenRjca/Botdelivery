import { NextResponse } from 'next/server';

const ALLOWED_ASSETS = new Set([
  'isotipo.png',
  'isotipo-white.png',
  'logo.png',
  'logotipo.png',
  'icon-192.png',
  'icon-512.png',
]);

export async function GET(
  _req: Request,
  context: { params: Promise<{ asset: string }> }
) {
  const { asset } = await context.params;
  if (!ALLOWED_ASSETS.has(asset)) {
    return new NextResponse('Not Found', { status: 404 });
  }
  const baseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!baseUrl) {
    return new NextResponse('Config Error', { status: 500 });
  }
  const res = await fetch(`${baseUrl}/storage/v1/object/public/brand-assets/${asset}`, {
    next: { revalidate: 86400 },
  });
  if (!res.ok) {
    return new NextResponse('Not Found', { status: 404 });
  }
  const buf = await res.arrayBuffer();
  return new NextResponse(buf, {
    status: 200,
    headers: {
      'Content-Type': 'image/png',
      'Cache-Control': 'public, max-age=31536000, immutable',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}
