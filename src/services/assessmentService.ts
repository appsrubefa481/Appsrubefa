import { call } from './apiClient';

/**
 * Assessment – pengelolaan (AsmBankSoal.gs, AsmPaket.gs, AsmHasil.gs). Peran baca/kelola dicek backend:
 * SUPERADMIN/ADMIN kelola semua; PENGAJAR hanya miliknya.
 *  Soal: questions.list { q, status_soal, jenjang, mapel_id, jenis_soal, tingkat_kesulitan, milik_saya, termasuk_arsip, halaman, limit } → { total, soal[] }
 *        questions.get { soal_id, versi? } · questions.create {…} · questions.update { soal_id, … } · questions.duplicate { soal_id }
 *        questions.submit_review|approve|reject|publish|archive { soal_id, versi?, catatan?, sudah_ditinjau? }
 *        Batch 21a: questions.export (Excel) · questions.create_bulk { soal[] } · asm.media.get { file_id, sesi_id? } (gambar soal)
 *  Paket: packages.list|get|create|update|set_questions { paket_id, soal:[{soal_id,bobot?}] }|validate|publish|archive|duplicate
 *  Penugasan: assign.list|create|update|cancel
 *  Hasil: results.list|summary { penugasan_id?, paket_id?, kelas_id?, percobaan }, analysis.items|materi, dashboard, report.export
 */
export const JENJANG = ['PAUD', 'SD', 'SMP', 'SMA', 'UMUM'] as const;
export const KESULITAN = ['MUDAH', 'SEDANG', 'SULIT'] as const;
export const JENIS_PAKET = ['LATIHAN', 'KUIS', 'ULANGAN', 'TRYOUT', 'LAINNYA'] as const;
export const STATUS_SOAL = ['DRAFT', 'REVIEW', 'APPROVED', 'PUBLISHED', 'ARCHIVED'] as const;

export interface Mapel { mapel_id: string; kode_mapel: string; nama_mapel: string; jenjang: string; status_aktif: boolean }
export interface Materi { materi_id: string; jenjang: string; kelas: string; mapel_id: string; materi: string; submateri: string; status_aktif: boolean }
export interface SoalRingkas { soal_id: string; versi: number; jenjang: string; kelas: string; mapel_id: string; materi: string; submateri: string; jenis_soal: string; tingkat_kesulitan: string; pertanyaan: string; status_soal: string; sumber_soal: string; pembuat_soal: string; jumlah_opsi: number; ada_gambar: boolean; ada_versi_terbit_lama: boolean; tanggal_dibuat: string }
export interface SoalDetail extends SoalRingkas { materi_id: string; cp: string; tp: string; opsi: { opsi_id: string; kode_opsi: string; teks_opsi: string; benar?: boolean }[]; pembahasan?: string; gambar_url?: string; gambar_soal?: string; kunci_terlihat: boolean; daftar_versi: { versi: number; status_soal: string }[] }
export interface Paket { paket_id: string; nama_paket: string; jenis_paket: string; jenjang: string; kelas: string; mapel_id: string; materi: string; deskripsi: string; jumlah_soal: number; maks_soal: number; durasi_menit: number; nilai_maksimal: number; nilai_minimal: number; metode_bobot: string; mcma_mode: string; acak_soal: boolean; acak_jawaban: boolean; batas_percobaan: number; status_paket: string; pembuat_paket: string; tanggal_dibuat: string }
export interface PaketDetail extends Paket { soal: { nomor_soal: number; soal_id: string; versi: number; bobot: number; jenis_soal: string; tingkat_kesulitan: string; pertanyaan: string }[] }
export interface Penugasan { penugasan_id: string; paket_id: string; nama_paket: string; target_tipe: string; target_id: string; target_nama: string; mulai: string; selesai: string; durasi_menit: number; batas_percobaan: number; instruksi: string; buka_hasil_pada: string; status: string; tanggal_ditugaskan: string }
export interface BarisHasil { penugasan_id: string; nama_paket: string; siswa_id: string; nama_siswa: string; percobaan_ke: number; jumlah_percobaan: number; nilai_akhir: number; nilai_maksimal: number; nilai_minimal: number; lulus: boolean; benar: number; salah: number; kosong: number; durasi_detik: number; tanggal_final: string }
export interface Statistik { n: number; rata: number; median: number; min: number; maks: number }
export interface RingkasHasil { jumlah_hasil: number; lulus: number; tidak_lulus: number; persen_lulus: number; statistik_nilai: Statistik; statistik_persen: Statistik; distribusi_persen: { rentang: string; jumlah: number }[]; peserta_target?: number; sedang_mengerjakan?: number; jumlah_belum_mengerjakan?: number; belum_mengerjakan?: { siswa_id: string; nama_siswa: string }[] }
export interface Butir { nomor: number; soal_id: string; versi: number; pertanyaan: string; peserta: number; benar: number; kosong: number; tingkat_kesulitan_empiris: number; kategori_empiris: string; daya_beda: number | null; tanda: string[]; pilihan: { opsi_id: string; dipilih: number; persen: number; kunci: boolean }[] }

