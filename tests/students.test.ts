import { describe, it, expect } from 'vitest';
import { validasiSiswa, dataKirim } from '@/pages/admin/StudentsPage';
import { cocokCari, halaman, normalisasi, perubahan } from '@/utils/list';
import { SISWA_FIELDS } from '@/services/studentService';

const kosong = Object.fromEntries(SISWA_FIELDS.map((k) => [k, ''])) as Record<(typeof SISWA_FIELDS)[number], string>;

describe('formulir siswa', () => {
  it('nama wajib; tanggal lahir harus format tanggal', () => {
    expect(validasiSiswa({ ...kosong, nama_lengkap: ' ' })).toMatch(/wajib/);
    expect(validasiSiswa({ ...kosong, nama_lengkap: 'Aisyah', tanggal_lahir: '12/03/2016' })).toMatch(/tidak valid/);
    expect(validasiSiswa({ ...kosong, nama_lengkap: 'Aisyah', tanggal_lahir: '2016-03-12' })).toBe('');
  });
  it('tambah: field kosong tidak dikirim, teks dirapikan', () => {
    expect(dataKirim({ ...kosong, nama_lengkap: '  Aisyah  ', jenjang: 'SD' }, 'tambah')).toEqual({ nama_lengkap: 'Aisyah', jenjang: 'SD' });
  });
  it('ubah: hanya field yang berubah yang dikirim (termasuk pengosongan)', () => {
    const awal = { ...kosong, nama_lengkap: 'Aisyah', kelas: '3', catatan: 'lama' };
    expect(dataKirim({ ...awal, kelas: '4', catatan: '' }, 'ubah', awal)).toEqual({ kelas: '4', catatan: '' });
    expect(dataKirim(awal, 'ubah', awal)).toEqual({});
  });
  it('hanya field yang diterima students.gs (tanpa foto_url/status)', () => {
    expect(SISWA_FIELDS).not.toContain('foto_url');
    expect(SISWA_FIELDS).not.toContain('status_siswa');
    expect(SISWA_FIELDS).toContain('nomor_induk');
  });
});

describe('utilitas daftar', () => {
  it('pencarian tanpa membedakan huruf besar/aksen, semua kata harus cocok', () => {
    const r = { nama_lengkap: 'Zahra Ṣalīḥah', nomor_induk: 'RB-007' };
    expect(normalisasi('  ZAHRA   Ṣalīḥah ')).toBe('zahra salihah');
    expect(cocokCari(r, 'zahra rb-007', ['nama_lengkap', 'nomor_induk'])).toBe(true);
    expect(cocokCari(r, 'zahra umar', ['nama_lengkap', 'nomor_induk'])).toBe(false);
    expect(cocokCari(r, '', ['nama_lengkap'])).toBe(true);
  });
  it('paginasi menjaga halaman dalam batas', () => {
    const rows = Array.from({ length: 45 }, (_, i) => i);
    expect(halaman(rows, 3, 20)).toEqual({ items: [40, 41, 42, 43, 44], page: 3, pageCount: 3 });
    expect(halaman(rows, 9, 20).page).toBe(3);
    expect(halaman([], 1, 20)).toEqual({ items: [], page: 1, pageCount: 1 });
  });
  it('perubahan membandingkan sebagai teks', () => {
    expect(perubahan({ kelas: 3 as unknown as string }, { kelas: '3' })).toEqual({});
  });
});
