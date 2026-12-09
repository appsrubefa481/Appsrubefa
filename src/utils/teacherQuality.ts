import { itemsDari, type RingkasanTq } from '@/services/tqService';

/**
 * Perhitungan TAMPILAN untuk kartu Teacher Quality & Development.
 * Angka asli (skor observasi, rata-rata kuesioner, skor tes) dihitung backend; di sini hanya dipilih yang terbaru
 * per guru dan dirata-rata untuk ringkasan. Ambang "perlu perhatian" hanya penanda visual.
 */

export const AMBANG = {
  /** Observasi skala 1–4 */
  observasi: 2.5,
  /** Kuesioner siswa skala 1–5 */
  kuesioner: 3.5,
  /** Tes kompetensi (%); sama dengan AMBANG_LEMAH backend (60) */
  tes: 60,
};

export interface BarisGuru {
  pengajar_id: string;
  nama: string;
  observasi: { skor: number; tanggal: string; periode: string } | null;
  kuesioner: { rata: number | null; responden: number; cukup: boolean } | null;
  tes: number | null;
  rencana: { status: string; periode: string } | null;
  ai: { total: number; draf: number };
  perhatian: string[];
}

export interface RingkasGuru {
  guruAktif: number;
  rataObservasi: number | null;
  rataKuesioner: number | null;
  rataTes: number | null;
  nGuruTes: number;
  rencana: { draf: number; disetujui: number; selesai: number };
  aiDraf: number;
  aiTotal: number;
  periodeKuesioner: string;
  paketTes: string;
  baris: BarisGuru[];
  materiLemah: { kompetensi?: string; materi?: string; persen?: number }[];
  /** Kunci bagian yang gagal dimuat (mis. modul belum disetup). */
  gagal: { kunci: string; pesan: string }[];
}

type Row = Record<string, unknown>;
const s = (v: unknown) => (v === null || v === undefined ? '' : String(v).trim());
const n = (v: unknown): number | null => {
  if (v === null || v === undefined || v === '') return null;
  const x = Number(v);
  return Number.isFinite(x) ? x : null;
};
const rata = (xs: (number | null)[]) => {
  const v = xs.filter((x): x is number => x !== null);
  return v.length ? Math.round((v.reduce((a, b) => a + b, 0) / v.length) * 100) / 100 : null;
};
const waktu = (v: unknown) => { const t = new Date(s(v)).getTime(); return Number.isNaN(t) ? 0 : t; };

export const LABEL_BAGIAN: Record<string, string> = {
  'teachers.list': 'Data pengajar',
  'tq.obs.list': 'Observasi kelas',
  'tq.plan.list': 'Rencana pengembangan',
  'tq.survey.periods.list': 'Periode kuesioner',
  'tq.survey.summary': 'Hasil kuesioner siswa',
  'tq.comp.packages.list': 'Paket tes kompetensi',
  'tq.comp.results.summary': 'Rekap tes kompetensi',
  'tq.comp.results.list': 'Hasil tes kompetensi',
  'tq.ai.result.list': 'Hasil analisa AI',
};

