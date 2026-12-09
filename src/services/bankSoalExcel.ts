import { JENJANG, KESULITAN, validasiSoal, type Mapel, type SoalDetail } from './assessmentService';

/**
 * Ekspor/impor bank soal Assessment lewat Excel (Batch 21a).
 * Satu baris = satu soal. Kolom "ID Soal" kosong → soal BARU; terisi → REVISI soal itu.
 * Impor memakai rute yang sudah ada: asm.questions.create_bulk (maks 50 per kiriman) dan asm.questions.update,
 * sehingga validasi, deteksi duplikat, dan versi soal tetap dijaga backend.
 */
export const KOLOM = [
  'ID Soal', 'Jenjang', 'Kelas', 'Mapel', 'Materi', 'Submateri', 'Jenis Soal', 'Kesulitan', 'Pertanyaan',
  'Opsi A', 'Opsi B', 'Opsi C', 'Opsi D', 'Opsi E', 'Jawaban Benar', 'Pembahasan', 'Gambar (tautan Google Drive)', 'Status', 'Versi',
] as const;
export const LEBAR_KOLOM = [16, 9, 8, 18, 20, 18, 13, 11, 60, 28, 28, 28, 28, 28, 12, 45, 40, 12, 7];
export const IMPOR_MAKS = 500;
export const BULK_MAKS = 50;
const HURUF = 'ABCDE';

export const tautanDrive = (id: string) => (id ? `https://drive.google.com/file/d/${id}/view` : '');
/** ID file Drive dari tautan atau ID mentah; '' bila tidak dikenali. */
export function idDrive(t: string): string {
  const s = (t || '').trim();
  if (!s) return '';
  const m = s.match(/\/d\/([A-Za-z0-9_-]{10,})/) || s.match(/[?&]id=([A-Za-z0-9_-]{10,})/);
  if (m) return m[1]!;
  return /^[A-Za-z0-9_-]{10,100}$/.test(s) ? s : '';
}

const norm = (v: unknown) => String(v ?? '').replace(/\r\n?/g, '\n').trim();
const kunciHeader = (v: string) => v.toLowerCase().replace(/\(.*?\)/g, '').replace(/[^a-z]/g, '');

export function jenisKeKode(v: string): string {
  const s = norm(v).toUpperCase().replace(/[\s_-]+/g, ' ');
  if (['MCMA', 'PG KOMPLEKS', 'PGK', 'PG KOMPLEK', 'KOMPLEKS'].includes(s)) return 'MCMA';
  if (['PG', 'PILIHAN GANDA', 'PG BIASA', ''].includes(s)) return 'PG';
  return s;
}
export const jenisKeTeks = (k: string) => (k === 'MCMA' ? 'PG KOMPLEKS' : 'PG');

/** Satu soal hasil ekspor → baris Excel. */
export function soalKeBaris(d: SoalDetail, namaMapel: (id: string) => string): string[] {
  const opsi = HURUF.split('').map((_, i) => d.opsi[i]?.teks_opsi ?? '');
  const benar = d.opsi.map((o, i) => (o.benar ? HURUF[i] : '')).filter(Boolean).join(',');
  return [d.soal_id, d.jenjang, d.kelas ?? '', namaMapel(d.mapel_id) || d.mapel_id, d.materi, d.submateri ?? '', jenisKeTeks(d.jenis_soal), d.tingkat_kesulitan || 'SEDANG',
    d.pertanyaan, ...opsi, benar, d.pembahasan ?? '', tautanDrive(String((d as { gambar_soal?: string }).gambar_soal ?? '')), d.status_soal, String(d.versi ?? '')];
}

export interface SoalImpor {
  jenjang: string; kelas: string; mapel_id: string; materi: string; submateri: string; jenis_soal: string; tingkat_kesulitan: string;
  pertanyaan: string; opsi: { teks_opsi: string; benar: boolean }[]; pembahasan: string; gambar: string;
}
export interface BarisImpor { baris: number; soal_id: string; data?: SoalImpor; galat?: string }

/** Cari mapel dari ID, kode, atau nama (tanpa beda huruf besar/kecil). */
export function cariMapel(v: string, mapel: Mapel[]): string {
  const s = norm(v).toLowerCase();
  if (!s) return '';
  const m = mapel.find((x) => x.mapel_id.toLowerCase() === s) ?? mapel.find((x) => (x.kode_mapel ?? '').toLowerCase() === s) ?? mapel.find((x) => x.nama_mapel.toLowerCase() === s);
  return m?.mapel_id ?? '';
}

