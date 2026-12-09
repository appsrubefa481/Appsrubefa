import { call } from './apiClient';

/**
 * Data Orang Tua – sesuai orangtua.gs:
 *  - parents.list        : HANYA akun berstatus AKTIF
 *  - parents.create      : { data } wajib nama_lengkap + (email atau no_whatsapp); email unik → { orang_tua_id, ... }
 *  - parents.update      : { id, data } field: nama_lengkap, hubungan, no_whatsapp, email, alamat, catatan
 *                          (login_user_id sengaja tidak diubah dari sini; penautan akun lewat persetujuan pendaftaran)
 *  - parents.deactivate  : { id, alasan } – butuh izin HAPUS menu ORANG_TUA (saat ini hanya SUPERADMIN)
 *
 * Relasi Siswa–Orang Tua – sesuai RelasiSiswaOrangTua.gs:
 *  - student_parent.list       : relasi AKTIF (includeHistory untuk semua)
 *  - student_parent.create     : { data: { siswa_id, orang_tua_id, hubungan, wali_utama, izin_akses_nilai, izin_akses_laporan, izin_notifikasi, catatan } }
 *                                siswa & orang tua harus AKTIF; pasangan aktif tidak boleh ganda
 *  - student_parent.update     : { id, data } – kolom izin WAJIB boolean
 *  - student_parent.deactivate : { id, alasan }
 * Pengelola: ADMIN & SUPERADMIN.
 */

export interface OrangTua {
  orang_tua_id: string;
  kode_orang_tua?: string;
  nama_lengkap: string;
  hubungan?: string;
  no_whatsapp?: string;
  email?: string;
  alamat?: string;
  login_user_id?: string;
  status_akun?: string;
  tanggal_daftar?: unknown;
  catatan?: string;
  [key: string]: unknown;
}

export interface RelasiOrtu {
  relasi_id: string;
  siswa_id: string;
  orang_tua_id: string;
  hubungan?: string;
  wali_utama?: unknown;
  izin_akses_nilai?: unknown;
  izin_akses_laporan?: unknown;
  izin_notifikasi?: unknown;
  status_aktif?: string;
  tanggal_dibuat?: unknown;
  catatan?: string;
  [key: string]: unknown;
}

export const ORTU_FIELDS = ['nama_lengkap', 'hubungan', 'no_whatsapp', 'email', 'alamat', 'catatan'] as const;
export type OrtuField = (typeof ORTU_FIELDS)[number];
export type OrtuInput = Partial<Record<OrtuField, string>>;

export interface RelasiInput {
  siswa_id?: string;
  orang_tua_id?: string;
  hubungan?: string;
  wali_utama?: boolean;
  izin_akses_nilai?: boolean;
  izin_akses_laporan?: boolean;
  izin_notifikasi?: boolean;
  catatan?: string;
}

const arr = <T,>(v: unknown): T[] => (Array.isArray(v) ? (v as T[]) : []);

export const parentCrud = {
  list: async () => arr<OrangTua>(await call<unknown>('parents.list')),
  create: (data: OrtuInput) => call<{ orang_tua_id: string; kode_orang_tua?: string; nama_lengkap?: string }>('parents.create', { data }),
  update: (id: string, data: OrtuInput) => call<{ orang_tua_id: string }>('parents.update', { id, data }),
  deactivate: (id: string, alasan: string) => call<unknown>('parents.deactivate', { id, alasan }),
};

export const relasiOrtuCrud = {
  list: async () => arr<RelasiOrtu>(await call<unknown>('student_parent.list')),
  create: (data: RelasiInput) => call<{ relasi_id: string }>('student_parent.create', { data }),
  update: (id: string, data: RelasiInput) => call<{ relasi_id: string }>('student_parent.update', { id, data }),
  deactivate: (id: string, alasan: string) => call<unknown>('student_parent.deactivate', { id, alasan }),
};

/** Nilai boolean dari sheet (true/'TRUE'/'YA'/'AKTIF'/1). */
export function bolehNilai(v: unknown): boolean {
  if (v === true) return true;
  return ['TRUE', 'YA', 'YES', '1', 'AKTIF'].includes(String(v ?? '').trim().toUpperCase());
}
