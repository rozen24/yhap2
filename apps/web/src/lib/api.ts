export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public body?: Record<string, any>,
  ) {
    super(message);
  }
}

type Query = Record<string, string | number | boolean | null | undefined>;
export interface ApiOptions {
  method?: string;
  body?: unknown;
  query?: Query;
  form?: FormData;
}

const NO_REFRESH = ['/auth/login', '/auth/refresh', '/auth/logout', '/auth/register', '/auth/verify-phone', '/auth/resend-otp', '/auth/forgot-password', '/auth/reset-password'];
let refreshing: Promise<boolean> | null = null;

/** One refresh at a time, shared by every request that hits an expired access token. */
function refreshSession(): Promise<boolean> {
  refreshing ??= fetch('/api/v1/auth/refresh', {
    method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: '{}',
  })
    .then((r) => r.ok)
    .catch(() => false)
    .finally(() => { refreshing = null; });
  return refreshing;
}

export function toQuery(query?: Query) {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(query ?? {})) if (v !== undefined && v !== null && v !== '') p.set(k, String(v));
  const s = p.toString();
  return s ? `?${s}` : '';
}

export async function api<T = any>(path: string, opts: ApiOptions = {}): Promise<T> {
  const hasBody = opts.body !== undefined || opts.form !== undefined;
  const send = () =>
    fetch(`/api/v1${path}${toQuery(opts.query)}`, {
      method: opts.method ?? (hasBody ? 'POST' : 'GET'),
      credentials: 'same-origin',
      headers: opts.form ? undefined : { 'Content-Type': 'application/json' },
      body: opts.form ?? (opts.body !== undefined ? JSON.stringify(opts.body) : undefined),
    });
  let res = await send();
  if (res.status === 401 && !NO_REFRESH.includes(path) && (await refreshSession())) res = await send();

  const text = await res.text();
  let data: any = null;
  try { data = text ? JSON.parse(text) : null; } catch { data = text; }
  if (!res.ok) {
    const msg = Array.isArray(data?.message)
      ? data.message.slice(0, 3).join(', ') + (data.message.length > 3 ? ` (+${data.message.length - 3} more)` : '')
      : (data?.message ?? res.statusText);
    throw new ApiError(res.status, data?.code ?? 'ERROR', msg, typeof data === 'object' ? data : undefined);
  }
  return data as T;
}

export const errorText = (e: unknown) => (e instanceof Error ? e.message : 'Something went wrong');
export const COURSE_SLUG = process.env.NEXT_PUBLIC_COURSE_SLUG ?? 'yhap-core';
