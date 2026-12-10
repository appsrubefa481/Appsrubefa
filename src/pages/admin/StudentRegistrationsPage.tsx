import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, Copy, Eye, X } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { Button, Field, Input, StatusBadge } from '@/components/ui';
import { ConfirmationDialog, ErrorBox, dialogClass, useNativeDialog } from '@/components/shared/Dialogs';
import { DataTable, FilterSelect, type Column } from '@/components/tables/ListTools';
import { EmptyState, ErrorState, LoadingSkeleton } from '@/components/shared/States';
import { errorMessage } from '@/services/apiClient';
import { kelasPerProgram, psbService, type AkunBaru, type Pendaftaran } from '@/services/psbService';
import { formatTanggal } from '@/utils/format';
import { Judul, Notice } from './AssessmentPages';

const TONE: Record<string, 'warning' | 'success' | 'danger' | 'neutral'> = { MENUNGGU: 'warning', DISETUJUI: 'success', DITOLAK: 'danger' };
const HUB: Record<string, string> = { AYAH: 'Ayah', IBU: 'Ibu', WALI: 'Wali' };

/** Pesan WhatsApp berisi akun & password awal (disalin admin, dikirim ke orang tua). */
export function pesanAkun(p: Pendaftaran, akun: AkunBaru[], alamat: string) {
  const baris = akun.map((a) => `- ${a.role === 'SISWA' ? 'Akun siswa' : 'Akun orang tua'} (${a.nama}): ${a.username || a.email} / password awal ${a.password_awal}`);
  return [`Assalamu'alaikum ${p.ortu_nama}, pendaftaran ${p.siswa_nama} (${p.kode_pendaftaran}) sudah DISETUJUI.`, 'Akun login:', ...baris, `Masuk di ${alamat}. Password wajib diganti saat login pertama.`].join('\n');
}

/** Pendaftaran Siswa (admin): periksa, setujui (buat siswa, orang tua, kelas, akun), atau tolak. */
export function StudentRegistrationsPage() {
  const { user } = useAuth();
  const uid = user?.user_id ?? 'anon';
  const qc = useQueryClient();
  const [status, setStatus] = useState('MENUNGGU');
  const [buka, setBuka] = useState<Pendaftaran | null>(null);
  const [notice, setNotice] = useState('');
  const q = useQuery({ queryKey: [uid, 'psb.list', status], queryFn: () => psbService.list(status) });
  const items = q.data?.items ?? [];
  const tautan = typeof window !== 'undefined' ? `${window.location.origin}/daftar-siswa` : '/daftar-siswa';
  const kolom: Column<Pendaftaran>[] = [
    { key: 'kode', header: 'Pendaftaran', cell: (p) => <div className="text-[13px]"><div className="font-semibold">{p.kode_pendaftaran}</div><div className="text-ink-muted">{formatTanggal(p.tanggal_daftar)}</div></div> },
    { key: 'siswa', header: 'Siswa', cell: (p) => <div><div className="font-semibold">{p.siswa_nama}</div><div className="text-xs text-ink-muted">{p.siswa_jenjang}{p.siswa_kelas ? ` kelas ${p.siswa_kelas}` : ''} · {p.siswa_jenis_kelamin === 'L' ? 'Laki-laki' : 'Perempuan'}</div></div> },
    { key: 'ortu', header: 'Orang tua', cell: (p) => <div className="text-[13px]"><div>{p.ortu_nama} ({HUB[p.ortu_hubungan] ?? p.ortu_hubungan})</div><div className="text-ink-muted">{p.ortu_no_whatsapp}</div></div> },
    { key: 'prog', header: 'Program', cell: (p) => <span className="text-[13px]">{p.program_nama}</span> },
    { key: 'st', header: 'Status', cell: (p) => <StatusBadge tone={TONE[p.status_pendaftaran] ?? 'neutral'}>{p.status_pendaftaran}</StatusBadge> },
  ];
  return (
    <div className="flex flex-col gap-5">
      <Judul title="Pendaftaran Siswa" sub={q.data ? `${q.data.total} pendaftaran` : 'Memuat data...'} />
      <Notice text={notice} onClose={() => setNotice('')} />
      <div className="flex flex-wrap items-end justify-between gap-3">
        <FilterSelect label="Status" value={status} onChange={setStatus} options={[{ value: 'MENUNGGU', label: 'Menunggu' }, { value: 'DISETUJUI', label: 'Disetujui' }, { value: 'DITOLAK', label: 'Ditolak' }, { value: 'SEMUA', label: 'Semua' }]} />
        <div className="flex items-center gap-2 text-[13px]"><span className="text-ink-muted">Tautan formulir:</span><code className="rounded bg-[#F7F8FC] px-2 py-1">{tautan}</code><Button variant="secondary" size="sm" onClick={() => { void navigator.clipboard?.writeText(tautan); setNotice('Tautan formulir disalin.'); }} aria-label="Salin tautan formulir"><Copy className="h-4 w-4" aria-hidden="true" /></Button></div>
      </div>
      {q.isLoading ? <LoadingSkeleton rows={5} /> : q.isError ? <ErrorState message={errorMessage(q.error)} onRetry={() => void q.refetch()} /> : !items.length ? <EmptyState title="Belum ada pendaftaran" description="Bagikan tautan formulir kepada calon siswa / orang tua." /> : (
        <DataTable rows={items} columns={kolom} rowKey={(p) => p.pendaftaran_id}
          actions={(p) => <Button size="sm" variant={p.status_pendaftaran === 'MENUNGGU' ? 'primary' : 'secondary'} onClick={() => setBuka(p)} aria-label={`Buka ${p.kode_pendaftaran}`}><Eye className="h-4 w-4" aria-hidden="true" /> {p.status_pendaftaran === 'MENUNGGU' ? 'Proses' : 'Lihat'}</Button>}
          card={(p) => <div className="flex flex-col gap-1"><div className="flex items-start justify-between gap-2"><div className="font-bold">{p.siswa_nama}</div><StatusBadge tone={TONE[p.status_pendaftaran] ?? 'neutral'}>{p.status_pendaftaran}</StatusBadge></div><div className="text-xs text-ink-muted">{p.kode_pendaftaran} · {p.ortu_nama} · {p.program_nama}</div></div>} />
      )}
      <ProsesPendaftaran p={buka} onClose={() => setBuka(null)} onDone={async (m) => { setNotice(m); await qc.invalidateQueries({ queryKey: [uid, 'psb.list'] }); }} />
    </div>
  );
}

