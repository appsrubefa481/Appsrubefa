import { describe, it, expect } from 'vitest';
import { asmHasil, asmMuatan, formatSisa, tkaHasil, tkaMuatan, terjawab } from '@/services/examService';

describe('ujian', () => {
  it('terjawab', () => {
    expect(terjawab(undefined)).toBe(false); expect(terjawab('')).toBe(false); expect(terjawab([])).toBe(false); expect(terjawab({ a: '' })).toBe(false);
    expect(terjawab('A')).toBe(true); expect(terjawab(['A'])).toBe(true); expect(terjawab({ a: 'BENAR' })).toBe(true);
  });
  it('format sisa waktu', () => { expect(formatSisa(59)).toBe('00:59'); expect(formatSisa(3725)).toBe('1:02:05'); expect(formatSisa(-3)).toBe('00:00'); });
  it('adaptor assessment', () => {
    const m = asmMuatan({ sesi: { sesi_id: 'S', nama_paket: 'P' }, sisa_detik: 60, soal: [{ nomor: 1, soal_id: 'Q', jenis_soal: 'MCMA', pertanyaan: 'x', opsi: [{ opsi_id: 'a', teks_opsi: 'A' }] }], jawaban: { Q: ['a'] } });
    expect(m.soal[0]!.bentuk).toBe('MCMA'); expect(m.jawaban.Q).toEqual(['a']); expect(m.soal[0]!.petunjuk).toMatch(/SEMUA/);
    const h = asmHasil({ sesi: { nama_paket: 'P' }, hasil_terbuka: false, pesan: 'nanti' });
    expect(h.terbuka).toBe(false); expect(h.nilai).toBeNull(); expect(h.pesan).toBe('nanti');
  });
  it('adaptor TKA', () => {
    const m = tkaMuatan({ sesi: { sesi_id: 'T' }, sisa_detik: 10, stimulus: { ST: { judul_stimulus: 'J', isi_stimulus: 'I' } }, soal: [{ nomor: 1, soal_id: 'A', bentuk: 'PGK-KATEGORI', stimulus_id: 'ST', kategori: ['BENAR', 'SALAH'], opsi: [{ opsi_id: 'o1', teks_opsi: 'p' }] }] });
    expect(m.soal[0]!.bentuk).toBe('KATEGORI'); expect(m.soal[0]!.stimulus?.judul).toBe('J');
    const h = tkaHasil({ sesi: { skor: 50 }, hasil: [{ nomor: 1, bentuk: 'PGK-MCMA', jawaban_siswa: ['x'], kunci: ['x', 'y'], opsi: [{ opsi_id: 'x' }, { opsi_id: 'y' }] }, { nomor: 2, bentuk: 'PGK-KATEGORI', jawaban_siswa: { o: 'BENAR' }, kunci: { o: 'SALAH' }, opsi: [{ opsi_id: 'o' }] }] });
    expect(h.nilai).toBe(50);
    expect(h.soal[0]!.opsi.map((o) => [o.dipilih, o.kunci])).toEqual([[true, true], [false, true]]);
    expect(h.soal[1]!.opsi[0]).toMatchObject({ kategoriSiswa: 'BENAR', kategoriKunci: 'SALAH' });
  });
});

import { validasiKuesioner } from '@/pages/parent/SurveyPage';
describe('kuesioner (sejalan tqkValidasiSkor_)', () => {
  const q = [1, 2].map((n) => ({ pertanyaan_id: 'Q' + n, nomor: n, teks_pertanyaan: 'x' }));
  it('validasi', () => {
    expect(validasiKuesioner(q, { Q1: 3 }, '')).toMatch(/nomor 2/);
    expect(validasiKuesioner(q, { Q1: 3, Q2: 5 }, '')).toBe('');
    expect(validasiKuesioner(q, { Q1: 3, Q2: 5 }, 'x'.repeat(501))).toMatch(/500/);
  });
});
