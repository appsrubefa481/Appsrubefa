import type { MenuPermission, Role } from '@/types/api';

/**
 * Peta navigasi. Menu tampil bila:
 *  - kode_menu ada di my_permissions dengan izin lihat, ATAU
 *  - role pengguna ada di daftar `roles` (untuk modul yang dibatasi per role di backend, bukan lewat MASTER_HAK_AKSES).
 * Ini hanya tampilan. Backend tetap memeriksa hak akses di setiap permintaan.
 *
 * Modul yang backend-nya belum ada (Hak Akses, Audit Log, Pengaturan Sistem, Notifikasi) sengaja tidak dicantumkan.
 * Kualitas Guru serta Aset/Penyusutan/Modal belum ditampilkan (keputusan 09 Des 2026).
 */

export type IconName =
  | 'home' | 'users' | 'user' | 'graduation' | 'calendar' | 'clipboard' | 'wallet' | 'receipt' | 'card'
  | 'book' | 'megaphone' | 'chart' | 'shield' | 'bot' | 'star' | 'trend' | 'link' | 'layers' | 'file' | 'settings' | 'pencil';

export interface NavItem {
  key: string;
  label: string;
  path: string;
  icon: IconName;
  menu?: string;
  /** Tampil bila SALAH SATU kode menu ini boleh dilihat (halaman bertab yang menggabungkan beberapa menu). */
  menus?: string[];
  roles?: Role[];
}

export interface NavGroup {
  key: string;
  label: string;
  icon: IconName;
  items: NavItem[];
}

const ALL: Role[] = ['SUPERADMIN', 'ADMIN', 'ADMIN_KEUANGAN', 'PENGAJAR', 'ORANG_TUA', 'SISWA'];

