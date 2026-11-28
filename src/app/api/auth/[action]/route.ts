import crypto from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { guardMutation } from '@/lib/security/api-guard';
import { getAuthContext } from '@/lib/auth/session';
import { createSupabaseAdminClient, createSupabaseServerClient } from '@/lib/supabase/server';
import { attachCsrfCookie, issueCsrfToken } from '@/lib/security/csrf';
import { decryptPII, encryptPII, hmacOtp, maskCedula, maskPhone } from '@/lib/security/crypto';
import { normalizePhoneE164, sanitizeText } from '@/lib/security/sanitize';
import { writeAuditLog } from '@/lib/security/audit';
import { err, guardAuth, ok, parseJson } from '@/lib/api/helpers';

const loginSch = z.object({ email: z.string().trim().email().max(180), password: z.string().min(6).max(128) });
const regSch = z.object({
  role: z.enum(['cliente', 'comercio', 'motorizado']), email: z.string().trim().email().max(180),
  password: z.string().min(8, 'Mínimo 8 caracteres').max(128), fullName: z.string().trim().min(2).max(120),
  phone: z.string().trim().min(7).max(25), acceptedTerms: z.literal(true, { errorMap: () => ({ message: 'Acepta Privacidad y Términos.' }) }),
  businessName: z.string().trim().max(140).optional(), category: z.string().trim().max(80).optional(),
  cedula: z.string().trim().max(30).optional(), vehicleBrandModel: z.string().trim().max(100).optional(),
  vehicleYear: z.coerce.number().int().optional(), vehiclePlate: z.string().trim().max(20).optional(),
});
const otpSch = z.object({ code: z.string().trim().regex(/^\d{6}$/, 'Código de 6 dígitos inválido') });

export async function GET(_req: NextRequest, ctx: { params: Promise<{ action: string }> }) {
  const { action } = await ctx.params;
  if (action === 'csrf') { const { nonce, token } = await issueCsrfToken(); return attachCsrfCookie(ok({ csrfToken: token }), nonce); }
  if (action !== 'me') return err('Not found', 404);
  const { nonce, token } = await issueCsrfToken(), auth = await getAuthContext();
  if (!auth) return attachCsrfCookie(ok({ authenticated: false, csrfToken: token, user: null }), nonce);

  const admin = createSupabaseAdminClient();
  let merchant = null, courier = null;
  if (auth.profile.role === 'comercio') merchant = (await admin.from('merchants').select('id,owner_id,business_name,category,written_address,latitude,longitude,map_link,pago_movil_bank,pago_movil_phone,pago_movil_doc_masked,bank_transfer_info,is_profile_complete,is_approved,total_dispatches').eq('owner_id', auth.userId).maybeSingle()).data;
  else if (auth.profile.role === 'motorizado') courier = (await admin.from('couriers').select('id,user_id,cedula_masked,vehicle_brand_model,vehicle_year,vehicle_plate,doc_cedula_path,doc_license_path,doc_insurance_path,doc_selfie_path,kyc_status,availability,current_lat,current_lng,last_location_at,total_completed_deliveries,mora_blocked,mora_reason').eq('user_id', auth.userId).maybeSingle()).data;
  return attachCsrfCookie(ok({ authenticated: true, csrfToken: token, realtimeToken: auth.accessToken, user: auth.profile, merchant, courier }), nonce);
}

