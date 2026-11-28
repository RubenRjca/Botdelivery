export function getPublicEnv() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anonKey) {
    throw new Error('Missing public Supabase configuration');
  }
  return {
    supabaseUrl: url,
    supabaseAnonKey: anonKey,
    appName: process.env.NEXT_PUBLIC_APP_NAME || 'Bot Domicilio 1.0',
  };
}

export function getServerEnv() {
  if (typeof window !== 'undefined') {
    throw new Error('Security Violation: getServerEnv() cannot execute in browser');
  }
  const pub = getPublicEnv();
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const encryptionKey = process.env.DATA_ENCRYPTION_KEY;
  const csrfSecret = process.env.CSRF_SECRET;
  const otpSecret = process.env.OTP_HMAC_SECRET;

  if (!serviceRoleKey || !encryptionKey || !csrfSecret || !otpSecret) {
    throw new Error('Missing server-side security environment variables');
  }

  return {
    ...pub,
    serviceRoleKey,
    encryptionKey,
    csrfSecret,
    otpSecret,
    adminBootstrapKey: process.env.ADMIN_BOOTSTRAP_KEY || '',
    mapboxToken: process.env.MAPBOX_ACCESS_TOKEN || '',
    makeWebhookUrl: process.env.MAKE_WEBHOOK_URL || '',
    makeWebhookSecret: process.env.MAKE_WEBHOOK_SECRET || '',
  };
}
