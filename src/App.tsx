import { EfekLembaga } from '@/components/shared/BrandLembaga';
import { lazy, Suspense, type ComponentType, type ReactNode } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { ALL_NAV_ITEMS, canSee, isPortalRole, type NavItem } from '@/config/navigation';
import { StaffLayout } from '@/components/layout/StaffLayout';
import { PortalLayout } from '@/components/layout/PortalLayout';
import { ComingSoon, ErrorState, FullPageLoader } from '@/components/shared/States';
import { LoginPage } from '@/pages/auth/LoginPage';
import { RegisterPage } from '@/pages/auth/RegisterPage';
import { StudentRegistrationPage } from '@/pages/auth/StudentRegistrationPage';
import { ChangePasswordPage } from '@/pages/auth/ChangePasswordPage';
import { AccountPage, NotFoundPage } from '@/pages/common/HomePages';
// Dashboard dimuat terpisah (berisi pustaka grafik) agar halaman login tetap ringan.
const AdminDashboard = lazy(() => import('@/pages/admin/StaffDashboards').then((m) => ({ default: m.AdminDashboard })));
const FinanceDashboard = lazy(() => import('@/pages/admin/StaffDashboards').then((m) => ({ default: m.FinanceDashboard })));
const TeacherDashboard = lazy(() => import('@/pages/admin/StaffDashboards').then((m) => ({ default: m.TeacherDashboard })));
const ParentDashboard = lazy(() => import('@/pages/parent/PortalDashboards').then((m) => ({ default: m.ParentDashboard })));
const StudentsPage = lazy(() => import('@/pages/admin/StudentsPage').then((m) => ({ default: m.StudentsPage })));
const ParentsPage = lazy(() => import('@/pages/admin/ParentsPage').then((m) => ({ default: m.ParentsPage })));
const ParentRelationsPage = lazy(() => import('@/pages/admin/ParentRelationsPage').then((m) => ({ default: m.ParentRelationsPage })));
const ClassesPage = lazy(() => import('@/pages/admin/ClassesPage').then((m) => ({ default: m.ClassesPage })));
const StudentClassPage = lazy(() => import('@/pages/admin/StudentClassPage').then((m) => ({ default: m.StudentClassPage })));
const SchedulesPage = lazy(() => import('@/pages/admin/SchedulesPage').then((m) => ({ default: m.SchedulesPage })));
const GradesPage = lazy(() => import('@/pages/admin/GradesPage').then((m) => ({ default: m.GradesPage })));
const SessionsPage = lazy(() => import('@/pages/admin/AttendancePages').then((m) => ({ default: m.SessionsPage })));
const TeacherAttendancePage = lazy(() => import('@/pages/admin/TeacherAttendancePage').then((m) => ({ default: m.TeacherAttendancePage })));
const StudentRegistrationsPage = lazy(() => import('@/pages/admin/StudentRegistrationsPage').then((m) => ({ default: m.StudentRegistrationsPage })));
const AttendancePage = lazy(() => import('@/pages/admin/AttendancePages').then((m) => ({ default: m.AttendancePage })));
const ChangeRequestsPage = lazy(() => import('@/pages/admin/AttendancePages').then((m) => ({ default: m.ChangeRequestsPage })));
const RightsPage = lazy(() => import('@/pages/admin/AttendancePages').then((m) => ({ default: m.RightsPage })));
const AbsLogPage = lazy(() => import('@/pages/admin/AttendancePages').then((m) => ({ default: m.AbsLogPage })));
const AbsConfigPage = lazy(() => import('@/pages/admin/AttendancePages').then((m) => ({ default: m.AbsConfigPage })));
const AnnouncementsPage = lazy(() => import('@/pages/admin/AnnouncementsPage').then((m) => ({ default: m.AnnouncementsPage })));
const PortalAnnouncementsPage = lazy(() => import('@/pages/admin/AnnouncementsPage').then((m) => ({ default: m.PortalAnnouncementsPage })));
const TeachersPage = lazy(() => import('@/pages/admin/TeachersPage').then((m) => ({ default: m.TeachersPage })));
const AiAnalysisPage = lazy(() => import('@/pages/admin/AiAnalysisPage').then((m) => ({ default: m.AiAnalysisPage })));
const InvoicesPage = lazy(() => import('@/pages/admin/FinancePages').then((m) => ({ default: m.InvoicesPage })));
const FinancePaymentsPage = lazy(() => import('@/pages/admin/FinancePages').then((m) => ({ default: () => <m.FinancePaymentsPage /> })));
const ReceiptsPage = lazy(() => import('@/pages/admin/FinancePages').then((m) => ({ default: m.ReceiptsPage })));
const RekeningPage = lazy(() => import('@/pages/admin/FinancePages').then((m) => ({ default: m.RekeningPage })));
const ExpensesPage = lazy(() => import('@/pages/admin/FinancePages2').then((m) => ({ default: m.ExpensesPage })));
const KasPage = lazy(() => import('@/pages/admin/FinancePages2').then((m) => ({ default: m.KasPage })));
const ReportsPage = lazy(() => import('@/pages/admin/FinancePages2').then((m) => ({ default: m.ReportsPage })));
const JournalsPage = lazy(() => import('@/pages/admin/FinancePages2').then((m) => ({ default: m.JournalsPage })));
const AccountsPage = lazy(() => import('@/pages/admin/FinancePages2').then((m) => ({ default: m.AccountsPage })));
const portal = (n: 'PortalProfilePage' | 'PortalSchedulePage' | 'PortalAttendancePage' | 'PortalGradesPage' | 'PortalRightsPage' | 'PortalInvoicesPage') => lazy(() => import('@/pages/parent/PortalPages').then((m) => ({ default: m[n] })));
const PortalProfilePage = portal('PortalProfilePage');
const PortalSchedulePage = portal('PortalSchedulePage');
const PortalAttendancePage = portal('PortalAttendancePage');
const PortalGradesPage = portal('PortalGradesPage');
const PortalRightsPage = portal('PortalRightsPage');
const PortalInvoicesPage = portal('PortalInvoicesPage');
const StudentIntelPage = lazy(() => import('@/pages/admin/IntelligencePages').then((m) => ({ default: m.StudentIntelPage })));
const OpsIntelPage = lazy(() => import('@/pages/admin/IntelligencePages').then((m) => ({ default: m.OpsIntelPage })));
const FinanceIntelPage = lazy(() => import('@/pages/admin/IntelligencePages').then((m) => ({ default: m.FinanceIntelPage })));
const AccountAdminPage = lazy(() => import('@/pages/admin/AccountAdminPage').then((m) => ({ default: m.AccountAdminPage })));
const AiSettingsPage = lazy(() => import('@/pages/admin/AiSettingsPage').then((m) => ({ default: m.AiSettingsPage })));
const AccessSettingsPage = lazy(() => import('@/pages/admin/AccessSettingsPage').then((m) => ({ default: m.AccessSettingsPage })));
const LembagaSettingsPage = lazy(() => import('@/pages/admin/LembagaSettingsPage').then((m) => ({ default: m.LembagaSettingsPage })));
const MasterExcelPage = lazy(() => import('@/pages/admin/MasterExcelPage').then((m) => ({ default: m.MasterExcelPage })));
const CompQuestionBankPage = lazy(() => import('@/pages/admin/TqKompetensiPages').then((m) => ({ default: m.CompQuestionBankPage })));
const CompPackagesPage = lazy(() => import('@/pages/admin/TqKompetensiPages').then((m) => ({ default: m.CompPackagesPage })));
const TeacherCompetencyTestPage = lazy(() => import('@/pages/parent/ExamPages').then((m) => ({ default: m.TeacherCompetencyTestPage })));
const ObservationFormatPage = lazy(() => import('@/pages/admin/TqFormatPages').then((m) => ({ default: m.ObservationFormatPage })));
const SurveyFormatPage = lazy(() => import('@/pages/admin/TqFormatPages').then((m) => ({ default: m.SurveyFormatPage })));
const CompetencyFormatPage = lazy(() => import('@/pages/admin/TqFormatPages').then((m) => ({ default: m.CompetencyFormatPage })));
const PortalExamPage = lazy(() => import('@/pages/parent/ExamPages').then((m) => ({ default: m.PortalExamPage })));
const PortalTkaPage = lazy(() => import('@/pages/parent/ExamPages').then((m) => ({ default: m.PortalTkaPage })));
const PortalResultsPage = lazy(() => import('@/pages/parent/ExamPages').then((m) => ({ default: m.PortalResultsPage })));
const PortalSurveyPage = lazy(() => import('@/pages/parent/SurveyPage').then((m) => ({ default: m.PortalSurveyPage })));
const AssessmentDashboardPage = lazy(() => import('@/pages/admin/AssessmentPages').then((m) => ({ default: m.AssessmentDashboardPage })));
const QuestionBankPage = lazy(() => import('@/pages/admin/AssessmentPages').then((m) => ({ default: m.QuestionBankPage })));
const PackagesPage = lazy(() => import('@/pages/admin/AssessmentPages2').then((m) => ({ default: m.PackagesPage })));
const AssignmentsPage = lazy(() => import('@/pages/admin/AssessmentPages2').then((m) => ({ default: m.AssignmentsPage })));
const AsmResultsPage = lazy(() => import('@/pages/admin/AssessmentPages2').then((m) => ({ default: m.ResultsPage })));
const TkaBankPage = lazy(() => import('@/pages/admin/TkaAdminPages').then((m) => ({ default: m.TkaBankPage })));
const TkaPackagePage = lazy(() => import('@/pages/admin/TkaAdminPages').then((m) => ({ default: m.TkaPackagePage })));
const TkaMonitorPage = lazy(() => import('@/pages/admin/TkaAdminPages').then((m) => ({ default: m.TkaMonitorPage })));
const ReferencePage = lazy(() => import('@/pages/admin/AssessmentPages3').then((m) => ({ default: m.ReferencePage })));
const AsmSettingsPage = lazy(() => import('@/pages/admin/AssessmentPages3').then((m) => ({ default: m.AsmSettingsPage })));
const AsmReportPage = lazy(() => import('@/pages/admin/AssessmentPages3').then((m) => ({ default: m.AsmReportPage })));
const GeneratorPage = lazy(() => import('@/pages/admin/GeneratorPage').then((m) => ({ default: m.GeneratorPage })));
const ProgramPage = lazy(() => import('@/pages/admin/ProgramPage').then((m) => ({ default: m.ProgramPage })));
const PaymentsPage = lazy(() => import('@/pages/parent/PaymentsPage').then((m) => ({ default: m.PaymentsPage })));
const StudentDashboard = lazy(() => import('@/pages/parent/PortalDashboards').then((m) => ({ default: m.StudentDashboard })));

