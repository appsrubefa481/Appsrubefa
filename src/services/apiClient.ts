import type { ApiResponse } from '@/types/api';

/**
 * Satu pintu ke backend. Browser hanya bicara ke /api/rpc (proxy Vercel);
 * token sesi ada di cookie HttpOnly dan tidak pernah dibaca JavaScript.
 */

export class ApiError extends Error {
  readonly code: string;
  readonly action: string;
  constructor(message: string, code: string, action: string) {
    super(message);
    this.name = 'ApiError';
    this.code = code;
    this.action = action;
  }
}

const SESSION_CODES = new Set(['SESSION_EXPIRED', 'UNAUTHENTICATED']);
type Listener = (err: ApiError) => void;
const sessionListeners = new Set<Listener>();
const passwordListeners = new Set<Listener>();

/** Dipanggil AuthContext agar sesi habis langsung mengarah ke halaman login. */
export function onSessionInvalid(fn: Listener): () => void {
  sessionListeners.add(fn);
  return () => sessionListeners.delete(fn);
}
export function onPasswordChangeRequired(fn: Listener): () => void {
  passwordListeners.add(fn);
  return () => passwordListeners.delete(fn);
}

/** Mengubah respons mentah menjadi data atau ApiError. Murni, mudah diuji. */
export function unwrap<T>(action: string, raw: unknown): T {
  if (!raw || typeof raw !== 'object') throw new ApiError('Respons server tidak dikenali.', 'UPSTREAM_ERROR', action);
  const r = raw as ApiResponse<T>;
  if (r.success === true) return r.data;
  const message = typeof r.message === 'string' && r.message ? r.message : 'Terjadi kesalahan.';
  // Modul lama tidak mengirim code; jangan tebak penyebabnya.
  const code = typeof r.code === 'string' && r.code ? r.code : 'GENERAL_ERROR';
  throw new ApiError(message, code, action);
}

const DEFAULT_TIMEOUT_MS = 60_000;

export async function call<T>(action: string, payload: Record<string, unknown> = {}, opts: { signal?: AbortSignal } = {}): Promise<T> {
  const env = await callEnvelope<T>(action, payload, opts);
  return env.data;
}

/**
 * Seperti call(), tetapi mengembalikan seluruh amplop respons.
 * Dibutuhkan modul lama yang menaruh field di luar `data` (mis. cash.balance → total_saldo).
 */
export async function callEnvelope<T>(
  action: string,
  payload: Record<string, unknown> = {},
  opts: { signal?: AbortSignal } = {},
): Promise<{ data: T } & Record<string, unknown>> {
  let res: Response;
  try {
    res = await fetch('/api/rpc', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json', 'X-RUBEFA-Client': 'web' },
      body: JSON.stringify({ action, payload }),
      signal: opts.signal ?? AbortSignal.timeout(DEFAULT_TIMEOUT_MS),
    });
  } catch (e) {
    if (e instanceof DOMException && e.name === 'AbortError' && opts.signal?.aborted) throw e;
    throw new ApiError('Tidak dapat terhubung ke server. Periksa koneksi internet Anda.', 'NETWORK_ERROR', action);
  }

  let raw: unknown;
  try {
    raw = await res.json();
  } catch {
    // Biasanya fungsi /api/rpc di Vercel gagal berjalan (mis. APPS_SCRIPT_URL belum diisi lalu belum redeploy).
    throw new ApiError(`Respons server tidak dapat dibaca (HTTP ${res.status}). Hubungi admin sistem.`, 'UPSTREAM_ERROR', action);
  }

  try {
    const data = unwrap<T>(action, raw);
    return { ...(raw as Record<string, unknown>), data };
  } catch (err) {
    if (err instanceof ApiError) {
      if (SESSION_CODES.has(err.code)) sessionListeners.forEach((fn) => fn(err));
      if (err.code === 'PASSWORD_CHANGE_REQUIRED') passwordListeners.forEach((fn) => fn(err));
    }
    throw err;
  }
}

/** Pesan ramah untuk ditampilkan ke pengguna. */
export function errorMessage(err: unknown): string {
  if (err instanceof ApiError) {
    switch (err.code) {
      case 'NETWORK_ERROR':
        return 'Tidak dapat terhubung ke server. Periksa koneksi internet Anda.';
      case 'UPSTREAM_TIMEOUT':
        return 'Server terlalu lama merespons. Silakan coba lagi.';
      case 'FORBIDDEN':
        return 'Anda tidak memiliki izin untuk tindakan ini.';
      case 'SESSION_EXPIRED':
      case 'UNAUTHENTICATED':
        return 'Sesi Anda berakhir. Silakan masuk kembali.';
      default:
        return err.message;
    }
  }
  return 'Terjadi kesalahan yang tidak terduga.';
}
