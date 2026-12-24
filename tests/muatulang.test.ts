import { describe, it, expect } from 'vitest';
import { bolehMuatUlang } from '@/lib/muatUlang';

describe('muat ulang otomatis setelah versi baru', () => {
  it('sekali per menit, tidak berputar', () => {
    expect(bolehMuatUlang(null, 1_000_000)).toBe(true);
    expect(bolehMuatUlang('999000', 1_000_000)).toBe(false);
    expect(bolehMuatUlang('900000', 1_000_000)).toBe(true);
    expect(bolehMuatUlang('rusak', 1_000_000)).toBe(true);
  });
});
