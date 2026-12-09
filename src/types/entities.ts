/**
 * Tipe baris data dari backend. Modul lama mengirim semua kolom sheet; di sini hanya kolom yang dipakai frontend
 * diberi tipe, sisanya tetap boleh ada (index signature).
 * Sumber kolom: laporan Tahap 1 bagian 7 dan file .gs terkait.
 */

type Extra = { [key: string]: unknown };

export interface Siswa extends Extra {
  siswa_id: string;
  nomor_induk?: string;
  nama_lengkap: string;
  jenjang?: string;
  kelas?: string;
  status_siswa?: string;
  foto_url?: string;
}

export interface Pengajar extends Extra {
  pengajar_id: string;
  nama_lengkap: string;
  status_pengajar?: string;
}

export interface Kelas extends Extra {
  kelas_id: string;
  nama_kelas: string;
  program_id?: string;
  pengajar_id?: string;
  status_kelas?: string;
}

export interface Jadwal extends Extra {
  jadwal_id: string;
  kelas_id: string;
  pengajar_id?: string;
  /** SENIN ... MINGGU */
  hari: string;
  jam_mulai: unknown;
  jam_selesai: unknown;
  ruang?: string;
  status_jadwal?: string;
}

/** Status tagihan dari Tagihan.gs. */
export type StatusTagihan = 'BELUM_BAYAR' | 'DIBAYAR_SEBAGIAN' | 'LUNAS' | 'TERLAMBAT' | 'DIBATALKAN';

export interface Tagihan extends Extra {
  tagihan_id: string;
  nomor_tagihan: string;
  siswa_id: string;
  periode_tagihan?: string;
  tanggal_terbit?: string;
  /** yyyy-MM-dd */
  tanggal_jatuh_tempo?: string;
  total_tagihan: number | string;
  total_terbayar?: number | string;
  sisa_tagihan: number | string;
  status_tagihan: StatusTagihan | string;
}

export interface Pembayaran extends Extra {
  pembayaran_id: string;
  nomor_transaksi?: string;
  tagihan_id: string;
  siswa_id: string;
  tanggal_pembayaran?: unknown;
  nominal_pembayaran: number | string;
  metode_pembayaran?: string;
  /** MENUNGGU | DITERIMA | DITOLAK */
  status_verifikasi: string;
  nomor_kwitansi?: string;
  /** TERBIT | GAGAL | kosong */
  status_kwitansi?: string;
  tanggal_kwitansi?: unknown;
}

/** payments.receipt.get (Batch 18a) */
export interface BerkasKwitansi {
  pembayaran_id: string;
  nomor_kwitansi: string;
  tanggal_kwitansi: string;
  nama: string;
  mime: string;
  ukuran: number;
  base64: string;
}

/** Satu bagian dashboard.summary: respons aksi aslinya (tanpa timestamp). */
export interface BagianRingkasan {
  success: boolean;
  data?: unknown;
  code?: string;
  message?: string;
  [key: string]: unknown;
}

/** dashboard.summary (Batch 18b) */
export interface RingkasanDashboard {
  role: string;
  tanggal: string;
  rentang: { dari: string; sampai: string };
  bagian: Record<string, BagianRingkasan>;
  durasi_ms: number;
}

export interface Pengumuman extends Extra {
  pengumuman_id: string;
  judul_pengumuman: string;
  isi_pengumuman: string;
  target_penerima?: string;
  tanggal_mulai?: unknown;
  tanggal_selesai?: unknown;
  status_pengumuman?: string;
}

export interface RingkasanAbsensi {
  total: number;
  HADIR: number;
  TERLAMBAT: number;
  IZIN: number;
  SAKIT: number;
  ALPA: number;
  'BELUM DIABSEN': number;
}

/** abs.sessions.list → data.sesi[] (AbsApi.gs absaSesiList_). */
export interface SesiBelajar {
  sesi_id: string;
  kode_sesi?: string;
  kelas_id: string;
  nama_kelas: string;
  program_id?: string;
  pengajar_id?: string;
  /** yyyy-MM-dd */
  tanggal: string;
  /** HH:mm */
  jam_mulai: string;
  jam_selesai: string;
  jenis_sesi?: string;
  status_sesi: string;
  alasan_batal?: string;
  ringkasan: RingkasanAbsensi;
}

export interface DaftarSesi {
  sesi: SesiBelajar[];
  rentang: { dari: string; sampai: string };
  terpotong: boolean;
}

/** abs.changes.list → data.pengajuan[] */
export interface PengajuanPerubahan {
  log_id: string;
  waktu: string;
  diajukan_oleh: string;
  sesi_id: string;
  siswa_id: string;
  nama_siswa: string;
  status_sebelum: string;
  status_baru: string;
  alasan: string;
  status_persetujuan: string;
}

/** abs.my.list → data */
export interface RiwayatAbsensiSaya {
  riwayat: {
    sesi_id: string;
    siswa_id: string;
    nama_siswa: string;
    tanggal: string;
    jam_mulai: string;
    jam_selesai: string;
    nama_kelas: string;
    jenis_sesi: string;
    status_sesi: string;
    alasan_batal: string;
    jenis_keikutsertaan: string;
    status_absensi: string;
  }[];
  ringkasan: RingkasanAbsensi;
  rentang: { dari: string; sampai: string };
}

/** intel.keuangan.overview → data (IntelKeuangan.gs). */
export interface IntelKeuangan {
  total_pemasukan: number;
  total_pengeluaran: number;
  selisih: number;
  per_bulan: { bulan: string; pemasukan: number; pengeluaran: number; selisih: number }[];
  pengeluaran_per_kategori: { kategori: string; total: number }[];
  koleksi: { jumlah_tagihan: number; total_ditagih: number; total_terbayar: number; persen: number | null };
  piutang: {
    total: number;
    lewat_tempo: number;
    aging: { belum_jatuh_tempo: number; hari_1_30: number; hari_31_60: number; lebih_60: number };
    top_penunggak: { siswa_id: string; nama_lengkap: string; total_lewat_tempo: number; hari_terlama: number }[];
  };
  penanda: string[];
  rentang: { dari: string; sampai: string };
  catatan: string;
}

/** cash.balance → data[] + total_saldo (di luar data). */
export interface SaldoAkunKas {
  akun_kas?: string;
  nama_akun?: string;
  saldo_awal: number;
  pemasukan: number;
  pengeluaran: number;
  saldo_akhir: number;
  [key: string]: unknown;
}

/** asm.exam.list → data.items[] (AsmUjian.gs asmUList_). */
export interface TugasUjian {
  penugasan_id: string;
  paket_id: string;
  nama_paket: string;
  jenis_paket: string;
  jumlah_soal: number;
  durasi_menit: number;
  mulai: string;
  selesai: string;
  status_saya: 'BERJALAN' | 'SELESAI' | 'DIBATALKAN' | 'BELUM_DIMULAI' | 'TERLEWAT' | 'BISA_ULANG' | 'BELUM_DIKERJAKAN' | string;
  bisa_mulai: boolean;
  nilai_terakhir?: number;
  lulus?: boolean;
}
