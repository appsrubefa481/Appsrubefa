import { useState, type FormEvent, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, ArrowRight, CircleAlert, CircleCheck } from 'lucide-react';
import { Button, Field, Input } from '@/components/ui';
import { BrandLembaga } from '@/components/shared/BrandLembaga';
import { LoadingSkeleton } from '@/components/shared/States';
import { errorMessage } from '@/services/apiClient';
import { cekBagian, ISIAN_KOSONG, psbService, rapikan, saranUsername, type IsianPsb } from '@/services/psbService';
import { tanggalJakarta } from '@/utils/dates';
import { cn } from '@/lib/cn';

const sel = 'h-12 w-full rounded-input border border-line-strong bg-surface px-3 text-[15px]';
const area = 'min-h-[80px] w-full rounded-input border border-line-strong bg-surface p-3 text-[15px]';
const BAGIAN = ['Data siswa', 'Orang tua / wali', 'Program'];
const LABEL_HUB: Record<string, string> = { AYAH: 'Ayah', IBU: 'Ibu', WALI: 'Wali' };

/** Formulir pendaftaran siswa baru (publik, tanpa login). Akun siswa & orang tua dibuat admin setelah disetujui. */
export function StudentRegistrationPage() {
  const q = useQuery({ queryKey: ['publik', 'psb.form'], queryFn: psbService.form, retry: false, staleTime: 10 * 60_000 });
  const [f, setF] = useState<IsianPsb>(ISIAN_KOSONG);
  const [bagian, setBagian] = useState(0);
  const [galat, setGalat] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [kode, setKode] = useState('');
  const set = (k: keyof IsianPsb) => (e: { target: { value: string } }) => setF((o) => ({ ...o, [k]: e.target.value }));
  const maks = q.data?.maks_program ?? 5;
  const hariIni = tanggalJakarta();

  function lanjut() {
    const e = cekBagian(bagian, f, maks);
    setGalat(e);
    if (!e.length) { setBagian((b) => b + 1); window.scrollTo({ top: 0 }); }
  }
  async function kirim(ev: FormEvent) {
    ev.preventDefault();
    if (bagian < 2) return lanjut();
    const e = [0, 1, 2].flatMap((b) => cekBagian(b, f, maks));
    setGalat(e);
    if (e.length) return;
    setBusy(true);
    try { const r = await psbService.submit(rapikan(f)); setKode(r.kode_pendaftaran); window.scrollTo({ top: 0 }); }
    catch (x) { setGalat([errorMessage(x)]); }
    finally { setBusy(false); }
  }
  const toggleProgram = (id: string) => setF((o) => ({ ...o, program_ids: o.program_ids.includes(id) ? o.program_ids.filter((x) => x !== id) : [...o.program_ids, id] }));

  if (kode) {
    return (
      <Kerangka>
        <div className="flex flex-col items-center gap-4 rounded-card border border-line bg-surface p-6 text-center">
          <CircleCheck className="h-12 w-12 text-success" aria-hidden="true" />
          <h1 className="text-2xl font-extrabold">Pendaftaran terkirim</h1>
          <p className="text-sm text-ink-muted">Kode pendaftaran <b className="text-ink">{kode}</b>. Simpan kode ini. Admin akan memeriksa data dan menghubungi Anda lewat WhatsApp <b className="text-ink">{f.ortu_no_whatsapp}</b>.</p>
          <p className="text-sm text-ink-muted">Setelah disetujui, Anda menerima <b>password awal</b> untuk akun siswa (<b className="text-ink">{f.siswa_username.toLowerCase()}</b>) dan akun orang tua. Password wajib diganti saat login pertama.</p>
          <Link to="/login" className="font-bold text-primary">Ke halaman masuk</Link>
        </div>
      </Kerangka>
    );
  }

  return (
    <Kerangka>
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-extrabold">Pendaftaran Siswa Baru</h1>
        <p className="text-sm text-ink-muted">Isi data siswa, orang tua/wali, dan program yang diminati. Program boleh lebih dari satu.</p>
      </div>
      <ol className="grid grid-cols-3 gap-2" aria-label="Langkah pendaftaran">
        {BAGIAN.map((b, i) => (
          <li key={b} aria-current={i === bagian ? 'step' : undefined} className={cn('rounded-input border px-2 py-2 text-center text-[12px] font-semibold', i === bagian ? 'border-primary bg-lavender text-primary' : i < bagian ? 'border-success text-success' : 'border-line text-ink-muted')}>{i + 1}. {b}</li>
        ))}
      </ol>
      {q.isLoading ? <LoadingSkeleton rows={5} /> : q.isError ? (
        <div role="alert" className="rounded-input bg-danger-bg px-3.5 py-3 text-[13px] text-[#8E1C12]">Formulir belum dapat dibuka: {errorMessage(q.error)}</div>
      ) : (
        <form onSubmit={(e) => void kirim(e)} noValidate className="flex flex-col gap-4 rounded-card border border-line bg-surface p-5">
          <input type="text" tabIndex={-1} autoComplete="off" aria-hidden="true" className="hidden" value={f.situs_web} onChange={set('situs_web')} name="situs_web" />
          {bagian === 0 && (
            <>
              <h2 className="text-base font-bold">Data siswa</h2>
              <Field label="Nama lengkap siswa">{(id) => <Input id={id} value={f.siswa_nama} maxLength={100} onChange={(e) => { const v = e.target.value; setF((o) => ({ ...o, siswa_nama: v, siswa_username: !o.siswa_username || o.siswa_username === saranUsername(o.siswa_nama) ? saranUsername(v) : o.siswa_username })); }} />}</Field>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Nama panggilan (opsional)">{(id) => <Input id={id} value={f.siswa_panggilan} maxLength={50} onChange={set('siswa_panggilan')} />}</Field>
                <Field label="Jenis kelamin">{(id) => <select id={id} className={sel} value={f.siswa_jenis_kelamin} onChange={set('siswa_jenis_kelamin')}><option value="">Pilih</option><option value="L">Laki-laki</option><option value="P">Perempuan</option></select>}</Field>
                <Field label="Tempat lahir">{(id) => <Input id={id} value={f.siswa_tempat_lahir} maxLength={60} onChange={set('siswa_tempat_lahir')} />}</Field>
                <Field label="Tanggal lahir">{(id) => <Input id={id} type="date" max={hariIni} value={f.siswa_tanggal_lahir} onChange={set('siswa_tanggal_lahir')} />}</Field>
                <Field label="Jenjang sekolah">{(id) => <select id={id} className={sel} value={f.siswa_jenjang} onChange={set('siswa_jenjang')}><option value="">Pilih</option>{(q.data?.jenjang ?? []).map((j) => <option key={j} value={j}>{j === 'LAINNYA' ? 'Lainnya' : j}</option>)}</select>}</Field>
                <Field label="Kelas di sekolah (opsional)">{(id) => <Input id={id} value={f.siswa_kelas} maxLength={20} placeholder="mis. 5" onChange={set('siswa_kelas')} />}</Field>
              </div>
              <Field label="Nama sekolah (opsional)">{(id) => <Input id={id} value={f.siswa_sekolah} maxLength={120} onChange={set('siswa_sekolah')} />}</Field>
              <Field label="Alamat rumah">{(id) => <textarea id={id} className={area} value={f.siswa_alamat} maxLength={300} onChange={set('siswa_alamat')} />}</Field>
              <h3 className="mt-2 text-[14px] font-bold">Akun siswa</h3>
              <Field label="Username siswa" hint="Dipakai siswa untuk masuk. 4–30 karakter: huruf kecil, angka, titik, garis bawah, atau strip.">{(id, d) => <Input id={id} aria-describedby={d} autoComplete="off" value={f.siswa_username} onChange={(e) => setF((o) => ({ ...o, siswa_username: e.target.value.toLowerCase() }))} />}</Field>
              <Field label="Email siswa (opsional)">{(id) => <Input id={id} type="email" value={f.siswa_email} onChange={set('siswa_email')} />}</Field>
            </>
          )}
          {bagian === 1 && (
            <>
              <h2 className="text-base font-bold">Orang tua / wali</h2>
              <Field label="Nama lengkap orang tua/wali">{(id) => <Input id={id} autoComplete="name" value={f.ortu_nama} maxLength={100} onChange={set('ortu_nama')} />}</Field>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Hubungan dengan siswa">{(id) => <select id={id} className={sel} value={f.ortu_hubungan} onChange={set('ortu_hubungan')}><option value="">Pilih</option>{(q.data?.hubungan ?? []).map((h) => <option key={h} value={h}>{LABEL_HUB[h] ?? h}</option>)}</select>}</Field>
                <Field label="Nomor WhatsApp" hint="Untuk dihubungi admin.">{(id, d) => <Input id={id} aria-describedby={d} type="tel" autoComplete="tel" placeholder="08xxxxxxxxxx" value={f.ortu_no_whatsapp} onChange={set('ortu_no_whatsapp')} />}</Field>
                <Field label="Pekerjaan (opsional)">{(id) => <Input id={id} value={f.ortu_pekerjaan} maxLength={80} onChange={set('ortu_pekerjaan')} />}</Field>
              </div>
              <Field label="Alamat (kosongkan bila sama dengan alamat siswa)">{(id) => <textarea id={id} className={area} value={f.ortu_alamat} maxLength={300} onChange={set('ortu_alamat')} />}</Field>
              <h3 className="mt-2 text-[14px] font-bold">Akun orang tua</h3>
              <p className="-mt-2 text-[13px] text-ink-muted">Isi email atau username (salah satu wajib). Dipakai untuk masuk ke portal orang tua.</p>
              <Field label="Email orang tua">{(id) => <Input id={id} type="email" autoComplete="email" value={f.ortu_email} onChange={set('ortu_email')} />}</Field>
              <Field label="Username orang tua (opsional)">{(id) => <Input id={id} autoComplete="off" value={f.ortu_username} onChange={(e) => setF((o) => ({ ...o, ortu_username: e.target.value.toLowerCase() }))} />}</Field>
            </>
          )}
          {bagian === 2 && (
            <>
              <h2 className="text-base font-bold">Program yang diminati</h2>
              <p className="-mt-2 text-[13px] text-ink-muted">Boleh pilih lebih dari satu (maksimal {maks}).</p>
              {!(q.data?.program ?? []).length ? <p className="text-[14px] text-warning">Belum ada program yang dibuka. Hubungi admin.</p> : (
                <fieldset className="flex flex-col gap-2">
                  <legend className="sr-only">Program</legend>
                  {q.data!.program.map((p) => {
                    const on = f.program_ids.includes(p.program_id);
                    return (
                      <label key={p.program_id} className={cn('flex cursor-pointer items-start gap-3 rounded-input border p-3', on ? 'border-primary bg-lavender' : 'border-line')}>
                        <input type="checkbox" className="mt-1 h-4 w-4" checked={on} onChange={() => toggleProgram(p.program_id)} />
                        <span><span className="block font-semibold">{p.nama_program}</span>{(p.jenjang_target || p.kategori_program) && <span className="block text-xs text-ink-muted">{[p.kategori_program, p.jenjang_target].filter(Boolean).join(' · ')}</span>}{p.deskripsi && <span className="mt-0.5 block text-[13px] text-ink-muted">{p.deskripsi}</span>}</span>
                      </label>
                    );
                  })}
                </fieldset>
              )}
              <Field label="Hari/jam yang diharapkan (opsional)">{(id) => <Input id={id} value={f.jadwal_diharapkan} maxLength={200} placeholder="mis. Senin & Rabu sore" onChange={set('jadwal_diharapkan')} />}</Field>
              <Field label="Catatan untuk admin (opsional)">{(id) => <textarea id={id} className={area} value={f.catatan} maxLength={500} onChange={set('catatan')} />}</Field>
              <div className="rounded-input bg-[#F7F8FC] p-3 text-[13px]">
                <b>Ringkasan:</b> {f.siswa_nama || '-'} ({f.siswa_jenjang || '-'}) · akun <b>{f.siswa_username || '-'}</b> · orang tua {f.ortu_nama || '-'} ({f.ortu_no_whatsapp || '-'}) · {f.program_ids.length} program
              </div>
              <label className="flex items-start gap-2 text-[14px]"><input type="checkbox" className="mt-1 h-4 w-4" checked={f.setuju} onChange={(e) => { const v = e.target.checked; setF((o) => ({ ...o, setuju: v })); setGalat([]); }} /> Saya menyatakan data di atas benar dan bersedia dihubungi admin lewat WhatsApp.</label>
            </>
          )}
          {galat.length > 0 && (
            <div role="alert" className="flex gap-2.5 rounded-input bg-danger-bg px-3.5 py-3 text-[13px] text-[#8E1C12]">
              <CircleAlert className="mt-px h-[18px] w-[18px] shrink-0" aria-hidden="true" />
              <ul className="flex flex-col gap-0.5">{galat.map((x) => <li key={x}>{x}</li>)}</ul>
            </div>
          )}
          <div className="flex gap-2.5">
            {bagian > 0 && <Button type="button" variant="secondary" size="lg" onClick={() => { setGalat([]); setBagian((b) => b - 1); }}><ArrowLeft className="h-5 w-5" aria-hidden="true" /> Kembali</Button>}
            <Button type="submit" size="lg" block loading={busy}>{bagian < 2 ? <>Lanjut <ArrowRight className="h-5 w-5" aria-hidden="true" /></> : 'Kirim pendaftaran'}</Button>
          </div>
        </form>
      )}
      <Link to="/login" className="text-center text-sm font-semibold text-primary">Sudah punya akun? Masuk</Link>
    </Kerangka>
  );
}

function Kerangka({ children }: { children: ReactNode }) {
  return (
    <div className="mx-auto flex min-h-full w-full max-w-[640px] flex-col gap-5 px-5 py-8">
      <BrandLembaga ukuranLogo={40} />
      {children}
    </div>
  );
}
