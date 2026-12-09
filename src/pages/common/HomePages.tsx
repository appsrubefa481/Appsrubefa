import { Link } from 'react-router-dom';
import { LogOut } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { Button, Card } from '@/components/ui';
import { inisial, ROLE_LABEL } from '@/utils/format';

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
