import { call } from './apiClient';
import type { Jadwal } from '@/types/entities';

/**
 * Jadwal – sesuai Jadwal.gs:
 *  - schedules.list        : SEMUA status (AKTIF & NONAKTIF). Role terbatas disaring DataScope
 *                            (pengajar: kelas yang diampu / jadwal miliknya; orang tua/siswa: kelas anak).
 *  - schedules.create      : { data } wajib kelas_id (AKTIF), pengajar_id (AKTIF), hari SENIN..MINGGU,
 *                            jam_mulai & jam_selesai "HH:MM" (selesai > mulai). Opsional: tanggal_mulai, ruang,
 *                            jenis_pertemuan (bawaan REGULER), catatan. → { jadwal_id, kode_jadwal, ... }
 *  - schedules.update      : { id, data } – kelas_id, pengajar_id, hari, tanggal_mulai, jam_mulai, jam_selesai, ruang,
 *                            jenis_pertemuan, status_jadwal, catatan. Bila salah satu jam diubah, backend membaca jam
 *                            lain dari sheet; karena nilai sheet bisa berupa waktu Sheets, frontend SELALU mengirim keduanya.
 *  - schedules.deactivate  : { id, alasan } – izin UBAH menu JADWAL → status NONAKTIF
 * Hanya jadwal AKTIF berjenis REGULER yang otomatis dibuatkan sesi absensi (AbsSesi.gs).
 * Backend TIDAK memeriksa bentrok jadwal; frontend memberi peringatan.
 */
export const JENIS_PERTEMUAN = ['REGULER', 'TAMBAHAN'];

export interface JadwalLengkap extends Jadwal {
  kode_jadwal?: string;
  tanggal_mulai?: unknown;
  jenis_pertemuan?: string;
  catatan?: string;
}
export interface JadwalInput {
  kelas_id?: string;
  pengajar_id?: string;
  hari?: string;
  tanggal_mulai?: string;
  jam_mulai?: string;
  jam_selesai?: string;
  ruang?: string;
  jenis_pertemuan?: string;
  status_jadwal?: string;
  catatan?: string;
}

const arr = (v: unknown): JadwalLengkap[] => (Array.isArray(v) ? (v as JadwalLengkap[]) : []);

export const jadwalCrud = {
  list: async () => arr(await call<unknown>('schedules.list')),
  create: (data: JadwalInput) => call<{ jadwal_id: string; kode_jadwal?: string }>('schedules.create', { data }),
  update: (id: string, data: JadwalInput) => call<{ jadwal_id: string }>('schedules.update', { id, data }),
  deactivate: (id: string, alasan: string) => call<unknown>('schedules.deactivate', { id, alasan }),
};