/** Mengurai isi lembar (baris teks) menjadi soal. Baris judul dicari otomatis (yang memuat "Pertanyaan"). */
export function uraiLembar(rows: string[][], mapel: Mapel[]): { hasil: BarisImpor[]; galatUmum: string } {
  const iHeader = rows.slice(0, 10).findIndex((r) => r.some((c) => kunciHeader(c) === 'pertanyaan'));
  if (iHeader < 0) return { hasil: [], galatUmum: 'Kolom "Pertanyaan" tidak ditemukan. Gunakan templat dari tombol Unduh templat.' };
  const peta = new Map<string, number>();
  rows[iHeader]!.forEach((c, i) => { const k = kunciHeader(c); if (k && !peta.has(k)) peta.set(k, i); });
  const kol = (nama: string) => peta.get(kunciHeader(nama));
  const wajib = ['Jenjang', 'Mapel', 'Materi', 'Pertanyaan', 'Opsi A', 'Opsi B', 'Jawaban Benar'];
  const hilang = wajib.filter((w) => kol(w) === undefined);
  if (hilang.length) return { hasil: [], galatUmum: `Kolom wajib tidak ditemukan: ${hilang.join(', ')}.` };
  const ambil = (r: string[], nama: string) => { const i = kol(nama); return i === undefined ? '' : norm(r[i]); };
  const hasil: BarisImpor[] = [];
  for (let n = iHeader + 1; n < rows.length; n++) {
    const r = rows[n]!;
    if (!r.some((c) => norm(c))) continue;
    const baris = n + 1;
    const soal_id = ambil(r, 'ID Soal');
    const teksOpsi = HURUF.split('').map((h) => ambil(r, `Opsi ${h}`));
    const akhir = teksOpsi.reduce((a, t, i) => (t ? i : a), -1);
    const kunci = ambil(r, 'Jawaban Benar').toUpperCase().split(/[\s,;/]+/).filter(Boolean);
    const salahKunci = kunci.find((k) => !HURUF.includes(k) || HURUF.indexOf(k) > akhir);
    const mapel_id = cariMapel(ambil(r, 'Mapel'), mapel);
    const data: SoalImpor = {
      jenjang: ambil(r, 'Jenjang').toUpperCase(), kelas: ambil(r, 'Kelas'), mapel_id, materi: ambil(r, 'Materi'), submateri: ambil(r, 'Submateri'),
      jenis_soal: jenisKeKode(ambil(r, 'Jenis Soal')), tingkat_kesulitan: ambil(r, 'Kesulitan').toUpperCase() || 'SEDANG', pertanyaan: ambil(r, 'Pertanyaan'),
      opsi: teksOpsi.slice(0, akhir + 1).map((t, i) => ({ teks_opsi: t, benar: kunci.includes(HURUF[i]!) })),
      pembahasan: ambil(r, 'Pembahasan'), gambar: ambil(r, 'Gambar'),
    };
    let galat = '';
    if (!mapel_id) galat = ambil(r, 'Mapel') ? `Mapel "${ambil(r, 'Mapel')}" tidak dikenal. Lihat lembar Daftar Mapel.` : 'Mapel wajib diisi.';
    else if (!(JENJANG as readonly string[]).includes(data.jenjang)) galat = `Jenjang harus ${JENJANG.join('/')}.`;
    else if (!['PG', 'MCMA'].includes(data.jenis_soal)) galat = 'Jenis soal harus PG atau PG KOMPLEKS.';
    else if (!(KESULITAN as readonly string[]).includes(data.tingkat_kesulitan)) galat = 'Kesulitan harus MUDAH, SEDANG, atau SULIT.';
    else if (!kunci.length) galat = 'Jawaban Benar wajib diisi (mis. B, atau A,C untuk PG kompleks).';
    else if (salahKunci) galat = `Jawaban Benar "${salahKunci}" tidak sesuai opsi yang terisi.`;
    else if (teksOpsi.slice(0, akhir + 1).some((t) => !t)) galat = 'Ada opsi kosong di antara opsi yang terisi (isi berurutan dari A).';
    else if (data.gambar && data.gambar.toUpperCase() !== 'HAPUS' && !idDrive(data.gambar)) galat = 'Tautan gambar bukan tautan Google Drive yang dikenali.';
    else galat = validasiSoal({ ...data, opsi: data.opsi.map((o) => ({ teks: o.teks_opsi, benar: o.benar })) });
    hasil.push(galat ? { baris, soal_id, galat } : { baris, soal_id, data });
  }
  return { hasil, galatUmum: '' };
}

