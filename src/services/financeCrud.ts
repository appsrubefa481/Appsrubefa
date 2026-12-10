import { call, callEnvelope } from './apiClient';
import type { Pembayaran, Tagihan } from '@/types/entities';

/**
 * Keuangan – sesuai Tagihan.gs, DetailTagihan.gs, Pembayaran.gs, Rekening.gs, Pengeluaran.gs, Kas.gs, Jurnal.gs, LaporanJurnal.gs.
 *  Tagihan: invoices.create HANYA ADMIN_KEUANGAN; { data: { siswa_id, kelas_id, periode_tagihan, tanggal_jatuh_tempo, catatan?,
 *           detail_tagihan:[{ kategori_pendapatan, program_id?, deskripsi, jumlah (bulat>0), harga_satuan (bulat≥0), diskon (bulat≥0 ≤ bruto) }] } }
 *           Tagihan langsung dijurnal (akrual); setelah itu TIDAK bisa diubah/dibatalkan (backend menunggu jurnal pembalik).
 *           invoices.details.get { id } → rincian.
 *  Pembayaran: payments.create { data: { tagihan_id, siswa_id, nominal_pembayaran (bulat>0), metode_pembayaran TUNAI|TRANSFER,
 *           rekening_tujuan (wajib TRANSFER; rekening BANK BCA/Mandiri aktif), tanggal_pembayaran, catatan?, petugas_penerima?,
 *           lokasi_penerimaan?, referensi_transfer? } } → MENUNGGU. payments.verify { id } (izin verifikasi) → DITERIMA
 *           (mutasi kas + jurnal + kwitansi). payments.reject { id, alasan }. payments.proof.get { pembayaran_id }.
 *  Rekening: bank_accounts.* { nama_bank, nomor_rekening, atas_nama, cabang, jenis_pembayaran BANK|QRIS|E_WALLET|LAINNYA,
 *           status_aktif, tampilkan_di_invoice, urutan, catatan }.
 *  Pengeluaran: expenses.create/update { tanggal_pengeluaran, kategori_pengeluaran, deskripsi, nominal_pengeluaran, metode_pembayaran,
 *           sumber_dana, rekening_id?, catatan? } → DRAFT; expenses.approve → DISETUJUI (kas + jurnal); expenses.deactivate → DIBATALKAN.
 *  Kas: cash.balance (data[] + total_saldo), cash.history {filters}, cash.create { jenis_mutasi PEMASUKAN|PENGELUARAN, akun_kas,
 *           nominal, kategori_mutasi, keterangan, tanggal_transaksi }, cash.transfer { akun_asal, akun_tujuan, nominal, keterangan },
 *           cash.cancel { id, alasan }. ADMIN & ADMIN_KEUANGAN.
 *  Laporan: reports.jurnal.trial_balance|income|balance|ledger { dari?, sampai?, akun_id|kode_akun } – SUPERADMIN & ADMIN_KEUANGAN.
 */
export const KATEGORI_PENDAPATAN = ['SPP', 'PENDAFTARAN', 'PENJUALAN_BUKU', 'TRYOUT', 'EKSTRA', 'LAINNYA'] as const;
export const JENIS_REKENING = ['BANK', 'QRIS', 'E_WALLET', 'LAINNYA'] as const;
export const KATEGORI_PENGELUARAN = ['GAJI', 'OPERASIONAL', 'ATK', 'SEWA', 'PEMBELIAN', 'PEMASARAN', 'LAINNYA'] as const;
export const METODE_PENGELUARAN = ['TUNAI', 'TRANSFER', 'QRIS'] as const;
/** Batch 20a: kas tunai hanya KAS-RUBEFA. Data lama KAS-RUBEFA-1/2 dibaca sebagai KAS-RUBEFA (sama dengan backend). */
export const SUMBER_DANA = ['KAS-RUBEFA', 'BANK-BCA', 'BANK-MANDIRI'] as const;
export const normalSumberDana = (v: unknown) => { const s = String(v ?? '').trim().toUpperCase(); return s === 'KAS-RUBEFA-1' || s === 'KAS-RUBEFA-2' ? 'KAS-RUBEFA' : s; };
export const AKUN_KAS = ['KAS-RUBEFA', 'BANK-BCA', 'BANK-MANDIRI'] as const;

