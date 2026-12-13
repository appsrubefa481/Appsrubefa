import { ApiError, call } from './apiClient';
import { idDrive } from './bankSoalExcel';

/**
 * Pengerjaan ujian siswa – Assessment (AsmUjian.gs, asm.exam.*) dan TKA (TkaUjian.gs, tka.exam.*).
 * Timer, penilaian, kunci, dan pembahasan sepenuhnya di backend; frontend hanya menampilkan dan mengirim pilihan.
 * Jawaban: PG → opsi_id (teks); MCMA/PGK-MCMA → larik opsi_id; PGK-KATEGORI → { opsi_id: 'BENAR'|'SALAH'|... }.
 */
export type Bentuk = 'PG' | 'MCMA' | 'KATEGORI';
export type Jawaban = string | string[] | Record<string, string>;
export interface OpsiUjian { opsi_id: string; kode?: string; teks: string; media?: string }
export interface SoalUjian { soal_id: string; nomor: number; bentuk: Bentuk; petunjuk: string; judul?: string; pertanyaan: string; media?: string; /** Batch 21a: ID file gambar Assessment, dimuat lewat asm.media.get */ mediaId?: string; stimulus?: { judul?: string; isi?: string; media?: string }; opsi: OpsiUjian[]; kategori?: string[] }
export interface MuatanUjian { sesi_id: string; nama_paket: string; sisa_detik: number; soal: SoalUjian[]; jawaban: Record<string, Jawaban> }
export interface HasilSoal { nomor: number; pertanyaan: string; status: string; bentuk: Bentuk; opsi: { opsi_id: string; teks: string; dipilih: boolean; kunci: boolean; kategoriSiswa?: string; kategoriKunci?: string }[]; pembahasan?: string }
export interface HasilUjian { nama_paket: string; terbuka: boolean; pesan?: string; nilai?: number | null; nilai_maksimal?: number; nilai_minimal?: number; lulus?: boolean; benar?: number | null; salah?: number | null; kosong?: number | null; durasi_detik?: number; soal: HasilSoal[] }
export type Keadaan = { selesai: false; muatan: MuatanUjian } | { selesai: true; hasil: HasilUjian };

export interface TugasAsm { penugasan_id: string; paket_id: string; nama_paket: string; jenis_paket: string; jumlah_soal: number; durasi_menit: number; mulai: string; selesai: string; instruksi: string; batas_percobaan: number; percobaan_terpakai: number; status_saya: string; bisa_mulai: boolean; sesi_id: string; nilai_terakhir?: number; lulus?: boolean }
export interface PaketTka { paket_id: string; kode_paket?: string; nama_paket: string; jenis_paket?: string; jumlah_soal?: number; durasi_menit?: number; tanggal_mulai?: string; tanggal_selesai?: string; status_saya: string; sesi_id: string; skor: number | null }

type Raw = Record<string, unknown>;
const s = (v: unknown) => (v === null || v === undefined ? '' : String(v));
const bentukTka = (b: string): Bentuk => (b === 'PGK-MCMA' ? 'MCMA' : b === 'PGK-KATEGORI' ? 'KATEGORI' : 'PG');
const PETUNJUK: Record<Bentuk, string> = { PG: 'Pilih satu jawaban yang benar.', MCMA: 'Pilih SEMUA jawaban yang benar.', KATEGORI: 'Tentukan kategori untuk setiap pernyataan.' };

