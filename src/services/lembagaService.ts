import { ApiError, call } from './apiClient';

/**
 * Identitas lembaga (Batch 23a, Lembaga.gs; data di sheet PENGATURAN_INVOICE).
 *  lembaga.public (tanpa login) · lembaga.get · lembaga.update { data } · lembaga.logo.set { base64, mime, nama } · lembaga.logo.clear
 * Nama aplikasi "RUBEFA SMART SYSTEM" selalu tampil kecil di samping identitas lembaga.
 */
export const NAMA_SISTEM = 'RUBEFA SMART SYSTEM';
export interface LembagaPublik { nama_lembaga: string; nama_brand: string; tagline: string; logo: { mime: string; base64: string } | null; versi?: string }
export const LEMBAGA_BAWAAN: LembagaPublik = { nama_lembaga: 'Rumah Belajar Fatihah', nama_brand: 'RUBEFA', tagline: '', logo: null };

export const FIELD_LEMBAGA = [
  ['nama_lembaga', 'Nama resmi lembaga', true], ['nama_brand', 'Nama singkat / brand', true], ['tagline', 'Slogan (tampil di halaman login)', false],
  ['alamat_lembaga', 'Alamat lengkap', false], ['kota', 'Kota / kabupaten', false], ['nomor_whatsapp', 'Nomor WhatsApp admin', false], ['telepon', 'Telepon kantor', false],
  ['email_lembaga', 'Email resmi', false], ['website', 'Situs web / media sosial', false], ['nama_pimpinan', 'Nama pimpinan', false], ['jabatan_pimpinan', 'Jabatan pimpinan', false],
  ['nomor_izin', 'Nomor izin operasional / NPSN', false], ['footer_invoice', 'Pesan penutup invoice', false], ['footer_kwitansi', 'Pesan penutup kwitansi', false], ['judul_kwitansi', 'Judul kwitansi', false],
] as const;
export type KunciLembaga = (typeof FIELD_LEMBAGA)[number][0];
export type DataLembaga = Record<KunciLembaga, string> & { logo_url: string; ada_logo: boolean; bisa_ubah: boolean; batas: Record<string, number> };

const SIMPAN = 'rubefa_lembaga_v1';
/** Salinan terakhir di browser agar nama & logo langsung tampil (bukan data rahasia). */
export function lembagaTersimpan(): LembagaPublik | undefined {
  try { const s = localStorage.getItem(SIMPAN); return s ? (JSON.parse(s) as LembagaPublik) : undefined; } catch { return undefined; }
}
function simpanLokal(d: LembagaPublik) { try { localStorage.setItem(SIMPAN, JSON.stringify(d)); } catch { /* penyimpanan browser tidak wajib */ } }

export const lembaga = {
  /** Identitas publik; backend lama (belum Batch 23a) → bawaan. */
  publik: async (): Promise<LembagaPublik> => {
    try {
      const d = await call<LembagaPublik>('lembaga.public');
      const x = { ...LEMBAGA_BAWAAN, ...d };
      simpanLokal(x);
      return x;
    } catch (e) {
      if (e instanceof ApiError && e.code === 'ACTION_NOT_FOUND') return lembagaTersimpan() ?? LEMBAGA_BAWAAN;
      throw e;
    }
  },
  get: () => call<DataLembaga>('lembaga.get'),
  update: (data: Partial<Record<KunciLembaga, string>>) => call<{ diubah: string[] }>('lembaga.update', { data }),
  setLogo: (base64: string, mime: string, nama: string) => call<{ logo_url: string }>('lembaga.logo.set', { base64, mime, nama }),
  hapusLogo: () => call('lembaga.logo.clear'),
};

/** Validasi di browser (sejalan lmbValidasi_). '' bila sah. */
export function validasiLembaga(d: Partial<Record<KunciLembaga, string>>, batas: Record<string, number> = {}): string {
  for (const [k, label, wajib] of FIELD_LEMBAGA) {
    const v = (d[k] ?? '').trim();
    if (wajib && v.length < 2) return `${label} wajib diisi.`;
    const maks = batas[k] ?? 300;
    if (v.length > maks) return `${label} maksimal ${maks} karakter.`;
  }
  if (d.email_lembaga?.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(d.email_lembaga.trim())) return 'Format email tidak valid.';
  for (const k of ['nomor_whatsapp', 'telepon'] as const) if (d[k]?.trim() && !/^[0-9+()\s.-]{6,30}$/.test(d[k]!.trim())) return 'Nomor telepon/WhatsApp hanya boleh angka, spasi, +, -, (, ).';
  if (d.website?.trim() && /^(javascript|data):/i.test(d.website.trim())) return 'Alamat situs tidak valid.';
  return '';
}
export const logoDataUrl = (l: LembagaPublik['logo']) => (l && /^image\/(png|jpeg|webp|gif)$/.test(l.mime) ? `data:${l.mime};base64,${l.base64}` : '');
