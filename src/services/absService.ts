import { call } from './apiClient';
import type { DaftarSesi } from '@/types/entities';

/**
 * Absensi fleksibel – sesuai AbsApi.gs / AbsAbsen.gs / AbsPeserta.gs / AbsSesi.gs.
 *  BACA : abs.sessions.list {dari,sampai,kelas_id?,status_sesi?,jenis_sesi?} (admin & pengajar; default -7..+14 hari, maks 500)
 *         abs.sessions.get {sesi_id} → { sesi, peserta[], ringkasan }
 *         abs.sessions.preview {dari,sampai,kelas_id?} (admin) → { sesi:jumlah, peserta:jumlah }
 *         abs.changes.list {status_persetujuan} · abs.rights.list {status_hak?} · abs.log.list {sesi_id?} (admin) · abs.config.get
 *  TULIS: abs.sessions.auto (admin; rentang ≤ 31 hari, mulai ≥ hari ini − 7) · abs.sessions.create {jenis_sesi TAMBAHAN|PENGGANTI, kelas_id, tanggal, jam_mulai, jam_selesai, catatan?}
 *         abs.sessions.cancel {sesi_id, alasan} (hanya sebelum ada yang diabsen; membuat hak pengganti untuk peserta reguler)
 *         abs.sessions.close {sesi_id} (finalisasi; BELUM DIABSEN → ALPA bila program memakai ALPA otomatis)
 *         abs.participants.create {sesi_id, siswa_id, jenis_keikutsertaan TAMBAHAN|SUSULAN|PENGGANTI, hak_id? (wajib PENGGANTI), keterangan?}
 *         abs.participants.cancel {peserta_id, alasan}
 *         abs.attendance.save {items:[{peserta_id,status,keterangan?}]} (maks 40 per panggilan; status HADIR/TERLAMBAT/IZIN/SAKIT/BELUM DIABSEN; tanggal sesi ≤ hari ini)
 *         abs.attendance.update {peserta_id, status, alasan} (setelah finalisasi: admin langsung, pengajar menjadi pengajuan)
 *         abs.changes.process {log_id, setuju, catatan?} (admin) · abs.config.update {program_id, ...} (admin)
 */
export const STATUS_CATAT = ['HADIR', 'TERLAMBAT', 'IZIN', 'SAKIT'] as const;
export const STATUS_FINAL = ['HADIR', 'TERLAMBAT', 'IZIN', 'SAKIT', 'ALPA'] as const;
export const MAKS_MASSAL = 40;

export interface PesertaSesi {
  peserta_id: string;
  siswa_id: string;
  nama_siswa?: string;
  jenis_keikutsertaan?: string;
  status_absensi: string;
  jam_checkin?: string;
  hak_id?: string;
  keterangan?: string;
}
export interface DetailSesi {
  sesi: { sesi_id: string; kode_sesi?: string; kelas_id: string; nama_kelas?: string; program_id?: string; pengajar_id?: string; tanggal: string; jam_mulai: string; jam_selesai: string; jenis_sesi?: string; status_sesi: string; alasan_batal?: string; catatan?: string };
  peserta: PesertaSesi[];
  ringkasan: Record<string, number>;
}
export interface Pengajuan { log_id: string; waktu?: string; diajukan_oleh?: string; sesi_id?: string; peserta_id?: string; siswa_id?: string; nama_siswa?: string; status_sebelum?: string; status_baru?: string; alasan?: string; status_persetujuan?: string }
export interface HakPengganti { hak_id: string; siswa_id: string; nama_siswa?: string; kelas_id?: string; program_id?: string; sesi_asal_id?: string; alasan?: string; status_hak: string; berlaku_sampai?: string; sesi_pengganti_id?: string }
export interface LogAbsensi { log_id: string; waktu?: string; user_id?: string; role?: string; aksi: string; sesi_id?: string; peserta_id?: string; siswa_id?: string; nilai_sebelum?: unknown; nilai_sesudah?: unknown; alasan?: string; status_persetujuan?: string }
export interface KonfigProgram { program_id: string; kode_program?: string; nama_program?: string; batas_hari_pengganti?: unknown; maks_pengganti_per_pertemuan?: unknown; izinkan_pengganti?: unknown; izinkan_tambahan?: unknown; izinkan_susulan?: unknown; alpa_otomatis?: unknown; status_aktif?: unknown; catatan?: string }