export function ringkasGuru(r: RingkasanTq): RingkasGuru {
  const b = r.bagian ?? {};
  const guru = itemsDari<Row>(b['teachers.list']).filter((g) => s(g.status_pengajar).toUpperCase() !== 'NONAKTIF');
  const obs = itemsDari<Row>(b['tq.obs.list']).filter((o) => s(o.status_observasi).toUpperCase() === 'FINAL');
  const plan = itemsDari<Row>(b['tq.plan.list']);
  const survei = itemsDari<Row>(b['tq.survey.summary']);
  const tes = itemsDari<Row>(b['tq.comp.results.list']);
  const ai = itemsDari<Row>(b['tq.ai.result.list']);
  const rekap = (b['tq.comp.results.summary']?.success ? b['tq.comp.results.summary'].data : null) as Row | null;
  const periode = itemsDari<Row>(b['tq.survey.periods.list']).find((p) => s(p.periode_id) === r.pilihan?.periode_id);
  const paket = itemsDari<Row>(b['tq.comp.packages.list']).find((p) => s(p.paket_id) === r.pilihan?.paket_id);

  // Daftar guru: guru aktif + guru yang muncul di data mutu (mis. bila teachers.list gagal).
  const nama = new Map<string, string>();
  guru.forEach((g) => nama.set(s(g.pengajar_id), s(g.nama_lengkap) || s(g.pengajar_id)));
  [...obs, ...survei, ...tes].forEach((x) => {
    const id = s(x.pengajar_id);
    if (id && !nama.has(id) && guru.length === 0) nama.set(id, s(x.nama_guru) || s(x.nama_pengajar) || id);
  });

  const baris: BarisGuru[] = [...nama.entries()].map(([id, nm]) => {
    const o = obs.filter((x) => s(x.pengajar_id) === id).sort((a, c) => waktu(c.tanggal_observasi) - waktu(a.tanggal_observasi))[0];
    const k = survei.find((x) => s(x.pengajar_id) === id);
    const t = tes.filter((x) => s(x.pengajar_id) === id).map((x) => n(x.skor)).filter((x): x is number => x !== null);
    const p = plan.filter((x) => s(x.pengajar_id) === id && s(x.status_rencana).toUpperCase() !== 'ARSIP');
    const pUtama = p.find((x) => s(x.status_rencana).toUpperCase() === 'DISETUJUI') ?? p.find((x) => s(x.status_rencana).toUpperCase() === 'DRAF') ?? p[p.length - 1];
    const a = ai.filter((x) => s(x.pengajar_id) === id);
    const skorObs = o ? n(o.skor_rata) : null;
    const rk = k ? n(k.rata_rata_total) : null;
    const cukup = !!k && (k.cukup === true || s(k.cukup).toUpperCase() === 'TRUE');
    const skorTes = t.length ? Math.max(...t) : null;
    const perhatian: string[] = [];
    if (skorObs !== null && skorObs < AMBANG.observasi) perhatian.push('Observasi rendah');
    if (cukup && rk !== null && rk < AMBANG.kuesioner) perhatian.push('Kuesioner rendah');
    if (skorTes !== null && skorTes < AMBANG.tes) perhatian.push('Tes di bawah 60');
    return {
      pengajar_id: id,
      nama: nm,
      observasi: o && skorObs !== null ? { skor: skorObs, tanggal: s(o.tanggal_observasi), periode: s(o.periode) } : null,
      kuesioner: k ? { rata: cukup ? rk : null, responden: n(k.n_responden) ?? 0, cukup } : null,
      tes: skorTes,
      rencana: pUtama ? { status: s(pUtama.status_rencana).toUpperCase(), periode: s(pUtama.periode) } : null,
      ai: { total: a.length, draf: a.filter((x) => s(x.status_analisis).toUpperCase() === 'DRAF').length },
      perhatian,
    };
  }).sort((x, y) => y.perhatian.length - x.perhatian.length || x.nama.localeCompare(y.nama, 'id', { numeric: true }));

  const statusPlan = (st: string) => plan.filter((x) => s(x.status_rencana).toUpperCase() === st).length;
  const gagal = Object.entries(b).filter(([, v]) => v && v.success !== true).map(([k, v]) => ({ kunci: k, pesan: s(v.message) || s(v.code) || 'gagal dimuat' }));

  return {
    guruAktif: guru.length,
    rataObservasi: rata(baris.map((x) => x.observasi?.skor ?? null)),
    rataKuesioner: rata(baris.map((x) => x.kuesioner?.rata ?? null)),
    rataTes: rekap && n(rekap.skor_rata_rata) !== null ? n(rekap.skor_rata_rata) : rata(baris.map((x) => x.tes)),
    nGuruTes: rekap ? n(rekap.n_guru) ?? 0 : baris.filter((x) => x.tes !== null).length,
    rencana: { draf: statusPlan('DRAF'), disetujui: statusPlan('DISETUJUI'), selesai: statusPlan('SELESAI') },
    aiDraf: ai.filter((x) => s(x.status_analisis).toUpperCase() === 'DRAF').length,
    aiTotal: ai.length,
    periodeKuesioner: periode ? s(periode.nama_periode) || s(periode.periode_id) : '',
    paketTes: paket ? s(paket.nama_paket) || s(paket.kode_paket) : '',
    baris,
    materiLemah: (Array.isArray(rekap?.materi_lemah) ? (rekap!.materi_lemah as Row[]) : []).slice(0, 5).map((m) => ({ kompetensi: s(m.kompetensi), materi: s(m.materi), persen: n(m.persen) ?? undefined })),
    gagal,
  };
}