export interface TagihanLengkap extends Tagihan { kelas_id?: string; nominal_tagihan?: unknown; potongan?: unknown; catatan?: string }
export interface DetailTagihanBaris { kategori_pendapatan: string; program_id?: string; deskripsi: string; jumlah: number; harga_satuan: number; diskon: number; subtotal?: number }
export interface PembayaranLengkap extends Pembayaran { rekening_tujuan?: string; bukti_pembayaran_url?: string; catatan?: string; diverifikasi_oleh?: string; tanggal_verifikasi?: unknown; referensi_transfer?: string; petugas_penerima?: string }
export interface Rekening { rekening_id: string; nama_bank: string; nomor_rekening: string; atas_nama?: string; cabang?: string; jenis_pembayaran?: string; status_aktif?: unknown; tampilkan_di_invoice?: unknown; urutan?: unknown; catatan?: string }
export interface Pengeluaran { pengeluaran_id: string; nomor_transaksi?: string; tanggal_pengeluaran?: unknown; kategori_pengeluaran?: string; deskripsi?: string; nominal_pengeluaran?: unknown; metode_pembayaran?: string; sumber_dana?: string; rekening_id?: string; bukti_pengeluaran_url?: string; dicatat_oleh?: string; status_pengeluaran?: string; catatan?: string }
export interface MutasiKas { mutasi_id: string; nomor_mutasi?: string; tanggal_transaksi?: unknown; jenis_mutasi?: string; kategori_mutasi?: string; akun_kas?: string; nominal?: unknown; sumber_transaksi?: string; keterangan?: string; status_mutasi?: string }
export interface Akun { akun_id: string; kode_akun: string; nama_akun: string; kelompok_akun?: string; subkelompok?: string; saldo_normal?: string; kategori_laporan?: string; dapat_diposting?: unknown; status_aktif?: unknown; keterangan?: string }

const arr = <T,>(v: unknown): T[] => (Array.isArray(v) ? (v as T[]) : Array.isArray((v as { items?: unknown })?.items) ? ((v as { items: T[] }).items) : []);

