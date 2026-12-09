import { describe, it, expect } from 'vitest';
import { validasiOrtu, dataOrtu } from '@/pages/admin/ParentsPage';
import { perubahanRelasi } from '@/pages/admin/ParentRelationsPage';
import { bolehNilai, ORTU_FIELDS } from '@/services/parentService';

const kosong = Object.fromEntries(ORTU_FIELDS.map((k) => [k, ''])) as Record<(typeof ORTU_FIELDS)[number], string>;

describe('formulir orang tua (sejalan orangtua.gs)', () => {
  it('nama wajib; email atau WhatsApp wajib', () => {
    expect(validasiOrtu({ ...kosong, email: 'a@b.co' })).toMatch(/Nama/);
    expect(validasiOrtu({ ...kosong, nama_lengkap: 'Ibu Rina' })).toMatch(/email atau nomor WhatsApp/);
    expect(validasiOrtu({ ...kosong, nama_lengkap: 'Ibu Rina', no_whatsapp: '0812 3456 7890' })).toBe('');
    expect(validasiOrtu({ ...kosong, nama_lengkap: 'Ibu Rina', email: 'salah@' })).toMatch(/email/);
  });
  it('email dikirim huruf kecil; field kosong tidak dikirim saat tambah', () => {
    expect(dataOrtu({ ...kosong, nama_lengkap: ' Ibu Rina ', email: 'Rina@Mail.COM' }, 'tambah')).toEqual({ nama_lengkap: 'Ibu Rina', email: 'rina@mail.com' });
  });
  it('tidak mengirim login_user_id (penautan akun bukan dari form ini)', () => {
    expect(ORTU_FIELDS).not.toContain('login_user_id');
  });
});

describe('relasi siswa–orang tua', () => {
  const awal = { siswa_id: 'S', orang_tua_id: 'O', hubungan: 'IBU', wali_utama: false, izin_akses_nilai: true, izin_akses_laporan: true, izin_notifikasi: true };
  it('hanya perubahan yang dikirim, izin sebagai boolean asli', () => {
    const d = perubahanRelasi(awal, { ...awal, izin_akses_nilai: false, wali_utama: true });
    expect(d).toEqual({ wali_utama: true, izin_akses_nilai: false });
    expect(typeof d.izin_akses_nilai).toBe('boolean');
    expect(perubahanRelasi(awal, awal)).toEqual({});
  });
  it('membaca nilai boolean dari sheet', () => {
    expect([true, 'TRUE', 'ya', 1, 'AKTIF'].map(bolehNilai)).toEqual([true, true, true, true, true]);
    expect([false, 'FALSE', '', null, undefined, 0].map(bolehNilai)).toEqual([false, false, false, false, false, false]);
  });
});
