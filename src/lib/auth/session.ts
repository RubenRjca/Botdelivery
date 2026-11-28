import { NextResponse } from 'next/server';
import { createSupabaseAdminClient, createSupabaseServerClient } from '@/lib/supabase/server';
import type { ProfileSummary, UserRole } from '@/lib/types';

export interface AuthContext {
  userId: string;
  accessToken: string | null;
  profile: ProfileSummary;
}

export async function getAuthContext(): Promise<AuthContext | null> {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if (error || !user) return null;

  const {
    data: { session },
  } = await supabase.auth.getSession();

  const admin = createSupabaseAdminClient();
  const { data: profile } = await admin
    .from('profiles')
    .select('id, email, full_name, phone_masked, phone_verified, role, status, last_activity_at, created_at')
    .eq('id', user.id)
    .single();

  if (!profile) return null;

  return {
    userId: user.id,
    accessToken: session?.access_token ?? null,
    profile: profile as ProfileSummary,
  };
}

export async function requireRole(allowedRoles?: UserRole[]): Promise<{
  auth?: AuthContext;
  errorResponse?: NextResponse;
}> {
  const ctx = await getAuthContext();
  if (!ctx) {
    return {
      errorResponse: NextResponse.json(
        { error: 'Sesión no iniciada o expirada. Inicia sesión para continuar.' },
        { status: 401 }
      ),
    };
  }

  if (ctx.profile.status === 'suspended') {
    return {
      errorResponse: NextResponse.json(
        { error: 'Tu cuenta ha sido suspendida por el Administrador.' },
        { status: 403 }
      ),
    };
  }

  if (allowedRoles && !allowedRoles.includes(ctx.profile.role)) {
    return {
      errorResponse: NextResponse.json(
        { error: 'Acceso denegado: rol no autorizado para esta operación.' },
        { status: 403 }
      ),
    };
  }

  // Update last activity timestamp quietly
  const admin = createSupabaseAdminClient();
  void admin
    .from('profiles')
    .update({ last_activity_at: new Date().toISOString() })
    .eq('id', ctx.userId);

  return { auth: ctx };
}