/* ---------- adaptor Assessment ---------- */
export function asmMuatan(d: Raw): MuatanUjian {
  const sesi = (d.sesi ?? {}) as Raw;
  return {
    sesi_id: s(sesi.sesi_id), nama_paket: s(sesi.nama_paket), sisa_detik: Number(d.sisa_detik) || 0,
    soal: ((d.soal as Raw[]) ?? []).map((x) => ({
      soal_id: s(x.soal_id), nomor: Number(x.nomor), bentuk: x.jenis_soal === 'MCMA' ? 'MCMA' : 'PG', petunjuk: s(x.petunjuk) || PETUNJUK[x.jenis_soal === 'MCMA' ? 'MCMA' : 'PG'],
      pertanyaan: s(x.pertanyaan), media: s(x.gambar_url) || undefined, mediaId: idDrive(s(x.gambar_url)) || undefined,
      opsi: ((x.opsi as Raw[]) ?? []).map((o) => ({ opsi_id: s(o.opsi_id), teks: s(o.teks_opsi) })),
    })),
    jawaban: (d.jawaban as Record<string, Jawaban>) ?? {},
  };
}
export function asmHasil(d: Raw): HasilUjian {
  const sesi = (d.sesi ?? {}) as Raw, r = (d.ringkasan ?? {}) as Raw;
  return {
    nama_paket: s(sesi.nama_paket), terbuka: d.hasil_terbuka === true, pesan: s(d.pesan) || undefined,
    nilai: d.hasil_terbuka ? Number(r.nilai_akhir) : null, nilai_maksimal: Number(r.nilai_maksimal) || 100, nilai_minimal: Number(r.nilai_minimal) || 0, lulus: r.lulus === true,
    benar: r.benar as number, salah: r.salah as number, kosong: r.kosong as number, durasi_detik: Number(r.durasi_detik) || 0,
    soal: ((d.soal as Raw[]) ?? []).map((x) => ({
      nomor: Number(x.nomor), pertanyaan: s(x.pertanyaan), status: s(x.status), bentuk: x.jenis_soal === 'MCMA' ? 'MCMA' : 'PG', pembahasan: s(x.pembahasan) || undefined,
      opsi: ((x.opsi as Raw[]) ?? []).map((o) => ({ opsi_id: s(o.opsi_id), teks: s(o.teks_opsi), dipilih: o.dipilih === true, kunci: o.kunci === true })),
    })),
  };
}
const asmKeadaan = (d: Raw): Keadaan => (Array.isArray(d.soal) && d.sisa_detik !== undefined ? { selesai: false, muatan: asmMuatan(d) } : { selesai: true, hasil: asmHasil(d) });

/* ---------- adaptor TKA ---------- */
export function tkaMuatan(d: Raw): MuatanUjian {
  const sesi = (d.sesi ?? {}) as Raw, stim = (d.stimulus ?? {}) as Record<string, Raw>;
  return {
    sesi_id: s(sesi.sesi_id), nama_paket: s(sesi.nama_paket), sisa_detik: Number(d.sisa_detik) || 0,
    soal: ((d.soal as Raw[]) ?? []).map((x) => {
      const b = bentukTka(s(x.bentuk)), st = stim[s(x.stimulus_id)];
      return {
        soal_id: s(x.soal_id), nomor: Number(x.nomor), bentuk: b, petunjuk: PETUNJUK[b], judul: s(x.judul_soal) || undefined, pertanyaan: s(x.pertanyaan), media: s(x.media_soal) || undefined,
        stimulus: st ? { judul: s(st.judul_stimulus), isi: s(st.isi_stimulus), media: s(st.url_media) || undefined } : undefined,
        opsi: ((x.opsi as Raw[]) ?? []).map((o) => ({ opsi_id: s(o.opsi_id), kode: s(o.kode_opsi) || undefined, teks: s(o.teks_opsi), media: s(o.media_opsi) || undefined })),
        kategori: Array.isArray(x.kategori) ? (x.kategori as string[]) : undefined,
      };
    }),
    jawaban: (d.jawaban as Record<string, Jawaban>) ?? {},
  };
}
export function tkaHasil(d: Raw): HasilUjian {
  const sesi = (d.sesi ?? {}) as Raw;
  const rinci = (d.hasil as Raw[]) ?? [];
  return {
    nama_paket: s(sesi.nama_paket), terbuka: true, nilai: sesi.skor === null || sesi.skor === undefined ? null : Number(sesi.skor), nilai_maksimal: 100,
    benar: sesi.jumlah_benar as number, salah: sesi.jumlah_salah as number, kosong: sesi.jumlah_kosong as number,
    soal: rinci.map((x) => {
      const b = bentukTka(s(x.bentuk)), js = x.jawaban_siswa, k = x.kunci;
      return {
        nomor: Number(x.nomor), pertanyaan: s(x.pertanyaan), status: s(x.status), bentuk: b, pembahasan: s(x.pembahasan) || undefined,
        opsi: ((x.opsi as Raw[]) ?? []).map((o) => {
          const id = s(o.opsi_id);
          if (b === 'KATEGORI') return { opsi_id: id, teks: s(o.teks_opsi), dipilih: false, kunci: false, kategoriSiswa: s((js as Record<string, string> | null)?.[id]), kategoriKunci: s((k as Record<string, string>)?.[id]) };
          const dipilih = Array.isArray(js) ? (js as string[]).includes(id) : s(js) === id;
          const kunci = Array.isArray(k) ? (k as string[]).includes(id) : s(k) === id;
          return { opsi_id: id, teks: s(o.teks_opsi), dipilih, kunci };
        }),
      };
    }),
  };
}
const tkaKeadaan = (d: Raw): Keadaan => (Array.isArray(d.soal) && d.sisa_detik !== undefined ? { selesai: false, muatan: tkaMuatan(d) } : { selesai: true, hasil: tkaHasil(d) });

