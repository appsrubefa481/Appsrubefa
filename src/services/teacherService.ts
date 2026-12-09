import { call } from './apiClient';
import type { Pengajar } from '@/types/entities';

/**
 * Data Pengajar – sesuai pengajar.gs:
 *  - teachers.list        : HANYA pengajar berstatus AKTIF (izin PENGAJAR.lihat)
 *  - teachers.create      : { data } wajib nama_lengkap + (email atau no_whatsapp); email/WhatsApp tidak boleh dipakai
 *                           pengajar lain (termasuk yang nonaktif) → { pengajar_id, kode_pengajar, nama_lengkap }
 *  - teachers.update      : { id, data } – field PENGAJAR_FIELDS (backend tidak mengecek duplikat; frontend mengecek
 *                           terhadap daftar aktif). login_user_id & foto_url sengaja tidak diubah dari sini.
 *  - teachers.deactivate  : { id, alasan } – butuh izin HAPUS menu PENGAJAR (saat ini hanya SUPERADMIN)
 *  - teachers.account.create : { id } (Batch 18d) – izin TAMBAH menu PENGAJAR; pengajar AKTIF tanpa akun aktif.
 *                           Password awal hanya dikembalikan sekali.
 */
export const PENGAJAR_FIELDS = ['nama_lengkap', 'jenis_kelamin', 'no_whatsapp', 'email', 'alamat', 'keahlian_utama', 'tanggal_bergabung', 'catatan'] as const;
export type PengajarField = (typeof PENGAJAR_FIELDS)[number];
export type PengajarInput = Partial<Record<PengajarField, string>>;

export interface PengajarLengkap extends Pengajar {
  kode_pengajar?: string;
  jenis_kelamin?: string;
  no_whatsapp?: string;
  email?: string;
  alamat?: string;
  keahlian_utama?: string;
  login_user_id?: string;
  tanggal_bergabung?: unknown;
  catatan?: string;
}

const arr = (v: unknown): PengajarLengkap[] => (Array.isArray(v) ? (v as PengajarLengkap[]) : []);

export const teacherCrud = {
  list: async () => arr(await call<unknown>('teachers.list')),
  create: (data: PengajarInput) => call<{ pengajar_id: string; kode_pengajar?: string; nama_lengkap?: string }>('teachers.create', { data }),
  update: (id: string, data: PengajarInput) => call<{ pengajar_id: string }>('teachers.update', { id, data }),
  deactivate: (id: string, alasan: string) => call<unknown>('teachers.deactivate', { id, alasan }),
};

export interface AkunPengajarBaru {
  user_id: string;
  pengajar_id: string;
  username: string;
  email?: string;
  password_awal: string;
}
export const akunPengajar = {
  create: (id: string) => call<AkunPengajarBaru>('teachers.account.create', { id }),
};