function SessionGate({ children }: { children: ReactNode }) {
  const { status, loadError, reload } = useAuth();
  if (status === 'loading') return <FullPageLoader label="Memeriksa sesi..." />;
  if (status === 'error')
    return (
      <div className="mx-auto max-w-lg p-6 pt-20">
        <ErrorState message={loadError || 'Server tidak dapat dihubungi.'} onRetry={() => void reload()} />
      </div>
    );
  return <>{children}</>;
}

function RequireAuth({ children }: { children: ReactNode }) {
  const { status, user } = useAuth();
  const location = useLocation();
  if (status !== 'authenticated' || !user) return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  // Backend menolak semua aksi lain selama wajib ganti password; tampilkan halaman ini saja.
  if (user.wajib_ganti_password) return <ChangePasswordPage forced />;
  return <>{children}</>;
}

/** Halaman modul yang sudah dibangun; selain ini tampil "sedang dibangun". */
const BUILT_PAGES: Record<string, ComponentType> = {
  '/portal/pembayaran': PaymentsPage,
  '/data/siswa': StudentsPage,
  '/data/orang-tua': ParentsPage,
  '/data/relasi-orang-tua': ParentRelationsPage,
  '/sistem/ai': AiAnalysisPage,
  '/sistem/akun': AccountAdminPage,
  '/sistem/ai/pengaturan': AiSettingsPage,
  '/sistem/hak-akses': AccessSettingsPage,
  '/sistem/lembaga': LembagaSettingsPage,
  '/data/ekspor-impor': MasterExcelPage,
  '/kualitas-guru/bank-soal': CompQuestionBankPage,
  '/kualitas-guru/paket-tes': CompPackagesPage,
  '/kualitas-guru/tes-saya': TeacherCompetencyTestPage,
  '/kualitas-guru/format-observasi': ObservationFormatPage,
  '/kualitas-guru/format-kuesioner': SurveyFormatPage,
  '/kualitas-guru/format-tes': CompetencyFormatPage,
  '/data/pengajar': TeachersPage,
  '/akademik/kelas': ClassesPage,
  '/akademik/jadwal': SchedulesPage,
  '/akademik/nilai': GradesPage,
  '/absensi/sesi': SessionsPage,
  '/komunikasi/pengumuman': AnnouncementsPage,
  '/portal/pengumuman': PortalAnnouncementsPage,
  '/absensi/siswa': AttendancePage,
  '/data/pendaftaran-siswa': StudentRegistrationsPage,
  '/absensi/guru': TeacherAttendancePage,
  '/absensi/pengajuan': ChangeRequestsPage,
  '/absensi/hak-pengganti': RightsPage,
  '/absensi/log': AbsLogPage,
  '/absensi/konfigurasi': AbsConfigPage,
  '/data/relasi-kelas': StudentClassPage,
  '/akademik/program': ProgramPage,
  '/keuangan/tagihan': InvoicesPage,
  '/keuangan/invoice': InvoicesPage,
  '/keuangan/pembayaran': FinancePaymentsPage,
  '/keuangan/kwitansi': ReceiptsPage,
  '/keuangan/rekening': RekeningPage,
  '/assessment': AssessmentDashboardPage,
  '/assessment/bank-soal': QuestionBankPage,
  '/assessment/paket': PackagesPage,
  '/assessment/penugasan': AssignmentsPage,
  '/assessment/hasil': AsmResultsPage,
  '/assessment/referensi': ReferencePage,
  '/assessment/pengaturan': AsmSettingsPage,
  '/assessment/laporan': AsmReportPage,
  '/assessment/generator': GeneratorPage,
  '/tka/bank-soal': TkaBankPage,
  '/tka/paket': TkaPackagePage,
  '/tka/ujian': TkaMonitorPage,
  '/intelligence/siswa': StudentIntelPage,
  '/intelligence/operasional': OpsIntelPage,
  '/intelligence/keuangan': FinanceIntelPage,
  '/portal/profil': PortalProfilePage,
  '/portal/jadwal': PortalSchedulePage,
  '/portal/absensi': PortalAttendancePage,
  '/portal/perkembangan': PortalGradesPage,
  '/portal/hak-pengganti': PortalRightsPage,
  '/portal/tagihan': PortalInvoicesPage,
  '/portal/ujian': PortalExamPage,
  '/portal/tka': PortalTkaPage,
  '/portal/hasil': PortalResultsPage,
  '/portal/kuesioner': PortalSurveyPage,
  '/keuangan/pengeluaran': ExpensesPage,
  '/keuangan/kas': KasPage,
  '/keuangan/laporan': ReportsPage,
  '/keuangan/jurnal': JournalsPage,
  '/keuangan/akun': AccountsPage,
};

