import { call } from './apiClient';
import type { Siswa } from '@/types/entities';

/**
 * Data Siswa – sesuai students.gs:
 *  - students.list        : semua baris (admin), terbatas otomatis untuk role lain
 *  - students.create      : { data }  → { siswa_id, nama_lengkap, nomor_induk }   (ADMIN/SUPERADMIN, izin SISWA.tambah)
 *    Batch 25b: nomor_induk kosong → dibuat otomatis TTTTBB + urut per bulan (mis. 202612001).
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
  create: (data: SiswaInput) => call<{ siswa_id: string; nama_lengkap: string; nomor_induk?: string }>('students.create', { data }),
  update: (id: string, data: SiswaInput) => call<{ siswa_id: string }>('students.update', { id, data }),
  deactivate: (id: string, alasan: string) => call<unknown>('students.deactivate', { id, alasan }),
  /** Aktifkan kembali: backend mengizinkan status_siswa diubah lewat students.update. */
  reactivate: (id: string) => call<{ siswa_id: string }>('students.update', { id, data: { status_siswa: 'AKTIF' } }),
};

const BULAN_NIS = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
/** Batch 25b: arti nomor induk otomatis TTTTBBNNN, mis. "202612001" → "masuk Desember 2026, urutan ke-1". Format lain → ''. */
export function artiNomorInduk(n: string | null | undefined): string {
  const m = /^(\d{4})(\d{2})(\d{3,})$/.exec(String(n ?? '').trim());
  if (!m) return '';
  const bulan = Number(m[2]);
  if (bulan < 1 || bulan > 12) return '';
  return `masuk ${BULAN_NIS[bulan - 1]} ${m[1]}, urutan ke-${Number(m[3])}`;
}
