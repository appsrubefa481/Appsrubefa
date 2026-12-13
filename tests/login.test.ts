import { describe, it, expect } from 'vitest';
import { adaGalat, cekIsianLogin, tujuanSetelahLogin } from '@/components/login/loginLogic';

describe('halaman login (Tahap 9a)', () => {
  it('validasi isian', () => {
    expect(cekIsianLogin('', '')).toEqual({ identifier: 'Masukkan email atau username.', password: 'Masukkan password.' });
    expect(cekIsianLogin('nama@', 'x').identifier).toContain('Format email');
    expect(adaGalat(cekIsianLogin('  admin.rubefa ', 'rahasia123'))).toBe(false);
    expect(adaGalat(cekIsianLogin('guru@rubefa.id', 'rahasia123'))).toBe(false);
    expect(cekIsianLogin('a'.repeat(121), 'x').identifier).toContain('terlalu panjang');
  });
  it('tujuan setelah login hanya rute internal', () => {
    expect(tujuanSetelahLogin('/keuangan/tagihan')).toBe('/keuangan/tagihan');
    expect(tujuanSetelahLogin('//evil.example')).toBe('/');
    expect(tujuanSetelahLogin('https://evil.example')).toBe('/');
    expect(tujuanSetelahLogin('/login')).toBe('/');
    expect(tujuanSetelahLogin(undefined)).toBe('/');
  });
});