export const asm = {
  dashboard: () => call<Record<string, unknown>>('asm.dashboard'),
  mapel: async () => (await call<Mapel[]>('asm.mapel.list')) ?? [],
  materi: async (f: Record<string, string> = {}) => (await call<Materi[]>('asm.materi.list', f)) ?? [],
  soal: {
    list: async (f: Record<string, unknown>) => (await call<{ total: number; soal: SoalRingkas[] }>('asm.questions.list', { limit: 200, ...f })) ?? { total: 0, soal: [] },
    /** Semua soal sesuai filter: mengambil per 200 (batas server) sampai total tercapai. */
    listSemua: async (f: Record<string, unknown>) => {
      const semua: SoalRingkas[] = [];
      for (let h = 1; h <= 50; h++) {
        const r = (await call<{ total: number; soal: SoalRingkas[] }>('asm.questions.list', { ...f, limit: 200, halaman: h })) ?? { total: 0, soal: [] };
        semua.push(...r.soal);
        if (!r.soal.length || semua.length >= r.total) return { total: r.total, soal: semua };
      }
      return { total: semua.length, soal: semua };
    },
    get: (soal_id: string, versi?: number) => call<SoalDetail>('asm.questions.get', versi ? { soal_id, versi } : { soal_id }),
    create: (d: Record<string, unknown>) => call<{ soal_id: string }>('asm.questions.create', d),
    update: (soal_id: string, d: Record<string, unknown>) => call<{ versi_baru: boolean }>('asm.questions.update', { soal_id, ...d }),
    duplicate: (soal_id: string) => call<{ soal_id: string }>('asm.questions.duplicate', { soal_id }),
    /** Batch 21a: soal lengkap + kunci untuk ekspor (admin semua, pengajar miliknya). */
    ekspor: (f: Record<string, unknown>) => call<{ total: number; dibatasi: boolean; soal: SoalDetail[] }>('asm.questions.export', f),
    /** Maks 50 soal per kiriman. */
    createBulk: (soal: Record<string, unknown>[]) => call<{ jumlah_dikirim: number; tersimpan: { no: number; soal_id: string }[]; ditolak: { no: number; alasan: string; kode?: string; soal_id?: string }[] }>('asm.questions.create_bulk', { soal }),
    transisi: (aksi: 'submit_review' | 'approve' | 'reject' | 'publish' | 'archive', soal_id: string, versi: number, extra: Record<string, unknown> = {}) => call<{ status_soal: string }>(`asm.questions.${aksi}`, { soal_id, versi, ...extra }),
  },
  paket: {
    list: async (f: Record<string, unknown> = {}) => (await call<Paket[]>('asm.packages.list', f)) ?? [],
    get: (paket_id: string) => call<PaketDetail>('asm.packages.get', { paket_id }),
    create: (d: Record<string, unknown>) => call<Paket>('asm.packages.create', d),
    update: (paket_id: string, d: Record<string, unknown>) => call<Paket>('asm.packages.update', { paket_id, ...d }),
    setSoal: (paket_id: string, soal: { soal_id: string; bobot?: number }[]) => call('asm.packages.set_questions', { paket_id, soal }),
    validate: (paket_id: string) => call<{ siap_terbit: boolean; jumlah_soal: number; masalah: string[]; peringatan: string[] }>('asm.packages.validate', { paket_id }),
    publish: (paket_id: string) => call('asm.packages.publish', { paket_id }),
    archive: (paket_id: string) => call<{ penugasan_dibatalkan: number }>('asm.packages.archive', { paket_id }),
    duplicate: (paket_id: string) => call<Paket>('asm.packages.duplicate', { paket_id }),
  },
  tugas: {
    list: async (f: Record<string, unknown> = {}) => (await call<Penugasan[]>('asm.assign.list', f)) ?? [],
    create: (d: Record<string, unknown>) => call<Penugasan>('asm.assign.create', d),
    update: (penugasan_id: string, d: Record<string, unknown>) => call<Penugasan>('asm.assign.update', { penugasan_id, ...d }),
    cancel: (penugasan_id: string) => call<{ sesi_sudah_ada: number }>('asm.assign.cancel', { penugasan_id }),
  },
  hasil: {
    list: async (f: Record<string, unknown>) => (await call<BarisHasil[]>('asm.results.list', f)) ?? [],
    summary: (f: Record<string, unknown>) => call<RingkasHasil>('asm.results.summary', f),
    butir: (f: Record<string, unknown>) => call<{ peserta: number; butir: Butir[]; catatan: string }>('asm.analysis.items', f),
    materi: (f: Record<string, unknown>) => call<{ peserta: number; ambang_penguasaan: number; materi: { materi: string; persen: number; n_butir: number; n_siswa: number; status: string; siswa_di_bawah_ambang: { siswa_id: string; nama_siswa: string; persen: number }[] }[] }>('asm.analysis.materi', f),
    ekspor: (f: Record<string, unknown>) => call<{ nama_file: string; mime: string; isi: string }>('asm.report.export', f),
  },
};

