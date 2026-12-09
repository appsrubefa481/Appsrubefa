import { ApiError, call } from './apiClient';

/**
 * Batch 20a – HakAksesProgram.gs
 *  access.list   { role? }                          → SUPERADMIN. { aturan, menu, role, batasan }
 *  access.update { akses_id, data }                 → izin_*, batasan_data, status_aktif
 *  access.create { data: { role, kode_menu, nama_menu, izin_*, batasan_data } }
 *  programs.list { semua? } · programs.create { data } · programs.update { id, data }  (hak menu KELAS)
 * Aturan backend (dicerminkan di validasi browser, tetapi backend tetap penentu):
 *  - role SUPERADMIN tidak dapat diatur; satu role+menu hanya satu aturan aktif;
 *  - SISWA/ORANG_TUA tidak boleh SEMUA_DATA, izin hapus, atau izin verifikasi.
 */
export const IZIN = ['izin_lihat', 'izin_tambah', 'izin_ubah', 'izin_hapus', 'izin_verifikasi'] as const;
export type IzinKey = (typeof IZIN)[number];
export const LABEL_IZIN: Record<IzinKey, string> = { izin_lihat: 'Lihat', izin_tambah: 'Tambah', izin_ubah: 'Ubah', izin_hapus: 'Hapus', izin_verifikasi: 'Verifikasi' };
export const ROLE_DIATUR = ['ADMIN', 'ADMIN_KEUANGAN', 'PENGAJAR', 'SISWA', 'ORANG_TUA'] as const;
export const LABEL_ROLE: Record<string, string> = { ADMIN: 'Admin', ADMIN_KEUANGAN: 'Admin Keuangan', PENGAJAR: 'Pengajar', SISWA: 'Siswa', ORANG_TUA: 'Orang Tua' };
export const BATASAN_WAJIB: Record<string, string[]> = { SISWA: ['SISWA_SENDIRI', 'DATA_SENDIRI', 'SESUAI_TARGET'], ORANG_TUA: ['ANAK_TERKAIT', 'DATA_SENDIRI', 'SESUAI_TARGET'] };
export const LABEL_BATASAN: Record<string, string> = {
  SEMUA_DATA: 'Semua data', KELAS_SENDIRI: 'Kelas sendiri', JADWAL_SENDIRI: 'Jadwal sendiri', ANAK_TERKAIT: 'Anak terkait',
  SISWA_SENDIRI: 'Siswa sendiri', DATA_SENDIRI: 'Data sendiri', SESUAI_TARGET: 'Sesuai target',
};

export interface AturanAkses {
  akses_id: string; role: string; kode_menu: string; nama_menu: string;
  izin_lihat: boolean; izin_tambah: boolean; izin_ubah: boolean; izin_hapus: boolean; izin_verifikasi: boolean;
  batasan_data: string; status_aktif: boolean;
}
export interface DaftarAkses { aturan: AturanAkses[]; menu: { kode_menu: string; nama_menu: string }[]; role: string[]; batasan: string[] }
export type AturanInput = Partial<Pick<AturanAkses, IzinKey | 'batasan_data' | 'status_aktif' | 'role' | 'kode_menu' | 'nama_menu'>>;

/** Validasi aturan di browser (sejalan b20aValidasiAkses_). '' = valid. */
export function validasiAturan(role: string, a: Pick<AturanAkses, IzinKey | 'batasan_data'>): string {
  const wajib = BATASAN_WAJIB[role];
  if (!wajib) return '';
  if (!wajib.includes(a.batasan_data)) return `${LABEL_ROLE[role] ?? role} hanya boleh memakai batasan: ${wajib.map((b) => LABEL_BATASAN[b] ?? b).join(', ')}.`;
  if (a.izin_hapus || a.izin_verifikasi) return `${LABEL_ROLE[role] ?? role} tidak boleh diberi izin hapus atau verifikasi.`;
  return '';
}

export const accessService = {
  list: () => call<DaftarAkses>('access.list'),
  update: (akses_id: string, data: AturanInput) => call<{ akses_id: string }>('access.update', { akses_id, data }),
  create: (data: AturanInput) => call<{ akses_id: string }>('access.create', { data }),
};

export interface ProgramLengkap {
  program_id: string; kode_program: string; nama_program: string; kategori_program: string; deskripsi: string;
  jenjang_target: string; status_aktif: boolean; urutan: number | null; catatan: string; jumlah_kelas_aktif: number;
}
export type ProgramInput = Partial<Omit<ProgramLengkap, 'program_id' | 'jumlah_kelas_aktif'>>;

/** Validasi program di browser (sejalan b20aValidasiProgram_). '' = valid. */
export function validasiProgram(p: { kode_program: string; nama_program: string; urutan: string }, kodeLain: string[]): string {
  const k = p.kode_program.trim().toUpperCase();
  if (!/^[A-Z0-9][A-Z0-9_-]{1,19}$/.test(k)) return 'Kode program 2-20 karakter: huruf, angka, strip, atau garis bawah (tanpa spasi).';
  if (kodeLain.includes(k)) return `Kode program ${k} sudah dipakai.`;
  const n = p.nama_program.trim();
  if (n.length < 3 || n.length > 80) return 'Nama program 3-80 karakter.';
  if (p.urutan.trim() !== '') {
    const u = Number(p.urutan);
    if (!Number.isInteger(u) || u < 0 || u > 999) return 'Urutan harus bilangan bulat 0-999.';
  }
  return '';
}

export const programCrud = {
  /** null bila backend Batch 20a belum dipasang (ACTION_NOT_FOUND). */
  list: async (semua = true): Promise<ProgramLengkap[] | null> => {
    try {
      const d = await call<unknown>('programs.list', { semua });
      return Array.isArray(d) ? (d as ProgramLengkap[]) : [];
    } catch (e) {
      if (e instanceof ApiError && e.code === 'ACTION_NOT_FOUND') return null;
      throw e;
    }
  },
  create: (data: ProgramInput) => call<{ program_id: string }>('programs.create', { data }),
  update: (id: string, data: ProgramInput) => call<{ program_id: string }>('programs.update', { id, data }),
};
