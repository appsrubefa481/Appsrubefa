import { describe, it, expect } from 'vitest';
import { dataKelas, validasiKelas } from '@/pages/admin/ClassesPage';
import { angkaBiaya, perubahanRelasiKelas, validasiBiaya } from '@/pages/admin/StudentClassPage';
import { KELAS_FIELDS } from '@/services/classService';

const kosong = Object.fromEntries(KELAS_FIELDS.map((k) => [k, ''])) as Record<(typeof KELAS_FIELDS)[number], string>;

describe('formulir kelas (sejalan kelas.gs)', () => {
  it('nama, program, pengajar wajib; harus yang aktif', () => {
    expect(validasiKelas(kosong, [], [])).toMatch(/Nama kelas/);
    expect(validasiKelas({ ...kosong, nama_kelas: 'AHE 1' }, ['P1'], ['G1'])).toMatch(/program/);
    expect(validasiKelas({ ...kosong, nama_kelas: 'AHE 1', program_id: 'PX' }, ['P1'], ['G1'])).toMatch(/Program tidak ditemukan/);
    expect(validasiKelas({ ...kosong, nama_kelas: 'AHE 1', program_id: 'P1' }, ['P1'], ['G1'])).toMatch(/pengajar/);
    expect(validasiKelas({ ...kosong, nama_kelas: 'AHE 1', program_id: 'P1', pengajar_id: 'G9' }, ['P1'], ['G1'])).toMatch(/Pengajar tidak ditemukan/);
    expect(validasiKelas({ ...kosong, nama_kelas: 'AHE 1', program_id: 'P1', pengajar_id: 'G1', kapasitas_maksimal: '1,5' }, ['P1'], ['G1'])).toMatch(/Kapasitas/);
    expect(validasiKelas({ ...kosong, nama_kelas: 'AHE 1', program_id: 'P1', pengajar_id: 'G1', kapasitas_maksimal: '12' }, ['P1'], ['G1'])).toBe('');
  });
  it('kapasitas dikirim sebagai angka; ubah hanya yang berubah', () => {
    expect(dataKelas({ ...kosong, nama_kelas: ' AHE 1 ', program_id: 'P1', pengajar_id: 'G1', kapasitas_maksimal: '12' }, 'tambah')).toEqual({ nama_kelas: 'AHE 1', program_id: 'P1', pengajar_id: 'G1', kapasitas_maksimal: 12 });
    const awal = { ...kosong, nama_kelas: 'AHE 1', program_id: 'P1', pengajar_id: 'G1', kapasitas_maksimal: '12' };
    expect(dataKelas({ ...awal, pengajar_id: 'G2' }, 'ubah', awal)).toEqual({ pengajar_id: 'G2' });
    expect(dataKelas({ ...awal, kapasitas_maksimal: '' }, 'ubah', awal)).toEqual({ kapasitas_maksimal: 0 });
  });
});

describe('relasi siswa–kelas (sejalan RelasiSiswaKelas.gs)', () => {
  it('biaya: angka bulat ≥ 0, titik ribuan diterima', () => {
    expect(validasiBiaya('')).toBe('');
    expect(validasiBiaya('350.000')).toBe('');
    expect(angkaBiaya('350.000')).toBe(350000);
    expect(validasiBiaya('-5')).toMatch(/angka/);
    expect(validasiBiaya('35,5')).toMatch(/angka/);
  });
  it('perubahan: hanya field berubah; biaya sebagai angka', () => {
    const a = { status_keikutsertaan: 'AKTIF', tanggal_mulai: '2026-07-01', jenis_pendaftaran: 'BARU', nominal_biaya: '350000', catatan: '' };
    expect(perubahanRelasiKelas(a, { ...a })).toEqual({});
    expect(perubahanRelasiKelas(a, { ...a, status_keikutsertaan: 'CUTI', nominal_biaya: '400.000' })).toEqual({ status_keikutsertaan: 'CUTI', nominal_biaya: 400000 });
  });
});
