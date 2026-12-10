import { useState, type FormEvent } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { CircleAlert } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { Button, Field, Input, PasswordInput } from '@/components/ui';
import { errorMessage } from '@/services/apiClient';
import { BrandLembaga, useLembaga } from '@/components/shared/BrandLembaga';

const PROGRAMS = ['AHE', 'PRISMA', 'BEC', 'Tahsin & Tahfidz', 'Bimbel Prestasi'];

export function LoginPage() {
  const { status, login } = useAuth();
  const l = useLembaga();
  const navigate = useNavigate();
  const location = useLocation();
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  if (status === 'authenticated') return <Navigate to="/" replace />;

  const from = (location.state as { from?: string } | null)?.from ?? '/';

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!identifier.trim() || !password) {
      setError('Isi email/username dan password.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      await login(identifier, password);
      navigate(from, { replace: true });
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex min-h-full flex-col tablet:flex-row">
      <section className="flex flex-col gap-4 rounded-b-[32px] bg-gradient-to-br from-primary to-secondary px-6 pb-20 pt-12 text-white tablet:w-1/2 tablet:justify-between tablet:rounded-none tablet:p-14">
        <BrandLembaga ukuranLogo={52} terang />
        <div className="hidden max-w-[460px] flex-col gap-4 tablet:flex">
          <p className="text-4xl font-extrabold leading-tight tracking-tight">{l.tagline || `Satu sistem untuk belajar, absensi, dan keuangan ${l.nama_brand || l.nama_lembaga}.`}</p>
          <p className="text-base leading-relaxed opacity-90">Admin, pengajar, orang tua, dan siswa masuk dari pintu yang sama. Menu menyesuaikan peran masing-masing.</p>
        </div>
        <ul className="hidden flex-wrap gap-2.5 tablet:flex">
          {PROGRAMS.map((p) => (
            <li key={p} className="rounded-full bg-white/15 px-3.5 py-2 text-[13px] font-semibold">{p}</li>
          ))}
        </ul>
      </section>

      <section className="-mt-12 flex flex-1 justify-center px-5 pb-10 tablet:mt-0 tablet:items-center">
        <form onSubmit={submit} noValidate className="flex w-full max-w-[400px] flex-col gap-4 self-start rounded-[22px] border border-line bg-surface p-6 shadow-float tablet:self-auto tablet:p-8">
          <div className="flex flex-col gap-1.5">
            <h1 className="text-2xl font-extrabold">Masuk</h1>
            <p className="text-sm text-ink-muted">Gunakan email atau username dan password Anda.</p>
          </div>
          <Field label="Email atau username">
            {(id) => <Input id={id} autoComplete="username" placeholder="nama@email.com" value={identifier} onChange={(e) => setIdentifier(e.target.value)} />}
          </Field>
          <Field label="Password">
            {(id) => <PasswordInput id={id} autoComplete="current-password" placeholder="Minimal 8 karakter" value={password} onChange={(e) => setPassword(e.target.value)} />}
          </Field>
          {error && (
            <div role="alert" className="flex gap-2.5 rounded-input bg-danger-bg px-3.5 py-3 text-[13px] leading-snug text-[#8E1C12]">
              <CircleAlert className="mt-px h-[18px] w-[18px] shrink-0" aria-hidden="true" />
              <span>{error}</span>
            </div>
          )}
          <Button type="submit" size="lg" block loading={busy}>
            Masuk
          </Button>
          <p className="text-center text-[13px] text-ink-muted">Lupa password? Hubungi admin {l.nama_brand || 'lembaga'} untuk reset.</p>
          <p className="text-center text-[13px] text-ink-muted">
            Belum punya akun?{' '}
            <Link to="/daftar" className="font-bold text-primary hover:text-primary-dark">
              Daftar
            </Link>
          </p>
          <p className="text-center text-[13px] text-ink-muted">
            Calon siswa baru?{' '}
            <Link to="/daftar-siswa" className="font-bold text-primary hover:text-primary-dark">
              Isi formulir pendaftaran siswa
            </Link>
          </p>
        </form>
      </section>
    </div>
  );
}