/** Halaman modul: hanya tampil bila menu diizinkan (tampilan saja; backend tetap memeriksa). */
function ModulePage({ item }: { item: NavItem }) {
  const { user, menus } = useAuth();
  if (!user || !canSee(item, user.role, menus)) return <NotFoundPage />;
  const Page = BUILT_PAGES[item.path];
  if (Page)
    return (
      <Suspense fallback={<FullPageLoader />}>
        <Page />
      </Suspense>
    );
  return <ComingSoon title={item.label} />;
}

/** Dashboard sesuai role (Tahap 3b). */
function RoleDashboard() {
  return (
    <Suspense fallback={<FullPageLoader label="Memuat dashboard..." />}>
      <RoleDashboardInner />
    </Suspense>
  );
}

function RoleDashboardInner() {
  const { user } = useAuth();
  switch (user?.role) {
    case 'SUPERADMIN':
      return <AdminDashboard withFinance />;
    case 'ADMIN':
      return <AdminDashboard withFinance={false} />;
    case 'ADMIN_KEUANGAN':
      return <FinanceDashboard />;
    case 'PENGAJAR':
      return <TeacherDashboard />;
    case 'ORANG_TUA':
      return <ParentDashboard />;
    case 'SISWA':
      return <StudentDashboard />;
    default:
      return <NotFoundPage />;
  }
}

