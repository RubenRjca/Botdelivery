import crypto from 'crypto';
import { getServerEnv } from '@/lib/env';

export function buildWhatsappPrealertUrl(params: {
  customerPhoneE164: string;
  customerName: string;
  merchantName: string;
  orderCode: string;
  totalFeeUsd: number;
  totalFeeBs: number;
  packageCount: number;
}): string {
  const digits = params.customerPhoneE164.replace(/[^\d]/g, '');
  const message = [
    `🤖 *BOT DOMICILIO 1.0* — Prealerta de Entrega`,
    ``,
    `Hola *${params.customerName}*, tu pedido de *${params.merchantName}* (${params.orderCode}) ya salió en ruta contigo 🛵`,
    `📦 Paquetes confirmados: *${params.packageCount}*`,
    `💵 Tarifa oficial Delivery: *$${params.totalFeeUsd.toFixed(2)}* (Ref. Bs ${params.totalFeeBs.toFixed(2)})`,
    `🛡️ Servicio monitoreado bajo Protocolo Zero-Touch.`,
  ].join('\n');

  return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;
}

export async function dispatchMakeWebhook(
  event: string,
  payload: Record<string, unknown>
): Promise<void> {
  try {
    const { makeWebhookUrl, makeWebhookSecret } = getServerEnv();
    if (!makeWebhookUrl) return;

    const body = JSON.stringify({
      event,
      timestamp: new Date().toISOString(),
      payload,
    });

    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };

    if (makeWebhookSecret) {
      headers['X-BotDomicilio-Signature'] = crypto
        .createHmac('sha256', makeWebhookSecret)
        .update(body)
        .digest('hex');
    }

    await fetch(makeWebhookUrl, {
      method: 'POST',
      headers,
      body,
      signal: AbortSignal.timeout(3500),
    });
  } catch (err) {
    console.warn('[MAKE_WEBHOOK_SKIP]', err);
  }
}
