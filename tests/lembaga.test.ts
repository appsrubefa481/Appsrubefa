import { describe, it, expect } from 'vitest';
import { logoDataUrl, NAMA_SISTEM, validasiLembaga } from '@/services/lembagaService';

describe('pengaturan lembaga (sejalan lmbValidasi_)', () => {
  const sah = { nama_lembaga: 'Rumah Belajar Fatihah', nama_brand: 'RUBEFA' };
  it('validasi', () => {
    expect(validasiLembaga(sah)).toBe('');
    expect(validasiLembaga({ ...sah, nama_lembaga: ' ' })).toMatch(/wajib/);
    expect(validasiLembaga({ ...sah, nama_brand: 'X'.repeat(31) }, { nama_brand: 30 })).toMatch(/maksimal 30/);
    expect(validasiLembaga({ ...sah, email_lembaga: 'salah' })).toMatch(/email/);
    expect(validasiLembaga({ ...sah, telepon: 'kantor' })).toMatch(/angka/);
    expect(validasiLembaga({ ...sah, website: 'javascript:alert(1)' })).toMatch(/situs/);
  });
  it('logo hanya gambar raster', () => {
    expect(logoDataUrl({ mime: 'image/png', base64: 'AAA' })).toBe('data:image/png;base64,AAA');
    expect(logoDataUrl({ mime: 'image/svg+xml', base64: 'AAA' })).toBe('');
    expect(logoDataUrl(null)).toBe('');
    expect(NAMA_SISTEM).toBe('RUBEFA SMART SYSTEM');
  });
});
