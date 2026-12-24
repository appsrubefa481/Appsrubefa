import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { errorMessage } from '@/services/apiClient';
import { BrandingPanel } from '@/components/login/BrandingPanel';
import { LoginCard, TautanDaftar } from '@/components/login/LoginCard';
import { TombolInstal } from '@/components/shared/TombolInstal';
import { tujuanSetelahLogin } from '@/components/login/loginLogic';

/**
 * Halaman login RUBEFA SMART SYSTEM (Tahap 9a).
 * Autentikasi tidak berubah: auth.login (email/username + password) lewat proxy /api/rpc yang menyimpan token
 * di cookie HttpOnly; profil & peran diambil dari backend (me, my_permissions) oleh AuthContext.
 * Setelah login, "/" mengarahkan ke dasbor sesuai peran yang divalidasi backend.
 */
export function LoginLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen w-full flex-col overflow-x-hidden bg-[#F7F7FC] lg:flex-row">
      <BrandingPanel />
      <main className="relative -mt-12 flex flex-1 flex-col items-center gap-6 rounded-t-[28px] bg-[#F7F7FC] px-5 pb-10 pt-6 sm:px-8 lg:mt-0 lg:w-[43%] lg:justify-center lg:rounded-none lg:px-10 lg:py-12">
        {children}
      </main>
    </div>
  );
}

export function LoginPage() {
  const { status, login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  if (status === 'authenticated') return <Navigate to="/" replace />;
  const tujuan = tujuanSetelahLogin((location.state as { from?: unknown } | null)?.from);

  return (
    <LoginLayout>
      <LoginCard onLogin={async (identifier, password, ingatSaya) => {
        try { await login(identifier, password, ingatSaya); }
        catch (e) { throw new Error(errorMessage(e)); }
        navigate(tujuan, { replace: true });
      }} />
      <TombolInstal gaya="kartu" />
      <TautanDaftar />
    </LoginLayout>
  );
}
