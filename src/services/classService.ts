import { ApiError, call } from './apiClient';
import type { Kelas } from '@/types/entities';

/**
 * Kelas – sesuai kelas.gs:
 *  - classes.list        : HANYA kelas AKTIF (izin KELAS.lihat)
 *  - classes.create      : { data } wajib nama_kelas, program_id (program AKTIF), pengajar_id (pengajar AKTIF)
 *                          → { kelas_id, kode_kelas, nama_kelas }
 *  - classes.update      : { id, data } – KELAS_FIELDS (backend TIDAK memvalidasi program/pengajar saat ubah;
 *                          frontend hanya menawarkan pilihan yang valid)
 *  - classes.deactivate  : { id, alasan } – butuh izin HAPUS menu KELAS (saat ini hanya SUPERADMIN)
 *
 * Relasi Siswa–Kelas – sesuai RelasiSiswaKelas.gs (pengelola: ADMIN & SUPERADMIN):
 *  - student_class.list       : status AKTIF/CUTI; { includeHistory: true } untuk semua status
 *  - student_class.create     : { data: { siswa_id, kelas_id, tanggal_mulai?, jenis_pendaftaran?, nominal_biaya?, catatan? } }
 *                               siswa & kelas AKTIF; tidak boleh ganda (AKTIF/CUTI) di kelas yang sama.
 *                               Kapasitas kelas TIDAK diperiksa backend (frontend hanya memberi peringatan).
 *  - student_class.update     : { id, data } – tanggal_mulai, tanggal_selesai, status_keikutsertaan (AKTIF/CUTI/SELESAI/BERHENTI),
 *                               jenis_pendaftaran, nominal_biaya (≥ 0), catatan
 *  - student_class.deactivate : { id, alasan } → BERHENTI
 *
 * Daftar program: belum ada aksi programs.list; dipakai abs.config.get (konfigurasi absensi per program).
 */
export const KELAS_FIELDS = ['nama_kelas', 'program_id', 'jenjang', 'mapel', 'pengajar_id', 'kapasitas_maksimal', 'lokasi', 'tahun_ajaran', 'catatan'] as const;
export type KelasField = (typeof KELAS_FIELDS)[number];
export type KelasInput = Partial<Record<KelasField, string | number>>;

export interface KelasLengkap extends Kelas {
  kode_kelas?: string;
  jenjang?: string;
  mapel?: string;
  kapasitas_maksimal?: unknown;
  lokasi?: string;
  tahun_ajaran?: string;
  tanggal_dibuat?: unknown;
  catatan?: string;
}

export interface RelasiKelas {
  relasi_kelas_id: string;
  siswa_id: string;
  kelas_id: string;
  tanggal_mulai?: unknown;
  tanggal_selesai?: unknown;
  status_keikutsertaan: string;
  jenis_pendaftaran?: string;
  nominal_biaya?: unknown;
  catatan?: string;
  [key: string]: unknown;
}
export interface RelasiKelasInput {
  siswa_id?: string;
  kelas_id?: string;
  tanggal_mulai?: string;
  tanggal_selesai?: string;
  status_keikutsertaan?: string;
  jenis_pendaftaran?: string;
  nominal_biaya?: number;
  catatan?: string;
}

export interface Program {
  program_id: string;
  kode_program?: string;
  nama_program?: string;
}

const arr = <T,>(v: unknown): T[] => (Array.isArray(v) ? (v as T[]) : []);

export const classCrud = {
  list: async () => arr<KelasLengkap>(await call<unknown>('classes.list')),
  create: (data: KelasInput) => call<{ kelas_id: string; kode_kelas?: string; nama_kelas?: string }>('classes.create', { data }),
  update: (id: string, data: KelasInput) => call<{ kelas_id: string }>('classes.update', { id, data }),
  deactivate: (id: string, alasan: string) => call<unknown>('classes.deactivate', { id, alasan }),
};

export const relasiKelasCrud = {
  list: async (riwayat = false) => arr<RelasiKelas>(await call<unknown>('student_class.list', riwayat ? { includeHistory: true } : {})),
  create: (data: RelasiKelasInput) => call<{ relasi_kelas_id: string }>('student_class.create', { data }),
  update: (id: string, data: RelasiKelasInput) => call<{ relasi_kelas_id: string }>('student_class.update', { id, data }),
  deactivate: (id: string, alasan: string) => call<unknown>('student_class.deactivate', { id, alasan }),
};

export const programService = {
  /** Program aktif dari programs.list (Batch 20a); bila rute belum dipasang, dari konfigurasi absensi. */
  list: async (): Promise<Program[]> => {
    try {
      const p = await call<unknown>('programs.list');
      if (Array.isArray(p)) return (p as Program[]).filter((x) => x.program_id);
    } catch (e) {
      if (!(e instanceof ApiError && e.code === 'ACTION_NOT_FOUND')) throw e;
    }
    const d = await call<{ konfigurasi?: Program[] }>('abs.config.get');
    const out = new Map<string, Program>();
    (d?.konfigurasi ?? []).forEach((p) => { if (p.program_id) out.set(String(p.program_id), p); });
    return [...out.values()].sort((a, b) => String(a.nama_program || a.kode_program).localeCompare(String(b.nama_program || b.kode_program), 'id'));
  },
};

/** Peserta yang memakai kursi: AKTIF dan CUTI. */
export const STATUS_TERISI = ['AKTIF', 'CUTI'];
