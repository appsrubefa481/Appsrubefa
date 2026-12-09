import { call } from './apiClient';
import type { Siswa } from '@/types/entities';

/**
 * Data Siswa – sesuai students.gs:
 *  - students.list        : semua baris (admin), terbatas otomatis untuk role lain
 *  - students.create      : { data }  → { siswa_id, nama_lengkap }   (ADMIN/SUPERADMIN, izin SISWA.tambah)
 *  - students.update      : { id, data } → { siswa_id }              (ADMIN/SUPERADMIN, izin SISWA.ubah)
 *  - students.deactivate  : { id, alasan } → status NONAKTIF, alasan ditambahkan ke catatan
 * Field yang diterima backend (allowedFields): lihat SISWA_FIELDS.
 */
export const SISWA_FIELDS = ['nomor_induk', 'nama_lengkap', 'jenis_kelamin', 'tempat_lahir', 'tanggal_lahir', 'jenjang', 'kelas', 'sekolah_asal', 'alamat', 'catatan'] as const;
export type SiswaField = (typeof SISWA_FIELDS)[number];
export type SiswaInput = Partial<Record<SiswaField | 'status_siswa', string>>;

const arr = (v: unknown): Siswa[] => (Array.isArray(v) ? (v as Siswa[]) : []);

export const studentCrud = {
  list: async () => arr(await call<unknown>('students.list')),
  create: (data: SiswaInput) => call<{ siswa_id: string; nama_lengkap: string }>('students.create', { data }),
  update: (id: string, data: SiswaInput) => call<{ siswa_id: string }>('students.update', { id, data }),
  deactivate: (id: string, alasan: string) => call<unknown>('students.deactivate', { id, alasan }),
  /** Aktifkan kembali: backend mengizinkan status_siswa diubah lewat students.update. */
  reactivate: (id: string) => call<{ siswa_id: string }>('students.update', { id, data: { status_siswa: 'AKTIF' } }),
};
