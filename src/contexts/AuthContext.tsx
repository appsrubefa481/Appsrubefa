import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { ApiError, onPasswordChangeRequired, onSessionInvalid } from '@/services/apiClient';
import { authService } from '@/services/authService';
import type { MenuPermission, SessionUser } from '@/types/api';

type Status = 'loading' | 'anonymous' | 'authenticated' | 'error';

interface AuthState {
  status: Status;
  user: SessionUser | null;
  menus: MenuPermission[];
  /** Pesan bila status 'error' (mis. server tidak dapat dihubungi saat memuat sesi). */
  loadError: string;
  login: (identifier: string, password: string, ingatSaya?: boolean) => Promise<void>;
  logout: () => Promise<void>;
  changePassword: (lama: string, baru: string) => Promise<void>;
  reload: () => Promise<void>;
  /** Hanya untuk tampilan. Backend tetap memeriksa izin pada setiap aksi. */
  can: (kodeMenu: string, izin?: 'lihat' | 'tambah' | 'ubah' | 'hapus' | 'verifikasi') => boolean;
}

const AuthContext = createContext<AuthState | null>(null);

const SESSION_CODES = new Set(['SESSION_EXPIRED', 'UNAUTHENTICATED']);

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [status, setStatus] = useState<Status>('loading');
  const [user, setUser] = useState<SessionUser | null>(null);
  const [menus, setMenus] = useState<MenuPermission[]>([]);
  const [loadError, setLoadError] = useState('');

  const reset = useCallback(() => {
    setUser(null);
    setMenus([]);
    setStatus('anonymous');
    queryClient.clear();
  }, [queryClient]);

  const loadSession = useCallback(async () => {
    const [me, perms] = await Promise.all([authService.me(), authService.myPermissions()]);
    setUser(me);
    setMenus(perms.menus ?? []);
    setStatus('authenticated');
  }, []);

  const reload = useCallback(async () => {
    setStatus('loading');
    setLoadError('');
    try {
      await loadSession();
    } catch (e) {
      if (e instanceof ApiError && SESSION_CODES.has(e.code)) {
        reset();
      } else {
        setLoadError(e instanceof ApiError ? e.message : 'Gagal memuat sesi.');
        setStatus('error');
      }
    }
  }, [loadSession, reset]);

  useEffect(() => {
    void reload();
  }, [reload]);

  useEffect(() => {
    const off1 = onSessionInvalid(() => reset());
    const off2 = onPasswordChangeRequired(() => setUser((u) => (u ? { ...u, wajib_ganti_password: true } : u)));
    return () => {
      off1();
      off2();
    };
  }, [reset]);

  const login = useCallback(
    async (identifier: string, password: string, ingatSaya = true) => {
      await authService.login(identifier, password, ingatSaya); // proxy menyimpan token di cookie HttpOnly
      queryClient.clear();
      await loadSession();
    },
    [loadSession, queryClient],
  );

  const logout = useCallback(async () => {
    try {
      await authService.logout();
    } catch {
      // Cookie tetap dihapus proxy; abaikan galat jaringan saat keluar.
    }
    reset();
  }, [reset]);

  const changePassword = useCallback(
    async (lama: string, baru: string) => {
      await authService.changePassword(lama, baru); // backend menerbitkan token baru; sesi lama mati
      await loadSession();
    },
    [loadSession],
  );

  const can = useCallback<AuthState['can']>(
    (kodeMenu, izin = 'lihat') => {
      if (user?.role === 'SUPERADMIN') return true;
      const m = menus.find((x) => x.kode_menu === kodeMenu);
      return !!m && m[izin] === true;
    },
    [menus, user],
  );

  const value = useMemo<AuthState>(
    () => ({ status, user, menus, loadError, login, logout, changePassword, reload, can }),
    [status, user, menus, loadError, login, logout, changePassword, reload, can],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth harus dipakai di dalam AuthProvider');
  return ctx;
}
