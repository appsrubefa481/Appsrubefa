import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { GraduationCap, KeyRound, LogOut, Save } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { Button, Card, Field, Input } from '@/components/ui';
import { ErrorBox } from '@/components/shared/Dialogs';
import { ErrorState, LoadingSkeleton } from '@/components/shared/States';
import { errorMessage } from '@/services/apiClient';
import { cekProfil, LABEL_PROFIL, nilaiAwal, perubahan, profileService } from '@/services/profileService';
import { formatTanggal, inisial, ROLE_LABEL } from '@/utils/format';
import { isPortalRole } from '@/config/navigation';

const sel = 'h-12 w-full rounded-input border border-line-strong bg-surface px-3 text-[15px]';
const PENDIDIKAN_GURU = ['pendidikan_terakhir', 'jurusan_pendidikan', 'institusi_pendidikan'];
const tampil = (k: string, v: string) => (!v ? '-' : k.startsWith('tanggal') ? formatTanggal(v) : k === 'jenis_kelamin' ? (v === 'L' ? 'Laki-laki' : v === 'P' ? 'Perempuan' : v) : v.replace(/_/g, ' '));

/** Profil Saya: semua akun (staf & portal). Kolom yang bisa diubah ditentukan backend per role. */
export function AccountPage() {
  const { user, logout, reload } = useAuth();
  const uid = user?.user_id ?? 'anon';
  const qc = useQueryClient();
  const q = useQuery({ queryKey: [uid, 'profile.get'], queryFn: profileService.get, retry: false });
  const [f, setF] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [galat, setGalat] = useState('');
  const [ok, setOk] = useState('');
  useEffect(() => { if (q.data) setF(nilaiAwal(q.data)); }, [q.data]);
  if (!user) return null;
  const p = q.data;
  const guru = user.role === 'PENGAJAR';
  const ubah = p?.kolom_ubah ?? [];
  const bacaSaja = p ? Object.keys(p.profil).filter((k) => !ubah.includes(k)) : [];

  async function simpan(e: FormEvent) {
    e.preventDefault();
    if (!p) return;
    const d = perubahan(nilaiAwal(p), f);
    setGalat(''); setOk('');
    if (!Object.keys(d).length) { setOk('Tidak ada perubahan.'); return; }
    const err = cekProfil(d);
    if (err) { setGalat(err); return; }
    setBusy(true);
    try {
      await profileService.update(d);
      setOk('Profil tersimpan.');
      await qc.invalidateQueries({ queryKey: [uid, 'profile.get'] });
      if ('nama_lengkap' in d || 'email' in d) void reload();
    } catch (x) { setGalat(errorMessage(x)); }
    finally { setBusy(false); }
  }

  const input = (k: string) => {
    const v = f[k] ?? '';
    const set = (x: string) => setF((o) => ({ ...o, [k]: x }));
    if (k === 'pendidikan_terakhir') return <Field key={k} label={LABEL_PROFIL[k]!}>{(id) => <select id={id} className={sel} value={v} onChange={(e) => set(e.target.value)}><option value="">Pilih pendidikan</option>{(p?.pilihan_pendidikan ?? []).map((x) => <option key={x} value={x}>{x === 'LAINNYA' ? 'Lainnya' : x}</option>)}</select>}</Field>;
    if (k === 'jenis_kelamin') return <Field key={k} label={LABEL_PROFIL[k]!}>{(id) => <select id={id} className={sel} value={v === 'LAKI-LAKI' ? 'L' : v === 'PEREMPUAN' ? 'P' : v} onChange={(e) => set(e.target.value)}><option value="">-</option><option value="L">Laki-laki</option><option value="P">Perempuan</option></select>}</Field>;
    if (k === 'alamat') return <Field key={k} label={LABEL_PROFIL[k]!}>{(id) => <textarea id={id} className="min-h-[70px] w-full rounded-input border border-line-strong bg-surface p-3 text-[15px]" maxLength={300} value={v} onChange={(e) => set(e.target.value)} />}</Field>;
    return <Field key={k} label={LABEL_PROFIL[k] ?? k} hint={k === 'email' ? 'Email juga dipakai untuk login.' : k === 'no_whatsapp' ? 'Contoh: 081234567890' : undefined}>{(id, dsc) => <Input id={id} aria-describedby={dsc} type={k === 'email' ? 'email' : k === 'no_whatsapp' ? 'tel' : 'text'} value={v} onChange={(e) => set(e.target.value)} />}</Field>;
  };

  return (
    <div className={`mx-auto flex w-full max-w-[760px] flex-col gap-5 ${isPortalRole(user.role) ? 'px-5 py-8' : ''}`}>
      <h1 className="text-2xl font-extrabold">Profil Saya</h1>
      <Card className="flex items-center gap-4 p-5">
        <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-lavender text-lg font-extrabold text-primary" aria-hidden="true">{inisial(user.nama_lengkap)}</div>
        <div className="min-w-0">
          <div className="truncate font-bold">{user.nama_lengkap}</div>
          <div className="truncate text-sm text-ink-muted">{user.email || user.username}</div>
          <div className="text-xs text-ink-muted">{ROLE_LABEL[user.role]}{p?.profil.pendidikan_terakhir ? ` · ${p.profil.pendidikan_terakhir}${p.profil.jurusan_pendidikan ? ' ' + p.profil.jurusan_pendidikan : ''}` : ''}</div>
        </div>
      </Card>

      {q.isLoading ? <LoadingSkeleton rows={4} /> : q.isError ? <ErrorState message={errorMessage(q.error)} onRetry={() => void q.refetch()} /> : p && (
        <form onSubmit={(e) => void simpan(e)} noValidate className="flex flex-col gap-5">
          <Card className="flex flex-col gap-4 p-5">
            <h2 className="text-base font-bold">Data diri</h2>
            {ubah.filter((k) => !PENDIDIKAN_GURU.includes(k)).map(input)}
          </Card>
          {guru && ubah.includes('pendidikan_terakhir') && (
            <Card className="flex flex-col gap-4 p-5">
              <h2 className="flex items-center gap-2 text-base font-bold"><GraduationCap className="h-5 w-5 text-primary" aria-hidden="true" /> Pendidikan terakhir</h2>
              <div className="grid gap-4 sm:grid-cols-2">{PENDIDIKAN_GURU.map(input)}</div>
            </Card>
          )}
          {bacaSaja.length > 0 && (
            <Card className="flex flex-col gap-3 p-5">
              <h2 className="text-base font-bold">Data dari lembaga</h2>
              <dl className="grid gap-x-4 gap-y-2 text-[14px] min-[480px]:grid-cols-[170px_1fr]">
                {bacaSaja.map((k) => <div key={k} className="contents"><dt className="text-ink-muted">{LABEL_PROFIL[k] ?? k}</dt><dd className="font-semibold">{tampil(k, p.profil[k] ?? '')}</dd></div>)}
              </dl>
              <p className="text-xs text-ink-muted">Data ini hanya bisa diubah admin. Hubungi admin bila ada yang keliru.</p>
            </Card>
          )}
          {!p.ada_profil && ['PENGAJAR', 'ORANG_TUA', 'SISWA'].includes(user.role) && <p className="text-[13px] text-warning">Akun ini belum terhubung ke data {user.role === 'PENGAJAR' ? 'guru' : user.role === 'SISWA' ? 'siswa' : 'orang tua'}. Hubungi admin.</p>}
          {galat && <ErrorBox message={galat} />}
          {ok && <p role="status" className="rounded-input bg-success-bg px-3.5 py-3 text-[13px] text-success">{ok}</p>}
          <Button type="submit" size="lg" loading={busy} className="self-start"><Save className="h-5 w-5" aria-hidden="true" /> Simpan profil</Button>
        </form>
      )}

      <div className="flex flex-col gap-3 sm:flex-row">
        <Link to="/ganti-password" className="flex items-center gap-2 rounded-card border border-line bg-surface p-4 font-semibold"><KeyRound className="h-5 w-5" aria-hidden="true" /> Ganti password</Link>
        <Button variant="danger" size="lg" onClick={() => void logout()}><LogOut className="h-5 w-5" aria-hidden="true" /> Keluar</Button>
      </div>
    </div>
  );
}
