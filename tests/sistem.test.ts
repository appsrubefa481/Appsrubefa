import { describe, it, expect } from 'vitest';
import { validasiSetuju } from '@/pages/admin/AccountAdminPage';
import { validasiKunci } from '@/pages/admin/AiSettingsPage';
import { pesanAkun } from '@/services/parentService';

describe('pendaftaran & akun (sejalan pwValidasiTerkait_)', () => {
  it('validasi persetujuan', () => {
    expect(validasiSetuju('', '')).toMatch(/role/);
    expect(validasiSetuju('SUPERADMIN', '')).toMatch(/role/);
    expect(validasiSetuju('SISWA', '')).toMatch(/wajib/);
    expect(validasiSetuju('SISWA', 'SIS-1')).toBe('');
    expect(validasiSetuju('ORANG_TUA', '')).toBe('');
    expect(validasiSetuju('ADMIN', 'X')).toMatch(/tidak dihubungkan/);
  });
  it('pesan reset memakai kata password sementara', () => {
    const t = pesanAkun('Budi', { username: 'budi', password_awal: 'X' }, 'https://a', 'RESET');
    expect(t).toMatch(/direset/); expect(t).toMatch(/Password sementara: X/);
  });
});
describe('pengaturan AI (sejalan pa19ValidasiKunci_)', () => {
  it('validasi kunci', () => {
    expect(validasiKunci('AIzaSyContohKunciPalsu_1234567890')).toBe('');
    expect(validasiKunci('  gsk_abcdefghijklmnopqrstuvwxyz  ')).toBe('');
    expect(validasiKunci('pendek')).toMatch(/Panjang/);
    expect(validasiKunci('gsk_abcdefghij klmnopqrstuvwxyz')).toMatch(/spasi/);
  });
});
