import { describe, it, expect } from 'vitest';
import { geser, validasiKomp, validasiKuesioner, validasiRubrik, type Indikator } from '@/services/tqFormatService';
import { escHtml, halamanCetak } from '@/utils/cetak';

const ind = (n: number, aspek?: string): Indikator[] => Array.from({ length: n }, (_, i) => ({ aspek: aspek ?? ['PERSIAPAN', 'PENYAMPAIAN', 'INTERAKSI', 'PENUTUP'][i % 4]!, indikator: `Indikator nomor ${i + 1}` }));

describe('format instrumen kualitas guru (Batch 22a)', () => {
  it('rubrik observasi', () => {
    expect(validasiRubrik(ind(8))).toBe('');
    expect(validasiRubrik(ind(7))).toMatch(/8-20/);
    expect(validasiRubrik(ind(21))).toMatch(/8-20/);
    expect(validasiRubrik(ind(8, 'PERSIAPAN'))).toMatch(/Penyampaian/);
    expect(validasiRubrik([...ind(7), { aspek: 'PENUTUP', indikator: 'abc' }])).toMatch(/nomor 8/);
  });
  it('kuesioner', () => {
    const p = Array.from({ length: 5 }, (_, i) => ({ aspek: 'Interaksi', teks_pertanyaan: `Pernyataan cukup panjang ${i}` }));
    expect(validasiKuesioner(p)).toBe('');
    expect(validasiKuesioner(p.slice(0, 4))).toMatch(/5-20/);
    expect(validasiKuesioner([...p.slice(0, 4), { aspek: '', teks_pertanyaan: 'Pernyataan cukup panjang' }])).toMatch(/nomor 5/);
    expect(validasiKuesioner([...p.slice(0, 4), { aspek: 'A', teks_pertanyaan: 'pendek' }])).toMatch(/10-200/);
  });
  it('aturan tes kompetensi', () => {
    const f = { durasi_menit: '60', ambang_lemah: '60', komposisi: { PEDAGOGIK: '10', PROFESIONAL: '10', KEPRIBADIAN: '5', SOSIAL: '5' } };
    expect(validasiKomp(f)).toBe('');
    expect(validasiKomp({ ...f, durasi_menit: '2' })).toMatch(/Durasi/);
    expect(validasiKomp({ ...f, ambang_lemah: '95' })).toMatch(/30-90/);
    expect(validasiKomp({ ...f, komposisi: { PEDAGOGIK: '0' } })).toMatch(/Total/);
    expect(validasiKomp({ ...f, komposisi: { ...f.komposisi, SOSIAL: '1.5' } })).toMatch(/Sosial/);
    expect(validasiKomp({ ...f, komposisi: { PEDAGOGIK: '60', PROFESIONAL: '60' } })).toMatch(/Total/);
  });
  it('geser & cetak aman', () => {
    expect(geser([1, 2, 3], 0, 1)).toEqual([2, 1, 3]);
    expect(geser([1, 2, 3], 0, -1)).toEqual([1, 2, 3]);
    expect(escHtml('<b>"x" & y</b>')).toBe('&lt;b&gt;&quot;x&quot; &amp; y&lt;/b&gt;');
    expect(halamanCetak('<judul>', '<p>isi</p>')).toContain('<title>&lt;judul&gt;</title>');
  });
});
