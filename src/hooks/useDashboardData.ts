import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/contexts/AuthContext';
import {
  announcementService, assessmentService, attendanceService, classService, financeService, scheduleService, studentService, teacherService,
} from '@/services/dashboardServices';
import { tambahHari, tanggalJakarta } from '@/utils/dates';

/**
 * Hook data dashboard. Setiap widget memuat datanya sendiri sehingga satu endpoint yang lambat
 * tidak menahan seluruh halaman. `enabled` mencegah panggilan yang pasti ditolak untuk role tersebut.
 * Kunci query diawali user_id agar cache tidak tercampur antarakun.
 */
function useUid() {
  return useAuth().user?.user_id ?? 'anon';
}

export const useStudents = (enabled = true) => {
  const uid = useUid();
  return useQuery({ queryKey: [uid, 'students.list'], queryFn: studentService.list, enabled });
};
export const useTeachers = (enabled = true) => {
  const uid = useUid();
  return useQuery({ queryKey: [uid, 'teachers.list'], queryFn: teacherService.list, enabled });
};
export const useClasses = (enabled = true) => {
  const uid = useUid();
  return useQuery({ queryKey: [uid, 'classes.list'], queryFn: classService.list, enabled });
};
export const useSchedules = (enabled = true) => {
  const uid = useUid();
  return useQuery({ queryKey: [uid, 'schedules.list'], queryFn: scheduleService.list, enabled });
};
export const useAnnouncements = (enabled = true) => {
  const uid = useUid();
  return useQuery({ queryKey: [uid, 'announcements.list'], queryFn: announcementService.list, enabled });
};
export const useInvoices = (enabled = true) => {
  const uid = useUid();
  return useQuery({ queryKey: [uid, 'invoices.list'], queryFn: financeService.invoices, enabled });
};
export const usePayments = (enabled = true) => {
  const uid = useUid();
  return useQuery({ queryKey: [uid, 'payments.list'], queryFn: financeService.payments, enabled });
};
export const useCashBalance = (enabled = true) => {
  const uid = useUid();
  return useQuery({ queryKey: [uid, 'cash.balance'], queryFn: financeService.cashBalance, enabled });
};
export const useFinanceOverview = (enabled = true) => {
  const uid = useUid();
  return useQuery({ queryKey: [uid, 'intel.keuangan.overview'], queryFn: financeService.overview, enabled });
};
export const usePendingChanges = (enabled = true) => {
  const uid = useUid();
  return useQuery({ queryKey: [uid, 'abs.changes.list', 'MENUNGGU'], queryFn: attendanceService.pendingChanges, enabled });
};
export const useMyExams = (enabled = true) => {
  const uid = useUid();
  return useQuery({ queryKey: [uid, 'asm.exam.list'], queryFn: assessmentService.myExams, enabled });
};

/** Sesi belajar dalam rentang hari relatif terhadap hari ini (Asia/Jakarta). */
export const useSessions = (dariOffset: number, sampaiOffset: number, enabled = true) => {
  const uid = useUid();
  const hariIni = tanggalJakarta();
  const dari = tambahHari(hariIni, dariOffset);
  const sampai = tambahHari(hariIni, sampaiOffset);
  return useQuery({ queryKey: [uid, 'abs.sessions.list', dari, sampai], queryFn: () => attendanceService.sessions(dari, sampai), enabled });
};

export const useMyAttendance = (siswaId: string | undefined, enabled = true) => {
  const uid = useUid();
  return useQuery({
    queryKey: [uid, 'abs.my.list', siswaId ?? ''],
    queryFn: () => attendanceService.myHistory(siswaId),
    enabled: enabled && (siswaId !== undefined ? siswaId !== '' : true),
  });
};
