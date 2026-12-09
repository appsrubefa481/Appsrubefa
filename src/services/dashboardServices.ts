/**
 * Service baca untuk dashboard. Semua nama action diambil dari api.gs (lihat Lampiran A laporan Tahap 1).
 * Tidak ada perhitungan bisnis di sini; service hanya memanggil backend dan memberi tipe.
 */
import { call, callEnvelope } from './apiClient';
import type {
  BerkasKwitansi, RingkasanDashboard, DaftarSesi, IntelKeuangan, Jadwal, Kelas, Pembayaran, PengajuanPerubahan, Pengajar, Pengumuman,
  RiwayatAbsensiSaya, SaldoAkunKas, Siswa, Tagihan, TugasUjian,
} from '@/types/entities';

const arr = <T,>(v: unknown): T[] => (Array.isArray(v) ? (v as T[]) : []);

export const studentService = {
  /** students.list — role terbatas otomatis disaring backend (anak sendiri / kelas sendiri). */
  list: async () => arr<Siswa>(await call<unknown>('students.list')),
};

export const teacherService = {
  list: async () => arr<Pengajar>(await call<unknown>('teachers.list')),
};

export const classService = {
  list: async () => arr<Kelas>(await call<unknown>('classes.list')),
};

export const scheduleService = {
  list: async () => arr<Jadwal>(await call<unknown>('schedules.list')),
};

export const attendanceService = {
  /** abs.sessions.list — PENGAJAR hanya sesi yang ia ajar. Tanggal yyyy-MM-dd. */
  sessions: (dari: string, sampai: string, extra: Record<string, unknown> = {}) =>
    call<DaftarSesi>('abs.sessions.list', { dari, sampai, ...extra }),
  /** abs.changes.list — bawaan status MENUNGGU. */
  pendingChanges: async () => (await call<{ pengajuan: PengajuanPerubahan[] }>('abs.changes.list', { status_persetujuan: 'MENUNGGU' })).pengajuan ?? [],
  /** abs.my.list — ORANG_TUA/SISWA: riwayat absensi anak/diri sendiri. */
  myHistory: (siswa_id?: string, dari?: string, sampai?: string) =>
    call<RiwayatAbsensiSaya>('abs.my.list', { ...(siswa_id ? { siswa_id } : {}), ...(dari ? { dari } : {}), ...(sampai ? { sampai } : {}) }),
};

export const financeService = {
  invoices: async () => arr<Tagihan>(await call<unknown>('invoices.list')),
  payments: async () => arr<Pembayaran>(await call<unknown>('payments.list')),
  /** cash.balance — total_saldo dihitung backend dan dikirim di luar `data`. */
  cashBalance: async () => {
    const env = await callEnvelope<unknown>('cash.balance');
    return { akun: arr<SaldoAkunKas>(env.data), total_saldo: Number(env.total_saldo) || 0 };
  },
  /** intel.keuangan.overview — SUPERADMIN & ADMIN_KEUANGAN. Bawaan 6 bulan terakhir. */
  overview: () => call<IntelKeuangan>('intel.keuangan.overview'),
  /** payments.receipt.get (Batch 18a): PDF kwitansi (base64) setelah backend memeriksa hak. */
  receipt: (pembayaran_id: string) => call<BerkasKwitansi>('payments.receipt.get', { pembayaran_id }),
};

export const dashboardService = {
  /** dashboard.summary (Batch 18b): aksi baca dashboard per role dalam satu panggilan. */
  summary: () => call<RingkasanDashboard>('dashboard.summary'),
};

/**
 * Pengubah data per bagian ringkasan, SAMA dengan yang dipakai service masing-masing,
 * agar hasil dari dashboard.summary dan dari panggilan terpisah identik.
 */
export const sectionTransform = {
  list: <T,>(b: { data?: unknown }) => arr<T>(b.data),
  cashBalance: (b: { data?: unknown; total_saldo?: unknown }) => ({ akun: arr<SaldoAkunKas>(b.data), total_saldo: Number(b.total_saldo) || 0 }),
  pendingChanges: (b: { data?: unknown }) => ((b.data as { pengajuan?: PengajuanPerubahan[] } | undefined)?.pengajuan ?? []),
  exams: (b: { data?: unknown }) => ((b.data as { items?: TugasUjian[] } | undefined)?.items ?? []),
  raw: <T,>(b: { data?: unknown }) => b.data as T,
};

export const announcementService = {
  list: async () => arr<Pengumuman>(await call<unknown>('announcements.list')),
};

export const assessmentService = {
  /** asm.exam.list — khusus SISWA. */
  myExams: async () => (await call<{ items: TugasUjian[] }>('asm.exam.list')).items ?? [],
};