/** Navigasi peran pengelola (tampilan dashboard desktop). */
export const STAFF_NAV: NavGroup[] = [
  { key: 'dashboard', label: 'Dashboard', icon: 'home', items: [
    { key: 'dashboard', label: 'Dashboard', path: '/', icon: 'home', roles: ALL },
  ] },
  { key: 'master', label: 'Data Master', icon: 'users', items: [
    { key: 'pendaftaran-siswa', label: 'Pendaftaran Siswa', path: '/data/pendaftaran-siswa', icon: 'pencil', roles: ['SUPERADMIN', 'ADMIN'] },
    { key: 'siswa', label: 'Data Siswa', path: '/data/siswa', icon: 'graduation', menu: 'SISWA' },
    { key: 'orang-tua', label: 'Data Orang Tua', path: '/data/orang-tua', icon: 'users', menu: 'ORANG_TUA' },
    { key: 'pengajar', label: 'Data Pengajar', path: '/data/pengajar', icon: 'user', menu: 'PENGAJAR' },
    { key: 'relasi-ortu', label: 'Relasi Siswa & Orang Tua', path: '/data/relasi-orang-tua', icon: 'link', menu: 'RELASI_SISWA_ORANG_TUA' },
    { key: 'relasi-kelas', label: 'Relasi Siswa & Kelas', path: '/data/relasi-kelas', icon: 'link', menu: 'RELASI_SISWA_KELAS' },
    { key: 'ekspor-impor', label: 'Ekspor & Impor Data', path: '/data/ekspor-impor', icon: 'file', roles: ['SUPERADMIN', 'ADMIN'] },
  ] },
  { key: 'akademik', label: 'Akademik', icon: 'graduation', items: [
    { key: 'program', label: 'Program', path: '/akademik/program', icon: 'layers', roles: ['SUPERADMIN', 'ADMIN'] },
    { key: 'kelas', label: 'Kelas', path: '/akademik/kelas', icon: 'layers', menu: 'KELAS' },
    { key: 'jadwal', label: 'Jadwal', path: '/akademik/jadwal', icon: 'calendar', menu: 'JADWAL' },
    { key: 'nilai', label: 'Nilai & Perkembangan', path: '/akademik/nilai', icon: 'star', menu: 'NILAI' },
    { key: 'rapor', label: 'Rapor Bulanan', path: '/akademik/rapor', icon: 'file', menu: 'NILAI' },
  ] },
  { key: 'absensi', label: 'Absensi', icon: 'clipboard', items: [
    { key: 'sesi', label: 'Sesi Belajar & Peserta', path: '/absensi/sesi', icon: 'calendar', menu: 'ABS_SESI' },
    { key: 'absensi', label: 'Absensi Siswa', path: '/absensi/siswa', icon: 'clipboard', menu: 'ABS_ABSENSI' },
    { key: 'absensi-guru', label: 'Absensi Saya (Guru)', path: '/absensi/guru', icon: 'users', roles: ['PENGAJAR'] },
    { key: 'pengajuan', label: 'Pengajuan Perubahan', path: '/absensi/pengajuan', icon: 'pencil', menu: 'ABS_PENGAJUAN' },
    { key: 'hak-pengganti', label: 'Hak Pengganti', path: '/absensi/hak-pengganti', icon: 'link', menu: 'ABS_HAK_PENGGANTI' },
    { key: 'log', label: 'Log Absensi', path: '/absensi/log', icon: 'file', menu: 'ABS_LOG' },
    { key: 'konfigurasi', label: 'Konfigurasi Absensi', path: '/absensi/konfigurasi', icon: 'settings', menu: 'ABS_PENGATURAN' },
  ] },
  { key: 'keuangan', label: 'Keuangan', icon: 'wallet', items: [
    { key: 'tagihan', label: 'Tagihan', path: '/keuangan/tagihan', icon: 'receipt', menu: 'TAGIHAN' },
    { key: 'pembayaran', label: 'Pembayaran', path: '/keuangan/pembayaran', icon: 'card', menu: 'PEMBAYARAN' },
    { key: 'invoice', label: 'Invoice', path: '/keuangan/invoice', icon: 'file', menu: 'INVOICE' },
    { key: 'kwitansi', label: 'E-Kwitansi', path: '/keuangan/kwitansi', icon: 'receipt', menu: 'KWITANSI' },
    { key: 'pengeluaran', label: 'Pengeluaran', path: '/keuangan/pengeluaran', icon: 'wallet', menu: 'PENGELUARAN' },
    { key: 'kas', label: 'Kas & Saldo', path: '/keuangan/kas', icon: 'wallet', menu: 'KAS' },
    { key: 'rekening', label: 'Rekening', path: '/keuangan/rekening', icon: 'card', menu: 'REKENING' },
    { key: 'laporan', label: 'Laporan Keuangan', path: '/keuangan/laporan', icon: 'chart', menu: 'LAPORAN_KEUANGAN' },
    { key: 'jurnal', label: 'Jurnal Umum', path: '/keuangan/jurnal', icon: 'book', menu: 'JURNAL' },
    { key: 'akun', label: 'Daftar Akun', path: '/keuangan/akun', icon: 'layers', menu: 'DAFTAR_AKUN' },
  ] },
  { key: 'assessment', label: 'Assessment Reguler', icon: 'book', items: [
    { key: 'asm-dashboard', label: 'Ringkasan', path: '/assessment', icon: 'chart', menu: 'ASM_DASHBOARD' },
    { key: 'asm-bank', label: 'Bank Soal', path: '/assessment/bank-soal', icon: 'book', menus: ['ASM_BANK_SOAL', 'TKA_BANK_SOAL'] },
    { key: 'asm-paket', label: 'Paket & Penugasan', path: '/assessment/paket', icon: 'layers', menus: ['ASM_PAKET', 'ASM_PENUGASAN'] },
    { key: 'asm-hasil', label: 'Hasil & Analisis', path: '/assessment/hasil', icon: 'trend', menus: ['ASM_HASIL', 'ASM_LAPORAN'] },
    { key: 'asm-generator', label: 'Generator Soal AI', path: '/assessment/generator', icon: 'bot', menu: 'ASM_GENERATOR_AI' },
    { key: 'asm-referensi', label: 'Referensi & Pengaturan', path: '/assessment/referensi', icon: 'settings', menus: ['ASM_REFERENSI', 'ASM_PENGATURAN'] },
  ] },
  { key: 'tka', label: 'Modul TKA', icon: 'clipboard', items: [
    { key: 'tka-paket', label: 'Paket Simulasi TKA', path: '/tka/paket', icon: 'layers', menu: 'TKA_PAKET' },
    { key: 'tka-ujian', label: 'Penjadwalan & Sesi Ujian', path: '/tka/ujian', icon: 'calendar', menu: 'TKA_UJIAN' },
    { key: 'tka-hasil', label: 'Hasil & Analisis TKA', path: '/tka/hasil', icon: 'trend', menu: 'TKA_UJIAN' },
  ] },
  { key: 'komunikasi', label: 'Komunikasi', icon: 'megaphone', items: [
    { key: 'pengumuman', label: 'Pengumuman', path: '/komunikasi/pengumuman', icon: 'megaphone', menu: 'PENGUMUMAN' },
  ] },
  { key: 'intelligence', label: 'Intelligence', icon: 'chart', items: [
    { key: 'intel-siswa', label: 'Intelligence Siswa', path: '/intelligence/siswa', icon: 'trend', roles: ['SUPERADMIN', 'ADMIN'] },
    { key: 'intel-operasional', label: 'Intelligence Operasional', path: '/intelligence/operasional', icon: 'chart', roles: ['SUPERADMIN', 'ADMIN'] },
    { key: 'intel-keuangan', label: 'Intelligence Keuangan', path: '/intelligence/keuangan', icon: 'wallet', roles: ['SUPERADMIN', 'ADMIN_KEUANGAN'] },
  ] },
  { key: 'kualitas-guru', label: 'Kualitas Guru', icon: 'star', items: [
    { key: 'format-observasi', label: 'Format Observasi Kelas', path: '/kualitas-guru/format-observasi', icon: 'file', roles: ['SUPERADMIN', 'ADMIN'] },
    { key: 'format-kuesioner', label: 'Format Kuesioner Siswa', path: '/kualitas-guru/format-kuesioner', icon: 'pencil', roles: ['SUPERADMIN', 'ADMIN'] },
    { key: 'format-tes', label: 'Format Tes Kompetensi', path: '/kualitas-guru/format-tes', icon: 'settings', roles: ['SUPERADMIN', 'ADMIN'] },
    { key: 'bank-soal-guru', label: 'Bank Soal Kompetensi', path: '/kualitas-guru/bank-soal', icon: 'book', roles: ['SUPERADMIN', 'ADMIN'] },
    { key: 'paket-tes-guru', label: 'Paket & Jadwal Tes', path: '/kualitas-guru/paket-tes', icon: 'calendar', roles: ['SUPERADMIN', 'ADMIN'] },
    { key: 'tes-saya', label: 'Tes Kompetensi Saya', path: '/kualitas-guru/tes-saya', icon: 'pencil', roles: ['PENGAJAR'] },
  ] },
  { key: 'sistem', label: 'Manajemen Sistem', icon: 'shield', items: [
    { key: 'pendaftaran', label: 'Pendaftaran & Akun', path: '/sistem/akun', icon: 'users', roles: ['SUPERADMIN'] },
    { key: 'ai', label: 'AI Engine & Analisa Guru', path: '/sistem/ai', icon: 'bot', roles: ['SUPERADMIN'] },
    { key: 'ai-pengaturan', label: 'Pengaturan AI', path: '/sistem/ai/pengaturan', icon: 'settings', roles: ['SUPERADMIN'] },
    { key: 'lembaga', label: 'Pengaturan Lembaga', path: '/sistem/lembaga', icon: 'settings', roles: ['SUPERADMIN', 'ADMIN'] },
    { key: 'hak-akses', label: 'Pengaturan Hak Akses', path: '/sistem/hak-akses', icon: 'shield', roles: ['SUPERADMIN'] },
  ] },
];

