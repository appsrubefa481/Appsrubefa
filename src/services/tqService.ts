import { ApiError, call } from './apiClient';
import type { BagianRingkasan } from '@/types/entities';

/**
 * Teacher Quality & Development + AI.
 *
 * Ringkasan dashboard: tq.dashboard (Batch 18c, DashboardGuru.gs) – satu panggilan berisi:
 *   teachers.list, tq.obs.list, tq.plan.list, tq.survey.periods.list, tq.comp.packages.list,
 *   tq.survey.summary, tq.comp.results.summary, tq.comp.results.list, tq.ai.result.list (khusus SUPERADMIN).
 * Cadangan bila Batch 18c belum dipasang: aksi-aksi yang sama dipanggil satu per satu dengan aturan pemilihan periode yang sama.
 *
 * Analisa AI guru (TqAi.gs, KHUSUS SUPERADMIN): tq.ai.result.list|get|review, tq.ai.run, tq.ai.package, tq.ai.result.save.
 * Status AI Engine: ai.status, ai.usage (KHUSUS SUPERADMIN).
 */

export interface RingkasanTq {
  role?: string;
  pilihan: { periode_id: string; paket_id: string };
  bagian: Record<string, BagianRingkasan>;
  durasi_ms?: number;
  cadangan?: boolean;
}

const DASAR = ['teachers.list', 'tq.obs.list', 'tq.plan.list', 'tq.survey.periods.list', 'tq.comp.packages.list'];

/** Item daftar dari respons (data array, atau data.items). */
export function itemsDari<T = Record<string, unknown>>(b: BagianRingkasan | undefined): T[] {
  if (!b || b.success !== true) return [];
  const d = b.data as unknown;
  if (Array.isArray(d)) return d as T[];
  const it = (d as { items?: unknown } | undefined)?.items;
  return Array.isArray(it) ? (it as T[]) : [];
}

/** Memilih baris terbaru, utamakan status pertama (sama dengan dgrPilih_ di backend). */
export function pilihTerbaru(items: Record<string, unknown>[], kunciId: string, kunciStatus: string, utama: string[], kunciTanggal: string, diminta = ''): string {
  const list = items.filter((x) => x && String(x[kunciId] ?? '').trim());
  if (diminta && list.some((x) => String(x[kunciId]) === diminta)) return diminta;
  const waktu = (x: Record<string, unknown>) => { const t = new Date(String(x[kunciTanggal] ?? 0)).getTime(); return Number.isNaN(t) ? 0 : t; };
  for (const st of utama) {
    const cocok = list.filter((x) => String(x[kunciStatus] ?? '').toUpperCase() === st).sort((a, b) => waktu(b) - waktu(a));
    if (cocok.length) return String(cocok[0][kunciId]);
  }
  return '';
}

async function bagian(action: string, payload: Record<string, unknown> = {}): Promise<BagianRingkasan> {
  try {
    return { success: true, data: await call<unknown>(action, payload) };
  } catch (e) {
    if (e instanceof ApiError) {
      if (e.code === 'SESSION_EXPIRED' || e.code === 'UNAUTHENTICATED' || e.code === 'PASSWORD_CHANGE_REQUIRED') throw e;
      return { success: false, code: e.code, message: e.message };
    }
    return { success: false, code: 'NETWORK_ERROR', message: 'Bagian ini gagal dimuat.' };
  }
}

async function ringkasanCadangan(superadmin: boolean): Promise<RingkasanTq> {
  const aksi = superadmin ? [...DASAR, 'tq.ai.result.list'] : DASAR;
  const hasil = await Promise.all(aksi.map((a) => bagian(a)));
  const b: Record<string, BagianRingkasan> = {};
  aksi.forEach((a, i) => { b[a] = hasil[i]; });
  const periode_id = pilihTerbaru(itemsDari(b['tq.survey.periods.list']), 'periode_id', 'status_periode', ['DITUTUP', 'AKTIF'], 'tanggal_selesai');
  const paket_id = pilihTerbaru(itemsDari(b['tq.comp.packages.list']), 'paket_id', 'status_paket', ['DITUTUP', 'DITERBITKAN'], 'tanggal_selesai');
  const lanjut: [string, string, Record<string, unknown>][] = [];
  if (periode_id) lanjut.push(['tq.survey.summary', 'tq.survey.summary', { periode_id }]);
  if (paket_id) {
    lanjut.push(['tq.comp.results.summary', 'tq.comp.results.summary', { paket_id }]);
    lanjut.push(['tq.comp.results.list', 'tq.comp.results.list', { paket_id }]);
  }
  const h2 = await Promise.all(lanjut.map(([, a, p]) => bagian(a, p)));
  lanjut.forEach(([k], i) => { b[k] = h2[i]; });
  return { pilihan: { periode_id, paket_id }, bagian: b, cadangan: true };
}

