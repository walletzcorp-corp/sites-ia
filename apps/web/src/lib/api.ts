export const API = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3020/v1';
export class ApiError extends Error { constructor(public status: number, message: string, public traceId?: string, public details?: unknown) { super(message); } }

export const session = {
  get token() { return typeof window === 'undefined' ? null : localStorage.getItem('ws_token'); },
  set(t: string) { localStorage.setItem('ws_token', t); },
  clear() { localStorage.removeItem('ws_token'); },
};

export async function api<T = any>(path: string, opts: { method?: string; body?: unknown; form?: FormData } = {}): Promise<T> {
  const headers: Record<string, string> = {};
  if (session.token) headers.Authorization = `Bearer ${session.token}`;
  if (opts.body !== undefined) headers['Content-Type'] = 'application/json';
  const res = await fetch(`${API}${path}`, { method: opts.method ?? (opts.body || opts.form ? 'POST' : 'GET'), headers, body: opts.form ?? (opts.body !== undefined ? JSON.stringify(opts.body) : undefined) });
  if (res.status === 401 && typeof window !== 'undefined' && !path.startsWith('/auth/login') && !path.startsWith('/public')) { session.clear(); window.location.href = '/login'; }
  const text = await res.text(); let data: any = null; try { data = text ? JSON.parse(text) : null; } catch { data = text; }
  if (!res.ok) throw new ApiError(res.status, data?.message ?? `Erro ${res.status}`, data?.traceId, data?.details);
  return data as T;
}
export const errMsg = (e: unknown) => e instanceof ApiError ? `${e.message}${e.traceId ? ` (rastreio ${e.traceId.slice(0, 8)})` : ''}` : e instanceof Error ? e.message : 'Erro inesperado';
