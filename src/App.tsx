import type { ReactNode } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { ALL_NAV_ITEMS, canSee, isPortalRole, type NavItem } from '@/config/navigation';
import { StaffLayout } from '@/components/layout/StaffLayout';
import { PortalLayout } from '@/components/layout/PortalLayout';
import { ComingSoon, ErrorState, FullPageLoader } from '@/components/shared/States';
import { LoginPage } from '@/pages/auth/LoginPage';
import { RegisterPage } from '@/pages/auth/RegisterPage';
import { ChangePasswordPage } from '@/pages/auth/ChangePasswordPage';
import { AccountPage, NotFoundPage, PortalHome, StaffHome } from '@/pages/common/HomePages';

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

/** Halaman modul: hanya tampil bila menu diizinkan (tampilan saja; backend tetap memeriksa). */
function ModulePage({ item }: { item: NavItem }) {
  const { user, menus } = useAuth();
  if (!user || !canSee(item, user.role, menus)) return <NotFoundPage />;
  return <ComingSoon title={item.label} />;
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
        <Route index element={portal ? <PortalHome /> : <StaffHome />} />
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
      <SessionGate>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/daftar" element={<RegisterPage />} />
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
