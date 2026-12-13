/**
 * RUBEFA SMART SYSTEM - proxy tipis ke API Gateway Apps Script.
 *
 * Tugas proxy HANYA:
 *  1. Mengambil token sesi dari cookie HttpOnly lalu menyisipkannya ke body { action, token, payload }.
 *  2. Saat login / ganti password berhasil: memindahkan token dari respons ke cookie (token tidak pernah sampai ke JavaScript browser).
 *  3. Menghapus cookie saat logout atau saat backend menyatakan sesi tidak berlaku.
 *
 * Proxy TIDAK memeriksa role, TIDAK menyimpan data, dan TIDAK mengubah action, payload, atau isi respons lain.
 * Semua validasi hak akses tetap di backend Apps Script.
 */

export const COOKIE_NAME = 'rubefa_session';
const MAX_BODY_BYTES = 4 * 1024 * 1024; // batas body fungsi Vercel ±4,5 MB
const UPSTREAM_TIMEOUT_MS = 55_000;
const SESSION_MAX_AGE_S = 90 * 24 * 60 * 60;
const ACTION_RE = /^[a-z][a-z0-9_.]{0,79}$/;
const SET_COOKIE_ACTIONS = new Set(['auth.login', 'auth.change_password']);
const CLEAR_ON_CODES = new Set(['SESSION_EXPIRED', 'UNAUTHENTICATED']);
export const CLIENT_HEADER = 'x-rubefa-client';

export interface RpcEnv {
  APPS_SCRIPT_URL?: string;
  /** false hanya untuk http://localhost saat pengembangan. */
  secureCookie?: boolean;
  fetchImpl?: typeof fetch;
}

type Json = Record<string, unknown>;

function json(body: Json, status = 200, extraHeaders: Record<string, string> = {}): Response {
  const headers = new Headers({
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    ...extraHeaders,
  });
  return new Response(JSON.stringify(body), { status, headers });
}

function fail(code: string, message: string, status = 200, extraHeaders: Record<string, string> = {}): Response {
  return json({ success: false, code, message, timestamp: new Date().toISOString() }, status, extraHeaders);
}

export function readCookie(header: string | null, name: string): string {
  if (!header) return '';
  for (const part of header.split(';')) {
    const i = part.indexOf('=');
    if (i === -1) continue;
    if (part.slice(0, i).trim() === name) {
      try {
        return decodeURIComponent(part.slice(i + 1).trim());
      } catch {
        return '';
      }
    }
  }
  return '';
}

/**
 * persisten = false → cookie sesi browser (tanpa Max-Age): hilang saat browser ditutup ("Ingat saya" tidak dicentang).
 * Masa berlaku sesi di backend tidak berubah; ini hanya mengatur berapa lama browser menyimpan cookie.
 */
export function sessionCookie(token: string, maxAgeS: number, secure: boolean, persisten = true): string {
  const age = Math.max(0, Math.min(Math.floor(maxAgeS) || 0, SESSION_MAX_AGE_S));
  return [
    `${COOKIE_NAME}=${encodeURIComponent(token)}`,
    'Path=/api',
    'HttpOnly',
    'SameSite=Strict',
    persisten || age === 0 ? `Max-Age=${age}` : '',
    secure ? 'Secure' : '',
  ]
    .filter(Boolean)
    .join('; ');
}

export function clearCookie(secure: boolean): string {
  return sessionCookie('', 0, secure);
}

/** Menolak permintaan lintas situs: harus same-origin dan membawa header klien RUBEFA. */
function isSameOrigin(request: Request): boolean {
  if (request.headers.get(CLIENT_HEADER) !== 'web') return false;
  const origin = request.headers.get('origin');
  if (!origin) return true; // beberapa browser tidak mengirim Origin pada same-origin; header klien tetap wajib
  try {
    return new URL(origin).host === new URL(request.url).host;
  } catch {
    return false;
  }
}