/** Navigasi portal (ORANG_TUA dan SISWA), tampilan mobile portal. */
export const PORTAL_NAV: NavItem[] = [
  { key: 'profil', label: 'Profil Anak', path: '/portal/profil', icon: 'user', menu: 'SISWA' },
  { key: 'jadwal', label: 'Jadwal', path: '/portal/jadwal', icon: 'calendar', menu: 'JADWAL' },
  { key: 'absensi', label: 'Absensi', path: '/portal/absensi', icon: 'clipboard', menu: 'ABS_RIWAYAT_SAYA' },
  { key: 'perkembangan', label: 'Perkembangan', path: '/portal/perkembangan', icon: 'trend', menu: 'NILAI' },
  { key: 'nilai', label: 'Hasil Assessment', path: '/portal/hasil', icon: 'star', menu: 'ASM_HASIL_SAYA' },
  { key: 'ujian', label: 'Ujian & Latihan', path: '/portal/ujian', icon: 'book', menu: 'ASM_UJIAN' },
  { key: 'tka', label: 'Ujian TKA', path: '/portal/tka', icon: 'book', menu: 'TKA_UJIAN' },
  { key: 'kuesioner', label: 'Kuesioner Guru', path: '/portal/kuesioner', icon: 'pencil', menu: 'TQ_KUESIONER' },
  { key: 'tagihan', label: 'Tagihan', path: '/portal/tagihan', icon: 'receipt', menu: 'TAGIHAN' },
  { key: 'pembayaran', label: 'Pembayaran', path: '/portal/pembayaran', icon: 'card', menu: 'PEMBAYARAN' },
  { key: 'pengumuman', label: 'Pengumuman', path: '/portal/pengumuman', icon: 'megaphone', menu: 'PENGUMUMAN' },
  { key: 'hak-pengganti', label: 'Hak Pengganti', path: '/portal/hak-pengganti', icon: 'link', menu: 'ABS_HAK_SAYA' },
];

