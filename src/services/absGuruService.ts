import { call } from './apiClient';

/**
 * Absensi guru (AbsensiGuru.gs, Batch 24a).
 *  abs.teacher.dashboard { dari?, sampai?, pengajar_id? } → { rentang, hari_ini, rekap[], sesi[], terpotong, pengajar[] }
 *    (admin: semua/ satu guru; pengajar: dirinya sendiri, termasuk sesi yang ia gantikan; rentang maks 93 hari, bawaan awal bulan s.d. hari ini)
 *  abs.teacher.checkin { sesi_id } (pengajar, hari sesi, dibuka 60 menit sebelum mulai; terlambat > 10 menit)
 *  abs.teacher.record { sesi_id, status, pengganti_id?, jam_masuk?, keterangan? } (admin)
 */
export const STATUS_GURU = ['HADIR', 'TERLAMBAT', 'IZIN', 'SAKIT', 'ALPA', 'DIGANTI'] as const;
export type RekapGuru = { pengajar_id: string; nama_pengajar: string; jumlah_sesi: number; HADIR: number; TERLAMBAT: number; IZIN: number; SAKIT: number; ALPA: number; DIGANTI: number; BELUM_DICATAT: number; TERJADWAL: number; menggantikan: number; persen_hadir: number | null };
export type SesiGuru = { sesi_id: string; kode_sesi: string; tanggal: string; jam_mulai: string; jam_selesai: string; kelas_id: string; nama_kelas: string; jenis_sesi: string; status_sesi: string; pengajar_id: string; nama_pengajar: string; kehadiran: string; sumber_kehadiran: string; jam_masuk: string; pengganti_id: string; nama_pengganti: string; keterangan: string; bisa_checkin: boolean };
export type DasborGuru = { rentang: { dari: string; sampai: string }; hari_ini: string; rekap: RekapGuru[]; sesi: SesiGuru[]; terpotong: boolean; pengajar: { pengajar_id: string; nama_lengkap: string }[] };

export const absGuru = {
  dashboard: (f: { dari: string; sampai: string; pengajar_id?: string }) => call<DasborGuru>('abs.teacher.dashboard', f),
  checkin: (sesi_id: string) => call<{ status: string; jam_masuk: string }>('abs.teacher.checkin', { sesi_id }),
  record: (d: { sesi_id: string; status: string; pengganti_id?: string; jam_masuk?: string; keterangan?: string }) => call('abs.teacher.record', d),
};

export const TONE_GURU: Record<string, 'success' | 'warning' | 'info' | 'danger' | 'neutral'> = {
  HADIR: 'success', TERLAMBAT: 'warning', IZIN: 'info', SAKIT: 'info', ALPA: 'danger', DIGANTI: 'warning', 'BELUM DICATAT': 'danger', 'HARI INI': 'info', TERJADWAL: 'neutral', BATAL: 'neutral',
};

/** Total gabungan dari rekap (untuk kartu ringkasan). */
export function totalRekap(rekap: RekapGuru[]) {
  const t = { jumlah_sesi: 0, hadir: 0, terlambat: 0, izinSakit: 0, alpa: 0, diganti: 0, belum: 0, persen: null as number | null };
  rekap.forEach((r) => { t.jumlah_sesi += r.jumlah_sesi; t.hadir += r.HADIR; t.terlambat += r.TERLAMBAT; t.izinSakit += r.IZIN + r.SAKIT; t.alpa += r.ALPA; t.diganti += r.DIGANTI; t.belum += r.BELUM_DICATAT; });
  const dasar = t.hadir + t.terlambat + t.izinSakit + t.alpa + t.diganti;
  t.persen = dasar ? Math.round(((t.hadir + t.terlambat) / dasar) * 1000) / 10 : null;
  return t;
}

/** Periksa isian catat kehadiran (sejalan agrCekCatat_). */
export function cekCatatGuru(d: { status: string; pengganti_id: string; keterangan: string }, pengajarSesi: string) {
  if (!STATUS_GURU.includes(d.status as (typeof STATUS_GURU)[number])) return 'Pilih status kehadiran.';
  if (d.status === 'DIGANTI') {
    if (!d.pengganti_id) return 'Pilih guru pengganti.';
    if (d.pengganti_id === pengajarSesi) return 'Guru pengganti tidak boleh sama dengan guru sesi.';
  }
  if (['IZIN', 'SAKIT', 'ALPA', 'DIGANTI'].includes(d.status) && d.keterangan.trim().length < 3) return 'Isi keterangan (minimal 3 karakter).';
  return '';
}
