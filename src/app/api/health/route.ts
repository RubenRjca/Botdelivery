import { NextResponse } from 'next/server';

export async function GET() {
  return NextResponse.json({
    ok: true,
    service: 'Bot Domicilio 1.0',
    security: 'Zero-Trust Escudo Active',
    timestamp: new Date().toISOString(),
  });
}