export const tqService = {
  async dashboard(superadmin: boolean): Promise<RingkasanTq> {
    try {
      return await call<RingkasanTq>('tq.dashboard');
    } catch (e) {
      // Batch 18c belum dipasang → panggil aksi satu per satu.
      if (e instanceof ApiError && e.code === 'ACTION_NOT_FOUND') return ringkasanCadangan(superadmin);
      throw e;
    }
  },
};

/* ===================== Analisa AI guru ===================== */
export type JenisAnalisa = 'ANALISIS' | 'REKOMENDASI' | 'RENCANA';
export type StatusAnalisa = 'DRAF' | 'DISETUJUI' | 'DITOLAK';

export interface AnalisaAiRingkas {
  analisis_id: string;
  pengajar_id: string;
  periode?: string;
  jenis_analisis: JenisAnalisa | string;
  sumber_ai?: string;
  status_analisis: StatusAnalisa | string;
  tanggal_input?: string;
}
export interface AnalisaAiDetail extends AnalisaAiRingkas {
  isi: string;
  ditinjau_oleh?: string;
  catatan_tinjau?: string;
}
export interface SumberAnalisa {
  pengajar_id: string;
  periode: string;
  tugas: JenisAnalisa | 'SEMUA';
  kuesioner_periode_id?: string;
  paket_id?: string;
  observasi_id?: string;
}
export interface PaketAi {
  nama_samaran: string;
  pengajar_id: string;
  disertakan: string[];
  peringatan: string[];
  prompt: string;
}
export interface HasilJalankanAi {
  analisis_id: string;
  status_analisis: string;
  provider?: string;
  model?: string;
  biaya_idr?: number;
  terpotong?: boolean;
  peringatan?: string[];
}
export interface StatusAi {
  ai_aktif: boolean;
  periode: string;
  budget_bulanan_idr: number;
  terpakai_idr: number;
  sisa_idr: number;
  kurs_terisi: boolean;
  kunci_terpasang: Record<string, boolean>;
  model: { model_id: string; provider: string; nama_model: string; siap: boolean }[];
}

const bersih = (o: Record<string, unknown>) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && v !== ''));

export const aiService = {
  status: () => call<StatusAi>('ai.status'),
  usage: async () => { const d = await call<unknown>('ai.usage'); return Array.isArray(d) ? (d as Record<string, unknown>[]) : []; },
  list: async () => (await call<{ items?: AnalisaAiRingkas[] }>('tq.ai.result.list')).items ?? [],
  get: (id: string) => call<AnalisaAiDetail>('tq.ai.result.get', { id }),
  review: (id: string, keputusan: 'DISETUJUI' | 'DITOLAK', catatan: string) => call<{ status_analisis: string }>('tq.ai.result.review', { id, keputusan, catatan }),
  /** Jalankan AI Engine (butuh AI aktif dan kunci terpasang). Hasil disimpan backend sebagai DRAF. */
  run: (s: SumberAnalisa) => call<HasilJalankanAi>('tq.ai.run', bersih({ ...s })),
  /** Paket data tanpa nama + prompt untuk ditempel ke chat AI secara manual. */
  paket: (s: SumberAnalisa) => call<PaketAi>('tq.ai.package', bersih({ ...s })),
  /** Simpan jawaban AI dari chat sebagai DRAF. */
  simpan: (d: { pengajar_id: string; periode: string; jenis: JenisAnalisa; isi: string }) => call<{ analisis_id: string }>('tq.ai.result.save', { ...d, sumber: 'AI_CHAT' }),
};
