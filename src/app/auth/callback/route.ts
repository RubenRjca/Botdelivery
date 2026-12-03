import { NextRequest, NextResponse } from 'next/server';
import { createSupabaseAdminClient, createSupabaseServerClient } from '@/lib/supabase/server';
import { sanitizeText } from '@/lib/security/sanitize';
import { writeAuditLog } from '@/lib/security/audit';

type AllowedRole = 'cliente' | 'comercio' | 'motorizado';

function parseRole(raw: string | null | undefined): AllowedRole {
  if (raw === 'comercio' || raw === 'motorizado' || raw === 'cliente') {
    return raw;
  }
  return 'cliente';
}

export async function GET(request: NextRequest) {
  const { searchParams, origin } = request.nextUrl;
  const code = searchParams.get('code');
  const roleParam = searchParams.get('role');
  const roleCookie = request.cookies.get('bd_oauth_role')?.value;
  const selectedRole = parseRole(roleParam ?? roleCookie);

  const forwardedHost = request.headers.get('x-forwarded-host');
  const isLocal = process.env.NODE_ENV === 'development';
  const baseUrl = !isLocal && forwardedHost ? `https://${forwardedHost}` : origin;

  if (!code) {
    return NextResponse.redirect(`${baseUrl}/app?error=oauth_missing_code`);
  }

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.auth.exchangeCodeForSession(code);

  if (error || !data.user) {
    return NextResponse.redirect(`${baseUrl}/app?error=oauth_exchange_failed`);
  }

  const user = data.user;
  const admin = createSupabaseAdminClient();

  const { data: existingProfile } = await admin
    .from('profiles')
    .select('id, role, status')
    .eq('id', user.id)
    .maybeSingle();

  let finalRole: string = selectedRole;
  const now = new Date().toISOString();

  if (!existingProfile) {
    const email = (user.email || '').toLowerCase();
    const rawName =
      (user.user_metadata?.full_name as string | undefined) ||
      (user.user_metadata?.name as string | undefined) ||
      email.split('@')[0] ||
      'Usuario';
    const fullName = sanitizeText(rawName, 120);
    const status = selectedRole === 'cliente' ? 'active' : 'pending_verification';

    await admin.auth.admin.updateUserById(user.id, {
      email_confirm: true,
      app_metadata: { system_role: selectedRole },
    });

    const { error: profErr } = await admin.from('profiles').insert({
      id: user.id,
      email,
      full_name: fullName,
      phone_masked: '',
      phone_verified: false,
      role: selectedRole,
      status,
      accepted_terms_at: now,
      accepted_privacy_at: now,
      last_activity_at: now,
    });

    if (profErr) {
      return NextResponse.redirect(`${baseUrl}/app?error=profile_creation_failed`);
    }

    if (selectedRole === 'comercio') {
      await admin.from('merchants').insert({
        owner_id: user.id,
        business_name: fullName,
        category: 'Comida Rápida',
        is_profile_complete: false,
        is_approved: false,
      });
    } else if (selectedRole === 'motorizado') {
      await admin.from('couriers').insert({
        user_id: user.id,
        kyc_status: 'pending_verification',
        availability: 'ocupado',
      });
    }

    await writeAuditLog({
      actorId: user.id,
      actorRole: selectedRole,
      action: 'OAUTH_REGISTER_GOOGLE',
      entityType: 'profile',
      entityId: user.id,
      request,
    });
  } else {
    finalRole = existingProfile.role;
    if (existingProfile.status === 'suspended') {
      await supabase.auth.signOut();
      return NextResponse.redirect(`${baseUrl}/app?error=account_suspended`);
    }

    await admin
      .from('profiles')
      .update({ last_activity_at: now })
      .eq('id', user.id);

    await writeAuditLog({
      actorId: user.id,
      actorRole: finalRole,
      action: 'OAUTH_LOGIN_GOOGLE',
      entityType: 'profile',
      entityId: user.id,
      request,
    });
  }

  const response = NextResponse.redirect(`${baseUrl}/dashboard/${finalRole}`);
  response.cookies.delete('bd_oauth_role');
  return response;
}
