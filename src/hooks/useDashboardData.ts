import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/contexts/AuthContext';
import { ApiError } from '@/services/apiClient';
import {
  announcementService, assessmentService, attendanceService, classService, dashboardService, financeService, scheduleService,
  sectionTransform, studentService, teacherService,
} from '@/services/dashboardServices';
import type {
  BagianRingkasan, DaftarSesi, IntelKeuangan, Pembayaran, PengajuanPerubahan, Pengajar, Pengumuman, RiwayatAbsensiSaya, Siswa, Tagihan, TugasUjian, Kelas,
} from '@/types/entities';
import { tambahHari, tanggalJakarta } from '@/utils/dates';

/**
 * Data dashboard.
 *
 * Utama: SATU panggilan dashboard.summary (Batch 18b) yang memuat semua bagian dashboard untuk role tersebut.
 * Cadangan: bila ringkasan gagal (mis. backend belum memasang Batch 18b → ACTION_NOT_FOUND, atau galat jaringan),
 * atau bagian tersebut tidak termasuk rencana role, setiap kartu memanggil aksinya sendiri seperti sebelumnya.
 * Galat per bagian (mis. FORBIDDEN) ditampilkan di kartu itu saja.
 */

/** Bentuk minimal yang dipakai kartu (kompatibel dengan UseQueryResult TanStack). */
export interface DataState<T> {
  data: T | undefined;
  isLoading: boolean;
  isError: boolean;
  isSuccess: boolean;
  error: unknown;
  refetch: () => unknown;
}

function useUid() {
  return useAuth().user?.user_id ?? 'anon';
}

/** Ringkasan dashboard; dibagi bersama oleh semua kartu (satu permintaan). */
export function useSummary() {
  const uid = useUid();
  // retryOnMount: false → bila ringkasan gagal (mis. rute belum dipasang), kartu yang baru tampil tidak memicu panggilan ulang;
  // kartu langsung memakai cadangan. Ringkasan dicoba lagi saat halaman dimuat ulang atau tombol "Ulangi".
  return useQuery({ queryKey: [uid, 'dashboard.summary'], queryFn: dashboardService.summary, retry: false, retryOnMount: false });
}

/**
 * Mengambil satu bagian dari ringkasan, dengan cadangan panggilan terpisah.
 * `key` = kunci bagian di dashboard.summary (nama aksi, atau 'abs.my.list:<siswa_id>').
 */
function useSection<T>(key: string, transform: (b: BagianRingkasan) => T, fallbackKey: unknown[], fallbackFn: () => Promise<T>, enabled = true): DataState<T> {
  const uid = useUid();
  const summary = useSummary();
  const bagian = summary.data?.bagian?.[key];
  // Ringkasan selesai tetapi bagian ini tidak ada, atau ringkasan gagal → pakai panggilan terpisah.
  const pakaiCadangan = enabled && (summary.isError || (summary.isSuccess && !bagian));
  const fallback = useQuery({ queryKey: [uid, ...fallbackKey], queryFn: fallbackFn, enabled: pakaiCadangan });

  if (!enabled) return { data: undefined, isLoading: false, isError: false, isSuccess: false, error: null, refetch: () => undefined };
  if (pakaiCadangan) return fallback;
  if (summary.isLoading || !bagian) return { data: undefined, isLoading: true, isError: false, isSuccess: false, error: null, refetch: summary.refetch };
  if (!bagian.success) {
    const err = new ApiError(bagian.message || 'Bagian ini gagal dimuat.', bagian.code || 'GENERAL_ERROR', key);
    return { data: undefined, isLoading: false, isError: true, isSuccess: false, error: err, refetch: summary.refetch };
  }
  return { data: transform(bagian), isLoading: false, isError: false, isSuccess: true, error: null, refetch: summary.refetch };
}

export const useStudents = (enabled = true) =>
  useSection<Siswa[]>('students.list', sectionTransform.list, ['students.list'], studentService.list, enabled);
export const useTeachers = (enabled = true) =>
  useSection<Pengajar[]>('teachers.list', sectionTransform.list, ['teachers.list'], teacherService.list, enabled);
export const useClasses = (enabled = true) =>
  useSection<Kelas[]>('classes.list', sectionTransform.list, ['classes.list'], classService.list, enabled);
export const useAnnouncements = (enabled = true) =>
  useSection<Pengumuman[]>('announcements.list', sectionTransform.list, ['announcements.list'], announcementService.list, enabled);
export const useInvoices = (enabled = true) =>
  useSection<Tagihan[]>('invoices.list', sectionTransform.list, ['invoices.list'], financeService.invoices, enabled);
export const usePayments = (enabled = true) =>
  useSection<Pembayaran[]>('payments.list', sectionTransform.list, ['payments.list'], financeService.payments, enabled);
export const useCashBalance = (enabled = true) =>
  useSection('cash.balance', sectionTransform.cashBalance, ['cash.balance'], financeService.cashBalance, enabled);
export const useFinanceOverview = (enabled = true) =>
  useSection<IntelKeuangan>('intel.keuangan.overview', sectionTransform.raw, ['intel.keuangan.overview'], financeService.overview, enabled);
export const usePendingChanges = (enabled = true) =>
  useSection<PengajuanPerubahan[]>('abs.changes.list', sectionTransform.pendingChanges, ['abs.changes.list', 'MENUNGGU'], attendanceService.pendingChanges, enabled);
export const useMyExams = (enabled = true) =>
  useSection<TugasUjian[]>('asm.exam.list', sectionTransform.exams, ['asm.exam.list'], assessmentService.myExams, enabled);

/** Sesi belajar 30 hari lalu s.d. 7 hari ke depan (rentang yang sama dengan dashboard.summary). */
export const useSessions = (enabled = true) => {
  const hariIni = tanggalJakarta();
  const dari = tambahHari(hariIni, -30);
  const sampai = tambahHari(hariIni, 7);
  return useSection<DaftarSesi>('abs.sessions.list', sectionTransform.raw, ['abs.sessions.list', dari, sampai], () => attendanceService.sessions(dari, sampai), enabled);
};

/** Riwayat absensi: SISWA (tanpa siswaId) atau satu anak ORANG_TUA. */
export const useMyAttendance = (siswaId: string | undefined, enabled = true) =>
  useSection<RiwayatAbsensiSaya>(
    siswaId ? `abs.my.list:${siswaId}` : 'abs.my.list',
    sectionTransform.raw,
    ['abs.my.list', siswaId ?? ''],
    () => attendanceService.myHistory(siswaId),
    enabled && (siswaId === undefined || siswaId !== ''),
  );

/** Jadwal reguler (belum dipakai dashboard; disiapkan untuk halaman Jadwal). */
export const useSchedules = (enabled = true) => {
  const uid = useUid();
  return useQuery({ queryKey: [uid, 'schedules.list'], queryFn: scheduleService.list, enabled });
};

/** Daftar pembayaran untuk halaman Pembayaran (tidak lewat ringkasan). */
export const usePaymentList = (enabled = true) => {
  const uid = useUid();
  return useQuery({ queryKey: [uid, 'payments.list'], queryFn: financeService.payments, enabled });
};
