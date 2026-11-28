import { NextRequest } from 'next/server';
import { z } from 'zod';
import { createSupabaseAdminClient } from '@/lib/supabase/server';
import { sanitizeText } from '@/lib/security/sanitize';
import { writeAuditLog } from '@/lib/security/audit';
import { err, guardAuth, ok, parseJson } from '@/lib/api/helpers';

const sch = z.object({ settlementId: z.string().uuid(), paymentReference: z.string().trim().min(4, 'Referencia requerida').max(80), proofPath: z.string().trim().min(5, 'Comprobante requerido').max(300) });

export async function POST(req: NextRequest) {
  const { auth, res } = await guardAuth(req, 'settlement_submit', 15, ['motorizado']); if (!auth) return res!;
  const p = sch.safeParse(await parseJson(req)); if (!p.success) return err(p.error.issues[0]?.message || 'Datos inválidos.');
  const admin = createSupabaseAdminClient();
  const c = (await admin.from('couriers').select('id').eq('user_id', auth.userId).single()).data;
  if (!c) return err('Motorizado no encontrado.', 404);
  const s = (await admin.from('courier_settlements').select('*').eq('id', p.data.settlementId).eq('courier_id', c.id).single()).data;
  if (!s) return err('Liquidación no encontrada.', 404);
  if (!p.data.proofPath.startsWith(`${auth.userId}/`)) return err('Comprobante no autorizado.', 403);
  await admin.from('courier_settlements').update({ payment_reference: sanitizeText(p.data.paymentReference, 80), proof_path: p.data.proofPath, status: 'submitted', updated_at: new Date().toISOString() }).eq('id', s.id);
  await writeAuditLog({ actorId: auth.userId, actorRole: 'motorizado', action: 'SETTLEMENT_PROOF_SUBMITTED', entityType: 'courier_settlement', entityId: s.id, request: req });
  return ok({ success: true, message: 'Comprobante enviado al Administrador para conciliación 60/40.' });
}
