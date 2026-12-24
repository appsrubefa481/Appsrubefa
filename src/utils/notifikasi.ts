import type { Role } from '@/types/api';

/** Sumber notifikasi per role; sejalan hak akses backend (auth.registrations.* khusus SUPERADMIN, psb.* juga ADMIN). */
export function sumberNotifikasi(role: Role | undefined): { akun: boolean; siswa: boolean } {
  return { akun: role === 'SUPERADMIN', siswa: role === 'SUPERADMIN' || role === 'ADMIN' };
}

/** Angka pada lencana lonceng. '' = lencana tidak tampil. */
export function angkaLencana(n: number): string {
  return n <= 0 ? '' : n > 99 ? '99+' : String(n);
}

/** Halaman yang dibuka saat notifikasi diketuk. */
export function tujuanNotifikasi(jenis: string): string {
  return jenis === 'PENDAFTARAN_SISWA' ? '/data/pendaftaran-siswa' : '/sistem/akun';
}

/** Backend belum memasang Batch 31a → lonceng memakai daftar pendaftaran yang menunggu. */
export function perluCadangan(kode: string | undefined): boolean {
  return kode === 'ACTION_NOT_FOUND' || kode === 'SETUP_REQUIRED';
}

/** "baru saja", "5 menit lalu", "3 jam lalu", "2 hari lalu". */
export function waktuLalu(iso: string, sekarang: number): string {
  const t = Date.parse(iso);
  if (Number.isNaN(t)) return '';
  const m = Math.floor((sekarang - t) / 60_000);
  if (m < 1) return 'baru saja';
  if (m < 60) return `${m} menit lalu`;
  if (m < 1440) return `${Math.floor(m / 60)} jam lalu`;
  return `${Math.floor(m / 1440)} hari lalu`;
}
