import { describe, it, expect } from 'vitest';
import { angkaLencana, sumberNotifikasi } from '@/utils/notifikasi';

describe('lonceng notifikasi', () => {
  it('sumber mengikuti hak akses backend', () => {
    expect(sumberNotifikasi('SUPERADMIN')).toEqual({ akun: true, siswa: true });
    expect(sumberNotifikasi('ADMIN')).toEqual({ akun: false, siswa: true });
    for (const r of ['ADMIN_KEUANGAN', 'PENGAJAR', undefined] as const) expect(sumberNotifikasi(r)).toEqual({ akun: false, siswa: false });
  });
  it('lencana', () => {
    expect([0, 3, 99, 120].map(angkaLencana)).toEqual(['', '3', '99', '99+']);
  });
});
