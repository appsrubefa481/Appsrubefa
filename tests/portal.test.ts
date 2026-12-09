import { describe, it, expect } from 'vitest';
import { namaKelasDariSesi, validasiBukti } from '@/pages/parent/PortalPages';
import type { TagihanLengkap } from '@/services/financeCrud';

describe('portal', () => {
  it('nama kelas jadwal dari sesi (hari + jam)', () => {
    const sesi = [{ tanggal: '2026-12-07', jam_mulai: '08:00', nama_kelas: 'AHE A' }, { tanggal: '2026-12-08', jam_mulai: '10:00', nama_kelas: 'PRISMA' }];
    expect(namaKelasDariSesi({ hari: 'SENIN', jam_mulai: '08:00' }, sesi)).toBe('AHE A');
    expect(namaKelasDariSesi({ hari: 'selasa', jam_mulai: '10:00' }, sesi)).toBe('PRISMA');
    expect(namaKelasDariSesi({ hari: 'RABU', jam_mulai: '08:00' }, sesi)).toBe('');
  });
  it('validasi kirim bukti (sejalan ungKirimBukti_)', () => {
    const t = { tagihan_id: 'T', nomor_tagihan: 'I', siswa_id: 'S', total_tagihan: 350000, sisa_tagihan: 250000, status_tagihan: 'DIBAYAR_SEBAGIAN' } as TagihanLengkap;
    const f = { nominal: '250.000', rekening: 'R1', tanggal: '2026-01-02', referensi: '', catatan: '' };
    const jpg = new File(['x'], 'b.jpg', { type: 'image/jpeg' });
    expect(validasiBukti(f, t, jpg)).toBe('');
    expect(validasiBukti({ ...f, nominal: '300000' }, t, jpg)).toMatch(/melebihi/);
    expect(validasiBukti({ ...f, rekening: '' }, t, jpg)).toMatch(/rekening/);
    expect(validasiBukti({ ...f, tanggal: '2999-01-01' }, t, jpg)).toMatch(/masa depan/);
    expect(validasiBukti(f, t, null)).toMatch(/Lampirkan/);
    expect(validasiBukti(f, t, new File(['x'], 'b.gif'))).toMatch(/Jenis/);
  });
});
