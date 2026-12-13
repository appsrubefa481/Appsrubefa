import { describe, expect, it } from 'vitest';
import { ambilKiriman, gabungAwal, jedaCoba, jedaNormal, setelahTerkirim, tambahTertunda } from '@/components/exam/antrianJawaban';

describe('antrean jawaban ujian (Batch 28a)', () => {
  it('jawaban tertunda menimpa jawaban server; null = dikosongkan', () => {
    const t = tambahTertunda(tambahTertunda({}, 'Q1', 'B', 1), 'Q2', null, 2);
    expect(gabungAwal({ Q1: 'A', Q2: 'C', Q3: 'D' }, t)).toEqual({ Q1: 'B', Q3: 'D' });
  });
  it('yang diubah lagi saat pengiriman tetap tertunda', () => {
    let t = tambahTertunda(tambahTertunda({}, 'Q1', 'A', 1), 'Q2', ['X'], 2);
    const k = ambilKiriman(t);
    expect(k.item).toEqual([{ soal_id: 'Q1', jawaban: 'A' }, { soal_id: 'Q2', jawaban: ['X'] }]);
    t = tambahTertunda(t, 'Q1', 'B', 3);           // siswa mengganti Q1 selama pengiriman
    t = tambahTertunda(t, 'Q3', 'C', 4);
    expect(Object.keys(setelahTerkirim(t, k.versi)).sort()).toEqual(['Q1', 'Q3']);
  });
  it('kiriman dibatasi 80 jawaban', () => {
    let t = {}; for (let i = 0; i < 100; i++) t = tambahTertunda(t, 'Q' + i, 'A', i);
    expect(ambilKiriman(t).item.length).toBe(80);
  });
  it('jeda: berkelompok ±10 detik, cepat di 30 detik terakhir, coba ulang bertahap maks 30 detik', () => {
    expect(jedaNormal(600, 0)).toBe(8000); expect(jedaNormal(600, 1)).toBe(12000); expect(jedaNormal(20, 0.5)).toBe(800);
    expect(jedaCoba(1, 0)).toBe(2000); expect(jedaCoba(3, 0)).toBe(8000); expect(jedaCoba(9, 0)).toBe(30000);
  });
});
