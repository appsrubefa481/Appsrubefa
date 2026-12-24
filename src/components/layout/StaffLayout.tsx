import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { Bell, ChevronDown, LogOut, Menu, Search, UserRound, X } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { visibleStaffNav, type NavGroup } from '@/config/navigation';
import { Icon } from '@/components/shared/Icon';
import { cn } from '@/lib/cn';
import { inisial, ROLE_LABEL } from '@/utils/format';
import { BrandLembaga } from '@/components/shared/BrandLembaga';
import { TombolInstal } from '@/components/shared/TombolInstal';
import { PitaDemo } from '@/components/shared/PitaDemo';

/** Layout peran pengelola: sidebar permanen (>=1200px), sidebar ringkas (tablet), drawer (mobile). */
export function StaffLayout() {
  const { user, menus, logout } = useAuth();
  const [drawer, setDrawer] = useState(false);
  const location = useLocation();
  const groups = user ? visibleStaffNav(user.role, menus) : [];

  useEffect(() => setDrawer(false), [location.pathname]);

  return (
    <div className="flex min-h-full">
      <aside className="hidden w-[264px] shrink-0 border-r border-line bg-surface desktop:block">
        <Sidebar groups={groups} onLogout={logout} />
      </aside>

      {drawer && (
        <div className="fixed inset-0 z-40 desktop:hidden" role="dialog" aria-modal="true" aria-label="Menu navigasi">
          <button className="absolute inset-0 bg-ink/40" aria-label="Tutup menu" onClick={() => setDrawer(false)} />
          <aside className="absolute inset-y-0 left-0 w-[280px] max-w-[85vw] overflow-y-auto bg-surface shadow-float">
            <Sidebar groups={groups} onLogout={logout} onClose={() => setDrawer(false)} />
          </aside>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-[72px] items-center gap-3 border-b border-line bg-background/90 px-4 backdrop-blur tablet:px-8">
          <button className="flex h-11 w-11 items-center justify-center rounded-button text-ink hover:bg-surface desktop:hidden" aria-label="Buka menu" onClick={() => setDrawer(true)}>
            <Menu className="h-6 w-6" aria-hidden="true" />
          </button>
          <BrandLembaga ukuranLogo={34} className="max-w-[60vw] tablet:max-w-[280px] desktop:hidden" />
          <label className="hidden h-11 max-w-[460px] flex-1 items-center gap-2.5 rounded-button border border-line bg-surface px-4 text-ink-muted tablet:flex">
            <Search className="h-[18px] w-[18px]" aria-hidden="true" />
            <input aria-label="Cari" placeholder="Cari menu..." className="flex-1 bg-transparent text-sm text-ink outline-none placeholder:text-ink-soft" />
          </label>
          <div className="ml-auto flex items-center gap-3">
            <button className="flex h-11 w-11 items-center justify-center rounded-button border border-line bg-surface text-ink" aria-label="Notifikasi (belum tersedia)" title="Notifikasi belum tersedia di backend" disabled>
              <Bell className="h-5 w-5" aria-hidden="true" />
            </button>
            {user && (
              <Link to="/akun" title="Profil Saya" aria-label="Profil Saya" className="flex items-center gap-2.5 rounded-button hover:opacity-90">
                <div className="hidden text-right tablet:block">
                  <div className="text-sm font-bold">{user.nama_lengkap}</div>
                  <div className="text-xs text-ink-muted">{ROLE_LABEL[user.role] ?? user.role}</div>
                </div>
                <div className="flex h-11 w-11 items-center justify-center rounded-full bg-lavender text-sm font-extrabold text-primary" aria-hidden="true">
                  {inisial(user.nama_lengkap)}
                </div>
              </Link>
            )}
          </div>
        </header>
        <PitaDemo />
        <main className="mx-auto w-full max-w-[1400px] flex-1 px-4 py-6 tablet:px-8">
          <Outlet />
        </main>
      </div>
    </div>
  );
}

function Sidebar({ groups, onLogout, onClose }: { groups: NavGroup[]; onLogout: () => void; onClose?: () => void }) {
  const location = useLocation();
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const isOpen = (g: NavGroup) => open[g.key] ?? g.items.some((i) => i.path !== '/' && location.pathname.startsWith(i.path));

  return (
    <nav aria-label="Menu utama" className="flex h-full min-h-screen flex-col gap-5 px-4 py-6">
      <div className="flex items-center justify-between gap-2 px-2">
        <BrandLembaga className="flex-1" />
        {onClose && (
          <button className="flex h-10 w-10 items-center justify-center rounded-button text-ink-muted" aria-label="Tutup menu" onClick={onClose}>
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        )}
      </div>

      <ul className="flex flex-col gap-1">
        {groups.map((g) =>
          g.items.length === 1 ? (
            <li key={g.key}>
              <SideLink to={g.items[0]!.path} icon={g.icon} label={g.items[0]!.label} end />
            </li>
          ) : (
            <li key={g.key}>
              <button
                className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-[#4A4D63] hover:bg-background"
                aria-expanded={isOpen(g)}
                onClick={() => setOpen((o) => ({ ...o, [g.key]: !isOpen(g) }))}
              >
                <Icon name={g.icon} className="h-[18px] w-[18px]" />
                <span className="flex-1 text-left">{g.label}</span>
                <ChevronDown className={cn('h-4 w-4 transition-transform', isOpen(g) && 'rotate-180')} aria-hidden="true" />
              </button>
              {isOpen(g) && (
                <ul className="ml-4 mt-1 flex flex-col gap-0.5 border-l border-line pl-3">
                  {g.items.map((i) => (
                    <li key={i.key}>
                      <NavLink
                        to={i.path}
                        end
                        className={({ isActive }) =>
                          cn('block rounded-lg px-3 py-2 text-[13px]', isActive ? 'bg-lavender font-semibold text-primary' : 'text-[#4A4D63] hover:bg-background')
                        }
                      >
                        {i.label}
                      </NavLink>
                    </li>
                  ))}
                </ul>
              )}
            </li>
          ),
        )}
      </ul>

      <div className="mt-auto flex flex-col gap-5">
      <TombolInstal gaya="menu" />
      <NavLink to="/akun" onClick={onClose} className={({ isActive }) => cn('flex items-center gap-3 rounded-xl px-3 py-3 text-sm font-medium hover:bg-background hover:text-ink', isActive ? 'bg-lavender text-primary' : 'text-ink-muted')}>
        <UserRound className="h-[18px] w-[18px]" aria-hidden="true" /> Profil Saya
      </NavLink>
      <button onClick={onLogout} className="flex items-center gap-3 rounded-xl px-3 py-3 text-sm font-medium text-ink-muted hover:bg-background hover:text-ink">
        <LogOut className="h-[18px] w-[18px]" aria-hidden="true" /> Keluar
      </button>
      </div>
    </nav>
  );
}

function SideLink({ to, icon, label, end }: { to: string; icon: NavGroup['icon']; label: string; end?: boolean }) {
  return (
    <NavLink
      to={to}
      end={end}
      className={({ isActive }) =>
        cn('flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm', isActive ? 'bg-lavender font-semibold text-primary' : 'font-medium text-[#4A4D63] hover:bg-background')
      }
    >
      <Icon name={icon} className="h-[18px] w-[18px]" />
      {label}
    </NavLink>
  );
}
