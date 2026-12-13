import { describe, it, expect } from 'vitest';
import { artiNomorInduk } from '@/services/studentService';

describe('nomor induk otomatis (Batch 25b)', () => {
  it('menjelaskan TTTTBB + urut', () => {
    expect(artiNomorInduk('202612001')).toBe('masuk Desember 2026, urutan ke-1');
    expect(artiNomorInduk('2027011000')).toBe('masuk Januari 2027, urutan ke-1000');
  });
  it('format lain tidak dijelaskan', () => {
    expect(artiNomorInduk('NIS-01')).toBe('');
    expect(artiNomorInduk('202613001')).toBe('');
    expect(artiNomorInduk('')).toBe('');
    expect(artiNomorInduk(undefined)).toBe('');
  });
});