function PortalPage({ children }: { children: ReactNode }) {
  return <div className="px-5 py-8">{children}</div>;
}

function ProtectedApp() {
  const { user } = useAuth();
  const portal = isPortalRole(user?.role);
  // Path yang sama bisa muncul di dua navigasi; daftar unik per path.
  const items = Array.from(new Map(ALL_NAV_ITEMS.filter((i) => i.path !== '/').map((i) => [i.path, i])).values());

  return (
    <Routes>
      <Route element={portal ? <PortalLayout /> : <StaffLayout />}>
        <Route index element={<RoleDashboard />} />
        <Route path="ganti-password" element={<ChangePasswordPage />} />
        <Route path="akun" element={<AccountPage />} />
        {items.map((i) => (
          <Route
            key={i.path}
            path={i.path.slice(1)}
            element={portal ? <PortalPage><ModulePage item={i} /></PortalPage> : <ModulePage item={i} />}
          />
        ))}
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <EfekLembaga />
      <SessionGate>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/daftar" element={<RegisterPage />} />
          <Route path="/daftar-siswa" element={<StudentRegistrationPage />} />
          <Route
            path="/*"
            element={
              <RequireAuth>
                <ProtectedApp />
              </RequireAuth>
            }
          />
        </Routes>
      </SessionGate>
    </BrowserRouter>
  );
}
