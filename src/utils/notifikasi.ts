import type { Role } from '@/types/api';

/** Sumber notifikasi per role; sejalan hak akses backend (auth.registrations.* khusus SUPERADMIN, psb.* juga ADMIN). */
export function sumberNotifikasi(role: Role | undefined): { akun: boolean; siswa: boolean } {
  return { akun: role === 'SUPERADMIN', siswa: role === 'SUPERADMIN' || role === 'ADMIN' };
}

/** Angka pada lencana lonceng. '' = lencana tidak tampil. */
export function angkaLencana(n: number): string {
  return n <= 0 ? '' : n > 99 ? '99+' : String(n);
}
