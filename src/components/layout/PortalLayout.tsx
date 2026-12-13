import { NavLink, Outlet } from 'react-router-dom';
import { CalendarDays, House, Receipt, User } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { cn } from '@/lib/cn';
import { BrandLembaga } from '@/components/shared/BrandLembaga';
import { PitaDemo } from '@/components/shared/PitaDemo';

/**
 * Layout portal ORANG_TUA dan SISWA (referensi desain mobile).
 * Di layar lebar konten dibatasi agar tetap nyaman; navigasi bawah selalu tersedia.
 */
export function PortalLayout() {
  const { can } = useAuth();
  const tabs = [
    { to: '/', label: 'Beranda', icon: House, show: true },
    { to: '/portal/jadwal', label: 'Jadwal', icon: CalendarDays, show: can('JADWAL') },
    { to: '/portal/tagihan', label: 'Tagihan', icon: Receipt, show: can('TAGIHAN') },
    { to: '/akun', label: 'Akun', icon: User, show: true },
  ].filter((t) => t.show);

  return (
    <div className="min-h-full bg-background">
      <PitaDemo />
      <header className="sticky top-0 z-30 border-b border-line bg-surface/95 backdrop-blur">
        <div className="mx-auto flex h-14 w-full max-w-[720px] items-center px-4"><BrandLembaga ukuranLogo={34} /></div>
      </header>
      <div className="mx-auto min-h-full w-full max-w-[720px] pb-28">
        <Outlet />
      </div>
      <nav aria-label="Navigasi bawah" className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface pb-[env(safe-area-inset-bottom)]">
        <ul className="mx-auto grid h-[72px] max-w-[720px]" style={{ gridTemplateColumns: `repeat(${tabs.length}, minmax(0, 1fr))` }}>
          {tabs.map((t) => (
            <li key={t.to}>
              <NavLink
                to={t.to}
                end
                className={({ isActive }) => cn('flex h-full flex-col items-center justify-center gap-1 text-[11px] font-semibold', isActive ? 'text-primary' : 'text-ink-muted')}
              >
                <t.icon className="h-[22px] w-[22px]" aria-hidden="true" />
                {t.label}
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>
    </div>
  );
}
