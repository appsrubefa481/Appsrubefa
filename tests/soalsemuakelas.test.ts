import { describe, expect, it } from 'vitest';
import { urutKelas } from '@/pages/admin/AssessmentPages2';
import { soalTerbitSemua } from '@/pages/admin/TkaFormulir';

describe('paket boleh mengambil soal dari semua kelas satu jenjang', () => {
  it('daftar kelas unik, urut angka, kosong di akhir', () => {
    expect(urutKelas(['6', '4', '', '5', '4', '10'])).toEqual(['4', '5', '6', '10', '']);
  });
  it('soal TKA terbit diambil semua halaman (tidak terpotong 50)', async () => {
    const semua = Array.from({ length: 123 }, (_, i) => ({ soal_id: 'S' + i, kode_soal: 'K' + i, pertanyaan_ringkas: 'p', tingkat_kesulitan: 'SEDANG' }));
    const minta: number[] = [];
    const ambil = (async (_a: string, p: Record<string, unknown>) => { const pg = Number(p.page); minta.push(pg); return { items: semua.slice((pg - 1) * 50, pg * 50), total: semua.length }; }) as never;
    const r = await soalTerbitSemua('JJG-001', 'MPL-001', ambil);
    expect(r.items.length).toBe(123);
    expect(minta).toEqual([1, 2, 3]);
  });
});
