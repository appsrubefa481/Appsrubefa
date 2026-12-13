import { kodeBentuk, nama, opsiKirim, cekSoal, type Opsi, type RefTka } from '@/pages/admin/TkaFormulir';

/**
 * Ekspor/impor Excel Bank Soal TKA (Batch 20d). Fungsi murni (diuji di tests/tkaexcel.test.ts).
 * Ekspor: tka.questions.export → satu baris per soal. Impor: soal baru → tka.questions.create (maks. 20/kiriman),
 * revisi (ID Soal terisi) → tka.questions.update (hanya DRAFT/DIVALIDASI/DITOLAK). Validasi akhir tetap di backend.
 *
 * Kolom Kunci:
 *   PG            → satu huruf, mis. B
 *   PGK-MCMA      → beberapa huruf, mis. A,C
 *   PGK-KATEGORI  → kategori tiap pernyataan berurutan, mis. BENAR,SALAH,BENAR
 */
export const HURUF_TKA = 'ABCDEFGHIJ';
export const KOLOM_TKA = ['ID Soal', 'Kode Soal', 'Status', 'ID Kisi-kisi', 'Kisi-kisi', 'Bentuk', 'Tingkat Kesulitan', 'ID Stimulus', 'Judul',
  'Pertanyaan', ...HURUF_TKA.split('').map((h) => `Pilihan ${h}`), 'Kunci', 'Pembahasan'] as const;
export const LEBAR_KOLOM_TKA = [22, 16, 12, 18, 30, 14, 12, 16, 24, 60, ...HURUF_TKA.split('').map(() => 26), 22, 45];
export const IMPOR_TKA_MAKS = 300;
export const CREATE_TKA_MAKS = 20;
export const STATUS_REVISI_TKA = ['DRAFT', 'DIVALIDASI', 'DITOLAK'];

export interface OpsiEkspor { kode_opsi: string; teks_opsi: string; kategori_opsi: string; urutan_opsi: number; status_benar: boolean; pembahasan_opsi: string }
export interface SoalTkaEkspor {
  soal_id: string; kode_soal: string; status_soal: string; jenjang_id: string; mapel_id: string; kisi_kisi_id: string; bentuk_soal_id: string; stimulus_id: string;
  judul_soal: string; pertanyaan: string; pembahasan: string; tingkat_kesulitan: string; opsi: OpsiEkspor[];
}
export interface DataTka { jenjang_id: string; mapel_id: string; kisi_kisi_id: string; stimulus_id: string; judul_soal: string; tingkat_kesulitan: string; pertanyaan: string; pembahasan: string; opsi: Opsi[]; kode: string }
export interface BarisTka { baris: number; soal_id: string; data?: DataTka; galat?: string }
export interface RencanaTka { baru: BarisTka[]; revisi: { b: BarisTka; lama: SoalTkaEkspor }[]; sama: BarisTka[]; galat: BarisTka[] }

const norm = (v: unknown) => String(v ?? '').replace(/\r\n?/g, '\n').trim();
/** Kunci header: huruf & angka saja, tanpa teks dalam kurung. "Pilihan A" → "pilihana". */
const kunciHeader = (v: string) => v.toLowerCase().replace(/\(.*?\)/g, '').replace(/[^a-z0-9]/g, '');

/** Isi kolom Kunci dari opsi. */
export function kunciDariOpsi(opsi: OpsiEkspor[] | Opsi[], kode: string): string {
  const urut = [...opsi];
  if (kode === 'PGK-KATEGORI') return urut.map((o) => o.kategori_opsi).join(',');
  return urut.map((o, i) => (o.status_benar ? HURUF_TKA[i] : '')).filter(Boolean).join(',');
}

export function soalTkaKeBaris(s: SoalTkaEkspor, ref: RefTka | undefined): string[] {
  const kode = kodeBentuk(ref, s.kisi_kisi_id) || '';
  const opsi = [...s.opsi].sort((a, b) => a.urutan_opsi - b.urutan_opsi);
  return [s.soal_id, s.kode_soal, s.status_soal, s.kisi_kisi_id, nama(ref?.kisi, s.kisi_kisi_id), kode, s.tingkat_kesulitan, s.stimulus_id, s.judul_soal, s.pertanyaan,
    ...HURUF_TKA.split('').map((_, i) => opsi[i]?.teks_opsi ?? ''), kunciDariOpsi(opsi, kode), s.pembahasan];
}

/** Cari kisi-kisi dari ID atau kode kisi (tidak peka huruf besar/kecil). */
export function cariKisi(v: string, ref: RefTka | undefined) {
  const x = v.trim().toUpperCase();
  if (!x) return undefined;
  return (ref?.kisi ?? []).find((k) => k.id.toUpperCase() === x || String(k.kode_kisi ?? '').toUpperCase() === x);
}

