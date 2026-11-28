'use client';

let csrf: string | null = null;
export const setClientCsrfToken = (t: string | null) => { csrf = t; };

async function getCsrf(): Promise<string> {
  if (csrf) return csrf;
  const r = await fetch('/api/auth/csrf', { credentials: 'same-origin', cache: 'no-store' });
  const d = await r.json();
  return (csrf = d.csrfToken);
}

export async function apiFetch<T = unknown>(url: string, opts: RequestInit = {}): Promise<T> {
  const m = (opts.method || 'GET').toUpperCase(), h = new Headers(opts.headers || {});
  if (m !== 'GET' && m !== 'HEAD') {
    h.set('x-csrf-token', await getCsrf());
    if (!(opts.body instanceof FormData) && !h.has('Content-Type')) h.set('Content-Type', 'application/json');
  }
  let res = await fetch(url, { ...opts, headers: h, credentials: 'same-origin', cache: 'no-store' });
  if (res.status === 403 && m !== 'GET' && (await res.clone().text()).toLowerCase().includes('csrf')) {
    csrf = null;
    h.set('x-csrf-token', await getCsrf());
    res = await fetch(url, { ...opts, headers: h, credentials: 'same-origin', cache: 'no-store' });
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((data as { error?: string })?.error || `HTTP ${res.status}`);
  return data as T;
}

export const postJson = <T = unknown>(url: string, body: unknown = {}, method = 'POST') =>
  apiFetch<T>(url, { method, body: JSON.stringify(body) });

export async function authBoot<T extends { authenticated: boolean; csrfToken: string; user?: { role: string } }>(
  role: string,
  router: { replace: (p: string) => void }
): Promise<T | null> {
  const me = await apiFetch<T>('/api/auth/me');
  setClientCsrfToken(me.csrfToken);
  if (!me.authenticated || !me.user) { router.replace('/acceso?mode=login'); return null; }
  if (me.user.role !== role) { router.replace(`/dashboard/${me.user.role}`); return null; }
  return me;
}