export const absService = {
  sessions: (p: { dari: string; sampai: string; kelas_id?: string; status_sesi?: string; jenis_sesi?: string }) => call<DaftarSesi>('abs.sessions.list', p),
  get: (sesi_id: string) => call<DetailSesi>('abs.sessions.get', { sesi_id }),
  preview: (p: { dari: string; sampai: string; kelas_id?: string }) => call<{ sesi: number; peserta: number }>('abs.sessions.preview', p),
  auto: (p: { dari: string; sampai: string; kelas_id?: string }) => call<{ sesi: number; peserta: number }>('abs.sessions.auto', p),
  createManual: (p: { jenis_sesi: string; kelas_id: string; tanggal: string; jam_mulai: string; jam_selesai: string; catatan?: string }) => call<{ sesi_id: string; peserta: number }>('abs.sessions.create', p),
  cancel: (sesi_id: string, alasan: string) => call<{ hak_pengganti_dibuat?: number }>('abs.sessions.cancel', { sesi_id, alasan }),
  close: (sesi_id: string) => call<{ alpa: number; peserta: number }>('abs.sessions.close', { sesi_id }),
  addParticipant: (p: { sesi_id: string; siswa_id: string; jenis_keikutsertaan: string; hak_id?: string; keterangan?: string }) => call<{ peserta_id: string }>('abs.participants.create', p),
  removeParticipant: (peserta_id: string, alasan: string) => call<unknown>('abs.participants.cancel', { peserta_id, alasan }),
  save: (items: { peserta_id: string; status: string; keterangan?: string }[]) => call<{ berhasil: number; gagal: number; hasil: { peserta_id: string; success: boolean; message: string }[] }>('abs.attendance.save', { items }),
  updateFinal: (peserta_id: string, status: string, alasan: string) => call<{ diterapkan: boolean }>('abs.attendance.update', { peserta_id, status, alasan }),
  changes: async (status_persetujuan: string) => (await call<{ pengajuan?: Pengajuan[] }>('abs.changes.list', { status_persetujuan })).pengajuan ?? [],
  process: (log_id: string, setuju: boolean, catatan: string) => call<unknown>('abs.changes.process', { log_id, setuju, catatan }),
  rights: async (status_hak = '') => (await call<{ hak?: HakPengganti[] }>('abs.rights.list', status_hak ? { status_hak } : {})).hak ?? [],
  log: async (sesi_id = '') => (await call<{ log?: LogAbsensi[] }>('abs.log.list', sesi_id ? { sesi_id } : {})).log ?? [],
  config: async () => (await call<{ konfigurasi?: KonfigProgram[] }>('abs.config.get')).konfigurasi ?? [],
  updateConfig: (p: Record<string, unknown>) => call<unknown>('abs.config.update', p),
};

/** Membagi daftar menjadi potongan (untuk batas 40 item per panggilan). */
export function potong<T>(xs: T[], n: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < xs.length; i += n) out.push(xs.slice(i, i + n));
  return out;
}

/** Item absensi yang berubah dibanding data server (hanya status yang boleh dicatat manual). */
export function itemBerubah(peserta: PesertaSesi[], pilihan: Record<string, string>): { peserta_id: string; status: string }[] {
  return peserta
    .filter((p) => pilihan[p.peserta_id] && pilihan[p.peserta_id] !== p.status_absensi)
    .map((p) => ({ peserta_id: p.peserta_id, status: pilihan[p.peserta_id] }));
}
