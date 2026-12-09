/**
 * Ringkasan untuk TAMPILAN dashboard (menghitung/menyaring data yang sudah dikirim backend).
 * Tidak mengubah data dan tidak menggantikan aturan backend: status tagihan, status sesi, dan
 * hak akses tetap memakai nilai dari backend apa adanya.
 */
import type { Jadwal, Pembayaran, RingkasanAbsensi, SesiBelajar, Tagihan } from '@/types/entities';
import { bagianTanggal, hariBackend, jamTeks, selisihHari } from './dates';

const up = (v: unknown) => String(v ?? '').trim().toUpperCase();
const num = (v: unknown) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};

/** Jumlah baris berstatus AKTIF pada kolom status tertentu. */
export function hitungAktif<T extends Record<string, unknown>>(rows: T[] | undefined, kolom: keyof T): number {
  return (rows ?? []).filter((r) => up(r[kolom]) === 'AKTIF').length;
}

/** Persentase kehadiran dari ringkasan sesi: (HADIR + TERLAMBAT) / sesi yang sudah diabsen. Sesi BATAL diabaikan. */
export function persenKehadiran(sesi: Pick<SesiBelajar, 'status_sesi' | 'ringkasan'>[] | undefined): { persen: number | null; diabsen: number } {
  let hadir = 0;
  let diabsen = 0;
  for (const s of sesi ?? []) {
    if (up(s.status_sesi) === 'BATAL') continue;
    const r = s.ringkasan;
    if (!r) continue;
    hadir += num(r.HADIR) + num(r.TERLAMBAT);
    diabsen += num(r.HADIR) + num(r.TERLAMBAT) + num(r.IZIN) + num(r.SAKIT) + num(r.ALPA);
  }
  return { persen: diabsen ? Math.round((hadir * 100) / diabsen) : null, diabsen };
}

export function gabungRingkasan(list: (RingkasanAbsensi | undefined)[]): RingkasanAbsensi {
  const t: RingkasanAbsensi = { total: 0, HADIR: 0, TERLAMBAT: 0, IZIN: 0, SAKIT: 0, ALPA: 0, 'BELUM DIABSEN': 0 };
  for (const r of list) {
    if (!r) continue;
    (Object.keys(t) as (keyof RingkasanAbsensi)[]).forEach((k) => (t[k] += num(r[k])));
  }
  return t;
}

const TERBUKA = new Set(['BELUM_BAYAR', 'DIBAYAR_SEBAGIAN', 'TERLAMBAT']);

/** Tagihan yang masih harus dibayar (status dari backend, sisa > 0). */
export function tagihanTerbuka(rows: Tagihan[] | undefined): Tagihan[] {
  return (rows ?? []).filter((t) => TERBUKA.has(up(t.status_tagihan)) && num(t.sisa_tagihan) > 0);
}

export interface RingkasanTagihan {
  jumlahTerbuka: number;
  totalSisa: number;
  jumlahTerlambat: number;
  jatuhTempo7Hari: Tagihan[];
}

/** Ringkasan tagihan untuk kartu dashboard. `hariIni` yyyy-MM-dd (Asia/Jakarta). */
export function ringkasTagihan(rows: Tagihan[] | undefined, hariIni: string): RingkasanTagihan {
  const buka = tagihanTerbuka(rows);
  const segera = buka
    .filter((t) => {
      const j = bagianTanggal(t.tanggal_jatuh_tempo);
      if (!j) return false;
      const d = selisihHari(hariIni, j);
      return d >= 0 && d <= 7;
    })
    .sort((a, b) => bagianTanggal(a.tanggal_jatuh_tempo).localeCompare(bagianTanggal(b.tanggal_jatuh_tempo)));
  return {
    jumlahTerbuka: buka.length,
    totalSisa: buka.reduce((s, t) => s + num(t.sisa_tagihan), 0),
    jumlahTerlambat: buka.filter((t) => up(t.status_tagihan) === 'TERLAMBAT').length,
    jatuhTempo7Hari: segera,
  };
}

/** Pembayaran terbaru (urut tanggal pembayaran menurun). */
export function pembayaranTerbaru(rows: Pembayaran[] | undefined, n = 5): Pembayaran[] {
  return [...(rows ?? [])]
    .sort((a, b) => String(bagianTanggal(b.tanggal_pembayaran)).localeCompare(String(bagianTanggal(a.tanggal_pembayaran))))
    .slice(0, n);
}

export function jumlahMenungguVerifikasi(rows: Pembayaran[] | undefined): number {
  return (rows ?? []).filter((p) => up(p.status_verifikasi) === 'MENUNGGU').length;
}

/** Sesi pada tanggal tertentu, urut jam mulai. */
export function sesiPadaTanggal(sesi: SesiBelajar[] | undefined, tgl: string): SesiBelajar[] {
  return (sesi ?? []).filter((s) => s.tanggal === tgl).sort((a, b) => a.jam_mulai.localeCompare(b.jam_mulai));
}

/** Sesi hari-hari sebelumnya yang belum difinalisasi (masih ada peserta BELUM DIABSEN). */
export function sesiBelumSelesai(sesi: SesiBelajar[] | undefined, hariIni: string): SesiBelajar[] {
  return (sesi ?? []).filter(
    (s) => s.tanggal < hariIni && up(s.status_sesi) !== 'BATAL' && up(s.status_sesi) !== 'SELESAI' && num(s.ringkasan?.['BELUM DIABSEN']) > 0,
  );
}

/** Jadwal reguler aktif untuk hari tertentu (dipakai bila sesi belum dibuat). */
export function jadwalPadaHari(rows: Jadwal[] | undefined, tgl: string): Jadwal[] {
  const hari = hariBackend(tgl);
  return (rows ?? [])
    .filter((j) => up(j.hari) === hari && (up(j.status_jadwal) === 'AKTIF' || !j.status_jadwal))
    .sort((a, b) => jamTeks(a.jam_mulai).localeCompare(jamTeks(b.jam_mulai)));
}

/** Pengumuman aktif, terbaru dahulu. */
export function pengumumanAktif<T extends { status_pengumuman?: unknown; tanggal_mulai?: unknown }>(rows: T[] | undefined, n = 3): T[] {
  return (rows ?? [])
    .filter((p) => ['TERBIT', 'AKTIF'].includes(up(p.status_pengumuman)))
    .sort((a, b) => bagianTanggal(b.tanggal_mulai).localeCompare(bagianTanggal(a.tanggal_mulai)))
    .slice(0, n);
}

/** Bulan "2026-12" → "Des". */
export function labelBulan(key: string): string {
  const m = Number(key.split('-')[1]);
  return ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'][m - 1] ?? key;
}

/** Angka ringkas: 1.250.000 → "1,25 jt". */
export function rupiahRingkas(n: number): string {
  const a = Math.abs(n);
  if (a >= 1e9) return `${(n / 1e9).toLocaleString('id-ID', { maximumFractionDigits: 2 })} M`;
  if (a >= 1e6) return `${(n / 1e6).toLocaleString('id-ID', { maximumFractionDigits: a >= 1e7 ? 1 : 2 })} jt`;
  if (a >= 1e3) return `${(n / 1e3).toLocaleString('id-ID', { maximumFractionDigits: 0 })} rb`;
  return n.toLocaleString('id-ID');
}
