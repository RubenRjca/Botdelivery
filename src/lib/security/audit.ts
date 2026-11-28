import { NextRequest } from 'next/server';
import { createSupabaseAdminClient } from '@/lib/supabase/server';
import { getClientIp } from '@/lib/security/rate-limit';

export async function writeAuditLog(params: {
  actorId?: string | null;
  actorRole?: string | null;
  action: string;
  entityType: string;
  entityId?: string | null;
  request?: NextRequest;
  metadata?: Record<string, unknown>;
}) {
  try {
    const admin = createSupabaseAdminClient();
    const ip = params.request ? getClientIp(params.request) : null;
    const ua = params.request ? params.request.headers.get('user-agent')?.slice(0, 250) ?? null : null;

    await admin.from('audit_logs').insert({
      actor_id: params.actorId ?? null,
      actor_role: params.actorRole ?? null,
      action: params.action,
      entity_type: params.entityType,
      entity_id: params.entityId ?? null,
      ip_address: ip,
      user_agent: ua,
      metadata: params.metadata ?? {},
    });
  } catch (err) {
    console.error('[AUDIT_LOG_ERROR]', err);
  }
}
