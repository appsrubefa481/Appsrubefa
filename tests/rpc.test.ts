import { describe, it, expect } from 'vitest';
import { handleRpc, readCookie, COOKIE_NAME } from '../api/rpc';

const URL_GAS = 'https://script.google.com/macros/s/TEST/exec';

function req(body: unknown, opts: { cookie?: string; client?: boolean; origin?: string; method?: string } = {}) {
  const headers = new Headers({ 'content-type': 'application/json' });
  if (opts.client !== false) headers.set('x-rubefa-client', 'web');
  if (opts.cookie) headers.set('cookie', opts.cookie);
  if (opts.origin) headers.set('origin', opts.origin);
  return new Request('https://rubefa.vercel.app/api/rpc', {
    method: opts.method ?? 'POST',
    headers,
    body: opts.method === 'GET' ? undefined : JSON.stringify(body),
  });
}

function fakeUpstream(reply: unknown, seen: { body?: string } = {}) {
  return (async (_url: string | URL | Request, init?: RequestInit) => {
    seen.body = String(init?.body ?? '');
    return new Response(JSON.stringify(reply));
  }) as typeof fetch;
}

describe('proxy /api/rpc', () => {
  it('menyisipkan token dari cookie dan mengabaikan token dari browser', async () => {
    const seen: { body?: string } = {};
    await handleRpc(
      req({ action: 'students.list', payload: { token: 'PALSU', x: 1 } }, { cookie: `${COOKIE_NAME}=ASLI` }),
      { APPS_SCRIPT_URL: URL_GAS, fetchImpl: fakeUpstream({ success: true, data: [] }, seen) },
    );
    const sent = JSON.parse(seen.body!);
    expect(sent).toEqual({ action: 'students.list', token: 'ASLI', payload: { x: 1 } });
  });

  it('login berhasil: token pindah ke cookie HttpOnly dan tidak dikirim ke browser', async () => {
    const res = await handleRpc(req({ action: 'auth.login', payload: { identifier: 'a', password: 'b' } }), {
      APPS_SCRIPT_URL: URL_GAS,
      fetchImpl: fakeUpstream({ success: true, data: { token: 'TKN', expires_in: 7776000, user: { role: 'ADMIN' } } }),
    });
    const cookie = res.headers.get('set-cookie')!;
    expect(cookie).toContain(`${COOKIE_NAME}=TKN`);
    expect(cookie).toContain('HttpOnly');
    expect(cookie).toContain('SameSite=Strict');
    expect(cookie).toContain('Secure');
    const body = await res.json();
    expect(body.data.token).toBeUndefined();
    expect(body.data.user.role).toBe('ADMIN');
  });

  it('Ingat saya tidak dicentang: cookie sesi browser tanpa Max-Age; ingat_saya tidak diteruskan', async () => {
    const seen: { body?: string } = {};
    const res = await handleRpc(req({ action: 'auth.login', payload: { identifier: 'a', password: 'b', ingat_saya: false } }), {
      APPS_SCRIPT_URL: URL_GAS,
      fetchImpl: fakeUpstream({ success: true, data: { token: 'TKN', expires_in: 7776000 } }, seen),
    });
    const cookie = res.headers.get('set-cookie')!;
    expect(cookie).toContain(`${COOKIE_NAME}=TKN`);
    expect(cookie).not.toContain('Max-Age');
    expect(JSON.parse(seen.body!).payload).toEqual({ identifier: 'a', password: 'b' });
  });

  it('Ingat saya dicentang: cookie tetap tersimpan sesuai masa sesi', async () => {
    const res = await handleRpc(req({ action: 'auth.login', payload: { identifier: 'a', password: 'b', ingat_saya: true } }), {
      APPS_SCRIPT_URL: URL_GAS,
      fetchImpl: fakeUpstream({ success: true, data: { token: 'TKN', expires_in: 7776000 } }),
    });
    expect(res.headers.get('set-cookie')).toContain('Max-Age=7776000');
  });

  it('sesi berakhir: cookie dihapus', async () => {
    const res = await handleRpc(req({ action: 'me' }, { cookie: `${COOKIE_NAME}=LAMA` }), {
      APPS_SCRIPT_URL: URL_GAS,
      fetchImpl: fakeUpstream({ success: false, code: 'SESSION_EXPIRED', message: 'x' }),
    });
    expect(res.headers.get('set-cookie')).toContain('Max-Age=0');
  });

  it('logout selalu menghapus cookie', async () => {
    const res = await handleRpc(req({ action: 'logout' }, { cookie: `${COOKIE_NAME}=T` }), {
      APPS_SCRIPT_URL: URL_GAS,
      fetchImpl: fakeUpstream({ success: true, data: null }),
    });
    expect(res.headers.get('set-cookie')).toContain('Max-Age=0');
  });

  it('menolak permintaan tanpa header klien atau dari origin lain', async () => {
    const env = { APPS_SCRIPT_URL: URL_GAS, fetchImpl: fakeUpstream({ success: true }) };
    expect((await handleRpc(req({ action: 'me' }, { client: false }), env)).status).toBe(403);
    expect((await handleRpc(req({ action: 'me' }, { origin: 'https://jahat.example' }), env)).status).toBe(403);
  });

  it('menolak GET, nama aksi aneh, dan konfigurasi kosong', async () => {
    const env = { APPS_SCRIPT_URL: URL_GAS, fetchImpl: fakeUpstream({ success: true }) };
    expect((await handleRpc(req(null, { method: 'GET' }), env)).status).toBe(405);
    expect((await handleRpc(req({ action: '../hapus' }), env)).status).toBe(400);
    const r = await handleRpc(req({ action: 'me' }), {});
    expect((await r.json()).code).toBe('NOT_CONFIGURED');
  });

  it('respons bukan JSON menjadi UPSTREAM_ERROR', async () => {
    const res = await handleRpc(req({ action: 'me' }), {
      APPS_SCRIPT_URL: URL_GAS,
      fetchImpl: (async () => new Response('<html>error</html>')) as typeof fetch,
    });
    expect((await res.json()).code).toBe('UPSTREAM_ERROR');
  });

  it('readCookie membaca nama yang tepat', () => {
    expect(readCookie('a=1; rubefa_session=XYZ; b=2', COOKIE_NAME)).toBe('XYZ');
    expect(readCookie(null, COOKIE_NAME)).toBe('');
  });
});
