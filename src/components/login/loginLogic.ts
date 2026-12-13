/**
 * Logika murni halaman login (Tahap 9a). Diuji di tests/login.test.ts.
 * Autentikasi tetap lewat AuthContext → authService.login → auth.login (Apps Script, Batch 8c) melalui proxy /api/rpc.
 */

/** Aset resmi. Taruh file asli di public/assets/ dengan nama ini; bila belum ada, area maskot dikosongkan (tidak diganti gambar lain). */
export const ASET_LOGIN = {
  maskot: '/assets/rubefa-mascot.png',
  /** Salinan WebP lossless (piksel identik dengan PNG asli, ±35% lebih kecil); PNG tetap cadangan. */
  maskotWebp: '/assets/rubefa-mascot.webp',
} as const;

export interface GalatLogin { identifier?: string; password?: string }

/** Validasi isian sebelum dikirim. Aturan password sebenarnya tetap diperiksa backend. */
export function cekIsianLogin(identifier: string, password: string): GalatLogin {
  const g: GalatLogin = {};
  const id = identifier.trim();
  if (!id) g.identifier = 'Masukkan email atau username.';
  else if (id.length > 120) g.identifier = 'Email atau username terlalu panjang.';
  else if (id.includes('@') && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(id)) g.identifier = 'Format email belum benar.';
  if (!password) g.password = 'Masukkan password.';
  else if (password.length > 200) g.password = 'Password terlalu panjang.';
  return g;
}

export const adaGalat = (g: GalatLogin) => !!(g.identifier || g.password);

/** Tujuan setelah login: halaman asal bila aman (rute internal), selain itu beranda yang menyesuaikan peran. */
export function tujuanSetelahLogin(dari: unknown): string {
  const t = typeof dari === 'string' ? dari : '';
  if (!t.startsWith('/') || t.startsWith('//') || t.startsWith('/login')) return '/';
  return t;
}