export async function handleRpc(request: Request, env: RpcEnv): Promise<Response> {
  const secure = env.secureCookie !== false;
  const doFetch = env.fetchImpl ?? fetch;

  if (request.method !== 'POST') return fail('METHOD_NOT_ALLOWED', 'Gunakan metode POST.', 405, { Allow: 'POST' });
  if (!isSameOrigin(request)) return fail('FORBIDDEN_ORIGIN', 'Permintaan ditolak.', 403);
  if (!env.APPS_SCRIPT_URL) return fail('NOT_CONFIGURED', 'Server belum dikonfigurasi (APPS_SCRIPT_URL kosong).', 500);

  const declared = Number(request.headers.get('content-length') || 0);
  if (declared > MAX_BODY_BYTES) return fail('PAYLOAD_TOO_LARGE', 'Ukuran data terlalu besar (maksimal 4 MB).', 413);

  let body: Json;
  try {
    const text = await request.text();
    if (text.length > MAX_BODY_BYTES) return fail('PAYLOAD_TOO_LARGE', 'Ukuran data terlalu besar (maksimal 4 MB).', 413);
    const parsed: unknown = JSON.parse(text);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('bukan objek');
    body = parsed as Json;
  } catch {
    return fail('BAD_REQUEST', 'Format permintaan tidak valid.', 400);
  }

  const action = typeof body.action === 'string' ? body.action.trim() : '';
  if (!ACTION_RE.test(action)) return fail('BAD_REQUEST', 'Nama aksi tidak valid.', 400);
  const payload = body.payload && typeof body.payload === 'object' && !Array.isArray(body.payload) ? (body.payload as Json) : {};

  // Token selalu dari cookie. Token apa pun yang dikirim browser diabaikan.
  // "ingat_saya" hanya untuk proxy (lama simpan cookie); tidak diteruskan ke Apps Script.
  const { token: _ignored, ingat_saya: ingatSaya, ...cleanPayload } = payload;
  void _ignored;
  const persisten = !(action === 'auth.login' && ingatSaya === false);
  const token = readCookie(request.headers.get('cookie'), COOKIE_NAME);
  const upstreamBody = JSON.stringify({ action, token, payload: cleanPayload });

  let upstream: Response;
  try {
    upstream = await doFetch(env.APPS_SCRIPT_URL, {
      method: 'POST',
      // text/plain: format yang diterima Apps Script tanpa preflight; isi tetap JSON.
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: upstreamBody,
      redirect: 'follow',
      signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
    });
  } catch (e) {
    const timeout = e instanceof Error && (e.name === 'TimeoutError' || e.name === 'AbortError');
    return timeout
      ? fail('UPSTREAM_TIMEOUT', 'Server RUBEFA terlalu lama merespons. Coba lagi.', 504)
      : fail('UPSTREAM_ERROR', 'Server RUBEFA tidak dapat dihubungi.', 502);
  }

  let data: Json;
  try {
    const parsed: unknown = JSON.parse(await upstream.text());
    if (!parsed || typeof parsed !== 'object') throw new Error('bukan objek');
    data = parsed as Json;
  } catch {
    return fail('UPSTREAM_ERROR', 'Respons server RUBEFA tidak dapat dibaca.', 502);
  }

  const headers: Record<string, string> = {};
  const inner = data.data && typeof data.data === 'object' && !Array.isArray(data.data) ? (data.data as Json) : null;

  if (data.success === true && SET_COOKIE_ACTIONS.has(action) && inner && typeof inner.token === 'string' && inner.token) {
    headers['Set-Cookie'] = sessionCookie(inner.token, Number(inner.expires_in) || SESSION_MAX_AGE_S, secure, persisten);
  } else if (action === 'logout' || CLEAR_ON_CODES.has(String(data.code || ''))) {
    headers['Set-Cookie'] = clearCookie(secure);
  }

  // Token tidak pernah diteruskan ke browser.
  if (inner && 'token' in inner) {
    const { token: _t, ...rest } = inner;
    void _t;
    data = { ...data, data: rest };
  }

  return json(data, 200, headers);
}

// Vercel Function (runtime Node.js, Web Standard fetch handler).
// Sengaja SATU file tanpa impor relatif: runtime ESM Node di Vercel gagal memuat './_lib/rpc' tanpa akhiran .js.
// APPS_SCRIPT_URL diisi di Vercel: Settings > Environment Variables. Batas waktu: vercel.json (functions > maxDuration).
export default {
  fetch(request: Request): Promise<Response> {
    return handleRpc(request, { APPS_SCRIPT_URL: process.env.APPS_SCRIPT_URL, secureCookie: true });
  },
};
