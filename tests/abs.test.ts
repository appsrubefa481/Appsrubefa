import { describe, it, expect } from 'vitest';
import { itemBerubah, potong } from '@/services/absService';

describe('absensi', () => {
  it('potong per 40 item', () => {
    expect(potong(Array.from({ length: 85 }, (_, i) => i), 40).map((x) => x.length)).toEqual([40, 40, 5]);
    expect(potong([], 40)).toEqual([]);
  });
  it('hanya status yang berubah dikirim', () => {
    const p = [{ peserta_id: 'A', siswa_id: '1', status_absensi: 'BELUM DIABSEN' }, { peserta_id: 'B', siswa_id: '2', status_absensi: 'HADIR' }, { peserta_id: 'C', siswa_id: '3', status_absensi: 'IZIN' }];
    expect(itemBerubah(p, { A: 'HADIR', B: 'HADIR', C: 'SAKIT' })).toEqual([{ peserta_id: 'A', status: 'HADIR' }, { peserta_id: 'C', status: 'SAKIT' }]);
  });
});
