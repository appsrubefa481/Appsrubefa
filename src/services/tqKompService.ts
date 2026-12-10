import { call } from './apiClient';
import { KOMPETENSI } from './tqFormatService';

/**
 * Bank soal & paket Tes Kompetensi Guru (rute yang SUDAH ADA di TqKompetensi.gs, Batch 10b):
 *  tq.comp.questions.list { kompetensi?, status_soal?, search?, page, limit≤50 } → { total, items }
 *  tq.comp.questions.get { id } → { soal, opsi } · create { data:[soal] (≤20) } · update { id, data } · publish|archive|review { id }
 *  tq.comp.packages.list → { items } · get { id } · create { data:{ paket, soal:[{soal_id,bobot_nilai}], peserta:[pengajar_id] } }
 *  update { id, data } (hanya DRAFT) · publish|close|archive { id } · release { id } (khusus SUPERADMIN)
 *  tq.comp.results.list { paket_id } · tq.comp.results.summary { paket_id }
 * Soal: DRAFT/DIVALIDASI → DITERBITKAN → ARSIP. Paket: DRAFT → DITERBITKAN → DITUTUP → ARSIP.
 */
export const BENTUK_KOMP = ['PG', 'PGK-MCMA', 'PGK-KATEGORI'] as const;
export const LABEL_BENTUK: Record<string, string> = { PG: 'Pilihan ganda', 'PGK-MCMA': 'PG kompleks (beberapa benar)', 'PGK-KATEGORI': 'Kategori (Benar/Salah)' };
export const KESULITAN_KOMP = ['MUDAH', 'SEDANG', 'SULIT', 'HOTS'];
export const KATEGORI_JAWAB = ['BENAR', 'SALAH'];
export const STATUS_SOAL: Record<string, 'neutral' | 'info' | 'success' | 'warning'> = { DRAFT: 'neutral', DIVALIDASI: 'info', DITERBITKAN: 'success', ARSIP: 'warning' };
export const STATUS_PAKET: Record<string, 'neutral' | 'info' | 'success' | 'warning'> = { DRAFT: 'neutral', DITERBITKAN: 'success', DITUTUP: 'info', ARSIP: 'warning' };

export interface SoalKompRingkas { soal_id: string; kode_soal: string; kompetensi: string; bidang: string; materi: string; bentuk: string; pertanyaan: string; status_soal: string; tingkat_kesulitan: string }
export interface OpsiKomp { kode_opsi?: string; teks_opsi: string; status_benar: boolean; kategori_opsi?: string; pembahasan_opsi?: string }
export interface SoalKompInput { kompetensi: string; bidang: string; materi: string; bentuk: string; tingkat_kesulitan: string; bobot_nilai: number | ''; pertanyaan: string; pembahasan: string; catatan?: string; opsi: OpsiKomp[] }
export interface Validasi { ok: boolean; errors: { kode: string; pesan: string }[]; warnings: { kode: string; pesan: string }[] }
export interface PaketKompRingkas { paket_id: string; kode_paket: string; nama_paket: string; periode: string; bidang?: string; jumlah_soal: number; durasi_menit: number; tanggal_mulai?: string; tanggal_selesai?: string; status_paket: string; jenis_akses: string; hasil_dibuka_guru: boolean }
export interface PaketKompDetail { paket: PaketKompRingkas & { deskripsi?: string; catatan?: string }; acak_soal: boolean; acak_opsi: boolean; tampilkan_pembahasan: boolean; soal: { soal_id: string; nomor_soal: number; bobot_nilai: number; kode_soal: string; kompetensi: string; materi: string; status_soal: string }[]; peserta: string[]; validasi: Validasi }
export interface PaketKompInput { nama_paket: string; periode: string; bidang: string; deskripsi: string; durasi_menit: number; tanggal_mulai: string; tanggal_selesai: string; acak_soal: boolean; acak_opsi: boolean; tampilkan_pembahasan: boolean; jenis_akses: 'SEMUA' | 'TERBATAS'; catatan: string }
export interface RekapKomp { n_guru: number; skor_rata_rata?: number; skor_tertinggi?: number; skor_terendah?: number; per_kompetensi: { kompetensi: string; persen: number }[]; per_materi: { kompetensi: string; bidang: string; materi: string; persen: number; terbatas?: boolean }[]; materi_lemah: { kompetensi: string; materi: string; persen: number }[] }
export interface HasilGuru { sesi_id: string; pengajar_id: string; nama_guru?: string; skor: number | null; jumlah_benar: number | null; jumlah_salah: number | null; jumlah_kosong: number | null; waktu_selesai?: string; cara_selesai?: string }

