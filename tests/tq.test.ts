import { describe, it, expect } from 'vitest';
import { itemsDari, pilihTerbaru, type RingkasanTq } from '@/services/tqService';
import { ringkasGuru } from '@/utils/teacherQuality';
import { urai, validasiAnalisa } from '@/pages/admin/AiAnalysisPage';
import { pesanAkun } from '@/services/parentService';

const ok = (data: unknown) => ({ success: true, data });

describe('pemilihan periode/paket (sama dengan dgrPilih_ backend)', () => {
  const per = [
    { periode_id: 'P1', status_periode: 'DITUTUP', tanggal_selesai: '2026-06-30' },
    { periode_id: 'P2', status_periode: 'DITUTUP', tanggal_selesai: '2026-11-30' },
    { periode_id: 'P3', status_periode: 'AKTIF', tanggal_selesai: '2026-12-31' },
  ];
  it('utamakan DITUTUP terbaru; permintaan dipakai bila ada', () => {
    expect(pilihTerbaru(per, 'periode_id', 'status_periode', ['DITUTUP', 'AKTIF'], 'tanggal_selesai')).toBe('P2');
    expect(pilihTerbaru(per, 'periode_id', 'status_periode', ['DITUTUP', 'AKTIF'], 'tanggal_selesai', 'P3')).toBe('P3');
    expect(pilihTerbaru([{ periode_id: 'X', status_periode: 'DRAF' }], 'periode_id', 'status_periode', ['DITUTUP'], 'tanggal_selesai')).toBe('');
  });
  it('items dari data array atau data.items; gagal → kosong', () => {
    expect(itemsDari(ok([1, 2]))).toHaveLength(2);
    expect(itemsDari(ok({ items: [1] }))).toHaveLength(1);
    expect(itemsDari({ success: false, code: 'FORBIDDEN' })).toHaveLength(0);
  });
});

describe('ringkasan Teacher Quality per guru', () => {
  const r: RingkasanTq = {
    pilihan: { periode_id: 'P2', paket_id: 'K1' },
    bagian: {
      'teachers.list': ok([
        { pengajar_id: 'G1', nama_lengkap: 'Ustadzah Nur', status_pengajar: 'AKTIF' },
        { pengajar_id: 'G2', nama_lengkap: 'Ustadz Ali', status_pengajar: 'AKTIF' },
        { pengajar_id: 'G3', nama_lengkap: 'Lama', status_pengajar: 'NONAKTIF' },
      ]),
      'tq.obs.list': ok({ items: [
        { pengajar_id: 'G1', status_observasi: 'FINAL', skor_rata: 3.4, tanggal_observasi: '2026-10-01' },
        { pengajar_id: 'G1', status_observasi: 'FINAL', skor_rata: 3.6, tanggal_observasi: '2026-11-01' },
        { pengajar_id: 'G2', status_observasi: 'DRAF', skor_rata: 1.5, tanggal_observasi: '2026-11-02' },
        { pengajar_id: 'G2', status_observasi: 'FINAL', skor_rata: 2.1, tanggal_observasi: '2026-09-02' },
      ] }),
      'tq.plan.list': ok({ items: [{ pengajar_id: 'G1', status_rencana: 'DISETUJUI', periode: '2026' }, { pengajar_id: 'G2', status_rencana: 'ARSIP' }] }),
      'tq.survey.periods.list': ok({ items: [{ periode_id: 'P2', nama_periode: 'Ganjil 2026' }] }),
      'tq.survey.summary': ok({ items: [
        { pengajar_id: 'G1', cukup: true, rata_rata_total: 4.5, n_responden: 9 },
        { pengajar_id: 'G2', cukup: false, rata_rata_total: null, n_responden: 2 },
      ] }),
      'tq.comp.packages.list': ok({ items: [{ paket_id: 'K1', nama_paket: 'Tes Pedagogik' }] }),
      'tq.comp.results.summary': ok({ n_guru: 2, skor_rata_rata: 70, materi_lemah: [{ kompetensi: 'PEDAGOGIK', materi: 'Asesmen', persen: 40 }] }),
      'tq.comp.results.list': ok({ items: [{ pengajar_id: 'G1', skor: 85 }, { pengajar_id: 'G2', skor: 55 }] }),
      'tq.ai.result.list': ok({ items: [{ pengajar_id: 'G2', status_analisis: 'DRAF' }, { pengajar_id: 'G2', status_analisis: 'DISETUJUI' }] }),
    },
  };
  const h = ringkasGuru(r);
  it('hanya guru aktif; yang perlu perhatian di atas', () => {
    expect(h.guruAktif).toBe(2);
    expect(h.baris.map((b) => b.nama)).toEqual(['Ustadz Ali', 'Ustadzah Nur']);
    expect(h.baris[0].perhatian).toEqual(['Observasi rendah', 'Tes di bawah 60']);
  });
  it('observasi FINAL terbaru; DRAF diabaikan', () => {
    expect(h.baris[1].observasi?.skor).toBe(3.6);
    expect(h.baris[0].observasi?.skor).toBe(2.1);
  });
  it('kuesioner di bawah minimal responden tidak dirata-rata', () => {
    expect(h.baris[0].kuesioner).toEqual({ rata: null, responden: 2, cukup: false });
    expect(h.rataKuesioner).toBe(4.5);
  });
  it('ringkasan: rata tes dari rekap backend, rencana, AI, materi lemah', () => {
    expect(h.rataTes).toBe(70);
    expect(h.nGuruTes).toBe(2);
    expect(h.rencana.disetujui).toBe(1);
    expect(h.baris[0].rencana).toBeNull();
    expect(h.aiDraf).toBe(1);
    expect(h.baris[0].ai).toEqual({ total: 2, draf: 1 });
    expect(h.periodeKuesioner).toBe('Ganjil 2026');
    expect(h.materiLemah[0].materi).toBe('Asesmen');
  });
  it('bagian yang gagal dilaporkan, bukan dikarang', () => {
    const g = ringkasGuru({ pilihan: { periode_id: '', paket_id: '' }, bagian: { 'teachers.list': ok([]), 'tq.obs.list': { success: false, code: 'INTERNAL_ERROR', message: 'Modul belum siap' } } });
    expect(g.gagal).toEqual([{ kunci: 'tq.obs.list', pesan: 'Modul belum siap' }]);
    expect(g.rataObservasi).toBeNull();
  });
});

