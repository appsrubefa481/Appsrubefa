import { formatJam } from './format';

export const HARI = ['SENIN', 'SELASA', 'RABU', 'KAMIS', 'JUMAT', 'SABTU', 'MINGGU'] as const;
export type Hari = (typeof HARI)[number];
export const LABEL_HARI: Record<string, string> = { SENIN: 'Senin', SELASA: 'Selasa', RABU: 'Rabu', KAMIS: 'Kamis', JUMAT: 'Jumat', SABTU: 'Sabtu', MINGGU: 'Minggu' };

/**
 * Jam dari sheet bisa berupa teks "08:00" atau nilai waktu Sheets (tanggal 1899-12-30 berzona waktu).
 * Mengembalikan "HH:MM" atau '' bila tidak terbaca.
 */
export function jamHHMM(v: unknown): string {
  if (v === null || v === undefined || v === '') return '';
  const s = String(v).trim();
  const m = /^(\d{1,2})[:.](\d{2})(?::\d{2})?$/.exec(s);
  if (m) {
    const h = Number(m[1]), mm = Number(m[2]);
    return h < 24 && mm < 60 ? `${String(h).padStart(2, '0')}:${m[2]}` : '';
  }
  const f = formatJam(v);
  return /^\d{2}:\d{2}$/.test(f) ? f : '';
}

export const keMenit = (hhmm: string) => {
  const m = /^(\d{2}):(\d{2})$/.exec(hhmm);
  return m ? Number(m[1]) * 60 + Number(m[2]) : NaN;
};

export interface SlotJadwal {
  jadwal_id?: string;
  kelas_id: string;
  pengajar_id?: string;
  hari: string;
  mulai: string;
  selesai: string;
  ruang?: string;
}

/** Dua slot di hari yang sama tumpang tindih (bersentuhan tepat di batas tidak dihitung). */
export function tumpang(a: SlotJadwal, b: SlotJadwal): boolean {
  if (String(a.hari).toUpperCase() !== String(b.hari).toUpperCase()) return false;
  const a1 = keMenit(a.mulai), a2 = keMenit(a.selesai), b1 = keMenit(b.mulai), b2 = keMenit(b.selesai);
  if ([a1, a2, b1, b2].some((x) => Number.isNaN(x))) return false;
  return a1 < b2 && b1 < a2;
}

/**
 * Daftar bentrok slot baru terhadap jadwal AKTIF lain: pengajar sama, kelas sama, atau ruang sama.
 * Hanya peringatan; backend tidak memeriksa bentrok.
 */
export function cariBentrok(baru: SlotJadwal, lain: SlotJadwal[], nama: { kelas: (id: string) => string; guru: (id: string) => string }): string[] {
  const out: string[] = [];
  lain.filter((x) => x.jadwal_id !== baru.jadwal_id && tumpang(baru, x)).forEach((x) => {
    const waktu = `${LABEL_HARI[String(x.hari).toUpperCase()] ?? x.hari} ${x.mulai}–${x.selesai}`;
    if (baru.pengajar_id && x.pengajar_id === baru.pengajar_id) out.push(`${nama.guru(baru.pengajar_id)} sudah mengajar ${nama.kelas(x.kelas_id)} pada ${waktu}.`);
    else if (x.kelas_id === baru.kelas_id) out.push(`${nama.kelas(x.kelas_id)} sudah punya jadwal ${waktu}.`);
    else if (baru.ruang && x.ruang && baru.ruang.trim().toLowerCase() === x.ruang.trim().toLowerCase()) out.push(`Ruang ${x.ruang} dipakai ${nama.kelas(x.kelas_id)} pada ${waktu}.`);
  });
  return out;
}

/** Validasi tampilan, sejalan Jadwal.gs (kelas, pengajar, hari valid, HH:MM, selesai > mulai). */
export function validasiJadwal(f: { kelas_id: string; pengajar_id: string; hari: string[]; jam_mulai: string; jam_selesai: string }): string {
  if (!f.kelas_id) return 'Pilih kelas.';
  if (!f.pengajar_id) return 'Pilih pengajar.';
  if (!f.hari.length) return 'Pilih minimal satu hari.';
  if (f.hari.some((h) => !(HARI as readonly string[]).includes(h))) return 'Hari jadwal tidak valid.';
  const p = /^([01]\d|2[0-3]):[0-5]\d$/;
  if (!p.test(f.jam_mulai) || !p.test(f.jam_selesai)) return 'Isi jam mulai dan jam selesai (format JJ:MM).';
  if (f.jam_mulai >= f.jam_selesai) return 'Jam selesai harus lebih besar dari jam mulai.';
  return '';
}