/* ---------- layanan ---------- */
export interface LayananUjian {
  mulai: (id: string) => Promise<Keadaan>;
  state: (sesi_id: string) => Promise<Keadaan>;
  jawab: (sesi_id: string, soal_id: string, jawaban: Jawaban | null) => Promise<{ sisa_detik?: number }>;
  /** Batch 28a (opsional): beberapa jawaban sekaligus. Bila ada, ExamRunner menyimpan di perangkat & mengirim berkelompok. */
  jawabBanyak?: (sesi_id: string, jawaban: { soal_id: string; jawaban: Jawaban | null }[]) => Promise<HasilKirim>;
  kumpul: (sesi_id: string) => Promise<Keadaan>;
}
export interface HasilKirim { sisa_detik?: number; ditolak?: { soal_id: string; pesan: string }[] }

/** tka.exam.answer_batch; bila backend belum dipasang (ACTION_NOT_FOUND), dikirim satu per satu lewat tka.exam.answer. */
export async function tkaJawabBanyak(sesi_id: string, jawaban: { soal_id: string; jawaban: Jawaban | null }[]): Promise<HasilKirim> {
  try { return (await call<HasilKirim>('tka.exam.answer_batch', { sesi_id, jawaban })) ?? {}; }
  catch (e) {
    if (!(e instanceof ApiError && e.code === 'ACTION_NOT_FOUND')) throw e;
    const ditolak: { soal_id: string; pesan: string }[] = []; let sisa: number | undefined;
    for (const x of jawaban) {
      try { const r = await call<{ sisa_detik?: number }>('tka.exam.answer', { sesi_id, soal_id: x.soal_id, jawaban: x.jawaban }); if (typeof r?.sisa_detik === 'number') sisa = r.sisa_detik; }
      catch (e2) { if (e2 instanceof ApiError && e2.code === 'VALIDATION_ERROR') ditolak.push({ soal_id: x.soal_id, pesan: e2.message }); else throw e2; }
    }
    return { sisa_detik: sisa, ditolak };
  }
}
export const asmUjian: LayananUjian & { list: () => Promise<TugasAsm[]> } = {
  list: async () => (await call<{ items: TugasAsm[] }>('asm.exam.list'))?.items ?? [],
  mulai: async (penugasan_id) => asmKeadaan(await call<Raw>('asm.exam.start', { penugasan_id })),
  state: async (sesi_id) => asmKeadaan(await call<Raw>('asm.exam.state', { sesi_id })),
  jawab: (sesi_id, soal_id, jawaban) => call('asm.exam.answer', { sesi_id, soal_id, jawaban }),
  kumpul: async (sesi_id) => asmKeadaan(await call<Raw>('asm.exam.submit', { sesi_id })),
};
export const tkaUjian: LayananUjian & { list: () => Promise<PaketTka[]> } = {
  list: async () => (await call<{ items: PaketTka[] }>('tka.exam.list'))?.items ?? [],
  mulai: async (paket_id) => tkaKeadaan(await call<Raw>('tka.exam.start', { paket_id })),
  state: async (sesi_id) => tkaKeadaan(await call<Raw>('tka.exam.state', { sesi_id })),
  jawab: (sesi_id, soal_id, jawaban) => call('tka.exam.answer', { sesi_id, soal_id, jawaban }),
  jawabBanyak: tkaJawabBanyak,
  kumpul: async (sesi_id) => tkaKeadaan(await call<Raw>('tka.exam.submit', { sesi_id })),
};

