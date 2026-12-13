import { useId, useState, type FormEvent, type InputHTMLAttributes, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { CircleAlert, Eye, EyeOff, Loader2, Lock, ShieldCheck, User } from 'lucide-react';
import { LogoLembaga, useLembaga } from '@/components/shared/BrandLembaga';
import { NAMA_SISTEM } from '@/services/lembagaService';
import { adaGalat, cekIsianLogin, type GalatLogin } from './loginLogic';
import { MODE_DEMO } from '@/components/shared/PitaDemo';

const kolom = 'h-12 w-full rounded-xl border border-[#E4E2F0] bg-[#FBFBFE] pl-11 pr-4 text-[15px] text-[#25263A] placeholder:text-[#A3A5B8] transition-[border-color,box-shadow,background-color] duration-200 focus:border-[#8B5CF6] focus:bg-white focus:outline-none focus:ring-4 focus:ring-[#8B5CF6]/15 aria-[invalid=true]:border-[#E5484D] aria-[invalid=true]:focus:ring-[#E5484D]/15';

function KolomBerikon({ label, ikon, galat, children }: { label: string; ikon: ReactNode; galat?: string; children: (id: string, desc?: string) => ReactNode }) {
  const id = useId(), desc = galat ? `${id}-galat` : undefined;
  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={id} className="text-[14px] font-medium text-[#25263A]">{label}</label>
      <div className="relative">
        <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-[#8A8CA0]" aria-hidden="true">{ikon}</span>
        {children(id, desc)}
      </div>
      {galat && <p id={desc} className="text-[13px] text-[#C62828]">{galat}</p>}
    </div>
  );
}

export function PasswordInput(props: InputHTMLAttributes<HTMLInputElement>) {
  const [lihat, setLihat] = useState(false);
  return (
    <>
      <input {...props} type={lihat ? 'text' : 'password'} className={`${kolom} pr-12`} />
      <button type="button" onClick={() => setLihat((v) => !v)} aria-label={lihat ? 'Sembunyikan password' : 'Tampilkan password'} aria-pressed={lihat}
        className="absolute right-1.5 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-lg text-[#8A8CA0] transition-colors hover:bg-[#EDE9FE] hover:text-[#5B3CC4] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8B5CF6]">
        {lihat ? <EyeOff className="h-5 w-5" aria-hidden="true" /> : <Eye className="h-5 w-5" aria-hidden="true" />}
      </button>
    </>
  );
}

export function RememberMe({ checked, onChange }: { checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex cursor-pointer select-none items-center gap-2.5 text-[14px] text-[#25263A]">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="h-[18px] w-[18px] rounded accent-[#5B3CC4]" />
      Ingat saya
    </label>
  );
}

/** Backend belum punya reset password mandiri: reset dilakukan admin (auth.users.reset_password). Tautan ini menampilkan caranya. */
export function ForgotPassword({ buka, onToggle, controls }: { buka: boolean; onToggle: () => void; controls: string }) {
  return (
    <button type="button" onClick={onToggle} aria-expanded={buka} aria-controls={controls} className="text-[14px] font-semibold text-[#5B3CC4] hover:text-[#30206F] hover:underline">
      Lupa password?
    </button>
  );
}

export function LoginButton({ loading }: { loading: boolean }) {
  return (
    <button type="submit" disabled={loading} aria-busy={loading}
      className="flex h-[52px] w-full items-center justify-center gap-2 rounded-xl bg-[linear-gradient(95deg,#5B3CC4_0%,#6D36D3_55%,#8B5CF6_100%)] text-[15px] font-semibold text-white shadow-[0_10px_24px_rgba(91,60,196,0.35)] transition-all duration-200 hover:-translate-y-px hover:shadow-[0_14px_30px_rgba(91,60,196,0.45)] hover:brightness-110 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#8B5CF6]/35 disabled:translate-y-0 disabled:cursor-not-allowed disabled:opacity-70 disabled:shadow-none">
      {loading ? <><Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" /> Memeriksa akun…</> : 'Masuk ke RUBEFA'}
    </button>
  );
}

export function SecurityFooter() {
  return (
    <p className="flex items-center justify-center gap-2 text-[13px] text-[#74768A]">
      <ShieldCheck className="h-4 w-4 text-[#16A36A]" aria-hidden="true" /> Secure access to RUBEFA Smart System.
    </p>
  );
}

export function LoginForm({ onLogin }: { onLogin: (identifier: string, password: string, ingatSaya: boolean) => Promise<void> }) {
  const l = useLembaga();
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [ingat, setIngat] = useState(true);
  const [galat, setGalat] = useState<GalatLogin>({});
  const [galatUmum, setGalatUmum] = useState('');
  const [sibuk, setSibuk] = useState(false);
  const [lupa, setLupa] = useState(false);
  const idLupa = useId();

  async function kirim(e: FormEvent) {
    e.preventDefault();
    if (sibuk) return;
    const g = cekIsianLogin(identifier, password);
    setGalat(g); setGalatUmum('');
    if (adaGalat(g)) return;
    setSibuk(true);
    try { await onLogin(identifier.trim(), password, ingat); }
    catch (err) { setGalatUmum(err instanceof Error ? err.message : 'Login gagal. Coba lagi.'); setPassword(''); }
    finally { setSibuk(false); }
  }

  return (
    <form onSubmit={kirim} noValidate className="flex flex-col gap-5">
      {MODE_DEMO && <p role="note" className="rounded-input bg-warning-bg px-3 py-2 text-[13px] font-semibold text-warning">Ini aplikasi DEMO. Masuk dengan akun demo yang diberikan admin RUBEFA.</p>}
      <KolomBerikon label="Email atau Username" ikon={<User className="h-5 w-5" />} galat={galat.identifier}>
        {(id, desc) => <input id={id} aria-describedby={desc} aria-invalid={!!galat.identifier} autoComplete="username" autoCapitalize="none" spellCheck={false} placeholder="Masukkan email atau username"
          value={identifier} disabled={sibuk} onChange={(e) => { setIdentifier(e.target.value); if (galat.identifier) setGalat((g) => ({ ...g, identifier: undefined })); }} className={kolom} />}
      </KolomBerikon>
      <KolomBerikon label="Password" ikon={<Lock className="h-5 w-5" />} galat={galat.password}>
        {(id, desc) => <PasswordInput id={id} aria-describedby={desc} aria-invalid={!!galat.password} autoComplete="current-password" placeholder="Masukkan password"
          value={password} disabled={sibuk} onChange={(e) => { setPassword(e.target.value); if (galat.password) setGalat((g) => ({ ...g, password: undefined })); }} />}
      </KolomBerikon>
      <div className="flex items-center justify-between gap-3">
        <RememberMe checked={ingat} onChange={setIngat} />
        <ForgotPassword buka={lupa} onToggle={() => setLupa((v) => !v)} controls={idLupa} />
      </div>
      {lupa && (
        <p id={idLupa} role="note" className="-mt-2 rounded-xl bg-[#EDE9FE] px-3.5 py-3 text-[13px] leading-relaxed text-[#4B3A8F]">
          Hubungi admin {l.nama_brand || 'lembaga'} untuk mengatur ulang password. Anda akan mendapat password sementara yang wajib diganti saat masuk.
        </p>
      )}
      {galatUmum && (
        <div role="alert" className="flex gap-2.5 rounded-xl bg-[#FDECEC] px-3.5 py-3 text-[13px] leading-snug text-[#8E1C12]">
          <CircleAlert className="mt-px h-[18px] w-[18px] shrink-0" aria-hidden="true" /><span>{galatUmum}</span>
        </div>
      )}
      <LoginButton loading={sibuk} />
    </form>
  );
}

export function LoginCard({ onLogin }: { onLogin: (identifier: string, password: string, ingatSaya: boolean) => Promise<void> }) {
  const l = useLembaga();
  return (
    <div className="flex w-full max-w-[460px] flex-col gap-7 rounded-[28px] border border-[#ECEAF6] bg-white p-7 shadow-[0_24px_60px_rgba(48,32,111,0.10)] sm:p-10 motion-safe:animate-masuk-pelan">
      <div className="flex flex-col gap-4">
        <div className="hidden lg:block"><LogoLembaga l={l} ukuran={56} /></div>
        <div className="flex flex-col gap-2">
          <h1 className="text-[28px] font-extrabold leading-tight tracking-tight text-[#25263A]">Selamat Datang Kembali</h1>
          <p className="text-[15px] leading-relaxed text-[#74768A]">Masuk untuk melanjutkan aktivitas Anda di {NAMA_SISTEM}.</p>
        </div>
      </div>
      <LoginForm onLogin={onLogin} />
      <SecurityFooter />
    </div>
  );
}

/** Tautan pendaftaran yang sudah ada (dipertahankan agar alur lain tidak rusak). */
export function TautanDaftar() {
  return (
    <div className="flex flex-col items-center gap-1.5 text-center text-[13px] text-[#74768A]">
      <p>Belum punya akun? <Link to="/daftar" className="font-semibold text-[#5B3CC4] hover:underline">Daftar akun</Link></p>
      <p>Calon siswa baru? <Link to="/daftar-siswa" className="font-semibold text-[#5B3CC4] hover:underline">Isi formulir pendaftaran siswa</Link></p>
    </div>
  );
}