function Baris({ l, v }: { l: string; v?: string }) {
  return <div className="contents"><dt className="text-ink-muted">{l}</dt><dd className="font-semibold">{v || '-'}</dd></div>;
}

function ProsesPendaftaran({ p, onClose, onDone }: { p: Pendaftaran | null; onClose: () => void; onDone: (m: string) => Promise<void> }) {
  const { user } = useAuth();
  const ref = useNativeDialog(!!p, onClose);
  const id = p?.pendaftaran_id ?? '';
  const det = useQuery({ queryKey: [user?.user_id, 'psb.get', id], queryFn: () => psbService.get(id), enabled: !!p, retry: false });
  const [ortu, setOrtu] = useState('');
  const [kelas, setKelas] = useState<string[]>([]);
  const [induk, setInduk] = useState('');
  const [akunSiswa, setAkunSiswa] = useState(true);
  const [akunOrtu, setAkunOrtu] = useState(true);
  const [busy, setBusy] = useState(false);
  const [galat, setGalat] = useState('');
  const [hasil, setHasil] = useState<AkunBaru[] | null>(null);
  const [tolak, setTolak] = useState(false);
  const [aktif, setAktif] = useState('');
  if (p && aktif !== p.pendaftaran_id) { setAktif(p.pendaftaran_id); setOrtu(''); setKelas([]); setInduk(''); setAkunSiswa(true); setAkunOrtu(true); setGalat(''); setHasil(null); }
  if (!p && aktif) setAktif('');
  const d = det.data?.pendaftaran ?? p;
  const menunggu = d?.status_pendaftaran === 'MENUNGGU';
  const grup = d ? kelasPerProgram(d.program_ids, det.data?.kelas ?? []) : [];
  const namaProg = (pid: string) => { const ids = (d?.program_ids ?? '').split(','); const nm = (d?.program_nama ?? '').split(', '); return nm[ids.indexOf(pid)] ?? pid; };
  const alamat = typeof window !== 'undefined' ? `${window.location.origin}/login` : '/login';

  async function setujui() {
    if (!p) return;
    setBusy(true); setGalat('');
    try {
      const r = await psbService.approve({ id: p.pendaftaran_id, orang_tua_id: ortu || undefined, kelas, nomor_induk: induk.trim() || undefined, buat_akun_siswa: akunSiswa, buat_akun_ortu: akunOrtu });
      setHasil(r?.akun ?? []);
      await onDone(`Pendaftaran ${p.kode_pendaftaran} disetujui: data siswa, orang tua${(r?.kelas_ids ?? []).length ? ', kelas' : ''}${(r?.akun ?? []).length ? ', dan akun' : ''} sudah dibuat.`);
    } catch (e) { setGalat(errorMessage(e)); }
    finally { setBusy(false); }
  }

  return (
    <dialog ref={ref} aria-label="Proses pendaftaran siswa" className={dialogClass.replace('560px', '720px')}>
      {p && d && (
        <div className="flex max-h-[calc(100vh-24px)] flex-col">
          <header className="flex items-start justify-between gap-3 border-b border-line px-6 py-4">
            <div><h2 className="text-lg font-bold">{d.siswa_nama}</h2><p className="text-xs text-ink-muted">{d.kode_pendaftaran} · {formatTanggal(d.tanggal_daftar)} · <StatusBadge tone={TONE[hasil ? 'DISETUJUI' : d.status_pendaftaran] ?? 'neutral'}>{hasil ? 'DISETUJUI' : d.status_pendaftaran}</StatusBadge></p></div>
            <Button variant="ghost" size="sm" onClick={onClose}>Tutup</Button>
          </header>
          <div className="flex flex-col gap-4 overflow-y-auto px-6 py-5 text-[14px]">
            {hasil ? (
              <div className="flex flex-col gap-3">
                <div role="status" className="rounded-input bg-success-bg px-3.5 py-3 text-[13px] text-success">Pendaftaran disetujui.</div>
                {hasil.length ? (
                  <>
                    <p className="font-semibold text-warning">Catat password awal sekarang — tidak akan ditampilkan lagi.</p>
                    <ul className="flex flex-col gap-2">{hasil.map((a) => <li key={a.user_id} className="rounded-input border border-line p-3"><div className="text-xs text-ink-muted">{a.role === 'SISWA' ? 'Akun siswa' : 'Akun orang tua'} · {a.nama}</div><div>Login: <b>{a.username || a.email}</b></div><div>Password awal: <b className="font-mono">{a.password_awal}</b></div></li>)}</ul>
                    <Button variant="secondary" className="self-start" onClick={() => void navigator.clipboard?.writeText(pesanAkun(d, hasil, alamat))}><Copy className="h-4 w-4" aria-hidden="true" /> Salin pesan WhatsApp untuk orang tua</Button>
                  </>
                ) : <p className="text-ink-muted">Tidak ada akun baru (akun sudah ada atau tidak dipilih).</p>}
              </div>
            ) : (
              <>
                <section><h3 className="mb-1.5 font-bold">Siswa</h3>
                  <dl className="grid gap-x-4 gap-y-1.5 min-[480px]:grid-cols-[170px_1fr]">
                    <Baris l="Nama / panggilan" v={`${d.siswa_nama}${d.siswa_panggilan ? ` (${d.siswa_panggilan})` : ''}`} />
                    <Baris l="Jenis kelamin" v={d.siswa_jenis_kelamin === 'L' ? 'Laki-laki' : 'Perempuan'} />
                    <Baris l="Tempat, tgl lahir" v={`${d.siswa_tempat_lahir}, ${formatTanggal(d.siswa_tanggal_lahir)}`} />
                    <Baris l="Sekolah" v={[d.siswa_jenjang, d.siswa_kelas && `kelas ${d.siswa_kelas}`, d.siswa_sekolah].filter(Boolean).join(' · ')} />
                    <Baris l="Alamat" v={d.siswa_alamat} />
                    <Baris l="Akun siswa" v={[d.siswa_username, d.siswa_email].filter(Boolean).join(' · ')} />
                  </dl>
                </section>
                <section><h3 className="mb-1.5 font-bold">Orang tua / wali</h3>
                  <dl className="grid gap-x-4 gap-y-1.5 min-[480px]:grid-cols-[170px_1fr]">
                    <Baris l="Nama" v={`${d.ortu_nama} (${HUB[d.ortu_hubungan] ?? d.ortu_hubungan})`} />
                    <Baris l="WhatsApp" v={d.ortu_no_whatsapp} />
                    <Baris l="Pekerjaan" v={d.ortu_pekerjaan} />
                    <Baris l="Alamat" v={d.ortu_alamat} />
                    <Baris l="Akun orang tua" v={[d.ortu_email, d.ortu_username].filter(Boolean).join(' · ')} />
                  </dl>
                </section>
                <section><h3 className="mb-1.5 font-bold">Program & catatan</h3>
                  <dl className="grid gap-x-4 gap-y-1.5 min-[480px]:grid-cols-[170px_1fr]">
                    <Baris l="Program" v={d.program_nama} />
                    <Baris l="Jadwal diharapkan" v={d.jadwal_diharapkan} />
                    <Baris l="Catatan" v={d.catatan} />
                    {d.alasan_tolak && <Baris l="Alasan ditolak" v={d.alasan_tolak} />}
                    {d.catatan_proses && <Baris l="Catatan proses" v={d.catatan_proses} />}
                  </dl>
                </section>
                {menunggu && (det.isLoading ? <LoadingSkeleton rows={3} /> : det.isError ? <ErrorBox message={errorMessage(det.error)} /> : (
                  <section className="flex flex-col gap-3 rounded-card border border-line p-4">
                    <h3 className="font-bold">Persetujuan</h3>
                    <Field label="Nomor induk siswa (opsional)">{(fid) => <Input id={fid} value={induk} maxLength={30} onChange={(e) => setInduk(e.target.value)} />}</Field>
                    <fieldset className="flex flex-col gap-1.5"><legend className="mb-1 text-[13px] font-semibold">Data orang tua</legend>
                      <label className="flex items-center gap-2"><input type="radio" name="ortu" checked={!ortu} onChange={() => setOrtu('')} /> Buat data orang tua baru</label>
                      {(det.data?.ortu_cocok ?? []).map((o) => <label key={o.orang_tua_id} className="flex items-center gap-2"><input type="radio" name="ortu" checked={ortu === o.orang_tua_id} onChange={() => setOrtu(o.orang_tua_id)} /> Pakai data lama: {o.nama_lengkap} · {o.no_whatsapp || o.email}{o.login_user_id ? ' (sudah punya akun)' : ''}</label>)}
                      {(det.data?.ortu_cocok ?? []).length > 0 && <p className="text-xs text-warning">Ditemukan orang tua dengan email/WhatsApp sama (mungkin kakak/adik siswa sudah terdaftar).</p>}
                    </fieldset>
                    <fieldset className="flex flex-col gap-1.5"><legend className="mb-1 text-[13px] font-semibold">Masukkan ke kelas (opsional)</legend>
                      {grup.map((g) => (
                        <div key={g.program_id} className="flex flex-col gap-1"><div className="text-[13px] font-semibold">{namaProg(g.program_id)}</div>
                          {!g.kelas.length ? <p className="text-xs text-ink-muted">Belum ada kelas aktif untuk program ini; bisa diatur nanti di Relasi Siswa & Kelas.</p> : g.kelas.map((k) => <label key={k.kelas_id} className="flex items-center gap-2 pl-2"><input type="checkbox" checked={kelas.includes(k.kelas_id)} onChange={() => setKelas((x) => (x.includes(k.kelas_id) ? x.filter((y) => y !== k.kelas_id) : [...x, k.kelas_id]))} /> {k.nama_kelas}{k.jenjang ? ` · ${k.jenjang}` : ''}</label>)}
                        </div>
                      ))}
                    </fieldset>
                    <fieldset className="flex flex-col gap-1.5"><legend className="mb-1 text-[13px] font-semibold">Akun login</legend>
                      <label className="flex items-center gap-2"><input type="checkbox" checked={akunSiswa} onChange={(e) => setAkunSiswa(e.target.checked)} /> Buat akun siswa ({d.siswa_username})</label>
                      <label className="flex items-center gap-2"><input type="checkbox" checked={akunOrtu} onChange={(e) => setAkunOrtu(e.target.checked)} /> Buat akun orang tua ({d.ortu_email || d.ortu_username}) — dilewati bila orang tua sudah punya akun</label>
                    </fieldset>
                    {galat && <ErrorBox message={galat} />}
                    <div className="flex flex-wrap gap-2.5">
                      <Button loading={busy} onClick={() => void setujui()}><Check className="h-4 w-4" aria-hidden="true" /> Setujui</Button>
                      <Button variant="secondary" disabled={busy} onClick={() => setTolak(true)}><X className="h-4 w-4" aria-hidden="true" /> Tolak</Button>
                    </div>
                  </section>
                ))}
              </>
            )}
          </div>
        </div>
      )}
      <ConfirmationDialog open={tolak} title="Tolak pendaftaran?" tone="danger" confirmLabel="Tolak" reasonLabel="Alasan (minimal 5 karakter)" reasonRequired onClose={() => setTolak(false)}
        message={<>Pendaftaran <b>{p?.siswa_nama}</b> ({p?.kode_pendaftaran}) akan ditolak.</>}
        onConfirm={async (alasan) => {
          if (!p) return;
          if (alasan.trim().length < 5) throw new Error('Alasan minimal 5 karakter.');
          try { await psbService.reject(p.pendaftaran_id, alasan.trim()); } catch (e) { throw new Error(errorMessage(e)); }
          setTolak(false); onClose(); await onDone(`Pendaftaran ${p.kode_pendaftaran} ditolak.`);
        }} />
    </dialog>
  );
}
