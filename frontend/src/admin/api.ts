import type { AdminLoginInput } from '@shared/schemas/auth';
import type { ExportKind } from '@shared/types/admin';
import type { Paginated } from '@shared/types/api';
import type { AdminMeResponse, SessionAdmin } from '@shared/types/auth';
import { api, ApiError, unwrap } from '@/api/client';

export type ListParams = Record<string, string | number | undefined>;

let onSessionExpired: (() => void) | null = null;
/** AdminAuthProvider registers this: an expired or revoked session sends the admin to the login page. */
export function setSessionExpiredHandler(handler: (() => void) | null) {
  onSessionExpired = handler;
}

let onChange: (() => void) | null = null;
/** AdminLayout registers this: after every saved change the counts and key figures are loaded again. */
export function setChangeHandler(handler: (() => void) | null) {
  onChange = handler;
}
async function change<T>(promise: Promise<T>): Promise<T> {
  const result = await guard(promise);
  onChange?.();
  return result;
}

/** Rethrows every error, first reporting a lost admin session (401 ADMIN_UNAUTHENTICATED). */
async function guard<T>(promise: Promise<T>): Promise<T> {
  try {
    return await promise;
  } catch (err) {
    if (err instanceof ApiError && err.status === 401 && err.code === 'ADMIN_UNAUTHENTICATED') onSessionExpired?.();
    throw err;
  }
}

/** Admin API (/api/admin/*). It uses its own session cookie; the CSRF token is shared. */
export const adminApi = {
  me: () => unwrap<AdminMeResponse>(api.get('/admin/auth/me')),
  login: (input: AdminLoginInput) => unwrap<{ admin: SessionAdmin }>(api.post('/admin/auth/login', input)),
  logout: () => api.post('/admin/auth/logout'),

  get: <T>(path: string, params?: ListParams) => guard(unwrap<T>(api.get(`/admin${path}`, { params }))),
  list: <T>(path: string, params?: ListParams): Promise<Paginated<T>> =>
    guard(api.get<Paginated<T>>(`/admin${path}`, { params }).then((r) => r.data)),
  post: <T>(path: string, body?: unknown) => change(unwrap<T>(api.post(`/admin${path}`, body ?? {}))),
  patch: <T>(path: string, body: unknown) => change(unwrap<T>(api.patch(`/admin${path}`, body))),
  put: <T>(path: string, body: unknown) => change(unwrap<T>(api.put(`/admin${path}`, body))),
  del: (path: string) => change(api.delete(`/admin${path}`)),
  /** Multipart create/update (files + fields). */
  form: <T>(method: 'post' | 'patch' | 'put', path: string, data: FormData) => change(unwrap<T>(api[method](`/admin${path}`, data))),
  /** A list as a CSV file, saved by the browser. */
  download: async (kind: ExportKind, params: ListParams) => {
    const { data } = await guard(api.get<string>(`/admin/export/${kind}`, { params, timeout: 120_000 }));
    // The browser drops the mark that tells Excel the text is Unicode: put it back.
    const url = URL.createObjectURL(new Blob([`\uFEFF${data}`], { type: 'text/csv;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `${['sanyod', kind, params.from, params.to].filter(Boolean).join('-')}.csv`;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
  },
  fileUrl: (path: string) => `${import.meta.env.VITE_API_URL ?? '/api'}/admin${path}`,
};

/** Builds FormData from plain values (skips undefined; booleans/numbers become strings). */
export function toFormData(values: Record<string, unknown>, files: Record<string, File | null | undefined> = {}): FormData {
  const form = new FormData();
  for (const [k, v] of Object.entries(values)) {
    if (v === undefined || v === null) continue;
    form.append(k, typeof v === 'string' ? v : typeof v === 'object' ? JSON.stringify(v) : String(v));
  }
  for (const [k, f] of Object.entries(files)) if (f) form.append(k, f);
  return form;
}
