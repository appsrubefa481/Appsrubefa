/** Kontrak respons API Gateway Apps Script (lihat laporan Tahap 1, bagian 5). */

export type Role = 'SUPERADMIN' | 'ADMIN' | 'ADMIN_KEUANGAN' | 'PENGAJAR' | 'ORANG_TUA' | 'SISWA';

export const ROLES: Role[] = ['SUPERADMIN', 'ADMIN', 'ADMIN_KEUANGAN', 'PENGAJAR', 'ORANG_TUA', 'SISWA'];

export interface ApiSuccess<T> {
  success: true;
  message: string;
  data: T;
  timestamp?: string;
}

export interface ApiFailure {
  success: false;
  message: string;
  /** Modul lama tidak selalu mengirim code; apiClient mengisinya dengan GENERAL_ERROR. */
  code?: string;
  timestamp?: string;
}

export type ApiResponse<T> = ApiSuccess<T> | ApiFailure;

/** Kode galat yang ditangani khusus oleh frontend. */
export type KnownErrorCode =
  | 'UNAUTHENTICATED'
  | 'SESSION_EXPIRED'
  | 'PASSWORD_CHANGE_REQUIRED'
  | 'FORBIDDEN'
  | 'ACTION_NOT_FOUND'
  | 'INVALID_CREDENTIALS'
  | 'ACCOUNT_LOCKED'
  | 'TOO_MANY_ATTEMPTS'
  | 'WEAK_PASSWORD'
  | 'VALIDATION_ERROR'
  | 'NOT_FOUND'
  | 'NETWORK_ERROR'
  | 'UPSTREAM_TIMEOUT'
  | 'UPSTREAM_ERROR'
  | 'NOT_CONFIGURED'
  | 'NOT_IMPLEMENTED'
  | 'GENERAL_ERROR';

export interface SessionUser {
  user_id: string;
  nama_lengkap: string;
  email: string;
  username: string;
  role: Role;
  terkait_id: string;
  wajib_ganti_password: boolean;
}

export interface MenuPermission {
  kode_menu: string;
  nama_menu: string;
  lihat: boolean;
  tambah: boolean;
  ubah: boolean;
  hapus: boolean;
  verifikasi: boolean;
  batasan_data: string;
}

export interface MyPermissions {
  role: Role;
  menus: MenuPermission[];
}

/** Data dari auth.login / auth.change_password setelah token dipindah ke cookie oleh proxy. */
export interface LoginResult {
  expires_in: number;
  wajib_ganti_password: boolean;
  user: Omit<SessionUser, 'wajib_ganti_password'>;
}
