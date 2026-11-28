import { NextRequest } from 'next/server';
import { z } from 'zod';
import { createSupabaseAdminClient } from '@/lib/supabase/server';
import { writeAuditLog } from '@/lib/security/audit';
import { err, guardAuth, ok, parseJson } from '@/lib/api/helpers';

const BUCKETS = new Set(['kyc-documents', 'payment-proofs']);
const MIME = new Set(['image/jpeg', 'image/png', 'image/webp', 'application/pdf']);
const KYC = new Set(['doc_cedula_path', 'doc_license_path', 'doc_insurance_path', 'doc_selfie_path']);
const signSch = z.object({ bucket: z.enum(['kyc-documents', 'payment-proofs']), path: z.string().trim().min(5).max(300) });

export async function POST(req: NextRequest, ctx: { params: Promise<{ action: string }> }) {
  const { action } = await ctx.params, admin = createSupabaseAdminClient();

  if (action === 'upload') {
    const { auth, res } = await guardAuth(req, 'storage_upload', 20); if (!auth) return res!;
    const fd = await req.formData(), file = fd.get('file'), bucket = String(fd.get('bucket') || ''), docField = fd.get('docField') ? String(fd.get('docField')) : null;
    if (!BUCKETS.has(bucket)) return err('Bucket inválido.');
    if (bucket === 'kyc-documents' && auth.profile.role !== 'motorizado' && auth.profile.role !== 'admin') return err('Solo motorizados.', 403);
    if (!(file instanceof File)) return err('Archivo requerido.');
    if (!MIME.has(file.type)) return err('Usa JPG, PNG, WEBP o PDF.');
    if (file.size > 5 * 1024 * 1024) return err('Máximo 5MB.');

    const ext = file.type === 'application/pdf' ? 'pdf' : file.type.split('/')[1].replace('jpeg', 'jpg');
    const path = `${auth.userId}/${docField && KYC.has(docField) ? docField : 'proof'}_${Date.now()}.${ext}`;
    const { error: uErr } = await admin.storage.from(bucket).upload(path, Buffer.from(await file.arrayBuffer()), { contentType: file.type, upsert: true });
    if (uErr) return err('Error subiendo archivo.', 500);
    if (bucket === 'kyc-documents' && docField && KYC.has(docField)) await admin.from('couriers').update({ [docField]: path, updated_at: new Date().toISOString() }).eq('user_id', auth.userId);
    await writeAuditLog({ actorId: auth.userId, actorRole: auth.profile.role, action: 'PRIVATE_FILE_UPLOADED', entityType: bucket, entityId: path, request: req });
    return ok({ success: true, bucket, path, securityNote: 'Guardado en Storage Privado.' });
  }

  if (action === 'signed-url') {
    const { auth, res } = await guardAuth(req, 'signed_url', 40); if (!auth) return res!;
    const p = signSch.safeParse(await parseJson(req)); if (!p.success || p.data.path.includes('..')) return err('Parámetros inválidos.');
    const { bucket, path } = p.data;
    let okAuth = auth.profile.role === 'admin' || path.startsWith(`${auth.userId}/`);
    if (!okAuth && bucket === 'payment-proofs' && auth.profile.role === 'comercio') {
      const m = (await admin.from('merchants').select('id').eq('owner_id', auth.userId).maybeSingle()).data;
      if (m && (await admin.from('orders').select('id').eq('merchant_id', m.id).eq('payment_proof_path', path).maybeSingle()).data) okAuth = true;
    }
    if (!okAuth) {
      await writeAuditLog({ actorId: auth.userId, actorRole: auth.profile.role, action: 'SIGNED_URL_DENIED', entityType: bucket, entityId: path, request: req });
      return err('Acceso denegado (Escudo).', 403);
    }
    const { data, error } = await admin.storage.from(bucket).createSignedUrl(path, 60);
    if (error || !data?.signedUrl) return err('No se pudo generar URL.', 404);
    await writeAuditLog({ actorId: auth.userId, actorRole: auth.profile.role, action: 'SIGNED_URL_ISSUED_60S', entityType: bucket, entityId: path, request: req });
    return ok({ signedUrl: data.signedUrl, expiresInSeconds: 60 });
  }
  return err('Not found', 404);
}
