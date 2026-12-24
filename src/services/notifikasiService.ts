import { call } from './apiClient';

/** Notifikasi (Notifikasi.gs, Batch 31a): SUPERADMIN dan ADMIN. */
export type JenisNotifikasi = 'PENDAFTARAN_AKUN' | 'PENDAFTARAN_SISWA' | 'AKUN_BARU' | 'LOGIN_PERTAMA';
export type Notifikasi = { notifikasi_id: string; waktu: string; jenis: JenisNotifikasi; judul: string; isi: string; dibaca: boolean };
export type DaftarNotifikasi = { items: Notifikasi[]; belum_dibaca: number };

export const notifikasiService = {
  list: () => call<DaftarNotifikasi>('notif.list', {}),
  baca: (p: { ids: string[] } | { semua: true }) => call<DaftarNotifikasi>('notif.read', p),
};