export const PORTAL_ROLES: Role[] = ['ORANG_TUA', 'SISWA'];
export const isPortalRole = (role: Role | undefined) => !!role && PORTAL_ROLES.includes(role);

export function canSee(item: NavItem, role: Role, menus: MenuPermission[]): boolean {
  if (item.roles?.includes(role)) return true;
  const kode = item.menus ?? (item.menu ? [item.menu] : []);
  return kode.some((k) => menus.some((x) => x.kode_menu === k && x.lihat));
}

/**
 * Rute lama yang kini menjadi tab di halaman gabungan (refactor Assessment, Batch 26a).
 * Tautan atau markah lama tetap berfungsi dan diarahkan ke tab yang sesuai.
 */
export const RUTE_LAMA: Record<string, string> = {
  '/assessment/penugasan': '/assessment/paket?tab=penugasan',
  '/assessment/laporan': '/assessment/hasil?tab=laporan',
  '/assessment/pengaturan': '/assessment/referensi?tab=pengaturan',
  '/tka/bank-soal': '/assessment/bank-soal?tab=tka',
};

export function visibleStaffNav(role: Role, menus: MenuPermission[]): NavGroup[] {
  return STAFF_NAV.map((g) => ({ ...g, items: g.items.filter((i) => canSee(i, role, menus)) })).filter((g) => g.items.length > 0);
}

export function visiblePortalNav(role: Role, menus: MenuPermission[]): NavItem[] {
  return PORTAL_NAV.filter((i) => canSee(i, role, menus)).map((i) =>
    role === 'SISWA' && i.key === 'profil' ? { ...i, label: 'Profil Saya' } : i,
  );
}

/** Semua item (untuk membuat rute). */
export const ALL_NAV_ITEMS: NavItem[] = [...STAFF_NAV.flatMap((g) => g.items), ...PORTAL_NAV];
