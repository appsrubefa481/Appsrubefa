import { describe, it, expect } from 'vitest';
import { angkaLencana, perluCadangan, sumberNotifikasi, tujuanNotifikasi, waktuLalu } from '@/utils/notifikasi';

describe('lonceng notifikasi', () => {
  it('sumber mengikuti hak akses backend', () => {
    expect(sumberNotifikasi('SUPERADMIN')).toEqual({ akun: true, siswa: true });
    expect(sumberNotifikasi('ADMIN')).toEqual({ akun: false, siswa: true });
    for (const r of ['ADMIN_KEUANGAN', 'PENGAJAR', undefined] as const) expect(sumberNotifikasi(r)).toEqual({ akun: false, siswa: false });
  });
  it('lencana', () => {
    expect([0, 3, 99, 120].map(angkaLencana)).toEqual(['', '3', '99', '99+']);
  });
  it('tujuan, cadangan, waktu', () => {
    expect(tujuanNotifikasi('PENDAFTARAN_SISWA')).toBe('/data/pendaftaran-siswa');
    expect(tujuanNotifikasi('LOGIN_PERTAMA')).toBe('/sistem/akun');
    expect(perluCadangan('ACTION_NOT_FOUND')).toBe(true);
    expect(perluCadangan('INTERNAL_ERROR')).toBe(false);
    const t = Date.parse('2026-12-25T10:00:00Z');
    expect([0, 5, 180, 4320].map((m) => waktuLalu(new Date(t - m * 60_000).toISOString(), t))).toEqual(['baru saja', '5 menit lalu', '3 jam lalu', '3 hari lalu']);
  });
});
