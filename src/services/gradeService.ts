import { call } from './apiClient';

/**
 * Nilai & Perkembangan – sesuai nilai.gs:
 *  - grades.list     : semua penilaian (izin NILAI.lihat). DataScope: PENGAJAR kelas sendiri; ORANG_TUA/SISWA hanya yang
 *                      DIPUBLIKASIKAN (orang tua juga butuh izin_akses_nilai di relasi).
 *  - grades.create   : { data } wajib siswa_id, kelas_id, pengajar_id (semua AKTIF), siswa terdaftar AKTIF di kelas itu,
 *                      jenis_penilaian (JENIS_NILAI), tanggal_penilaian, nilai 0..nilai_maksimal (> 0). Status awal DRAFT.
 *  - grades.update   : { id, data } – hanya penilaian DRAFT; field GRADE_FIELDS kecuali siswa/kelas/pengajar.
 *  - grades.publish  : { id } – izin VERIFIKASI menu NILAI; DRAFT → DIPUBLIKASIKAN.
 *  - grades.revise   : { id, data, alasan } – Batch 20a: ubah nilai yang sudah terbit (ADMIN/SUPERADMIN, wajib alasan).
 * PENGAJAR hanya boleh membuat penilaian untuk kelas yang diampunya dan atas namanya sendiri (DataScope).
 */
export const JENIS_NILAI = ['LATIHAN', 'EVALUASI', 'LAPORAN_PERKEMBANGAN', 'AKHIR_PROGRAM'] as const;
export const LABEL_JENIS: Record<string, string> = { LATIHAN: 'Latihan', EVALUASI: 'Evaluasi', LAPORAN_PERKEMBANGAN: 'Laporan perkembangan', AKHIR_PROGRAM: 'Akhir program' };

export interface Nilai {
  nilai_id: string;
  kode_penilaian?: string;
  siswa_id: string;
  kelas_id: string;
  pengajar_id?: string;
  tanggal_penilaian?: unknown;
  jenis_penilaian?: string;
  materi?: string;
  indikator_penilaian?: string;
  nilai?: unknown;
  nilai_maksimal?: unknown;
  predikat?: string;
  deskripsi_pencapaian?: string;
  kelebihan_siswa?: string;
  kendala_siswa?: string;
  rekomendasi_tindak_lanjut?: string;
  catatan_pengajar?: string;
  status_publikasi?: string;
  tanggal_input?: unknown;
  [key: string]: unknown;
}

export const TEKS_NILAI = ['materi', 'indikator_penilaian', 'predikat', 'deskripsi_pencapaian', 'kelebihan_siswa', 'kendala_siswa', 'rekomendasi_tindak_lanjut', 'catatan_pengajar'] as const;
export type NilaiInput = Partial<Record<(typeof TEKS_NILAI)[number] | 'siswa_id' | 'kelas_id' | 'pengajar_id' | 'tanggal_penilaian' | 'jenis_penilaian', string> & { nilai: number; nilai_maksimal: number }>;

const arr = (v: unknown): Nilai[] => (Array.isArray(v) ? (v as Nilai[]) : []);

export const gradeCrud = {
  list: async () => arr(await call<unknown>('grades.list')),
  create: (data: NilaiInput) => call<{ nilai_id: string }>('grades.create', { data }),
  update: (id: string, data: NilaiInput) => call<{ nilai_id: string }>('grades.update', { id, data }),
  publish: (id: string) => call<{ nilai_id: string }>('grades.publish', { id }),
  /** Batch 20a: revisi nilai yang sudah DIPUBLIKASIKAN (ADMIN/SUPERADMIN, alasan ≥ 5 karakter, tercatat di audit log). */
  revise: (id: string, data: NilaiInput, alasan: string) => call<{ nilai_id: string }>('grades.revise', { id, data, alasan }),
};

/** Persentase nilai terhadap maksimal (dibulatkan), atau null. */
export function persenNilai(n: unknown, maks: unknown): number | null {
  const a = Number(n), b = Number(maks);
  if (!Number.isFinite(a) || !Number.isFinite(b) || b <= 0 || n === '' || n === null || n === undefined) return null;
  return Math.round((a / b) * 100);
}
