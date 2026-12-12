import { lazy } from 'react';
import { TabbedPage, type TabDef } from '@/components/shared/TabbedPage';
import { EmptyState } from '@/components/shared/States';
import { Card } from '@/components/ui';

/**
 * Halaman gabungan modul Assessment & TKA (refactor Batch 26a).
 * Hanya menyusun ulang halaman yang sudah ada menjadi tab; tidak ada rute API baru.
 * Kode menu tiap tab tetap sama dengan menu lamanya, jadi hak akses tidak berubah.
 */
const QuestionBankPage = lazy(() => import('./AssessmentPages').then((m) => ({ default: m.QuestionBankPage })));
const TkaBankPage = lazy(() => import('./TkaAdminPages').then((m) => ({ default: m.TkaBankPage })));
const PackagesPage = lazy(() => import('./AssessmentPages2').then((m) => ({ default: m.PackagesPage })));
const AssignmentsPage = lazy(() => import('./AssessmentPages2').then((m) => ({ default: m.AssignmentsPage })));
const ResultsPage = lazy(() => import('./AssessmentPages2').then((m) => ({ default: m.ResultsPage })));
const AsmReportPage = lazy(() => import('./AssessmentPages3').then((m) => ({ default: m.AsmReportPage })));
const ReferencePage = lazy(() => import('./AssessmentPages3').then((m) => ({ default: m.ReferencePage })));
const AsmSettingsPage = lazy(() => import('./AssessmentPages3').then((m) => ({ default: m.AsmSettingsPage })));
const TkaMonitorPage = lazy(() => import('./TkaAdminPages').then((m) => ({ default: m.TkaMonitorPage })));
const TkaJadwalPanel = lazy(() => import('./TkaAdminPages').then((m) => ({ default: m.TkaJadwalPanel })));

/** Daftar tab per halaman. Diekspor agar bisa diuji (tests/navasm.test.ts). */
export const TAB_BANK_SOAL: TabDef[] = [
  { key: 'umum', label: 'Bank Soal Umum', menu: 'ASM_BANK_SOAL', render: () => <QuestionBankPage /> },
  { key: 'tka', label: 'Bank Soal TKA', menu: 'TKA_BANK_SOAL', render: () => <TkaBankPage /> },
  { key: 'utbk', label: 'Bank Soal UTBK', menu: 'ASM_BANK_SOAL', render: () => <UtbkSegera /> },
];
export const TAB_PAKET: TabDef[] = [
  { key: 'paket', label: 'Paket Soal', menu: 'ASM_PAKET', render: () => <PackagesPage /> },
  { key: 'penugasan', label: 'Penugasan', menu: 'ASM_PENUGASAN', render: () => <AssignmentsPage /> },
];
export const TAB_HASIL: TabDef[] = [
  { key: 'hasil', label: 'Hasil & Analisis', menu: 'ASM_HASIL', render: () => <ResultsPage /> },
  { key: 'laporan', label: 'Laporan & Ekspor', menu: 'ASM_LAPORAN', render: () => <AsmReportPage /> },
];
export const TAB_REFERENSI: TabDef[] = [
  { key: 'referensi', label: 'Mapel & Referensi', menu: 'ASM_REFERENSI', render: () => <ReferencePage /> },
  { key: 'pengaturan', label: 'Pengaturan', menu: 'ASM_PENGATURAN', render: () => <AsmSettingsPage /> },
];
export const TAB_TKA_UJIAN: TabDef[] = [
  { key: 'jadwal', label: 'Jadwal ujian', menu: 'TKA_UJIAN', render: () => <TkaJadwalPanel /> },
  { key: 'sesi', label: 'Sesi peserta', menu: 'TKA_UJIAN', render: () => <TkaMonitorPage mode="sesi" /> },
];

function UtbkSegera() {
  return (
    <Card className="p-2">
      <EmptyState title="Bank Soal UTBK sedang disiapkan"
        description="Tempatnya sudah disiapkan di sini. Soal UTBK/SNBT (komponen tes, subtes, materi, dan indikator) akan disimpan di database Assessment setelah pembaruan backend tahap berikutnya dipasang." />
    </Card>
  );
}

export const BankSoalHub = () => <TabbedPage label="Kategori bank soal" tabs={TAB_BANK_SOAL} />;
export const PaketPenugasanHub = () => <TabbedPage label="Paket dan penugasan" tabs={TAB_PAKET} />;
export const HasilHub = () => <TabbedPage label="Hasil dan laporan" tabs={TAB_HASIL} />;
export const ReferensiHub = () => <TabbedPage label="Referensi dan pengaturan" tabs={TAB_REFERENSI} />;
export const TkaUjianHub = () => <TabbedPage label="Jadwal dan sesi ujian TKA" tabs={TAB_TKA_UJIAN} />;
export const TkaHasilPage = () => <TkaMonitorPage mode="hasil" />;