export const tqKomp = {
  soalList: (f: { kompetensi?: string; status_soal?: string; search?: string; page?: number }) => call<{ total: number; items: SoalKompRingkas[] }>('tq.comp.questions.list', { ...f, limit: 50 }),
  soalGet: (id: string) => call<{ soal: SoalKompRingkas & { pembahasan: string; bobot_nilai: number; kunci_jawaban: string }; opsi: OpsiKomp[] }>('tq.comp.questions.get', { id }),
  soalBuat: (d: SoalKompInput) => call<{ hasil: ({ soal_id: string; kode_soal: string; status_soal: string } & Validasi)[] }>('tq.comp.questions.create', { data: [d] }),
  soalUbah: (id: string, d: SoalKompInput) => call<{ soal_id: string; status_soal: string } & Validasi>('tq.comp.questions.update', { id, data: d }),
  soalAksi: (aksi: 'publish' | 'archive' | 'review', id: string) => call<{ soal_id: string; status_soal: string }>(`tq.comp.questions.${aksi}`, { id }),
  paketList: async () => (await call<{ items: PaketKompRingkas[] }>('tq.comp.packages.list'))?.items ?? [],
  paketGet: (id: string) => call<PaketKompDetail>('tq.comp.packages.get', { id }),
  paketBuat: (paket: PaketKompInput, soal: { soal_id: string; bobot_nilai: number }[], peserta: string[]) => call<{ paket_id: string } & Validasi>('tq.comp.packages.create', { data: { paket, soal, peserta } }),
  paketUbah: (id: string, paket: PaketKompInput, soal: { soal_id: string; bobot_nilai: number }[], peserta: string[]) => call<{ paket_id: string } & Validasi>('tq.comp.packages.update', { id, data: { paket, soal, peserta } }),
  paketAksi: (aksi: 'publish' | 'close' | 'archive' | 'release', id: string) => call<{ paket_id: string }>(`tq.comp.packages.${aksi}`, { id }),
  hasil: (paket_id: string) => call<{ items: HasilGuru[] }>('tq.comp.results.list', { paket_id }),
  rekap: (paket_id: string) => call<RekapKomp>('tq.comp.results.summary', { paket_id }),
};

/** Validasi soal di browser (sejalan tqcValidasiSoal_ + tbsHitungKunci_). '' bila sah. */
export function validasiSoalKomp(s: SoalKompInput): string {
  if (!(KOMPETENSI as readonly string[]).includes(s.kompetensi)) return 'Pilih kompetensi.';
  if (s.kompetensi === 'PROFESIONAL' && !s.bidang.trim()) return 'Soal PROFESIONAL wajib menyebut bidang (mis. Matematika).';
  if (s.bidang.trim().length > 60) return 'Bidang maksimal 60 karakter.';
  const m = s.materi.trim().length; if (m < 3 || m > 100) return 'Materi wajib 3-100 karakter (dasar analisis penguasaan).';
  const p = s.pertanyaan.trim().length; if (p < 15 || p > 1500) return 'Pertanyaan 15-1500 karakter.';
  if (s.bobot_nilai !== '' && !(Number(s.bobot_nilai) > 0)) return 'Bobot harus lebih dari 0.';
  const o = s.opsi;
  if (o.some((x) => !x.teks_opsi.trim() || x.teks_opsi.trim().length > 500)) return 'Teks setiap pilihan wajib diisi (maks 500 karakter).';
  if (s.bentuk === 'PG') { if (o.length < 3 || o.length > 5) return 'Pilihan ganda memerlukan 3-5 pilihan.'; if (o.filter((x) => x.status_benar).length !== 1) return 'Pilihan ganda harus punya tepat satu jawaban benar.'; }
  if (s.bentuk === 'PGK-MCMA') { if (o.length < 4 || o.length > 6) return 'PG kompleks memerlukan 4-6 pilihan.'; if (!o.some((x) => x.status_benar)) return 'Tandai minimal satu jawaban benar.'; }
  if (s.bentuk === 'PGK-KATEGORI') { if (o.length < 2 || o.length > 6) return 'Soal kategori memerlukan 2-6 pernyataan.'; if (o.some((x) => !x.kategori_opsi)) return 'Setiap pernyataan harus diberi kategori jawaban (BENAR/SALAH).'; }
  return '';
}