/** Sidik jari untuk membandingkan soal impor dengan data di bank (perubahan apa pun → revisi). */
export function sidikSoal(d: SoalImpor | SoalDetail): string {
  const x = d as SoalImpor & SoalDetail;
  const gambar = 'gambar' in d ? (x.gambar.toUpperCase() === 'HAPUS' ? 'HAPUS' : idDrive(x.gambar)) : String((d as { gambar_soal?: string }).gambar_soal ?? '');
  return JSON.stringify([norm(x.jenjang).toUpperCase(), norm(x.kelas), norm(x.mapel_id), norm(x.materi), norm(x.submateri), norm(x.jenis_soal).toUpperCase(),
    norm(x.tingkat_kesulitan).toUpperCase() || 'SEDANG', norm(x.pertanyaan), x.opsi.map((o) => [norm(o.teks_opsi), !!o.benar]), norm(x.pembahasan), gambar]);
}

export interface RencanaImpor { baru: BarisImpor[]; revisi: { b: BarisImpor; lama: SoalDetail }[]; sama: BarisImpor[]; galat: BarisImpor[] }

/** Kelompokkan hasil urai: baru, revisi (berubah), sama (tidak berubah), galat. bank = hasil ekspor (soal yang boleh diubah pengguna). */
export function rencanaImpor(hasil: BarisImpor[], bank: SoalDetail[]): RencanaImpor {
  const peta = new Map(bank.map((s) => [s.soal_id, s]));
  const r: RencanaImpor = { baru: [], revisi: [], sama: [], galat: [] };
  const dipakai = new Set<string>();
  hasil.forEach((b) => {
    if (b.galat || !b.data) return void r.galat.push(b);
    if (!b.soal_id) return void r.baru.push(b);
    if (dipakai.has(b.soal_id)) return void r.galat.push({ ...b, data: undefined, galat: `ID soal ${b.soal_id} muncul lebih dari sekali.` });
    dipakai.add(b.soal_id);
    const lama = peta.get(b.soal_id);
    if (!lama) return void r.galat.push({ ...b, data: undefined, galat: `ID soal ${b.soal_id} tidak ditemukan atau bukan soal yang boleh Anda ubah. Kosongkan ID untuk menjadikannya soal baru.` });
    if (lama.status_soal === 'ARCHIVED') return void r.galat.push({ ...b, data: undefined, galat: 'Soal ini sudah diarsipkan dan tidak dapat diubah.' });
    if (sidikSoal(b.data) === sidikSoal(lama)) r.sama.push(b);
    else r.revisi.push({ b, lama });
  });
  return r;
}

/** Isian yang dikirim ke backend (create_bulk item atau update). lama = soal sebelumnya (revisi). */
export function muatanKirim(d: SoalImpor, lama?: SoalDetail): Record<string, unknown> {
  const o: Record<string, unknown> = {
    jenjang: d.jenjang, kelas: d.kelas, mapel_id: d.mapel_id, materi: d.materi, submateri: d.submateri, jenis_soal: d.jenis_soal,
    tingkat_kesulitan: d.tingkat_kesulitan, pertanyaan: d.pertanyaan, opsi: d.opsi, pembahasan: d.pembahasan,
  };
  const g = d.gambar.toUpperCase() === 'HAPUS' ? 'HAPUS' : idDrive(d.gambar);
  const gLama = String((lama as { gambar_soal?: string } | undefined)?.gambar_soal ?? '');
  if (g === 'HAPUS') { if (lama && gLama) o.gambar_hapus = true; }
  else if (g && g !== gLama) o.gambar_drive = g;
  return o;
}

/** Lembar petunjuk untuk templat/ekspor. */
export const PETUNJUK_IMPOR: string[][] = [
  ['Petunjuk impor bank soal RUBEFA'],
  ['1. Satu baris = satu soal. Isi di lembar "Soal". Baris judul jangan diubah.'],
  ['2. ID Soal: KOSONGKAN untuk soal baru. Biarkan terisi (dari hasil ekspor) untuk merevisi soal itu.'],
  ['3. Jenjang: PAUD, SD, SMP, SMA, atau UMUM. Mapel: tulis nama, kode, atau ID mapel (lihat lembar Daftar Mapel).'],
  ['4. Jenis Soal: PG (1 jawaban benar) atau PG KOMPLEKS (beberapa jawaban benar). Kesulitan: MUDAH, SEDANG, SULIT.'],
  ['5. Opsi diisi berurutan dari Opsi A, minimal 2 dan maksimal 5. Jawaban Benar: huruf opsi, mis. B atau A,C.'],
  ['6. Gambar/ilustrasi/diagram: unggah gambar ke Google Drive akun sekolah, salin tautannya ke kolom Gambar. Tulis HAPUS untuk menghapus gambar soal.'],
  ['7. Soal yang sudah TERBIT tidak diubah langsung: revisi akan menjadi versi baru (draf) yang perlu diterbitkan lagi.'],
  ['8. Baris yang tidak berubah dilewati. Semua soal baru tersimpan sebagai draf. Maksimal 500 baris per impor.'],
  ['9. Kolom Status dan Versi hanya informasi; isinya diabaikan saat impor.'],
];
