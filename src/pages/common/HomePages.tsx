import { Link } from 'react-router-dom';
import { Bell, LogOut } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { visiblePortalNav, visibleStaffNav } from '@/config/navigation';
import { Icon } from '@/components/shared/Icon';
import { Button, Card } from '@/components/ui';
import { formatHariTanggal, inisial, ROLE_LABEL, sapaan } from '@/utils/format';
import { cn } from '@/lib/cn';

const TONES = [
  ['bg-lavender', 'bg-lavender-icon'],
  ['bg-peach', 'bg-peach-icon'],
  ['bg-softblue', 'bg-softblue-icon'],
  ['bg-mint', 'bg-mint-icon'],
  ['bg-softpink', 'bg-softpink-icon'],
  ['bg-softyellow', 'bg-softyellow-icon'],
] as const;

/**
 * Beranda pengelola (Tahap 3a): sapaan + akses cepat dari menu yang diizinkan.
 * Statistik, grafik, dan tabel dashboard per role dibangun di Tahap 3b memakai data asli.
 */
export function StaffHome() {
  const { user, menus } = useAuth();
  if (!user) return null;
  const items = visibleStaffNav(user.role, menus).flatMap((g) => g.items).filter((i) => i.path !== '/').slice(0, 12);

  return (
    <div className="flex flex-col gap-6">
      <section className="rounded-card bg-primary px-6 py-7 text-white tablet:px-8">
        <p className="text-[13px] opacity-85">{formatHariTanggal(new Date())}</p>
        <h1 className="mt-1 text-2xl font-extrabold tablet:text-[28px]">
          {sapaan()}, {user.nama_lengkap}
        </h1>
        <p className="mt-2 max-w-xl text-[15px] leading-relaxed opacity-90">Anda masuk sebagai {ROLE_LABEL[user.role]}. Ringkasan dashboard sedang disiapkan.</p>
      </section>

      <section className="flex flex-col gap-3.5">
        <h2 className="text-lg font-bold">Akses cepat</h2>
        {items.length === 0 ? (
          <Card className="p-6 text-sm text-ink-muted">Belum ada menu untuk akun ini. Hubungi admin RUBEFA untuk pengaturan hak akses.</Card>
        ) : (
          <div className="grid grid-cols-2 gap-3.5 tablet:grid-cols-4 desktop:grid-cols-6">
            {items.map((i, n) => {
              const [bg, ic] = TONES[n % TONES.length]!;
              return (
                <Link key={i.key} to={i.path} className={cn('flex flex-col gap-2 rounded-[18px] p-4 transition-shadow hover:shadow-soft', bg)}>
                  <span className={cn('flex h-11 w-11 items-center justify-center rounded-full text-white', ic)}>
                    <Icon name={i.icon} className="h-[22px] w-[22px]" />
                  </span>
                  <span className="text-[13px] font-bold text-ink">{i.label}</span>
                </Link>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}

/** Beranda portal ORANG_TUA / SISWA (referensi desain mobile). */
export function PortalHome() {
  const { user, menus } = useAuth();
  if (!user) return null;
  const items = visiblePortalNav(user.role, menus);

  return (
    <div className="flex flex-col">
      <header className="flex flex-col gap-4 rounded-b-[28px] bg-gradient-to-br from-primary to-secondary px-5 pb-8 pt-6 text-white">
        <div className="flex items-center justify-between">
          <div className="text-lg font-extrabold">{user.role === 'SISWA' ? 'Portal Siswa' : 'Portal Orang Tua'}</div>
          <div className="flex items-center gap-2.5">
            <button className="flex h-11 w-11 items-center justify-center rounded-button bg-white/15" aria-label="Notifikasi (belum tersedia)" disabled>
              <Bell className="h-5 w-5" aria-hidden="true" />
            </button>
            <Link to="/akun" className="flex h-11 w-11 items-center justify-center rounded-full bg-white text-sm font-extrabold text-primary" aria-label="Akun saya">
              {inisial(user.nama_lengkap)}
            </Link>
          </div>
        </div>
        <div>
          <p className="text-[15px] font-semibold">Assalamu’alaikum, {user.nama_lengkap}</p>
          <p className="text-[13px] opacity-90">{formatHariTanggal(new Date())}</p>
        </div>
      </header>

      <section className="flex flex-col gap-3.5 px-5 pt-6">
        <h2 className="text-lg font-bold">Akses cepat</h2>
        {items.length === 0 ? (
          <Card className="p-5 text-sm text-ink-muted">Akun Anda belum terhubung ke data {user.role === 'SISWA' ? 'siswa' : 'anak'}. Hubungi admin RUBEFA.</Card>
        ) : (
          <div className="grid grid-cols-3 gap-2.5 tablet:grid-cols-4">
            {items.map((i, n) => {
              const [bg, ic] = TONES[n % TONES.length]!;
              return (
                <Link key={i.key} to={i.path} className={cn('flex min-h-[108px] min-w-0 flex-col gap-1.5 rounded-[18px] px-2 py-3 min-[380px]:px-2.5 shadow-[0_6px_16px_rgba(57,32,120,0.06)]', bg)}>
                  <span className={cn('mb-1 flex h-[42px] w-[42px] items-center justify-center rounded-full text-white', ic)}>
                    <Icon name={i.icon} className="h-[22px] w-[22px]" />
                  </span>
                  <span className="text-[11px] font-bold leading-tight tracking-[-0.01em] text-ink break-words min-[380px]:text-[12px]">{i.label}</span>
                </Link>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}

/** Halaman akun portal: profil singkat, ganti password, keluar. */
export function AccountPage() {
  const { user, logout } = useAuth();
  if (!user) return null;
  return (
    <div className="flex flex-col gap-5 px-5 py-8">
      <h1 className="text-2xl font-extrabold">Akun saya</h1>
      <Card className="flex items-center gap-4 p-5">
        <div className="flex h-14 w-14 items-center justify-center rounded-full bg-lavender text-lg font-extrabold text-primary" aria-hidden="true">{inisial(user.nama_lengkap)}</div>
        <div className="min-w-0">
          <div className="truncate font-bold">{user.nama_lengkap}</div>
          <div className="truncate text-sm text-ink-muted">{user.email || user.username}</div>
          <div className="text-xs text-ink-muted">{ROLE_LABEL[user.role]}</div>
        </div>
      </Card>
      <Link to="/ganti-password" className="rounded-card border border-line bg-surface p-4 font-semibold">Ganti password</Link>
      <Button variant="danger" size="lg" onClick={() => void logout()}>
        <LogOut className="h-5 w-5" aria-hidden="true" /> Keluar
      </Button>
    </div>
  );
}

export function NotFoundPage() {
  return (
    <div className="flex flex-col items-center gap-3 py-16 text-center">
      <h1 className="text-2xl font-extrabold">Halaman tidak ditemukan</h1>
      <p className="text-sm text-ink-muted">Menu ini tidak ada atau tidak tersedia untuk akun Anda.</p>
      <Link to="/" className="font-bold text-primary">Kembali ke beranda</Link>
    </div>
  );
}
