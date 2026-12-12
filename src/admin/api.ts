/**
 * Admin API client. Every mutating request carries the `X-Requested-With` header the server
 * requires (a CSRF guard); the session itself is an httpOnly cookie the browser sends automatically.
 * Permissions are enforced by the server — the UI only hides what the role cannot do.
 */
import { msg, tr } from './i18n';

type Vars = Record<string, string | number>;

/**
 * `message` is translated into the admin language when the error is created; `text` and `vars`
 * keep the English original so `errorMessage()` can translate it again after a language switch.
 */
export class ApiError extends Error {
  status: number;
  field?: string;
  data: Record<string, unknown>;
  text: string;
  vars?: Vars;
  constructor(status: number, message: string, data: Record<string, unknown> = {}, vars?: Vars) {
    super(tr(message, vars));
    this.text = message;
    this.vars = vars;
    this.status = status;
    this.field = typeof data.field === 'string' ? data.field : undefined;
    this.data = data;
  }
}

type Options = { method?: string; body?: unknown; form?: FormData; signal?: AbortSignal };

/** Called when any request finds the session gone (expired, revoked, signed out elsewhere). */
let onUnauthorized: (() => void) | null = null;
export function setUnauthorizedHandler(fn: (() => void) | null) {
  onUnauthorized = fn;
}

export async function api<T = unknown>(path: string, { method = 'GET', body, form, signal }: Options = {}): Promise<T> {
  const headers: Record<string, string> = { 'X-Requested-With': 'titan-admin', Accept: 'application/json' };
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  let res: Response;
  try {
    res = await fetch(`/api${path}`, {
      method,
      headers,
      body: form ?? (body !== undefined ? JSON.stringify(body) : undefined),
      credentials: 'same-origin',
      cache: 'no-store',
      signal,
    });
  } catch (error) {
    if ((error as Error).name === 'AbortError') throw error;
    throw new ApiError(0, msg('The server could not be reached. Check your connection and try again.'));
  }
  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) {
    if (res.status === 401 && !path.startsWith('/auth/')) onUnauthorized?.();
    if (typeof data.error === 'string') throw new ApiError(res.status, data.error, data);
    if (res.status === 403) throw new ApiError(res.status, msg('Your role does not allow this action.'), data);
    throw new ApiError(res.status, msg('Request failed ({status}).'), data, { status: res.status });
  }
  return data as T;
}

export const get = <T>(path: string, signal?: AbortSignal) => api<T>(path, { signal });
export const post = <T>(path: string, body?: unknown) => api<T>(path, { method: 'POST', body: body ?? {} });
export const put = <T>(path: string, body: unknown) => api<T>(path, { method: 'PUT', body });
export const patch = <T>(path: string, body: unknown) => api<T>(path, { method: 'PATCH', body });
export const del = <T>(path: string) => api<T>(path, { method: 'DELETE' });
export const upload = <T>(path: string, form: FormData) => api<T>(path, { method: 'POST', form });

export function errorMessage(error: unknown): string {
  if (error instanceof ApiError) return tr(error.text, error.vars);
  if (error instanceof Error) return tr(error.message);
  return tr('Something went wrong.');
}
