import { describe, it, expect } from 'vitest';
import { rupiahBulat, totalRincian, validasiRincian } from '@/services/financeCrud';
import { bisaDibayar, validasiBayar, validasiRekening, validasiTagihan } from '@/pages/admin/FinancePages';
import type { TagihanLengkap } from '@/services/financeCrud';

const r = (o: Partial<{ kategori_pendapatan: string; deskripsi: string; jumlah: string; harga_satuan: string; diskon: string }> = {}) => ({ kategori_pendapatan: 'SPP', deskripsi: 'SPP Des', jumlah: '1', harga_satuan: '350000', diskon: '0', ...o });
const tg = (o: Partial<TagihanLengkap> = {}) => ({ tagihan_id: 'T1', nomor_tagihan: 'INV/1', siswa_id: 'S1', total_tagihan: 350000, sisa_tagihan: 350000, status_tagihan: 'BELUM_BAYAR', ...o }) as TagihanLengkap;

describe('rincian tagihan (sejalan createTagihan)', () => {
  it('rupiah bulat menerima titik ribuan', () => { expect(rupiahBulat('350.000')).toBe(350000); expect(rupiahBulat('12,5')).toBe(12.5); });
  it('validasi rincian', () => {
    expect(validasiRincian([])).toMatch(/Minimal/);
    expect(validasiRincian([r()])).toBe('');
    expect(validasiRincian([r({ kategori_pendapatan: 'X' })])).toMatch(/Kategori/);
    expect(validasiRincian([r({ deskripsi: ' ' })])).toMatch(/Deskripsi/);
    expect(validasiRincian([r({ jumlah: '0' })])).toMatch(/bulat/);
    expect(validasiRincian([r({ harga_satuan: '1000,5' })])).toMatch(/bulat/);
    expect(validasiRincian([r({ diskon: '400000' })])).toMatch(/melebihi/);
  });
  it('total = Σ jumlah×harga − diskon', () => { expect(totalRincian([r({ jumlah: '2', diskon: '50.000' }), r({ harga_satuan: '100000' })])).toBe(750000); });
  it('validasi tagihan', () => {
    const f = { siswa_id: 'S1', kelas_id: 'K1', periode_tagihan: '2026-12', tanggal_jatuh_tempo: '2026-12-10', catatan: '', rincian: [r()] };
    expect(validasiTagihan(f)).toBe('');
    expect(validasiTagihan({ ...f, kelas_id: '' })).toMatch(/kelas/);
    expect(validasiTagihan({ ...f, tanggal_jatuh_tempo: '' })).toMatch(/jatuh tempo/);
  });
});

describe('pembayaran (sejalan createPembayaran)', () => {
  const f = { tagihan_id: 'T1', nominal: '100.000', metode: 'TUNAI' as const, rekening: '', tanggal: '2026-12-09', referensi: '', catatan: '' };
  it('bisa dibayar', () => {
    expect(bisaDibayar(tg())).toBe(true);
    expect(bisaDibayar(tg({ sisa_tagihan: 0, status_tagihan: 'LUNAS' }))).toBe(false);
    expect(bisaDibayar(tg({ status_tagihan: 'DIBATALKAN' }))).toBe(false);
  });
  it('validasi', () => {
    expect(validasiBayar(f, tg())).toBe('');
    expect(validasiBayar(f, undefined)).toMatch(/Pilih tagihan/);
    expect(validasiBayar({ ...f, nominal: '400000' }, tg())).toMatch(/melebihi/);
    expect(validasiBayar({ ...f, nominal: '0' }, tg())).toMatch(/lebih dari 0/);
    expect(validasiBayar({ ...f, metode: 'TRANSFER' }, tg())).toMatch(/rekening/);
    expect(validasiBayar({ ...f, metode: 'TRANSFER', rekening: 'REK-001' }, tg())).toBe('');
  });
});

