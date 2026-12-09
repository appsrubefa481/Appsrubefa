import { describe, it, expect } from 'vitest';
import { sectionTransform } from '@/services/dashboardServices';
import { kwitansiTersedia } from '@/pages/parent/PaymentsPage';
import { base64KeBlob } from '@/utils/download';
import type { Pembayaran } from '@/types/entities';

describe('bagian dashboard.summary diubah sama seperti panggilan terpisah', () => {
  it('list: array apa adanya, selain array menjadi []', () => {
    expect(sectionTransform.list({ data: [1, 2] })).toEqual([1, 2]);
    expect(sectionTransform.list({ data: null })).toEqual([]);
  });
  it('cash.balance: total_saldo diambil dari luar data', () => {
    expect(sectionTransform.cashBalance({ data: [{ saldo_akhir: 5 }], total_saldo: 5 })).toEqual({ akun: [{ saldo_akhir: 5 }], total_saldo: 5 });
  });
  it('abs.changes.list dan asm.exam.list dibuka dari objeknya', () => {
    expect(sectionTransform.pendingChanges({ data: { pengajuan: [{ log_id: 'L' }] } })).toHaveLength(1);
    expect(sectionTransform.exams({ data: { items: [] } })).toEqual([]);
    expect(sectionTransform.exams({})).toEqual([]);
  });
});

describe('unduh kwitansi', () => {
  const p = (o: Partial<Pembayaran>): Pembayaran => ({ pembayaran_id: 'P', tagihan_id: 'T', siswa_id: 'S', nominal_pembayaran: 1, status_verifikasi: 'DITERIMA', status_kwitansi: 'TERBIT', ...o });
  it('tombol hanya untuk DITERIMA + TERBIT', () => {
    expect(kwitansiTersedia(p({}))).toBe(true);
    expect(kwitansiTersedia(p({ status_verifikasi: 'MENUNGGU' }))).toBe(false);
    expect(kwitansiTersedia(p({ status_kwitansi: 'GAGAL' }))).toBe(false);
    expect(kwitansiTersedia(p({ status_kwitansi: undefined }))).toBe(false);
  });
  it('base64 menjadi Blob PDF dengan ukuran yang benar', async () => {
    const b = base64KeBlob(btoa('%PDF-1.4 uji'), 'application/pdf');
    expect(b.type).toBe('application/pdf');
    expect(b.size).toBe(12);
    expect(await b.text()).toBe('%PDF-1.4 uji');
  });
});