/* ---------- adaptor Tes Kompetensi Guru (tq.comp.exam.*; bentuk soal sama dengan TKA) ---------- */
export function kompHasil(d: Raw): HasilUjian {
  const sesi = (d.sesi ?? {}) as Raw;
  const buka = d.hasil_dibuka === true;
  return {
    nama_paket: s(sesi.nama_paket), terbuka: buka, pesan: s(d.pesan) || undefined,
    nilai: buka && sesi.skor !== null && sesi.skor !== undefined ? Number(sesi.skor) : null, nilai_maksimal: 100,
    benar: sesi.jumlah_benar as number, salah: sesi.jumlah_salah as number, kosong: sesi.jumlah_kosong as number,
    soal: ((d.hasil as Raw[]) ?? []).map((x) => {
      const b = bentukTka(s(x.bentuk));
      return {
        nomor: Number(x.nomor), pertanyaan: s(x.pertanyaan), status: s(x.status), bentuk: b, pembahasan: s(x.pembahasan) || undefined,
        opsi: ((x.opsi as Raw[]) ?? []).map((o) => (b === 'KATEGORI'
          ? { opsi_id: s(o.opsi_id), teks: s(o.teks_opsi), dipilih: false, kunci: false, kategoriKunci: s(o.kategori_opsi) }
          : { opsi_id: s(o.opsi_id), teks: s(o.teks_opsi), dipilih: false, kunci: o.status_benar === true })),
      };
    }),
  };
}
const kompKeadaan = (d: Raw): Keadaan => (Array.isArray(d.soal) && d.sisa_detik !== undefined ? { selesai: false, muatan: tkaMuatan(d) } : { selesai: true, hasil: kompHasil(d) });
export interface PaketKomp { paket_id: string; kode_paket: string; nama_paket: string; periode?: string; jumlah_soal?: number; durasi_menit?: number; tanggal_mulai?: string; tanggal_selesai?: string; status_saya: string; sesi_id?: string }
export const kompUjian: LayananUjian & { list: () => Promise<PaketKomp[]> } = {
  list: async () => (await call<{ items: PaketKomp[] }>('tq.comp.exam.list'))?.items ?? [],
  mulai: async (paket_id) => kompKeadaan(await call<Raw>('tq.comp.exam.start', { paket_id })),
  state: async (sesi_id) => kompKeadaan(await call<Raw>('tq.comp.exam.state', { sesi_id })),
  jawab: (sesi_id, soal_id, jawaban) => call('tq.comp.exam.answer', { sesi_id, soal_id, jawaban }),
  kumpul: async (sesi_id) => kompKeadaan(await call<Raw>('tq.comp.exam.submit', { sesi_id })),
};

/** Apakah soal sudah dijawab (untuk navigasi & peringatan sebelum kumpul). */
export function terjawab(j: Jawaban | undefined | null): boolean {
  if (j === undefined || j === null || j === '') return false;
  if (Array.isArray(j)) return j.length > 0;
  if (typeof j === 'object') return Object.values(j).some((v) => !!v);
  return true;
}
/** Format sisa waktu mm:ss / h:mm:ss. */
export function formatSisa(detik: number): string {
  const d = Math.max(0, Math.floor(detik)), h = Math.floor(d / 3600), m = Math.floor((d % 3600) / 60), x = d % 60;
  const p = (n: number) => String(n).padStart(2, '0');
  return h ? `${h}:${p(m)}:${p(x)}` : `${p(m)}:${p(x)}`;
}