/** Bentuk isian soal untuk API (kode opsi A,B,C… atau 1,2,3 untuk kategori). */
export function soalKeApi(s: SoalKompInput): SoalKompInput {
  return { ...s, kompetensi: s.kompetensi, bidang: s.bidang.trim(), materi: s.materi.trim(), pertanyaan: s.pertanyaan.trim(), pembahasan: s.pembahasan.trim(),
    opsi: s.opsi.map((o, i) => ({ kode_opsi: s.bentuk === 'PGK-KATEGORI' ? String(i + 1) : String.fromCharCode(65 + i), teks_opsi: o.teks_opsi.trim(), status_benar: s.bentuk === 'PGK-KATEGORI' ? false : o.status_benar, kategori_opsi: s.bentuk === 'PGK-KATEGORI' ? (o.kategori_opsi ?? '') : '', pembahasan_opsi: o.pembahasan_opsi ?? '' })) };
}

/** Validasi paket di browser (sejalan tqcValidasiPaket_). '' bila sah. */
export function validasiPaketKomp(p: PaketKompInput, jumlahSoal: number, peserta: string[]): string {
  const n = p.nama_paket.trim().length; if (n < 3 || n > 150) return 'Nama paket 3-150 karakter.';
  if (!p.periode.trim()) return 'Periode wajib diisi (mis. 2026/2027 Ganjil) agar hasil bisa dibandingkan.';
  if (!Number.isInteger(p.durasi_menit) || p.durasi_menit < 5 || p.durasi_menit > 240) return 'Durasi 5-240 menit.';
  if (p.tanggal_mulai && p.tanggal_selesai && new Date(p.tanggal_selesai) < new Date(p.tanggal_mulai)) return 'Waktu selesai tidak boleh sebelum waktu mulai.';
  if (!jumlahSoal) return 'Pilih minimal satu soal yang sudah diterbitkan.';
  if (jumlahSoal > 100) return 'Maksimal 100 soal per paket.';
  if (p.jenis_akses === 'TERBATAS' && !peserta.length) return 'Pilih minimal satu guru peserta.';
  return '';
}

/** Selisih komposisi pilihan dengan target format (kompetensi → [terpilih, target]). */
export function bandingKomposisi(soal: { kompetensi: string }[], target: Record<string, number>): { kompetensi: string; terpilih: number; target: number }[] {
  return KOMPETENSI.map((k) => ({ kompetensi: k, terpilih: soal.filter((x) => String(x.kompetensi).toUpperCase() === k).length, target: Number(target[k] ?? 0) }));
}

/** "2026-12-10T08:00" (input datetime-local, WIB) ↔ ISO. */
export const keInputWaktu = (v?: string) => { if (!v) return ''; const d = new Date(v); if (isNaN(d.getTime())) return ''; const j = new Date(d.getTime() + 7 * 3600_000); return j.toISOString().slice(0, 16); };
export const dariInputWaktu = (v: string) => (v ? new Date(`${v}:00+07:00`).toISOString() : '');
