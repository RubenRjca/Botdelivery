'use client';

import { createClient, SupabaseClient } from '@supabase/supabase-js';

let realtimeClient: SupabaseClient | null = null;

export function getRealtimeClient(accessToken?: string): SupabaseClient | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anonKey) return null;

  if (!realtimeClient) {
    realtimeClient = createClient(url, anonKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
      },
    });
  }

  if (accessToken) {
    realtimeClient.realtime.setAuth(accessToken);
  }
  return realtimeClient;
}
