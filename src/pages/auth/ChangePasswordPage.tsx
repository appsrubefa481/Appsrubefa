import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { CircleAlert, LockKeyhole } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { Button, Field, PasswordInput } from '@/components/ui';
import { errorMessage } from '@/services/apiClient';

/** Pemeriksaan awal di browser agar pengguna cepat tahu; aturan resmi tetap di backend (PasswordAuth.gs). */
export function checkPassword(baru: string, ulang: string, lama: string, ctx: { email?: string; username?: string; nama?: string }): string {
  if (baru.length < 8) return 'Password baru minimal 8 karakter.';
  if (baru.length > 100) return 'Password baru maksimal 100 karakter.';
  if (!/[A-Za-z]/.test(baru) || !/\d/.test(baru)) return 'Password baru harus memuat huruf dan angka.';
  if (baru === lama) return 'Password baru harus berbeda dari password lama.';
  const l = baru.toLowerCase();
  const ban = [ctx.email, ctx.email?.split('@')[0], ctx.username, ctx.nama].map((x) => (x ?? '').trim().toLowerCase()).filter((x) => x.length >= 4);
  if (ban.includes(l)) return 'Password tidak boleh sama dengan email, username, atau nama Anda.';
  if (baru !== ulang) return 'Ulangan password baru tidak sama.';
  return '';
}

export function ChangePasswordPage({ forced = false }: { forced?: boolean }) {
  const { user, changePassword, logout } = useAuth();
  const navigate = useNavigate();
  const [lama, setLama] = useState('');
  const [baru, setBaru] = useState('');
  const [ulang, setUlang] = useState('');
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    const msg = !lama ? 'Isi password awal / lama.' : checkPassword(baru, ulang, lama, { email: user?.email, username: user?.username, nama: user?.nama_lengkap });
    if (msg) {
      setError(msg);
      return;
    }
    setBusy(true);
    setError('');
    try {
      await changePassword(lama, baru);
      setDone(true);
      if (forced) navigate('/', { replace: true });
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto flex min-h-full w-full max-w-[440px] flex-col gap-5 px-5 py-10">
      <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-lavender text-primary">
        <LockKeyhole className="h-7 w-7" aria-hidden="true" />
      </div>
      <div className="flex flex-col gap-2">
        <h1 className="text-2xl font-extrabold">{forced ? 'Buat password baru' : 'Ganti password'}</h1>
        <p className="text-sm leading-relaxed text-ink-muted">
          {forced
            ? 'Ini login pertama Anda atau password baru saja direset admin. Ganti password awal sebelum melanjutkan.'
            : 'Setelah diganti, perangkat lain yang memakai akun ini akan diminta login ulang.'}
        </p>
      </div>
      <form onSubmit={submit} noValidate className="flex flex-col gap-4 rounded-card border border-line bg-surface p-5">
        <Field label="Password awal / lama">{(id) => <PasswordInput id={id} autoComplete="current-password" value={lama} onChange={(e) => setLama(e.target.value)} />}</Field>
        <Field label="Password baru">{(id) => <PasswordInput id={id} autoComplete="new-password" value={baru} onChange={(e) => setBaru(e.target.value)} />}</Field>
        <Field label="Ulangi password baru">{(id) => <PasswordInput id={id} autoComplete="new-password" value={ulang} onChange={(e) => setUlang(e.target.value)} />}</Field>
        <ul className="list-disc rounded-input bg-background py-3 pl-8 pr-3.5 text-[13px] leading-7 text-[#4A4D63]">
          <li>Minimal 8 karakter</li>
          <li>Memuat huruf dan angka</li>
          <li>Bukan email, username, atau nama Anda</li>
          <li>Berbeda dari password lama</li>
        </ul>
        {error && (
          <div role="alert" className="flex gap-2.5 rounded-input bg-danger-bg px-3.5 py-3 text-[13px] text-[#8E1C12]">
            <CircleAlert className="mt-px h-[18px] w-[18px] shrink-0" aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}
        {done && !forced && (
          <div role="status" className="rounded-input bg-success-bg px-3.5 py-3 text-[13px] text-success">
            Password berhasil diganti.
          </div>
        )}
        <Button type="submit" size="lg" block loading={busy}>
          Simpan{forced ? ' dan lanjutkan' : ''}
        </Button>
      </form>
      {forced && (
        <Button variant="ghost" onClick={() => void logout()}>
          Keluar
        </Button>
      )}
    </div>
  );
}
