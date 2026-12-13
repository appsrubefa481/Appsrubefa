import { call } from './apiClient';

/**
 * Absensi guru mandiri (AbsensiGuru.gs, Batch 24c). Hanya akun PENGAJAR; data dirinya sendiri.
 *  abs.teacher.dashboard { dari?, sampai? } → { rentang, hari_ini, rekap, sesi[] }
 *    jadwal = sesi belajar milik guru + jadwal mingguan yang belum dibuat sesinya (sesi_id "JDW|jadwal|tanggal").
 *    bawaan: awal bulan s.d. 14 hari ke depan; maks 93 hari.
 *  abs.teacher.checkin { sesi_id } (hari jadwal; dibuka 60 menit sebelum mulai; > 10 menit = terlambat)
 *  abs.teacher.izin { sesi_id, status IZIN|SAKIT, keterangan ≥ 3 } (jadwal hari ini / akan datang)
 *  Batch 24d – agenda kelas: checkin wajib membawa agenda { materi_ajar ≥ 3, kegiatan_pembelajaran?, catatan_kelas? };
 *  abs.teacher.agenda { sesi_id, ...agenda } mengisi/mengubah agenda jadwal yang sudah hadir (s.d. 7 hari setelahnya).
 */
export type RekapGuru = { jumlah_jadwal: number; HADIR: number; TERLAMBAT: number; IZIN: number; SAKIT: number; TIDAK_ABSEN: number; AKAN_DATANG: number; persen_hadir: number | null; AGENDA_KOSONG?: number };
export type JadwalGuru = { sesi_id: string; jadwal_id: string; tanggal: string; jam_mulai: string; jam_selesai: string; kelas_id: string; nama_kelas: string; jenis_sesi: string; status_sesi: string; dari_jadwal: boolean; kehadiran: string; sumber_kehadiran: string; jam_masuk: string; keterangan: string; bisa_checkin: boolean; bisa_izin: boolean;
  materi_ajar?: string; kegiatan_pembelajaran?: string; catatan_kelas?: string; agenda_terisi?: boolean; bisa_agenda?: boolean };
export type AgendaKelas = { materi_ajar: string; kegiatan_pembelajaran: string; catatan_kelas: string };
export type DasborGuru = { rentang: { dari: string; sampai: string }; hari_ini: string; rekap: RekapGuru; sesi: JadwalGuru[] };

export const absGuru = {
  dashboard: (f: { dari: string; sampai: string }) => call<DasborGuru>('abs.teacher.dashboard', f),
  checkin: (sesi_id: string, agenda: AgendaKelas) => call<{ status: string; jam_masuk: string }>('abs.teacher.checkin', { sesi_id, ...agenda }),
  agenda: (sesi_id: string, agenda: AgendaKelas) => call<{ status: string }>('abs.teacher.agenda', { sesi_id, ...agenda }),
  izin: (d: { sesi_id: string; status: 'IZIN' | 'SAKIT'; keterangan: string }) => call('abs.teacher.izin', d),
};

export const TONE_GURU: Record<string, 'success' | 'warning' | 'info' | 'danger' | 'neutral'> = {
  HADIR: 'success', TERLAMBAT: 'warning', IZIN: 'info', SAKIT: 'info', 'TIDAK ABSEN': 'danger', 'HARI INI': 'info', TERJADWAL: 'neutral', BATAL: 'neutral',
};

/** Periksa isian izin/sakit (sejalan agrCekIzin_). */
export function cekIzinGuru(d: { status: string; keterangan: string }) {
  if (d.status !== 'IZIN' && d.status !== 'SAKIT') return 'Pilih izin atau sakit.';
  if (d.keterangan.trim().length < 3) return 'Isi keterangan (minimal 3 karakter).';
  return '';
}
/** Jadwal hari ini yang masih perlu tindakan, diurutkan jam mulai. */
export function jadwalHariIni(sesi: JadwalGuru[], hariIni: string) {
  return sesi.filter((s) => s.tanggal === hariIni && s.kehadiran !== 'BATAL').sort((a, b) => a.jam_mulai.localeCompare(b.jam_mulai));
}

export const AGENDA_MAKS = { materi_ajar: 300, kegiatan_pembelajaran: 1000, catatan_kelas: 1000 } as const;
/** Periksa isian agenda kelas (sejalan agrCekAgenda_). */
export function cekAgenda(a: AgendaKelas) {
  if (a.materi_ajar.trim().length < 3) return 'Isi materi yang diajarkan (minimal 3 karakter).';
  for (const k of Object.keys(AGENDA_MAKS) as (keyof AgendaKelas)[]) if (a[k].trim().length > AGENDA_MAKS[k]) return `Isian ${k.replace(/_/g, ' ')} terlalu panjang (maks. ${AGENDA_MAKS[k]} karakter).`;
  return '';
}
/** Jadwal yang sudah hadir tetapi agendanya belum diisi (masih bisa dilengkapi). */
export const perluAgenda = (s: JadwalGuru) => (s.kehadiran === 'HADIR' || s.kehadiran === 'TERLAMBAT') && s.agenda_terisi === false;
