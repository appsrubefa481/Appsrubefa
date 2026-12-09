import { describe, it, expect } from 'vitest';
import { validasiAturan, validasiProgram } from '@/services/settingsService';
import { normalSumberDana, SUMBER_DANA } from '@/services/financeCrud';

const izin = { izin_lihat: true, izin_tambah: false, izin_ubah: false, izin_hapus: false, izin_verifikasi: false };

describe('hak akses (sejalan b20aValidasiAkses_)', () => {
  it('siswa/orang tua dibatasi', () => {
    expect(validasiAturan('SISWA', { ...izin, batasan_data: 'SEMUA_DATA' })).toMatch(/hanya boleh/);
    expect(validasiAturan('ORANG_TUA', { ...izin, izin_hapus: true, batasan_data: 'ANAK_TERKAIT' })).toMatch(/hapus atau verifikasi/);
    expect(validasiAturan('SISWA', { ...izin, izin_tambah: true, batasan_data: 'SISWA_SENDIRI' })).toBe('');
  });
  it('admin bebas memilih batasan', () => {
    expect(validasiAturan('ADMIN', { ...izin, izin_hapus: true, batasan_data: 'SEMUA_DATA' })).toBe('');
  });
});

describe('program (sejalan b20aValidasiProgram_)', () => {
  it('validasi kode, nama, urutan', () => {
    expect(validasiProgram({ kode_program: 'ca lis', nama_program: 'Calistung', urutan: '' }, [])).toMatch(/Kode program/);
    expect(validasiProgram({ kode_program: 'ahe', nama_program: 'Les Baca', urutan: '' }, ['AHE'])).toMatch(/sudah dipakai/);
    expect(validasiProgram({ kode_program: 'CALIS', nama_program: 'ab', urutan: '' }, [])).toMatch(/Nama program/);
    expect(validasiProgram({ kode_program: 'CALIS', nama_program: 'Calistung', urutan: '1.5' }, [])).toMatch(/Urutan/);
    expect(validasiProgram({ kode_program: 'CALIS', nama_program: 'Calistung', urutan: '8' }, ['AHE'])).toBe('');
  });
});

describe('sumber dana pengeluaran', () => {
  it('hanya KAS-RUBEFA untuk kas tunai; data lama dinormalkan', () => {
    expect([...SUMBER_DANA]).toEqual(['KAS-RUBEFA', 'BANK-BCA', 'BANK-MANDIRI']);
    expect(normalSumberDana('kas-rubefa-2')).toBe('KAS-RUBEFA');
    expect(normalSumberDana('BANK-BCA')).toBe('BANK-BCA');
  });
});