describe('rekening (sejalan Rekening.gs)', () => {
  const f = { nama_bank: 'BCA', nomor_rekening: '123', atas_nama: 'RUBEFA', cabang: '', jenis_pembayaran: 'BANK', tampilkan_di_invoice: 'TRUE', urutan: '1', catatan: '' };
  it('validasi', () => {
    expect(validasiRekening(f)).toBe('');
    expect(validasiRekening({ ...f, atas_nama: '' })).toMatch(/pemilik/);
    expect(validasiRekening({ ...f, jenis_pembayaran: 'X' })).toMatch(/Jenis/);
    expect(validasiRekening({ ...f, urutan: '0' })).toMatch(/Urutan/);
  });
});

import { rekeningAkunKas, rekeningUntuk, validasiMutasi, validasiPengeluaran, validasiTransfer } from '@/pages/admin/FinancePages2';
const rek = [
  { rekening_id: 'R1', nama_bank: 'BCA', nomor_rekening: '1', jenis_pembayaran: 'BANK', status_aktif: true },
  { rekening_id: 'R2', nama_bank: 'Bank Mandiri', nomor_rekening: '2', jenis_pembayaran: 'BANK', status_aktif: 'TRUE' },
  { rekening_id: 'R3', nama_bank: 'QRIS', nomor_rekening: '3', jenis_pembayaran: 'QRIS', status_aktif: true },
  { rekening_id: 'R4', nama_bank: 'BCA lama', nomor_rekening: '4', jenis_pembayaran: 'BANK', status_aktif: false },
];
describe('pengeluaran & kas (sejalan Pengeluaran.gs, Kas.gs)', () => {
  it('rekening sesuai metode', () => {
    expect(rekeningUntuk(rek, 'TUNAI')).toEqual([]);
    expect(rekeningUntuk(rek, 'TRANSFER').map((r) => r.rekening_id)).toEqual(['R1', 'R2']);
    expect(rekeningUntuk(rek, 'QRIS').map((r) => r.rekening_id)).toEqual(['R3']);
  });
  it('rekening sesuai akun kas bank', () => {
    expect(rekeningAkunKas(rek, 'KAS-RUBEFA')).toEqual([]);
    expect(rekeningAkunKas(rek, 'BANK-BCA').map((r) => r.rekening_id)).toEqual(['R1']);
    expect(rekeningAkunKas(rek, 'BANK-MANDIRI').map((r) => r.rekening_id)).toEqual(['R2']);
  });
  it('validasi pengeluaran', () => {
    const f = { tanggal_pengeluaran: '2026-12-09', kategori_pengeluaran: 'ATK', deskripsi: 'Kertas', nominal_pengeluaran: '50.000', metode_pembayaran: 'TUNAI', sumber_dana: 'KAS-RUBEFA-1', rekening_id: '', catatan: '' };
    expect(validasiPengeluaran(f)).toBe('');
    expect(validasiPengeluaran({ ...f, deskripsi: '' })).toMatch(/Deskripsi/);
    expect(validasiPengeluaran({ ...f, nominal_pengeluaran: '0' })).toMatch(/Nominal/);
    expect(validasiPengeluaran({ ...f, metode_pembayaran: 'QRIS' })).toMatch(/rekening/);
    expect(validasiPengeluaran({ ...f, sumber_dana: 'X' })).toMatch(/Sumber/);
  });
  it('validasi mutasi & transfer', () => {
    const m = { jenis_mutasi: 'PEMASUKAN', akun_kas: 'KAS-RUBEFA', rekening_id: '', nominal: '10000', kategori_mutasi: 'LAINNYA', keterangan: 'Donasi', tanggal_transaksi: '2026-12-09' };
    expect(validasiMutasi(m)).toBe('');
    expect(validasiMutasi({ ...m, akun_kas: 'BANK-BCA' })).toMatch(/Rekening/);
    expect(validasiMutasi({ ...m, keterangan: ' ' })).toMatch(/Keterangan/);
    const t = { akun_asal: 'KAS-RUBEFA', rekening_asal: '', akun_tujuan: 'BANK-BCA', rekening_tujuan: 'R1', nominal: '1000000', keterangan: '', tanggal_transaksi: '2026-12-09' };
    expect(validasiTransfer(t)).toBe('');
    expect(validasiTransfer({ ...t, akun_tujuan: 'KAS-RUBEFA' })).toMatch(/sama/);
    expect(validasiTransfer({ ...t, rekening_tujuan: '' })).toMatch(/tujuan/);
  });
});
