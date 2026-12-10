import { Link } from 'react-router-dom';

/** Profil Saya dipindah ke ProfilePage.tsx (Batch 24b). */
export { AccountPage } from './ProfilePage';

export function NotFoundPage() {
  return (
    <div className="flex flex-col items-center gap-3 py-16 text-center">
      <h1 className="text-2xl font-extrabold">Halaman tidak ditemukan</h1>
      <p className="text-sm text-ink-muted">Menu ini tidak ada atau tidak tersedia untuk akun Anda.</p>
      <Link to="/" className="font-bold text-primary">Kembali ke beranda</Link>
    </div>
  );
}