export function uraiLembarTka(rows: string[][], ref: RefTka | undefined): { hasil: BarisTka[]; galatUmum: string } {
  const iHeader = rows.slice(0, 10).findIndex((r) => r.some((c) => kunciHeader(c) === 'pertanyaan'));
  if (iHeader < 0) return { hasil: [], galatUmum: 'Kolom "Pertanyaan" tidak ditemukan. Gunakan templat dari tombol Unduh templat.' };
  const peta = new Map<string, number>();
  rows[iHeader]!.forEach((c, i) => { const k = kunciHeader(c); if (k && !peta.has(k)) peta.set(k, i); });
  const kol = (n: string) => peta.get(kunciHeader(n));
  const hilang = ['ID Kisi-kisi', 'Pertanyaan', 'Pilihan A', 'Pilihan B', 'Kunci', 'Pembahasan'].filter((w) => kol(w) === undefined);
  if (hilang.length) return { hasil: [], galatUmum: `Kolom wajib tidak ditemukan: ${hilang.join(', ')}.` };
  const ambil = (r: string[], n: string) => { const i = kol(n); return i === undefined ? '' : norm(r[i]); };
  const hasil: BarisTka[] = [];
  for (let n = iHeader + 1; n < rows.length; n++) {
    const r = rows[n]!;
    if (!r.some((c) => norm(c))) continue;
    const baris = n + 1, soal_id = ambil(r, 'ID Soal');
    const teks = HURUF_TKA.split('').map((h) => ambil(r, `Pilihan ${h}`));
    const akhir = teks.reduce((a, t, i) => (t ? i : a), -1);
    const kisi = cariKisi(ambil(r, 'ID Kisi-kisi'), ref);
    const kode = kisi ? kodeBentuk(ref, kisi.id) || 'PG' : 'PG';
    const kunci = ambil(r, 'Kunci').toUpperCase().split(/[\s,;/]+/).filter(Boolean);
    let galat = '';
    let opsi: Opsi[] = teks.slice(0, akhir + 1).map((t) => ({ teks_opsi: t, status_benar: false, kategori_opsi: '', pembahasan_opsi: '' }));
    if (!kisi) galat = ambil(r, 'ID Kisi-kisi') ? `Kisi-kisi "${ambil(r, 'ID Kisi-kisi')}" tidak dikenal. Lihat lembar Daftar Kisi-kisi.` : 'ID Kisi-kisi wajib diisi.';
    else if (teks.slice(0, akhir + 1).some((t) => !t)) galat = 'Ada pilihan kosong di antara pilihan yang terisi (isi berurutan dari A).';
    else if (!kunci.length) galat = kode === 'PGK-KATEGORI' ? 'Kunci wajib diisi: kategori tiap pernyataan, mis. BENAR,SALAH,BENAR.' : 'Kunci wajib diisi (mis. B, atau A,C untuk PG kompleks).';
    else if (kode === 'PGK-KATEGORI') {
      if (kunci.length !== opsi.length) galat = `Jumlah kategori di kolom Kunci (${kunci.length}) harus sama dengan jumlah pernyataan (${opsi.length}).`;
      else opsi = opsi.map((o, i) => ({ ...o, kategori_opsi: kunci[i]! }));
    } else {
      const salah = kunci.find((k) => !HURUF_TKA.includes(k) || HURUF_TKA.indexOf(k) > akhir);
      if (salah) galat = `Kunci "${salah}" tidak sesuai pilihan yang terisi.`;
      else if (kode === 'PG' && kunci.length !== 1) galat = 'Soal PG hanya boleh satu kunci.';
      else opsi = opsi.map((o, i) => ({ ...o, status_benar: kunci.includes(HURUF_TKA[i]!) }));
    }
    const data: DataTka = {
      jenjang_id: String(kisi?.jenjang_id ?? ''), mapel_id: String(kisi?.mapel_id ?? ''), kisi_kisi_id: kisi?.id ?? '', stimulus_id: ambil(r, 'ID Stimulus'),
      judul_soal: ambil(r, 'Judul'), tingkat_kesulitan: ambil(r, 'Tingkat Kesulitan').toUpperCase() || 'SEDANG', pertanyaan: ambil(r, 'Pertanyaan'),
      pembahasan: ambil(r, 'Pembahasan'), opsi, kode,
    };
    if (!galat && data.stimulus_id && !(ref?.stimulus ?? []).some((s) => s.id === data.stimulus_id)) galat = `Stimulus "${data.stimulus_id}" tidak dikenal. Kosongkan bila tidak memakai stimulus.`;
    if (!galat) galat = cekSoal(data, opsi, kode);
    hasil.push(galat ? { baris, soal_id, galat } : { baris, soal_id, data });
  }
  return { hasil, galatUmum: '' };
}

