import { describe, it, expect } from 'vitest';
import { unwrap, ApiError } from '@/services/apiClient';
import { visibleStaffNav, visiblePortalNav, canSee, STAFF_NAV } from '@/config/navigation';
import { checkPassword } from '@/pages/auth/ChangePasswordPage';
import { formatRupiah, formatTanggal, formatJam } from '@/utils/format';
import type { MenuPermission } from '@/types/api';

const m = (kode: string, lihat = true): MenuPermission => ({ kode_menu: kode, nama_menu: kode, lihat, tambah: false, ubah: false, hapus: false, verifikasi: false, batasan_data: '' });

describe('apiClient.unwrap', () => {
  it('mengembalikan data saat sukses', () => {
    expect(unwrap('x', { success: true, message: 'ok', data: [1] })).toEqual([1]);
  });
  it('galat modul lama tanpa code menjadi GENERAL_ERROR', () => {
    try { unwrap('grades.list', { success: false, message: 'Akses ditolak' }); } catch (e) {
      expect(e).toBeInstanceOf(ApiError);
      expect((e as ApiError).code).toBe('GENERAL_ERROR');
      expect((e as ApiError).message).toBe('Akses ditolak');
      return;
    }
    throw new Error('harus melempar');
  });
  it('meneruskan code backend', () => {
    expect(() => unwrap('me', { success: false, message: 'x', code: 'SESSION_EXPIRED' })).toThrowError(expect.objectContaining({ code: 'SESSION_EXPIRED' }));
  });
});

describe('navigasi berdasarkan my_permissions', () => {
  it('ADMIN_KEUANGAN hanya melihat Dashboard, Keuangan, dan Intelligence Keuangan', () => {
    const menus = ['TAGIHAN', 'PEMBAYARAN', 'KAS', 'JURNAL', 'INVOICE', 'KWITANSI', 'REKENING', 'PENGELUARAN', 'DAFTAR_AKUN', 'LAPORAN_KEUANGAN'].map((k) => m(k));
    const groups = visibleStaffNav('ADMIN_KEUANGAN', menus).map((g) => g.key);
    expect(groups).toEqual(['dashboard', 'keuangan', 'intelligence']);
    const intel = visibleStaffNav('ADMIN_KEUANGAN', menus).find((g) => g.key === 'intelligence')!;
    expect(intel.items.map((i) => i.key)).toEqual(['intel-keuangan']);
  });
  it('menu dengan izin lihat=false tidak tampil', () => {
    const item = STAFF_NAV.flatMap((g) => g.items).find((i) => i.menu === 'SISWA')!;
    expect(canSee(item, 'ADMIN', [m('SISWA', false)])).toBe(false);
  });
  it('AI Engine dan Pendaftaran akun hanya untuk SUPERADMIN', () => {
    const keys = (r: 'ADMIN' | 'SUPERADMIN') => visibleStaffNav(r, []).flatMap((g) => g.items).map((i) => i.key);
    expect(keys('ADMIN')).not.toContain('ai');
    expect(keys('SUPERADMIN')).toEqual(expect.arrayContaining(['ai', 'pendaftaran']));
  });
  it('portal orang tua sesuai menu; label profil siswa berbeda', () => {
    const ortu = visiblePortalNav('ORANG_TUA', [m('SISWA'), m('TAGIHAN'), m('ABS_RIWAYAT_SAYA')]).map((i) => i.label);
    expect(ortu).toEqual(['Profil Anak', 'Absensi', 'Tagihan']);
    expect(visiblePortalNav('SISWA', [m('SISWA')])[0]!.label).toBe('Profil Saya');
  });
});

describe('pemeriksaan awal password', () => {
  const ctx = { email: 'ibu.rina@mail.com', username: 'rina', nama: 'Rina' };
  it('menolak yang lemah atau tidak cocok', () => {
    expect(checkPassword('abc12', 'abc12', 'lama1234', ctx)).toMatch(/minimal 8/);
    expect(checkPassword('abcdefgh', 'abcdefgh', 'lama1234', ctx)).toMatch(/huruf dan angka/);
    expect(checkPassword('lama1234', 'lama1234', 'lama1234', ctx)).toMatch(/berbeda/);
    expect(checkPassword('Rubefa2026', 'Rubefa2027', 'lama1234', ctx)).toMatch(/tidak sama/);
  });
  it('menerima password yang baik', () => {
    expect(checkPassword('Belajar2026', 'Belajar2026', 'lama1234', ctx)).toBe('');
  });
});

describe('format Indonesia', () => {
  it('rupiah, tanggal, jam Asia/Jakarta', () => {
    expect(formatRupiah(1250000)).toBe('Rp1.250.000');
    expect(formatTanggal('2026-12-09T03:00:00Z')).toBe('09 Desember 2026');
    expect(formatJam('2026-12-09T07:30:00Z')).toBe('14:30');
  });
});
