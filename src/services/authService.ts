import { call } from './apiClient';
import type { LoginResult, MyPermissions, SessionUser } from '@/types/api';

/** Layanan autentikasi. Semua nama action sesuai api.gs (Batch 8c). */
export const authService = {
  /** ingatSaya = false → proxy menyimpan sesi hanya sampai browser ditutup (backend tidak berubah). */
  login(identifier: string, password: string, ingatSaya = true) {
    return call<LoginResult>('auth.login', { identifier: identifier.trim(), password, ingat_saya: ingatSaya });
  },
  logout() {
    return call<null>('logout');
  },
  me() {
    return call<SessionUser>('me');
  },
  myPermissions() {
    return call<MyPermissions>('my_permissions');
  },
  changePassword(password_lama: string, password_baru: string) {
    return call<LoginResult>('auth.change_password', { password_lama, password_baru });
  },
  register(data: { nama_lengkap: string; email?: string; username?: string; role_diminta: 'PENGAJAR' | 'ORANG_TUA' | 'SISWA'; no_whatsapp?: string; keterangan?: string }) {
    return call<{ pendaftaran_id: string }>('auth.register', data);
  },
};
