import { describe, expect, it } from 'vitest';
import { idSoalKembar, normTeksSoal, validasiSoal } from '@/services/assessmentService';

const dasar = { jenjang: 'SD', mapel_id: 'M1', materi: 'Bilangan bulat', jenis_soal: 'PG', pertanyaan: '3 - 10 = ...', pembahasan: '' };

describe('soal kembar (Batch 26b-3)', () => {
  it('-7 dan 7 bukan opsi kembar', () => {
    expect(normTeksSoal('-7')).not.toBe(normTeksSoal('7'));
    expect(validasiSoal({ ...dasar, opsi: [{ teks: '-7', benar: true }, { teks: '7', benar: false }, { teks: '13', benar: false }] })).toBe('');
  });
  it('tanda bermakna dibedakan, spasi/huruf/titik akhir diabaikan', () => {
    expect(normTeksSoal('3 - 10')).not.toBe(normTeksSoal('3 + 10'));
    expect(normTeksSoal('1/2')).not.toBe(normTeksSoal('12'));
    expect(normTeksSoal('−7')).toBe(normTeksSoal('-7'));
    expect(normTeksSoal(' Ibu Kota. ')).toBe(normTeksSoal('ibukota'));
  });
  it('opsi yang benar-benar sama tetap ditolak', () => {
    expect(validasiSoal({ ...dasar, opsi: [{ teks: '7', benar: true }, { teks: ' 7 ', benar: false }] })).toMatch(/sama dengan opsi A/);
  });
  it('ID soal kembar dibaca dari kolom atau pesan', () => {
    expect(idSoalKembar({ alasan: 'x', kode: 'DUPLICATE', soal_id: 'SQ1' })).toBe('SQ1');
    expect(idSoalKembar({ alasan: 'Soal yang sama sudah ada di bank (SQ-20261201-AB).', kode: 'DUPLICATE' })).toBe('SQ-20261201-AB');
    expect(idSoalKembar({ alasan: 'Opsi B kosong.', kode: 'VALIDATION' })).toBe('');
  });
});
