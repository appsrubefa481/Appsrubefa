import { describe, it, expect } from 'vitest';
import { perubahanNilai, validasiAngka } from '@/pages/admin/GradesPage';
import { persenNilai } from '@/services/gradeService';

describe('nilai (sejalan nilai.gs)', () => {
  it('0 ≤ nilai ≤ maksimal; maksimal > 0; kosong dilewati; koma desimal diterima', () => {
    expect(validasiAngka('', '100')).toBe('');
    expect(validasiAngka('85', '100')).toBe('');
    expect(validasiAngka('8,5', '10')).toBe('');
    expect(validasiAngka('101', '100')).toMatch(/0–100/);
    expect(validasiAngka('-1', '100')).toMatch(/0–100/);
    expect(validasiAngka('abc', '100')).toMatch(/0–100/);
    expect(validasiAngka('5', '0')).toMatch(/maksimal/);
  });
  it('persen dibulatkan; data tidak lengkap → null', () => {
    expect(persenNilai(17, 20)).toBe(85);
    expect(persenNilai('', 100)).toBeNull();
    expect(persenNilai(5, 0)).toBeNull();
  });
  it('perubahan: hanya yang berubah; angka sebagai number', () => {
    const a = { tanggal_penilaian: '2026-12-01', jenis_penilaian: 'EVALUASI', nilai: '80', nilai_maksimal: '100', materi: 'Pecahan', indikator_penilaian: '', predikat: 'B', deskripsi_pencapaian: '', kelebihan_siswa: '', kendala_siswa: '', rekomendasi_tindak_lanjut: '', catatan_pengajar: '' };
    expect(perubahanNilai(a, { ...a })).toEqual({});
    expect(perubahanNilai(a, { ...a, nilai: '85,5', predikat: 'A', kendala_siswa: ' Kurang teliti ' })).toEqual({ nilai: 85.5, predikat: 'A', kendala_siswa: 'Kurang teliti' });
  });
});