describe('analisa AI', () => {
  const f = { pengajar_id: 'G1', periode: '2026 Ganjil', tugas: 'ANALISIS' as const, kuesioner_periode_id: '', paket_id: 'K1', observasi_id: '', cara: 'MANUAL' as const, jenis_simpan: 'ANALISIS' as const, jawaban: '' };
  it('validasi sumber dan jawaban (sejalan TqAi.gs)', () => {
    expect(validasiAnalisa({ ...f, pengajar_id: '' }, 'sumber')).toMatch(/guru/);
    expect(validasiAnalisa({ ...f, paket_id: '' }, 'sumber')).toMatch(/sumber data/);
    expect(validasiAnalisa(f, 'sumber')).toBe('');
    expect(validasiAnalisa({ ...f, jawaban: 'pendek' }, 'jawaban')).toMatch(/minimal 20/);
    expect(validasiAnalisa({ ...f, jawaban: 'x'.repeat(30) }, 'jawaban')).toBe('');
  });
  it('isi RENCANA JSON diurai jadi butir; teks biasa tetap teks', () => {
    expect(urai('[{"materi":"Asesmen","tujuan":"t"}]')).toEqual({ butir: [{ materi: 'Asesmen', tujuan: 't' }] });
    expect(urai('Kekuatan: ...')).toEqual({ teks: 'Kekuatan: ...' });
    expect(urai('[bukan json')).toEqual({ teks: '[bukan json' });
  });
});

describe('pesan akun orang tua', () => {
  it('memuat username, email, password awal, dan pengingat ganti password', () => {
    const p = pesanAkun('Ibu Rina', { username: 'ot-001', email: 'rina@x.id', password_awal: 'Ab3xYz9kLm' }, 'https://rubefa.app');
    expect(p).toContain('ot-001');
    expect(p).toContain('rina@x.id');
    expect(p).toContain('Ab3xYz9kLm');
    expect(p).toMatch(/mengganti password/);
  });
});