/* ---------- murni ---------- */
export interface FormOpsi { teks: string; benar: boolean }
/** Validasi soal sejalan asmSoalValidasi_ (agar pesan muncul sebelum dikirim). */
/** Sama dengan asmNormTeks_ backend (Batch 26b-3): abaikan huruf besar/kecil, spasi, dan tanda baca akhir kalimat;
 *  tanda bermakna (minus, operator, pecahan, desimal) tetap dibedakan, jadi '-7' ≠ '7'. */
export function normTeksSoal(t: string): string {
  return t.normalize('NFKC').toLowerCase().replace(/[\u2212\u2012\u2013\u2014]/g, '-').replace(/[\s\u200B-\u200D\uFEFF]+/g, '').replace(/[.?!]+$/, '');
}
/** ID soal kembar dari penolakan DUPLICATE (dari kolom soal_id, atau dari pesan "... bank (ID)."). */
export function idSoalKembar(x: { alasan: string; kode?: string; soal_id?: string }): string {
  if (x.soal_id) return x.soal_id;
  if (x.kode && x.kode !== 'DUPLICATE') return '';
  const m = /sama sudah ada di bank \(([^)\s]+)\)/.exec(x.alasan);
  return m ? m[1]! : '';
}
export function validasiSoal(f: { jenjang: string; mapel_id: string; materi: string; jenis_soal: string; pertanyaan: string; opsi: FormOpsi[]; pembahasan: string }): string {
  if (!(JENJANG as readonly string[]).includes(f.jenjang)) return 'Pilih jenjang.';
  if (!f.mapel_id) return 'Pilih mata pelajaran.';
  if (!f.materi.trim()) return 'Materi wajib diisi.';
  if (!f.pertanyaan.trim()) return 'Pertanyaan wajib diisi.';
  if (f.pertanyaan.length > 2000) return 'Pertanyaan maksimal 2000 karakter.';
  if (f.opsi.length < 2 || f.opsi.length > 5) return 'Jumlah opsi harus 2 sampai 5.';
  const kode = 'ABCDE';
  const lihat = new Map<string, string>();
  for (let i = 0; i < f.opsi.length; i++) {
    const t = f.opsi[i]!.teks.trim();
    if (!t) return `Opsi ${kode[i]} kosong.`;
    if (t.length > 500) return `Opsi ${kode[i]} maksimal 500 karakter.`;
    const n = normTeksSoal(t);
    if (lihat.has(n)) return `Opsi ${kode[i]} sama dengan opsi ${lihat.get(n)}.`;
    lihat.set(n, kode[i]!);
  }
  const nb = f.opsi.filter((o) => o.benar).length;
  if (f.jenis_soal === 'PG' && nb !== 1) return `Soal PG harus punya tepat 1 jawaban benar (sekarang ${nb}).`;
  if (f.jenis_soal === 'MCMA' && (nb < 2 || nb > f.opsi.length - 1)) return 'Soal MCMA harus punya minimal 2 jawaban benar dan minimal 1 jawaban salah.';
  if (f.pembahasan.length > 3000) return 'Pembahasan maksimal 3000 karakter.';
  return '';
}
/** Aksi status yang tersedia untuk soal (sejalan asmTransisi_). wajibSetuju: konfigurasi lembaga (tidak diketahui → anggap true untuk guru). */
export function aksiSoal(status: string, admin: boolean, pemilik: boolean): ('submit_review' | 'approve' | 'reject' | 'publish' | 'archive')[] {
  if (!admin && !pemilik) return [];
  const a: ('submit_review' | 'approve' | 'reject' | 'publish' | 'archive')[] = [];
  if (status === 'DRAFT') a.push('submit_review');
  if (admin && status === 'REVIEW') a.push('approve');
  if (admin && (status === 'REVIEW' || status === 'APPROVED')) a.push('reject');
  if (status !== 'PUBLISHED' && status !== 'ARCHIVED' && (admin || status === 'APPROVED')) a.push('publish');
  if (status !== 'ARCHIVED') a.push('archive');
  return a;
}
/** "2026-12-20T08:00" (waktu lokal WIB dari input datetime-local) → ISO dengan +07:00. */
export const keIsoWib = (v: string) => (v ? `${v.length === 16 ? `${v}:00` : v}+07:00` : '');
/** ISO → nilai datetime-local WIB. */
export function keLokalWib(iso: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return new Date(d.getTime() + 7 * 3600000).toISOString().slice(0, 16);
}