export async function POST(req: NextRequest, ctx: { params: Promise<{ action: string }> }) {
  const { action } = await ctx.params, admin = createSupabaseAdminClient();

  if (action === 'logout') {
    const blk = await guardMutation(req); if (blk) return blk;
    const auth = await getAuthContext();
    await (await createSupabaseServerClient()).auth.signOut();
    if (auth) await writeAuditLog({ actorId: auth.userId, actorRole: auth.profile.role, action: 'LOGOUT', entityType: 'profile', entityId: auth.userId, request: req });
    return ok({ success: true });
  }

  if (action === 'login') {
    const blk = await guardMutation(req, { scope: 'auth_login', limit: 10, windowSeconds: 300 }); if (blk) return blk;
    const p = loginSch.safeParse(await parseJson(req)); if (!p.success) return err('Credenciales inválidas.');
    const email = p.data.email.toLowerCase(), ssr = await createSupabaseServerClient();
    const { data, error } = await ssr.auth.signInWithPassword({ email, password: p.data.password });
    if (error || !data.user) {
      await writeAuditLog({ action: 'LOGIN_FAILED', entityType: 'auth', request: req, metadata: { emailMasked: email.replace(/(^.).*(@.*$)/, '$1***$2') } });
      return err('Correo o contraseña incorrectos.', 401);
    }
    const prof = (await admin.from('profiles').select('id,role,status').eq('id', data.user.id).single()).data;
    if (!prof) return err('Perfil no encontrado.', 403);
    if (prof.status === 'suspended') { await ssr.auth.signOut(); return err('Cuenta suspendida.', 403); }
    await admin.from('profiles').update({ last_activity_at: new Date().toISOString() }).eq('id', data.user.id);
    await writeAuditLog({ actorId: data.user.id, actorRole: prof.role, action: 'LOGIN_SUCCESS', entityType: 'profile', entityId: data.user.id, request: req });
    return ok({ success: true, role: prof.role, redirectTo: `/dashboard/${prof.role}` });
  }

  if (action === 'register') {
    const blk = await guardMutation(req, { scope: 'auth_register', limit: 10, windowSeconds: 300 }); if (blk) return blk;
    const p = regSch.safeParse(await parseJson(req)); if (!p.success) return err(p.error.issues[0]?.message || 'Datos inválidos');
    const d = p.data, phone = normalizePhoneE164(d.phone);
    if (!phone) return err('Teléfono inválido (ej. +58 412 1234567).');
    if (d.role === 'comercio' && (!d.businessName || d.businessName.trim().length < 2)) return err('Nombre comercial obligatorio.');
    const yr = new Date().getFullYear();
    if (d.role === 'motorizado') {
      if (!d.cedula || d.cedula.trim().length < 5) return err('Cédula obligatoria.');
      if (!d.vehicleBrandModel || !d.vehiclePlate || !d.vehicleYear) return err('Datos de moto obligatorios.');
      if (d.vehicleYear < yr - 2 || d.vehicleYear > yr + 1) return err(`Moto debe ser ${yr - 2}+.`);
    }
    const name = sanitizeText(d.fullName, 120), email = d.email.toLowerCase();
    const { data: created, error: authErr } = await admin.auth.admin.createUser({ email, password: d.password, email_confirm: true, app_metadata: { system_role: d.role }, user_metadata: { full_name: name } });
    if (authErr || !created.user) return err(authErr?.message?.toLowerCase().includes('already') ? 'Correo ya registrado.' : 'No se pudo registrar.');

    const uid = created.user.id, status = d.role === 'cliente' ? 'active' : 'pending_verification', now = new Date().toISOString();
    const { error: profErr } = await admin.from('profiles').insert({ id: uid, email, full_name: name, phone_e164: encryptPII(phone), phone_masked: maskPhone(phone), phone_verified: false, role: d.role, status, accepted_terms_at: now, accepted_privacy_at: now });
    if (profErr) { await admin.auth.admin.deleteUser(uid); return err('Error creando perfil.', 500); }
    if (d.role === 'comercio') await admin.from('merchants').insert({ owner_id: uid, business_name: sanitizeText(d.businessName!, 140), category: sanitizeText(d.category || 'Comida Rápida', 80), is_profile_complete: false, is_approved: false });
    else if (d.role === 'motorizado') {
      const ced = sanitizeText(d.cedula!, 30);
      await admin.from('couriers').insert({ user_id: uid, cedula_encrypted: encryptPII(ced), cedula_masked: maskCedula(ced), vehicle_brand_model: sanitizeText(d.vehicleBrandModel!, 100), vehicle_year: d.vehicleYear!, vehicle_plate: sanitizeText(d.vehiclePlate!.toUpperCase(), 20), kyc_status: 'pending_verification', availability: 'ocupado' });
    }
    await (await createSupabaseServerClient()).auth.signInWithPassword({ email, password: d.password });
    await writeAuditLog({ actorId: uid, actorRole: d.role, action: 'USER_REGISTERED', entityType: 'profile', entityId: uid, request: req, metadata: { role: d.role, status } });
    return ok({ success: true, role: d.role, status, redirectTo: `/dashboard/${d.role}` });
  }

  if (action === 'otp') {
    const { auth, res } = await guardAuth(req, 'otp_send', 4); if (!auth) return res!;
    const prof = (await admin.from('profiles').select('phone_e164,phone_masked').eq('id', auth.userId).single()).data;
    if (!prof) return err('Perfil no encontrado', 404);
    const code = String(crypto.randomInt(100000, 999999));
    await admin.from('otp_challenges').insert({ user_id: auth.userId, phone_e164: prof.phone_masked, code_hash: hmacOtp(`${auth.userId}:${code}`), expires_at: new Date(Date.now() + 300e3).toISOString() });
    const whatsappVerifyUrl = `https://wa.me/${decryptPII(prof.phone_e164).replace(/[^\d]/g, '')}?text=${encodeURIComponent(`🔐 Bot Domicilio 1.0 — Código: ${code} (5 min)`)}`;
    await writeAuditLog({ actorId: auth.userId, actorRole: auth.profile.role, action: 'OTP_CHALLENGE_ISSUED', entityType: 'otp_challenges', entityId: auth.userId, request: req });
    return ok({ success: true, phoneMasked: prof.phone_masked, whatsappVerifyUrl, sandboxNotice: 'Verificación WhatsApp / Sandbox activa.', sandboxCode: process.env.TWILIO_ACCOUNT_SID ? undefined : code });
  }
  return err('Not found', 404);
}

export async function PUT(req: NextRequest, ctx: { params: Promise<{ action: string }> }) {
  if ((await ctx.params).action !== 'otp') return err('Not found', 404);
  const { auth, res } = await guardAuth(req, 'otp_verify', 6); if (!auth) return res!;
  const p = otpSch.safeParse(await parseJson(req)); if (!p.success) return err('Código inválido.');
  const admin = createSupabaseAdminClient();
  const ch = (await admin.from('otp_challenges').select('*').eq('user_id', auth.userId).is('verified_at', null).order('created_at', { ascending: false }).limit(1).maybeSingle()).data;
  if (!ch) return err('Sin código activo.');
  if (new Date(ch.expires_at).getTime() < Date.now()) return err('Código expirado.');
  if (ch.attempts >= 5) return err('Demasiados intentos.', 429);
  if (ch.code_hash !== hmacOtp(`${auth.userId}:${p.data.code}`)) { await admin.from('otp_challenges').update({ attempts: ch.attempts + 1 }).eq('id', ch.id); return err('Código incorrecto.'); }
  await admin.from('otp_challenges').update({ verified_at: new Date().toISOString() }).eq('id', ch.id);
  await admin.from('profiles').update({ phone_verified: true }).eq('id', auth.userId);
  await writeAuditLog({ actorId: auth.userId, actorRole: auth.profile.role, action: 'PHONE_VERIFIED', entityType: 'profile', entityId: auth.userId, request: req });
  return ok({ success: true, phoneVerified: true });
}
