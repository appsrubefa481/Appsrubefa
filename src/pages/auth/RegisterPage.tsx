import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { CircleAlert, CircleCheck } from 'lucide-react';
import { Button, Field, Input } from '@/components/ui';
import { authService } from '@/services/authService';
import { errorMessage } from '@/services/apiClient';

type RoleDaftar = 'ORANG_TUA' | 'PENGAJAR' | 'SISWA';
const ROLE_OPSI: { value: RoleDaftar; label: string }[] = [
  { value: 'ORANG_TUA', label: 'Orang tua / wali' },
  { value: 'PENGAJAR', label: 'Pengajar' },
  { value: 'SISWA', label: 'Siswa' },
];

/** Pendaftaran akun (auth.register). Akun aktif setelah disetujui SUPERADMIN. */
export function RegisterPage() {
  const [form, setForm] = useState({ nama_lengkap: '', email: '', username: '', no_whatsapp: '', role_diminta: 'ORANG_TUA' as RoleDaftar, keterangan: '' });
  const [error, setError] = useState('');
  const [doneId, setDoneId] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof form) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [k]: e.target.value }));

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (form.nama_lengkap.trim().length < 3) return setError('Nama lengkap minimal 3 karakter.');
    if (!form.email.trim() && !form.username.trim()) return setError('Isi email atau username.');
    setBusy(true);
    setError('');
    try {
      const r = await authService.register({
        nama_lengkap: form.nama_lengkap.trim(),
        email: form.email.trim() || undefined,
        username: form.username.trim().toLowerCase() || undefined,
        no_whatsapp: form.no_whatsapp.trim() || undefined,
        role_diminta: form.role_diminta,
        keterangan: form.keterangan.trim() || undefined,
      });
      setDoneId(r.pendaftaran_id);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  if (doneId) {
    return (
      <div className="mx-auto flex min-h-full max-w-[440px] flex-col items-center justify-center gap-4 px-5 py-10 text-center">
        <CircleCheck className="h-12 w-12 text-success" aria-hidden="true" />
        <h1 className="text-2xl font-extrabold">Pendaftaran diterima</h1>
        <p className="text-sm text-ink-muted">
          Nomor pendaftaran <b className="text-ink">{doneId}</b>. Admin RUBEFA akan memeriksa dan memberi password awal. Anda wajib menggantinya saat login pertama.
        </p>
        <Link to="/login" className="font-bold text-primary">Kembali ke halaman masuk</Link>
      </div>
    );
  }

  return (
    <div className="mx-auto flex min-h-full w-full max-w-[480px] flex-col gap-5 px-5 py-10">
      <div className="flex flex-col gap-2">
        <h1 className="text-2xl font-extrabold">Daftar akun RUBEFA</h1>
        <p className="text-sm text-ink-muted">Akun aktif setelah disetujui admin RUBEFA.</p>
        <p className="rounded-input bg-lavender px-3 py-2 text-[13px]">Mendaftarkan anak sebagai siswa baru? Gunakan <Link to="/daftar-siswa" className="font-bold text-primary">formulir pendaftaran siswa</Link> — akun siswa dan orang tua dibuat sekaligus.</p>
      </div>
      <form onSubmit={submit} noValidate className="flex flex-col gap-4 rounded-card border border-line bg-surface p-5">
        <Field label="Nama lengkap">{(id) => <Input id={id} autoComplete="name" value={form.nama_lengkap} onChange={set('nama_lengkap')} />}</Field>
        <Field label="Daftar sebagai">
          {(id) => (
            <select id={id} value={form.role_diminta} onChange={set('role_diminta')} className="h-12 rounded-input border border-line-strong bg-surface px-3 text-[15px]">
              {ROLE_OPSI.map((o) => (
                <option key={o.value} value={o.value}>{o.label}</option>
              ))}
            </select>
          )}
        </Field>
        <Field label="Email" hint="Isi email atau username (salah satu wajib).">{(id, d) => <Input id={id} aria-describedby={d} type="email" autoComplete="email" value={form.email} onChange={set('email')} />}</Field>
        <Field label="Username" hint="4–30 karakter: huruf kecil, angka, titik, garis bawah, atau strip.">{(id, d) => <Input id={id} aria-describedby={d} autoComplete="username" value={form.username} onChange={set('username')} />}</Field>
        <Field label="Nomor WhatsApp (opsional)">{(id) => <Input id={id} type="tel" autoComplete="tel" value={form.no_whatsapp} onChange={set('no_whatsapp')} />}</Field>
        <Field label="Keterangan (opsional)" hint="Mis. nama anak dan program yang diikuti.">{(id, d) => <Input id={id} aria-describedby={d} value={form.keterangan} onChange={set('keterangan')} />}</Field>
        {error && (
          <div role="alert" className="flex gap-2.5 rounded-input bg-danger-bg px-3.5 py-3 text-[13px] text-[#8E1C12]">
            <CircleAlert className="mt-px h-[18px] w-[18px] shrink-0" aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}
        <Button type="submit" size="lg" block loading={busy}>Kirim pendaftaran</Button>
      </form>
      <Link to="/login" className="text-center text-sm font-semibold text-primary">Sudah punya akun? Masuk</Link>
    </div>
  );
}
