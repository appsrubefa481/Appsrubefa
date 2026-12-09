import { ApiError, call } from './apiClient';

/**
 * Format instrumen kualitas guru (Batch 22a).
 *  Observasi: tq.obs.rubric.get · tq.obs.rubric.update { indikator:[{aspek, indikator}] } (khusus SUPERADMIN; terkunci bila sudah ada observasi)
 *  Kuesioner: tq.format.survey.get · tq.format.survey.update { pertanyaan } | { reset:true }
 *             tq.survey.periods.list · tq.survey.periods.update { id, data:{ pertanyaan } } (hanya periode DRAFT)
 *  Tes kompetensi: tq.format.comp.get · tq.format.comp.update { data } | { reset:true }
 */
export const ASPEK_OBS = ['PERSIAPAN', 'PENYAMPAIAN', 'INTERAKSI', 'PENUTUP'] as const;
export const LABEL_ASPEK_OBS: Record<string, string> = { PERSIAPAN: 'Persiapan', PENYAMPAIAN: 'Penyampaian', INTERAKSI: 'Interaksi', PENUTUP: 'Penutup' };
export const KOMPETENSI = ['PEDAGOGIK', 'PROFESIONAL', 'KEPRIBADIAN', 'SOSIAL'] as const;
export const LABEL_KOMPETENSI: Record<string, string> = { PEDAGOGIK: 'Pedagogik', PROFESIONAL: 'Profesional', KEPRIBADIAN: 'Kepribadian', SOSIAL: 'Sosial' };
export const SKALA_KUESIONER = ['Sangat kurang', 'Kurang', 'Cukup', 'Baik', 'Sangat baik'];

export interface Indikator { indikator_id?: string; aspek: string; indikator: string; urutan?: number }
export interface Rubrik { skala: { min: number; maks: number; arti: Record<string, string> }; indikator: Indikator[] }
export interface PertanyaanFormat { aspek: string; teks_pertanyaan: string }
export interface FormatKuesioner { pertanyaan: PertanyaanFormat[]; sumber: 'BAWAAN' | 'KUSTOM'; min: number; maks: number; skala: { min: number; maks: number }; min_responden: number }
export interface AturanKomp {
  durasi_menit: number; acak_soal: boolean; acak_opsi: boolean; tampilkan_pembahasan: boolean; jenis_akses: 'SEMUA' | 'TERBATAS'; ambang_lemah: number;
  komposisi: Record<string, number>; sumber?: 'BAWAAN' | 'KUSTOM'; batas?: { min_durasi: number; maks_durasi: number; maks_soal: number };
}
export interface PeriodeKuesioner { periode_id: string; nama_periode: string; status_periode: string; tanggal_mulai: string; tanggal_selesai: string }

/** null bila backend Batch 22a belum dipasang. */
async function atauNull<T>(p: Promise<T>): Promise<T | null> {
  try { return await p; } catch (e) { if (e instanceof ApiError && e.code === 'ACTION_NOT_FOUND') return null; throw e; }
}

export const tqFormat = {
  rubrik: () => call<Rubrik>('tq.obs.rubric.get'),
  simpanRubrik: (indikator: Indikator[]) => call<{ jumlah_indikator: number }>('tq.obs.rubric.update', { indikator: indikator.map((x) => ({ aspek: x.aspek, indikator: x.indikator.trim() })) }),
  /** Jumlah observasi tercatat (SUPERADMIN melihat semua; ADMIN hanya FINAL). */
  jumlahObservasi: async () => { const d = await call<{ total?: number; items?: unknown[] } | unknown[]>('tq.obs.list'); return Array.isArray(d) ? d.length : Number(d?.total ?? d?.items?.length ?? 0); },
  kuesioner: () => atauNull(call<FormatKuesioner>('tq.format.survey.get')),
  simpanKuesioner: (pertanyaan: PertanyaanFormat[]) => call('tq.format.survey.update', { pertanyaan: pertanyaan.map((p) => ({ aspek: p.aspek.trim(), teks_pertanyaan: p.teks_pertanyaan.trim() })) }),
  resetKuesioner: () => call('tq.format.survey.update', { reset: true }),
  periode: async () => { const d = await call<{ items?: PeriodeKuesioner[] } | PeriodeKuesioner[]>('tq.survey.periods.list'); return Array.isArray(d) ? d : d?.items ?? []; },
  terapkanKePeriode: (id: string, pertanyaan: PertanyaanFormat[]) => call('tq.survey.periods.update', { id, data: { pertanyaan } }),
  komp: () => atauNull(call<AturanKomp>('tq.format.comp.get')),
  simpanKomp: (data: Omit<AturanKomp, 'sumber' | 'batas'>) => call<AturanKomp>('tq.format.comp.update', { data }),
  resetKomp: () => call('tq.format.comp.update', { reset: true }),
};

/* ---------- validasi murni (sejalan backend) ---------- */
export function validasiRubrik(ind: Indikator[]): string {
  if (ind.length < 8 || ind.length > 20) return `Rubrik harus berisi 8-20 indikator (sekarang ${ind.length}).`;
  const i = ind.findIndex((x) => x.indikator.trim().length < 5 || x.indikator.trim().length > 150);
  if (i >= 0) return `Indikator nomor ${i + 1}: teks 5-150 karakter.`;
  const kosong = ASPEK_OBS.filter((a) => !ind.some((x) => x.aspek === a));
  if (kosong.length) return `Aspek belum punya indikator: ${kosong.map((a) => LABEL_ASPEK_OBS[a]).join(', ')}.`;
  return '';
}
export function validasiKuesioner(p: PertanyaanFormat[]): string {
  if (p.length < 5 || p.length > 20) return `Jumlah pertanyaan harus 5-20 (sekarang ${p.length}).`;
  const i = p.findIndex((x) => !x.aspek.trim() || x.aspek.trim().length > 50 || x.teks_pertanyaan.trim().length < 10 || x.teks_pertanyaan.trim().length > 200);
  if (i >= 0) return `Pertanyaan nomor ${i + 1}: aspek wajib (maks 50 karakter) dan teks 10-200 karakter.`;
  return '';
}
export function validasiKomp(a: { durasi_menit: string; ambang_lemah: string; komposisi: Record<string, string> }): string {
  const d = Number(a.durasi_menit);
  if (!Number.isInteger(d) || d < 5 || d > 240) return 'Durasi 5-240 menit (bilangan bulat).';
  const m = Number(a.ambang_lemah);
  if (!Number.isInteger(m) || m < 30 || m > 90) return 'Batas "perlu penguatan" 30-90 persen (bilangan bulat).';
  let total = 0;
  for (const k of KOMPETENSI) {
    const n = Number(a.komposisi[k] || 0);
    if (!Number.isInteger(n) || n < 0 || n > 100) return `Jumlah soal ${LABEL_KOMPETENSI[k]} harus bilangan bulat 0-100.`;
    total += n;
  }
  if (total < 1 || total > 100) return `Total soal per paket harus 1-100 (sekarang ${total}).`;
  return '';
}
/** Pindahkan elemen i ke i+arah (−1 naik, +1 turun). */
export function geser<T>(arr: T[], i: number, arah: -1 | 1): T[] {
  const j = i + arah;
  if (j < 0 || j >= arr.length) return arr;
  const b = [...arr]; [b[i], b[j]] = [b[j]!, b[i]!]; return b;
}
