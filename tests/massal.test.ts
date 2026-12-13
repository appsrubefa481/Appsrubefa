import { describe, it, expect, vi, beforeEach } from 'vitest';
import { jumlahBerubah, kalimatHasil, rincianPratinjau, prosesSampaiSelesai, type Pratinjau } from '@/services/bankMassalService';
import { toggleSatu, toggleSemua } from '@/components/shared/BulkActions';
import * as api from '@/services/apiClient';

const P = (x: Partial<Pratinjau>): Pratinjau => ({ aksi: 'HAPUS', cakupan: 'TERPILIH', jumlah_cocok: 0, akan_dihapus: 0, akan_diarsipkan: 0, akan_diterbitkan: 0, dilewati: [], maks_per_proses: 200, ...x });

describe('ringkasan aksi massal', () => {
  it('rincian hapus menjelaskan yang diarsipkan dan dilewati', () => {
    const b = rincianPratinjau(P({ jumlah_cocok: 5, akan_dihapus: 2, akan_diarsipkan: 2, dilewati: [{ alasan: 'Sudah diarsipkan', jumlah: 1 }] }));
    expect(b[0]).toContain('2 soal akan dihapus permanen');
    expect(b[1]).toContain('tidak dihapus permanen');
    expect(b[2]).toBe('1 soal dilewati: Sudah diarsipkan');
    expect(jumlahBerubah(P({ akan_dihapus: 2, akan_diarsipkan: 2 }))).toBe(4);
  });
  it('kalimat hasil', () => {
    expect(kalimatHasil({ diterbitkan: 3, diarsipkan: 0, dihapus: 1, dilewati: [{ alasan: 'x', jumlah: 2 }] })).toBe('Selesai: 3 diterbitkan, 1 dihapus permanen, 2 dilewati.');
    expect(kalimatHasil({ diterbitkan: 0, diarsipkan: 0, dihapus: 0, dilewati: [] })).toBe('Tidak ada soal yang berubah.');
  });
});

describe('pilihan baris', () => {
  it('pilih semua di halaman lalu batalkan', () => {
    let s = toggleSemua(['a', 'b'], new Set(['z']));
    expect([...s].sort()).toEqual(['a', 'b', 'z']);
    s = toggleSemua(['a', 'b'], s);
    expect([...s]).toEqual(['z']);
    expect([...toggleSatu('a', toggleSatu('a', new Set()))]).toEqual([]);
  });
});

describe('proses berulang sampai sisa habis', () => {
  beforeEach(() => vi.restoreAllMocks());
  it('melanjutkan saat sisa > 0 dan menjumlahkan', async () => {
    const spy = vi.spyOn(api, 'call')
      .mockResolvedValueOnce({ diterbitkan: 200, diarsipkan: 0, dihapus: 0, dilewati: [{ alasan: 'Belum disetujui', jumlah: 3 }], sisa: 50 })
      .mockResolvedValueOnce({ diterbitkan: 50, diarsipkan: 0, dihapus: 0, dilewati: [], sisa: 0 });
    const h = await prosesSampaiSelesai('asm', { aksi: 'TERBITKAN', cakupan: 'SEMUA', filter: {} });
    expect(spy).toHaveBeenCalledTimes(2);
    expect(spy.mock.calls[0]![0]).toBe('asm.questions.bulk.process');
    expect(h).toMatchObject({ diterbitkan: 250, sisa: 0, dilewati: [{ alasan: 'Belum disetujui', jumlah: 3 }] });
  });
  it('berhenti bila satu putaran tidak mengubah apa pun', async () => {
    const spy = vi.spyOn(api, 'call').mockResolvedValue({ diterbitkan: 0, diarsipkan: 0, dihapus: 0, dilewati: [], sisa: 10 });
    const h = await prosesSampaiSelesai('tka', { aksi: 'HAPUS', cakupan: 'SEMUA', filter: {} });
    expect(spy).toHaveBeenCalledTimes(1);
    expect(h.sisa).toBe(10);
  });
});

import { aksiTka } from '@/pages/admin/TkaAdminPages';
import { adaAiBelumDitinjau, ALASAN_AI } from '@/services/bankMassalService';
describe('terbit langsung superadmin (Batch 26b-2)', () => {
  it('tombol Terbitkan TKA: superadmin dari draf/divalidasi/ditinjau; admin tetap dari disetujui', () => {
    expect(aksiTka('DRAFT', true, true)).toContain('publish');
    expect(aksiTka('DITINJAU', true, true)).toContain('publish');
    expect(aksiTka('DITOLAK', true, true)).not.toContain('publish');
    expect(aksiTka('DRAFT', true, false)).not.toContain('publish');
    expect(aksiTka('DISETUJUI', true, false)).toContain('publish');
  });
  it('mendeteksi soal AI yang belum dinyatakan ditinjau', () => {
    expect(adaAiBelumDitinjau({ dilewati: [{ alasan: ALASAN_AI, jumlah: 2 }] })).toBe(true);
    expect(adaAiBelumDitinjau({ dilewati: [{ alasan: 'Sudah terbit', jumlah: 1 }] })).toBe(false);
  });
});
