import { NextRequest } from 'next/server';
import { z } from 'zod';
import { createSupabaseAdminClient } from '@/lib/supabase/server';
import { encryptPII, maskCedula } from '@/lib/security/crypto';
import { isValidHttpOrMapUrl, normalizePhoneE164, sanitizeText } from '@/lib/security/sanitize';
import { writeAuditLog } from '@/lib/security/audit';
import { err, guardAuth, ok, parseJson } from '@/lib/api/helpers';

const schema = z.object({
  businessName: z.string().trim().min(2).max(140), category: z.string().trim().min(2).max(80),
  writtenAddress: z.string().trim().min(5, 'Dirección escrita requerida').max(300),
  latitude: z.coerce.number().min(-90).max(90), longitude: z.coerce.number().min(-180).max(180),
  mapLink: z.string().trim().max(400).optional().or(z.literal('')),
  pagoMovilBank: z.string().trim().min(2).max(80), pagoMovilPhone: z.string().trim().min(7).max(25),
  pagoMovilDoc: z.string().trim().min(5).max(30), bankTransferInfo: z.string().trim().max(240).optional().or(z.literal('')),
});

export async function PATCH(req: NextRequest) {
  const { auth, res } = await guardAuth(req, 'merchant_profile', 20, ['comercio']); if (!auth) return res!;
  const p = schema.safeParse(await parseJson(req));
  if (!p.success) return err(p.error.issues[0]?.message || 'Datos incompletos.');

  const d = p.data, pmPhone = normalizePhoneE164(d.pagoMovilPhone);
  if (!pmPhone) return err('Teléfono Pago Móvil inválido.');
  if (d.mapLink && !isValidHttpOrMapUrl(d.mapLink)) return err('El enlace debe iniciar con https://.');

  const admin = createSupabaseAdminClient();
  const ex = (await admin.from('merchants').select('id').eq('owner_id', auth.userId).single()).data;
  if (!ex) return err('Comercio no encontrado.', 404);

  const doc = sanitizeText(d.pagoMovilDoc, 30);
  const { data: merchant, error } = await admin.from('merchants').update({
    business_name: sanitizeText(d.businessName, 140), category: sanitizeText(d.category, 80),
    written_address: sanitizeText(d.writtenAddress, 300), latitude: d.latitude, longitude: d.longitude,
    map_link: d.mapLink ? d.mapLink.trim() : null, pago_movil_bank: sanitizeText(d.pagoMovilBank, 80),
    pago_movil_phone: pmPhone, pago_movil_doc_encrypted: encryptPII(doc), pago_movil_doc_masked: maskCedula(doc),
    bank_transfer_info: d.bankTransferInfo ? sanitizeText(d.bankTransferInfo, 240) : null,
    is_profile_complete: true, updated_at: new Date().toISOString(),
  }).eq('id', ex.id).select('id,owner_id,business_name,category,written_address,latitude,longitude,map_link,pago_movil_bank,pago_movil_phone,pago_movil_doc_masked,bank_transfer_info,is_profile_complete,is_approved,total_dispatches').single();

  if (error) return err('No se pudo actualizar.', 500);
  await writeAuditLog({ actorId: auth.userId, actorRole: 'comercio', action: 'MERCHANT_PROFILE_UPDATED', entityType: 'merchant', entityId: ex.id, request: req });
  return ok({ success: true, merchant });
}