export const invoiceCrud = {
  list: async () => arr<TagihanLengkap>(await call<unknown>('invoices.list')),
  create: (data: Record<string, unknown>) => call<{ tagihan_id: string; nomor_tagihan?: string }>('invoices.create', { data }),
  details: async (id: string) => { const d = await call<unknown>('invoices.details.get', { id }); return arr<DetailTagihanBaris>(Array.isArray(d) ? d : (d as { detail_tagihan?: unknown; details?: unknown })?.detail_tagihan ?? (d as { details?: unknown })?.details); },
  cancel: (id: string) => call<unknown>('invoices.deactivate', { id }),
  /** Batch 20b: PDF invoice dibuat langsung oleh backend (admin & portal untuk tagihan anak sendiri). */
  pdf: (id: string) => call<{ nama: string; mime: string; base64: string; nomor_tagihan: string }>('invoices.pdf', { id }),
  /** Batch 20b: ubah tagihan; bila sudah dijurnal backend mencatat jurnal koreksi selisih (alasan wajib). */
  revise: (id: string, data: Record<string, unknown>, alasan: string) => call<{ tagihan_id: string; jurnal_koreksi?: string | boolean | null }>('invoices.revise', { id, data, alasan }),
  /** Batch 20b: batalkan tagihan; bila sudah dijurnal backend mencatat jurnal pembalik (alasan wajib). */
  batal: (id: string, alasan: string) => call<{ tagihan_id: string; jurnal_pembalik?: string | boolean | null }>('invoices.cancel', { id, alasan }),
};
export const paymentCrud = {
  list: async () => arr<PembayaranLengkap>(await call<unknown>('payments.list')),
  create: (data: Record<string, unknown>) => call<{ pembayaran_id: string }>('payments.create', { data }),
  verify: (id: string) => call<{ nomor_kwitansi?: string }>('payments.verify', { id }),
  reject: (id: string, alasan: string) => call<unknown>('payments.reject', { id, alasan }),
  proof: (pembayaran_id: string) => call<{ jenis: string; url?: string; nama?: string; mime?: string; base64?: string }>('payments.proof.get', { pembayaran_id }),
};
export const rekeningCrud = {
  list: async () => arr<Rekening>(await call<unknown>('bank_accounts.list')),
  create: (data: Record<string, unknown>) => call<unknown>('bank_accounts.create', { data }),
  update: (id: string, data: Record<string, unknown>) => call<unknown>('bank_accounts.update', { id, data }),
  deactivate: (id: string) => call<unknown>('bank_accounts.deactivate', { id }),
};
export const expenseCrud = {
  list: async () => arr<Pengeluaran>(await call<unknown>('expenses.list')),
  create: (data: Record<string, unknown>) => call<{ pengeluaran_id: string }>('expenses.create', { data }),
  update: (id: string, data: Record<string, unknown>) => call<unknown>('expenses.update', { id, data }),
  approve: (id: string) => call<unknown>('expenses.approve', { id }),
  cancel: (id: string) => call<unknown>('expenses.deactivate', { id }),
  proof: (pengeluaran_id: string) => call<{ jenis: string; url?: string; nama?: string; mime?: string; base64?: string }>('expenses.proof.get', { pengeluaran_id }),
  upload: (pengeluaran_id: string, file_base64: string, file_nama: string) => call<unknown>('expenses.proof.upload', { pengeluaran_id, file_base64, file_nama }),
};
export const kasCrud = {
  balance: async () => { const e = await callEnvelope<unknown>('cash.balance'); return { akun: arr<{ akun_kas: string; nama_akun?: string; saldo_awal?: number; pemasukan?: number; pengeluaran?: number; saldo_akhir?: number }>(e.data), total: Number(e.total_saldo) || 0 }; },
  history: async (filters: Record<string, string> = {}) => arr<MutasiKas>(await call<unknown>('cash.history', { filters })),
  create: (data: Record<string, unknown>) => call<unknown>('cash.create', { data }),
  transfer: (data: Record<string, unknown>) => call<unknown>('cash.transfer', { data }),
  cancel: (id: string, alasan: string) => call<unknown>('cash.cancel', { id, alasan }),
};
export const ledgerService = {
  accounts: async () => arr<Akun>(await call<unknown>('accounts.list', { filters: {} })).filter((a) => a && a.kode_akun),
  journals: async (filters: Record<string, string> = {}) => arr<Record<string, unknown>>(await call<unknown>('journals.list', { filters })),
  report: <T,>(jenis: 'trial_balance' | 'income' | 'balance' | 'ledger', p: Record<string, string>) => call<T>(`reports.jurnal.${jenis}`, p),
};

/* ---------- murni ---------- */
export const rupiahBulat = (v: string) => Number(String(v).replace(/[.\s]/g, '').replace(',', '.'));
/** Validasi rincian tagihan sejalan createTagihan (bulat, jumlah>0, harga≥0, 0≤diskon≤bruto). */
export function validasiRincian(r: { kategori_pendapatan: string; deskripsi: string; jumlah: string; harga_satuan: string; diskon: string }[]): string {
  if (!r.length) return 'Minimal satu rincian.';
  for (let i = 0; i < r.length; i++) {
    const x = r[i], n = i + 1;
    if (!(KATEGORI_PENDAPATAN as readonly string[]).includes(x.kategori_pendapatan)) return `Kategori rincian ke-${n} tidak valid.`;
    if (!x.deskripsi.trim()) return `Deskripsi rincian ke-${n} wajib diisi.`;
    const j = rupiahBulat(x.jumlah), h = rupiahBulat(x.harga_satuan), d = rupiahBulat(x.diskon || '0');
    if (!Number.isSafeInteger(j) || j <= 0 || !Number.isSafeInteger(h) || h < 0 || !Number.isSafeInteger(d) || d < 0) return `Jumlah, harga, atau diskon rincian ke-${n} harus angka bulat.`;
    if (d > j * h) return `Diskon rincian ke-${n} melebihi nilai bruto.`;
  }
  return '';
}
export function totalRincian(r: { jumlah: string; harga_satuan: string; diskon: string }[]): number {
  return r.reduce((t, x) => { const j = rupiahBulat(x.jumlah), h = rupiahBulat(x.harga_satuan), d = rupiahBulat(x.diskon || '0'); return t + (Number.isFinite(j * h - d) ? j * h - d : 0); }, 0);
}