/** Sidik isi soal untuk mendeteksi baris yang tidak berubah. */
export function sidikTka(d: DataTka | SoalTkaEkspor): string {
  const urut = 'soal_id' in d ? [...d.opsi].sort((a, b) => a.urutan_opsi - b.urutan_opsi) : d.opsi;
  const opsi = urut.map((o) => [norm(o.teks_opsi), o.status_benar ? 1 : 0, norm(o.kategori_opsi).toUpperCase()].join('~'));
  return JSON.stringify([d.kisi_kisi_id, norm(d.stimulus_id), norm(d.judul_soal), norm(d.tingkat_kesulitan).toUpperCase(), norm(d.pertanyaan), norm(d.pembahasan), opsi]);
}

export function rencanaImporTka(hasil: BarisTka[], bank: SoalTkaEkspor[]): RencanaTka {
  const r: RencanaTka = { baru: [], revisi: [], sama: [], galat: [] };
  const peta = new Map(bank.map((s) => [s.soal_id, s]));
  const dilihat = new Set<string>();
  for (const b of hasil) {
    if (b.galat || !b.data) { r.galat.push(b); continue; }
    if (!b.soal_id) { r.baru.push(b); continue; }
    if (dilihat.has(b.soal_id)) { r.galat.push({ ...b, galat: 'ID Soal muncul lebih dari sekali di berkas.' }); continue; }
    dilihat.add(b.soal_id);
    const lama = peta.get(b.soal_id);
    if (!lama) { r.galat.push({ ...b, galat: 'ID Soal tidak ditemukan atau bukan soal Anda. Kosongkan ID Soal untuk menambah sebagai soal baru.' }); continue; }
    if (sidikTka(b.data) === sidikTka(lama)) { r.sama.push(b); continue; }
    if (!STATUS_REVISI_TKA.includes(lama.status_soal)) { r.galat.push({ ...b, galat: `Soal berstatus ${lama.status_soal} tidak bisa direvisi lewat impor. Tolak atau arsipkan dahulu, atau tambah sebagai soal baru.` }); continue; }
    r.revisi.push({ b, lama });
  }
  return r;
}

/** Muatan untuk tka.questions.create / update. Pembahasan per pilihan lama dipertahankan menurut urutan. */
export function muatanTka(d: DataTka, lama?: SoalTkaEkspor): Record<string, unknown> {
  const opsiLama = lama ? [...lama.opsi].sort((a, b) => a.urutan_opsi - b.urutan_opsi) : [];
  const opsi = d.opsi.map((o, i) => ({ ...o, pembahasan_opsi: o.pembahasan_opsi || opsiLama[i]?.pembahasan_opsi || '' }));
  return { jenjang_id: d.jenjang_id, mapel_id: d.mapel_id, kisi_kisi_id: d.kisi_kisi_id, stimulus_id: d.stimulus_id, judul_soal: d.judul_soal,
    tingkat_kesulitan: d.tingkat_kesulitan, pertanyaan: d.pertanyaan, pembahasan: d.pembahasan, opsi: opsiKirim(opsi, d.kode), sumber_soal: 'IMPOR_EXCEL' };
}

export const PETUNJUK_IMPOR_TKA: string[][] = [
  ['Petunjuk impor Bank Soal TKA'],
  ['1. Satu baris = satu soal. Jangan ubah judul kolom di baris pertama lembar Soal.'],
  ['2. Soal baru: kosongkan kolom ID Soal. Revisi: pakai berkas hasil Ekspor Excel dan jangan ubah ID Soal.'],
  ['3. ID Kisi-kisi wajib. Salin dari lembar Daftar Kisi-kisi. Jenjang, mapel, indikator, level, dan bentuk soal mengikuti kisi-kisi.'],
  ['4. Isi Pilihan A, B, C, ... berurutan tanpa celah (2–10 pilihan). Untuk PGK-KATEGORI, setiap pilihan adalah satu pernyataan.'],
  ['5. Kunci: PG = satu huruf (mis. B). PGK-MCMA = beberapa huruf (mis. A,C). PGK-KATEGORI = kategori tiap pernyataan berurutan (mis. BENAR,SALAH,BENAR).'],
  ['6. Pertanyaan minimal 10 karakter, Pembahasan minimal 20 karakter. Tingkat Kesulitan boleh dikosongkan (otomatis SEDANG).'],
  ['7. ID Stimulus opsional; salin dari lembar Daftar Stimulus. Kolom Kode Soal, Status, Kisi-kisi, dan Bentuk hanya informasi (tidak dibaca saat impor).'],
  ['8. Soal baru tersimpan sebagai draf lalu divalidasi otomatis. Revisi hanya untuk soal berstatus DRAFT, DIVALIDASI, atau DITOLAK.'],
  ['9. Maksimal 300 baris per impor.'],
];
