import { useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Ban, CalendarPlus, Check, ClipboardCheck, Lock, Plus, Save, Undo2, UserMinus, Wand2, X } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { Button, Field, Input, StatusBadge } from '@/components/ui';
import { ConfirmationDialog, ErrorBox, FormModal } from '@/components/shared/Dialogs';
import { DataTable, FilterSelect, type Column } from '@/components/tables/ListTools';
import { EmptyState, ErrorState, LoadingSkeleton } from '@/components/shared/States';
import { absService, itemBerubah, MAKS_MASSAL, potong, STATUS_CATAT, STATUS_FINAL, type KonfigProgram, type PesertaSesi } from '@/services/absService';
import { classCrud } from '@/services/classService';
import { studentCrud } from '@/services/studentService';
import { errorMessage } from '@/services/apiClient';
import { tambahHari, tanggalJakarta } from '@/utils/dates';
import { formatHariTanggal, formatTanggal } from '@/utils/format';
import { cn } from '@/lib/cn';
import type { SesiBelajar } from '@/types/entities';

const SESI_TONE: Record<string, 'info' | 'warning' | 'success' | 'danger' | 'neutral'> = { TERJADWAL: 'info', BERLANGSUNG: 'warning', SELESAI: 'success', BATAL: 'danger' };
const ABS_TONE: Record<string, string> = {
  HADIR: 'bg-success text-white border-success', TERLAMBAT: 'bg-warning text-white border-warning', IZIN: 'bg-info text-white border-info',
  SAKIT: 'bg-[#7A5AF8] text-white border-[#7A5AF8]', ALPA: 'bg-danger text-white border-danger',
};
const bool = (v: unknown) => v === true || String(v).toUpperCase() === 'TRUE';
const sel = 'h-12 rounded-input border border-line-strong bg-surface px-3 text-[15px]';

function useKelasList() {
  const { user, can } = useAuth();
  const uid = user?.user_id ?? 'anon';
  return useQuery({ queryKey: [uid, 'classes.list'], queryFn: classCrud.list, enabled: can('KELAS') });
}

function Notice({ text, onClose }: { text: string; onClose: () => void }) {
  if (!text) return null;
  return (
    <div role="status" className="flex items-start justify-between gap-3 rounded-input bg-success-bg px-3.5 py-3 text-[13px] text-success">
      <span>{text}</span>
      <button className="font-semibold" onClick={onClose}>Tutup</button>
    </div>
  );
}

/* =============================== SESI BELAJAR =============================== */
export function SessionsPage() {
  const { user, can } = useAuth();
  const uid = user?.user_id ?? 'anon';
  const qc = useQueryClient();
  const nav = useNavigate();
  const admin = user?.role === 'ADMIN' || user?.role === 'SUPERADMIN';
  const hariIni = tanggalJakarta();
  const [dari, setDari] = useState(tambahHari(hariIni, -7));
  const [sampai, setSampai] = useState(tambahHari(hariIni, 14));
  const [fKelas, setFKelas] = useState('');
  const [fStatus, setFStatus] = useState('');
  const [notice, setNotice] = useState('');
  const q = useQuery({ queryKey: [uid, 'abs.sessions.list', dari, sampai], queryFn: () => absService.sessions({ dari, sampai }) });
  const kls = useKelasList();
  const [auto, setAuto] = useState(false);
  const [autoForm, setAutoForm] = useState({ dari: hariIni, sampai: tambahHari(hariIni, 13), kelas_id: '' });
  const [pratinjau, setPratinjau] = useState<{ sesi: number; peserta: number } | null>(null);
  const [manual, setManual] = useState(false);
  const [mForm, setMForm] = useState({ jenis_sesi: 'TAMBAHAN', kelas_id: '', tanggal: hariIni, jam_mulai: '', jam_selesai: '', catatan: '' });
  const [batal, setBatal] = useState<SesiBelajar | null>(null);

  const sesi = (q.data?.sesi ?? []).filter((s) => (!fKelas || s.kelas_id === fKelas) && (!fStatus || s.status_sesi === fStatus));
  const kelasOpsi = useMemo(() => {
    const m = new Map<string, string>();
    (q.data?.sesi ?? []).forEach((s) => m.set(s.kelas_id, s.nama_kelas || s.kelas_id));
    (kls.data ?? []).forEach((k) => m.set(k.kelas_id, k.nama_kelas));
    return [...m.entries()].map(([value, label]) => ({ value, label })).sort((a, b) => a.label.localeCompare(b.label, 'id', { numeric: true }));
  }, [q.data, kls.data]);

  const segarkan = async (t: string) => { setNotice(t); await Promise.all(['abs.sessions.list', 'dashboard.summary'].map((k) => qc.invalidateQueries({ queryKey: [uid, k] }))); };

  const kolom: Column<SesiBelajar>[] = [
    { key: 'tgl', header: 'Tanggal', cell: (s) => <span className={cn('text-[13px]', s.tanggal === hariIni && 'font-bold text-primary')}>{formatTanggal(s.tanggal)}{s.tanggal === hariIni ? ' (hari ini)' : ''}</span> },
    { key: 'jam', header: 'Jam', cell: (s) => <span className="tabular-nums">{s.jam_mulai}–{s.jam_selesai}</span> },
    { key: 'kelas', header: 'Kelas', cell: (s) => <span className="font-semibold">{s.nama_kelas || s.kelas_id}</span> },
    { key: 'jenis', header: 'Jenis', cell: (s) => <span className="text-[13px]">{s.jenis_sesi || 'REGULER'}</span> },
    { key: 'absen', header: 'Absensi', cell: (s) => { const r = s.ringkasan; return r ? <span className="text-[13px]">{r.total - (r['BELUM DIABSEN'] ?? 0)}/{r.total} diabsen{r.ALPA ? ` · ${r.ALPA} alpa` : ''}</span> : '-'; } },
    { key: 'status', header: 'Status', cell: (s) => <StatusBadge tone={SESI_TONE[s.status_sesi] ?? 'neutral'}>{s.status_sesi}</StatusBadge> },
  ];
  const aksi = (s: SesiBelajar) => (
    <div className="flex flex-wrap justify-end gap-2">
      {s.status_sesi !== 'BATAL' && can('ABS_ABSENSI') && (
        <Button size="sm" variant={['TERJADWAL', 'BERLANGSUNG'].includes(s.status_sesi) && s.tanggal <= hariIni ? 'primary' : 'secondary'} onClick={() => nav(`/absensi/siswa?sesi=${encodeURIComponent(s.sesi_id)}`)} aria-label={`Buka absensi ${s.nama_kelas} ${s.tanggal}`}>
          <ClipboardCheck className="h-4 w-4" aria-hidden="true" /> {['TERJADWAL', 'BERLANGSUNG'].includes(s.status_sesi) ? 'Absen' : 'Lihat'}
        </Button>
      )}
      {['TERJADWAL', 'BERLANGSUNG'].includes(s.status_sesi) && (s.ringkasan?.['BELUM DIABSEN'] ?? 0) === (s.ringkasan?.total ?? 0) && (
        <Button size="sm" variant="danger" onClick={() => setBatal(s)} aria-label={`Batalkan sesi ${s.nama_kelas} ${s.tanggal}`}><Ban className="h-4 w-4" aria-hidden="true" /> Batalkan</Button>
      )}
    </div>
  );

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold">Sesi Belajar</h1>
          <p className="text-sm text-ink-muted">Sesi dibuat dari jadwal REGULER. Absen dibuka sejak hari sesi; sesi yang difinalisasi tidak bisa diubah langsung.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {can('ABS_SESI', 'tambah') && <Button variant="secondary" onClick={() => { setMForm({ jenis_sesi: 'TAMBAHAN', kelas_id: fKelas, tanggal: hariIni, jam_mulai: '', jam_selesai: '', catatan: '' }); setManual(true); }}><CalendarPlus className="h-4 w-4" aria-hidden="true" /> Sesi tambahan</Button>}
          {admin && <Button onClick={() => { setPratinjau(null); setAuto(true); }}><Wand2 className="h-4 w-4" aria-hidden="true" /> Buat dari jadwal</Button>}
        </div>
      </div>
      <Notice text={notice} onClose={() => setNotice('')} />
      <div className="flex flex-wrap items-end gap-2.5">
        <label className="flex h-11 items-center gap-2 rounded-button border border-line bg-surface px-3 text-[13px] text-ink-muted">Dari <input type="date" value={dari} onChange={(e) => e.target.value && setDari(e.target.value)} className="bg-transparent text-sm text-ink outline-none" /></label>
        <label className="flex h-11 items-center gap-2 rounded-button border border-line bg-surface px-3 text-[13px] text-ink-muted">Sampai <input type="date" value={sampai} onChange={(e) => e.target.value && setSampai(e.target.value)} className="bg-transparent text-sm text-ink outline-none" /></label>
        {kelasOpsi.length > 0 && <FilterSelect label="Kelas" value={fKelas} onChange={setFKelas} options={[{ value: '', label: 'Semua' }, ...kelasOpsi]} />}
        <FilterSelect label="Status" value={fStatus} onChange={setFStatus} options={[{ value: '', label: 'Semua' }, ...['TERJADWAL', 'BERLANGSUNG', 'SELESAI', 'BATAL'].map((v) => ({ value: v, label: v }))]} />
      </div>
      {q.isLoading ? <LoadingSkeleton rows={6} /> : q.isError ? <ErrorState message={errorMessage(q.error)} onRetry={() => void q.refetch()} /> : sesi.length === 0 ? (
        <EmptyState title="Tidak ada sesi" description={admin ? 'Buat sesi dari jadwal untuk rentang tanggal ini.' : 'Belum ada sesi pada rentang ini.'} />
      ) : (
        <>
          <DataTable rows={sesi} columns={kolom} rowKey={(s) => s.sesi_id} actions={aksi} card={(s) => (
            <div className="flex flex-col gap-1">
              <div className="flex items-start justify-between gap-2"><span className="font-bold">{s.nama_kelas || s.kelas_id}</span><StatusBadge tone={SESI_TONE[s.status_sesi] ?? 'neutral'}>{s.status_sesi}</StatusBadge></div>
              <div className="text-[13px]">{formatTanggal(s.tanggal)} · {s.jam_mulai}–{s.jam_selesai}{s.jenis_sesi && s.jenis_sesi !== 'REGULER' ? ` · ${s.jenis_sesi}` : ''}</div>
              {s.ringkasan && <div className="text-xs text-ink-muted">{s.ringkasan.total - (s.ringkasan['BELUM DIABSEN'] ?? 0)}/{s.ringkasan.total} diabsen</div>}
            </div>
          )} />
          {q.data?.terpotong && <p className="text-xs text-warning">Daftar dipotong (maks. 500 sesi). Persempit rentang tanggal.</p>}
        </>
      )}

      <FormModal open={auto} title="Buat sesi dari jadwal" description="Sistem membuat sesi untuk jadwal REGULER aktif pada rentang ini. Sesi yang sudah ada dilewati." submitLabel={pratinjau ? `Buat ${pratinjau.sesi} sesi` : 'Pratinjau'} onClose={() => setAuto(false)}
        onSubmit={async () => {
          if (!autoForm.dari || !autoForm.sampai || autoForm.sampai < autoForm.dari) throw new Error('Isi rentang tanggal dengan benar.');
          try {
            const p = { dari: autoForm.dari, sampai: autoForm.sampai, kelas_id: autoForm.kelas_id || undefined };
            if (!pratinjau) { setPratinjau(await absService.preview(p)); return; }
            if (!pratinjau.sesi) { setAuto(false); return; }
            const r = await absService.auto(p);
            setAuto(false);
            await segarkan(`${r.sesi} sesi dibuat dengan ${r.peserta} peserta.`);
          } catch (e) { throw new Error(errorMessage(e)); }
        }}>
        <div className="grid gap-4 min-[480px]:grid-cols-2">
          <Field label="Dari *" hint="Paling jauh 7 hari ke belakang.">{(id, d) => <Input id={id} aria-describedby={d} type="date" value={autoForm.dari} onChange={(e) => { setAutoForm((f) => ({ ...f, dari: e.target.value })); setPratinjau(null); }} />}</Field>
          <Field label="Sampai *" hint="Rentang maksimal 31 hari.">{(id, d) => <Input id={id} aria-describedby={d} type="date" value={autoForm.sampai} onChange={(e) => { setAutoForm((f) => ({ ...f, sampai: e.target.value })); setPratinjau(null); }} />}</Field>
        </div>
        <Field label="Kelas">{(id) => (
          <select id={id} className={sel} value={autoForm.kelas_id} onChange={(e) => { setAutoForm((f) => ({ ...f, kelas_id: e.target.value })); setPratinjau(null); }}>
            <option value="">Semua kelas</option>
            {kelasOpsi.map((k) => <option key={k.value} value={k.value}>{k.label}</option>)}
          </select>
        )}</Field>
        {pratinjau && <p className="rounded-input bg-info-bg px-3.5 py-3 text-[13px] text-info">{pratinjau.sesi ? <>Akan dibuat <b>{pratinjau.sesi} sesi</b> dengan <b>{pratinjau.peserta} peserta</b>. Tekan tombol untuk membuat.</> : 'Tidak ada sesi baru untuk rentang ini.'}</p>}
      </FormModal>

      <FormModal open={manual} title="Sesi tambahan / pengganti" description="Peserta diisi otomatis dari siswa aktif kelas. Program harus mengizinkan jenis sesi ini." onClose={() => setManual(false)}
        onSubmit={async () => {
          const f = mForm;
          if (!f.kelas_id || !f.tanggal || !f.jam_mulai || !f.jam_selesai) throw new Error('Kelas, tanggal, jam mulai, dan jam selesai wajib diisi.');
          if (f.jam_selesai <= f.jam_mulai) throw new Error('Jam selesai harus setelah jam mulai.');
          try {
            const r = await absService.createManual({ ...f, catatan: f.catatan.trim() || undefined });
            setManual(false);
            await segarkan(`Sesi ${f.jenis_sesi.toLowerCase()} dibuat dengan ${r.peserta} peserta.`);
          } catch (e) { throw new Error(errorMessage(e)); }
        }}>
        <div className="grid gap-4 min-[480px]:grid-cols-2">
          <Field label="Jenis *">{(id) => <select id={id} className={sel} value={mForm.jenis_sesi} onChange={(e) => setMForm((f) => ({ ...f, jenis_sesi: e.target.value }))}><option value="TAMBAHAN">TAMBAHAN</option><option value="PENGGANTI">PENGGANTI</option></select>}</Field>
          <Field label="Kelas *">{(id) => (
            <select id={id} className={sel} value={mForm.kelas_id} onChange={(e) => setMForm((f) => ({ ...f, kelas_id: e.target.value }))}>
              <option value="">Pilih kelas…</option>
              {kelasOpsi.map((k) => <option key={k.value} value={k.value}>{k.label}</option>)}
            </select>
          )}</Field>
          <Field label="Tanggal *">{(id) => <Input id={id} type="date" value={mForm.tanggal} onChange={(e) => setMForm((f) => ({ ...f, tanggal: e.target.value }))} />}</Field>
          <div className="grid grid-cols-2 gap-2">
            <Field label="Mulai *">{(id) => <Input id={id} type="time" value={mForm.jam_mulai} onChange={(e) => setMForm((f) => ({ ...f, jam_mulai: e.target.value }))} />}</Field>
            <Field label="Selesai *">{(id) => <Input id={id} type="time" value={mForm.jam_selesai} onChange={(e) => setMForm((f) => ({ ...f, jam_selesai: e.target.value }))} />}</Field>
          </div>
        </div>
        <Field label="Catatan">{(id) => <Input id={id} value={mForm.catatan} onChange={(e) => setMForm((f) => ({ ...f, catatan: e.target.value }))} />}</Field>
      </FormModal>

      <ConfirmationDialog open={!!batal} title="Batalkan sesi?" tone="danger" confirmLabel="Batalkan sesi" reasonLabel="Alasan pembatalan" reasonRequired
        message={<>Sesi <b>{batal?.nama_kelas}</b> {batal && formatTanggal(batal.tanggal)} {batal?.jam_mulai} dibatalkan. Peserta reguler otomatis mendapat <b>hak kelas pengganti</b>. Tidak ada ALPA.</>}
        onClose={() => setBatal(null)}
        onConfirm={async (alasan) => {
          if (!batal) return;
          let r: { hak_pengganti_dibuat?: number };
          try { r = await absService.cancel(batal.sesi_id, alasan); } catch (e) { throw new Error(errorMessage(e)); }
          setBatal(null);
          await segarkan(`Sesi dibatalkan. ${r.hak_pengganti_dibuat ?? 0} hak pengganti dibuat.`);
        }} />
    </div>
  );
}

/* =============================== ISI ABSENSI =============================== */
export function AttendancePage() {
  const { user, can } = useAuth();
  const uid = user?.user_id ?? 'anon';
  const qc = useQueryClient();
  const [params, setParams] = useSearchParams();
  const sesiId = params.get('sesi') ?? '';
  const hariIni = tanggalJakarta();
  const daftar = useQuery({ queryKey: [uid, 'abs.sessions.list', tambahHari(hariIni, -7), hariIni], queryFn: () => absService.sessions({ dari: tambahHari(hariIni, -7), sampai: hariIni }), enabled: !sesiId });
  const d = useQuery({ queryKey: [uid, 'abs.sessions.get', sesiId], queryFn: () => absService.get(sesiId), enabled: !!sesiId });
  const admin = user?.role === 'ADMIN' || user?.role === 'SUPERADMIN';
  const [pilihan, setPilihan] = useState<Record<string, string>>({});
  const [notice, setNotice] = useState('');
  const [galat, setGalat] = useState('');
  const [simpan, setSimpan] = useState(false);
  const [final, setFinal] = useState(false);
  const [ubahFinal, setUbahFinal] = useState<PesertaSesi | null>(null);
  const [statusFinal, setStatusFinal] = useState('HADIR');
  const [tambahP, setTambahP] = useState(false);
  const [pForm, setPForm] = useState({ siswa_id: '', jenis_keikutsertaan: 'TAMBAHAN', hak_id: '', keterangan: '' });
  const [cabut, setCabut] = useState<PesertaSesi | null>(null);
  const sis = useQuery({ queryKey: [uid, 'students.list'], queryFn: studentCrud.list, enabled: tambahP && can('SISWA') });
  const hak = useQuery({ queryKey: [uid, 'abs.rights.list', 'TERSEDIA'], queryFn: () => absService.rights('TERSEDIA'), enabled: tambahP && pForm.jenis_keikutsertaan === 'PENGGANTI' });

  const s = d.data?.sesi;
  const peserta = useMemo(() => [...(d.data?.peserta ?? [])].sort((a, b) => String(a.nama_siswa).localeCompare(String(b.nama_siswa), 'id', { numeric: true })), [d.data]);
  const bisaAbsen = !!s && ['TERJADWAL', 'BERLANGSUNG'].includes(s.status_sesi) && s.tanggal <= hariIni;
  const berubah = itemBerubah(peserta, pilihan);
  const status = (p: PesertaSesi) => pilihan[p.peserta_id] ?? p.status_absensi;
  const hitung = peserta.reduce<Record<string, number>>((m, p) => { const k = status(p); m[k] = (m[k] ?? 0) + 1; return m; }, {});

  const segarkan = async (t: string) => {
    setNotice(t);
    setPilihan({});
    await Promise.all(['abs.sessions.get', 'abs.sessions.list', 'dashboard.summary', 'abs.changes.list'].map((k) => qc.invalidateQueries({ queryKey: [uid, k] })));
  };

  async function simpanAbsensi() {
    setSimpan(true); setGalat('');
    try {
      let ok = 0; const gagal: string[] = [];
      for (const batch of potong(berubah, MAKS_MASSAL)) {
        const r = await absService.save(batch);
        ok += r.berhasil;
        r.hasil.filter((h) => !h.success).forEach((h) => gagal.push(`${peserta.find((p) => p.peserta_id === h.peserta_id)?.nama_siswa ?? h.peserta_id}: ${h.message}`));
      }
      await segarkan(`${ok} absensi disimpan.`);
      if (gagal.length) setGalat(gagal.join(' • '));
    } catch (e) { setGalat(errorMessage(e)); } finally { setSimpan(false); }
  }

  if (!sesiId) {
    const list = (daftar.data?.sesi ?? []).filter((x) => x.status_sesi !== 'BATAL').sort((a, b) => b.tanggal.localeCompare(a.tanggal) || a.jam_mulai.localeCompare(b.jam_mulai));
    const perlu = list.filter((x) => ['TERJADWAL', 'BERLANGSUNG'].includes(x.status_sesi));
    return (
      <div className="flex flex-col gap-5">
        <div>
          <h1 className="text-2xl font-extrabold">Absensi Siswa</h1>
          <p className="text-sm text-ink-muted">Pilih sesi untuk diabsen. Ditampilkan sesi 7 hari terakhir sampai hari ini. Sesi lain ada di <Link to="/absensi/sesi" className="font-semibold text-primary">Sesi Belajar</Link>.</p>
        </div>
        {daftar.isLoading ? <LoadingSkeleton rows={5} /> : daftar.isError ? <ErrorState message={errorMessage(daftar.error)} onRetry={() => void daftar.refetch()} /> : list.length === 0 ? (
          <EmptyState title="Tidak ada sesi" description="Belum ada sesi sampai hari ini." />
        ) : (
          <>
            {perlu.length > 0 && <p className="text-sm font-semibold">{perlu.length} sesi belum selesai diabsen</p>}
            <ul className="grid gap-3 tablet:grid-cols-2 desktop:grid-cols-3">
              {list.map((x) => (
                <li key={x.sesi_id}>
                  <button type="button" onClick={() => setParams({ sesi: x.sesi_id })} className="flex w-full flex-col gap-1 rounded-card border border-line bg-surface p-4 text-left hover:border-primary">
                    <div className="flex items-start justify-between gap-2"><span className="font-bold">{x.nama_kelas || x.kelas_id}</span><StatusBadge tone={SESI_TONE[x.status_sesi] ?? 'neutral'}>{x.status_sesi}</StatusBadge></div>
                    <span className="text-[13px]">{x.tanggal === hariIni ? 'Hari ini' : formatTanggal(x.tanggal)} · {x.jam_mulai}–{x.jam_selesai}</span>
                    {x.ringkasan && <span className="text-xs text-ink-muted">{x.ringkasan.total - (x.ringkasan['BELUM DIABSEN'] ?? 0)}/{x.ringkasan.total} diabsen</span>}
                  </button>
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <button type="button" onClick={() => setParams({})} className="mb-1 text-[13px] font-semibold text-primary">← Pilih sesi lain</button>
          <h1 className="text-2xl font-extrabold">{s ? s.nama_kelas || s.kelas_id : 'Absensi'}</h1>
          {s && <p className="text-sm text-ink-muted">{formatHariTanggal(s.tanggal)} · {s.jam_mulai}–{s.jam_selesai} · {s.jenis_sesi || 'REGULER'} <StatusBadge tone={SESI_TONE[s.status_sesi] ?? 'neutral'} className="ml-1">{s.status_sesi}</StatusBadge></p>}
        </div>
        {s && ['TERJADWAL', 'BERLANGSUNG'].includes(s.status_sesi) && (
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" onClick={() => { setPForm({ siswa_id: '', jenis_keikutsertaan: 'TAMBAHAN', hak_id: '', keterangan: '' }); setTambahP(true); }}><Plus className="h-4 w-4" aria-hidden="true" /> Peserta</Button>
            {bisaAbsen && <Button variant="secondary" onClick={() => setFinal(true)} disabled={berubah.length > 0}><Lock className="h-4 w-4" aria-hidden="true" /> Finalisasi</Button>}
          </div>
        )}
      </div>
      <Notice text={notice} onClose={() => setNotice('')} />
      {galat && <ErrorBox message={galat} />}
      {d.isLoading ? <LoadingSkeleton rows={6} /> : d.isError ? <ErrorState message={errorMessage(d.error)} onRetry={() => void d.refetch()} /> : !s ? null : (
        <>
          {s.status_sesi === 'BATAL' && <p className="rounded-input bg-danger-bg px-3.5 py-3 text-[13px] text-danger">Sesi dibatalkan{s.alasan_batal ? `: ${s.alasan_batal}` : ''}.</p>}
          {['TERJADWAL', 'BERLANGSUNG'].includes(s.status_sesi) && s.tanggal > hariIni && <p className="rounded-input bg-info-bg px-3.5 py-3 text-[13px] text-info">Sesi belum berlangsung. Absensi bisa diisi mulai {formatTanggal(s.tanggal)}.</p>}
          {s.status_sesi === 'SELESAI' && <p className="rounded-input bg-background px-3.5 py-3 text-[13px] text-ink-muted">Sesi sudah difinalisasi. Perubahan status {admin ? 'langsung diterapkan dan dicatat di log' : 'diajukan ke admin untuk disetujui'}.</p>}
          <div className="flex flex-wrap gap-2 text-[13px]">
            {['HADIR', 'TERLAMBAT', 'IZIN', 'SAKIT', 'ALPA', 'BELUM DIABSEN'].map((k) => <span key={k} className="rounded-full bg-background px-3 py-1">{k}: <b>{hitung[k] ?? 0}</b></span>)}
          </div>
          {peserta.length === 0 ? <EmptyState title="Belum ada peserta" description="Tambahkan peserta atau periksa relasi siswa–kelas." /> : (
            <ul className="flex flex-col divide-y divide-line rounded-card border border-line bg-surface">
              {peserta.map((p) => {
                const st = status(p);
                return (
                  <li key={p.peserta_id} className="flex flex-col gap-2 px-4 py-3 tablet:flex-row tablet:items-center">
                    <div className="min-w-0 flex-1">
                      <div className="font-semibold">{p.nama_siswa || p.siswa_id}</div>
                      <div className="text-xs text-ink-muted">{[p.jenis_keikutsertaan !== 'REGULER' ? p.jenis_keikutsertaan : '', p.jam_checkin ? `masuk ${p.jam_checkin}` : '', p.keterangan].filter(Boolean).join(' · ') || 'Reguler'}</div>
                    </div>
                    {bisaAbsen ? (
                      <div className="flex flex-wrap items-center gap-1.5" role="radiogroup" aria-label={`Status ${p.nama_siswa}`}>
                        {STATUS_CATAT.map((k) => (
                          <button key={k} type="button" role="radio" aria-checked={st === k} onClick={() => setPilihan((m) => ({ ...m, [p.peserta_id]: k }))}
                            className={cn('h-9 rounded-button border px-3 text-xs font-bold', st === k ? ABS_TONE[k] : 'border-line-strong bg-surface text-ink-muted hover:bg-background')}>{k}</button>
                        ))}
                        {st !== 'BELUM DIABSEN' && <button type="button" aria-label={`Kosongkan status ${p.nama_siswa}`} onClick={() => setPilihan((m) => ({ ...m, [p.peserta_id]: 'BELUM DIABSEN' }))} className="flex h-9 w-9 items-center justify-center rounded-button text-ink-muted hover:bg-background"><Undo2 className="h-4 w-4" aria-hidden="true" /></button>}
                        {p.jenis_keikutsertaan !== 'REGULER' && p.status_absensi === 'BELUM DIABSEN' && <button type="button" aria-label={`Cabut ${p.nama_siswa}`} onClick={() => setCabut(p)} className="flex h-9 w-9 items-center justify-center rounded-button text-danger hover:bg-background"><UserMinus className="h-4 w-4" aria-hidden="true" /></button>}
                      </div>
                    ) : (
                      <div className="flex items-center gap-2">
                        <span className={cn('rounded-full border px-3 py-1 text-xs font-bold', ABS_TONE[st] ?? 'border-line bg-background text-ink-muted')}>{st}</span>
                        {s.status_sesi === 'SELESAI' && <Button size="sm" variant="ghost" onClick={() => { setStatusFinal(st === 'HADIR' ? 'IZIN' : 'HADIR'); setUbahFinal(p); }} aria-label={`Ubah status ${p.nama_siswa}`}>Ubah</Button>}
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
          {bisaAbsen && peserta.length > 0 && (
            <div className="sticky bottom-3 z-10 flex flex-wrap items-center justify-between gap-2 rounded-card border border-line bg-surface p-3 shadow-float">
              <Button variant="ghost" onClick={() => setPilihan((m) => { const n = { ...m }; peserta.forEach((p) => { if (status(p) === 'BELUM DIABSEN') n[p.peserta_id] = 'HADIR'; }); return n; })}><Check className="h-4 w-4" aria-hidden="true" /> Sisanya hadir</Button>
              <div className="flex gap-2">
                {berubah.length > 0 && <Button variant="ghost" onClick={() => setPilihan({})}>Batal</Button>}
                <Button onClick={() => void simpanAbsensi()} loading={simpan} disabled={!berubah.length}><Save className="h-4 w-4" aria-hidden="true" /> Simpan {berubah.length || ''}</Button>
              </div>
            </div>
          )}
        </>
      )}

      <ConfirmationDialog open={final} title="Finalisasi sesi?" confirmLabel="Finalisasi" onClose={() => setFinal(false)}
        message={<>Sesi ditutup. {hitung['BELUM DIABSEN'] ? <><b>{hitung['BELUM DIABSEN']} peserta belum diabsen</b> akan menjadi <b>ALPA</b> (bila program memakai ALPA otomatis). </> : ''}Setelah ini, perubahan status harus lewat pengajuan.</>}
        onConfirm={async () => {
          if (!s) return;
          let r: { alpa: number };
          try { r = await absService.close(s.sesi_id); } catch (e) { throw new Error(errorMessage(e)); }
          setFinal(false);
          await segarkan(`Sesi difinalisasi. ${r.alpa} peserta menjadi ALPA.`);
        }} />
      <ConfirmationDialog open={!!ubahFinal} title={admin ? 'Ubah status absensi' : 'Ajukan perubahan status'} confirmLabel={admin ? 'Terapkan' : 'Ajukan'} reasonLabel="Alasan" reasonRequired onClose={() => setUbahFinal(null)}
        message={<div className="flex flex-col gap-2"><span><b>{ubahFinal?.nama_siswa}</b>: {ubahFinal?.status_absensi} →</span>
          <select aria-label="Status baru" className={sel} value={statusFinal} onChange={(e) => setStatusFinal(e.target.value)}>{STATUS_FINAL.filter((k) => k !== ubahFinal?.status_absensi).map((k) => <option key={k} value={k}>{k}</option>)}</select></div>}
        onConfirm={async (alasan) => {
          if (!ubahFinal) return;
          let r: { diterapkan: boolean };
          try { r = await absService.updateFinal(ubahFinal.peserta_id, statusFinal, alasan); } catch (e) { throw new Error(errorMessage(e)); }
          setUbahFinal(null);
          await segarkan(r.diterapkan ? 'Perubahan diterapkan.' : 'Perubahan diajukan dan menunggu persetujuan admin.');
        }} />
      <ConfirmationDialog open={!!cabut} title="Cabut peserta?" tone="danger" confirmLabel="Cabut" reasonLabel="Alasan" reasonRequired onClose={() => setCabut(null)}
        message={<><b>{cabut?.nama_siswa}</b> dikeluarkan dari sesi ini. Bila memakai hak pengganti, haknya dikembalikan.</>}
        onConfirm={async (alasan) => {
          if (!cabut) return;
          try { await absService.removeParticipant(cabut.peserta_id, alasan); } catch (e) { throw new Error(errorMessage(e)); }
          setCabut(null);
          await segarkan('Peserta dicabut.');
        }} />
      <FormModal open={tambahP} title="Tambah peserta sesi" description="TAMBAHAN/SUSULAN sesuai izin program. PENGGANTI wajib memakai hak pengganti yang tersedia." onClose={() => setTambahP(false)}
        onSubmit={async () => {
          if (!s) return;
          const f = pForm;
          const siswaId = f.jenis_keikutsertaan === 'PENGGANTI' ? (hak.data ?? []).find((h) => h.hak_id === f.hak_id)?.siswa_id ?? '' : f.siswa_id;
          if (!siswaId) throw new Error(f.jenis_keikutsertaan === 'PENGGANTI' ? 'Pilih hak pengganti.' : 'Pilih siswa.');
          try { await absService.addParticipant({ sesi_id: s.sesi_id, siswa_id: siswaId, jenis_keikutsertaan: f.jenis_keikutsertaan, hak_id: f.hak_id || undefined, keterangan: f.keterangan.trim() || undefined }); } catch (e) { throw new Error(errorMessage(e)); }
          setTambahP(false);
          await segarkan('Peserta ditambahkan.');
        }}>
        <Field label="Jenis *">{(id) => <select id={id} className={sel} value={pForm.jenis_keikutsertaan} onChange={(e) => setPForm((f) => ({ ...f, jenis_keikutsertaan: e.target.value, hak_id: '', siswa_id: '' }))}>{['TAMBAHAN', 'SUSULAN', 'PENGGANTI'].map((j) => <option key={j} value={j}>{j}</option>)}</select>}</Field>
        {pForm.jenis_keikutsertaan === 'PENGGANTI' ? (
          <Field label="Hak pengganti *">{(id) => (
            <select id={id} className={sel} value={pForm.hak_id} onChange={(e) => setPForm((f) => ({ ...f, hak_id: e.target.value }))}>
              <option value="">{hak.isLoading ? 'Memuat…' : (hak.data ?? []).length ? 'Pilih hak…' : 'Tidak ada hak tersedia'}</option>
              {(hak.data ?? []).map((h) => <option key={h.hak_id} value={h.hak_id}>{h.nama_siswa || h.siswa_id}{h.berlaku_sampai ? ` · berlaku s.d. ${formatTanggal(h.berlaku_sampai)}` : ''}</option>)}
            </select>
          )}</Field>
        ) : (
          <Field label="Siswa *">{(id) => (
            <select id={id} className={sel} value={pForm.siswa_id} onChange={(e) => setPForm((f) => ({ ...f, siswa_id: e.target.value }))}>
              <option value="">{sis.isLoading ? 'Memuat…' : 'Pilih siswa…'}</option>
              {(sis.data ?? []).filter((x) => String(x.status_siswa).toUpperCase() === 'AKTIF' && !peserta.some((p) => p.siswa_id === x.siswa_id)).sort((a, b) => a.nama_lengkap.localeCompare(b.nama_lengkap, 'id')).map((x) => <option key={x.siswa_id} value={x.siswa_id}>{x.nama_lengkap}</option>)}
            </select>
          )}</Field>
        )}
        <Field label="Keterangan">{(id) => <Input id={id} value={pForm.keterangan} onChange={(e) => setPForm((f) => ({ ...f, keterangan: e.target.value }))} />}</Field>
      </FormModal>
    </div>
  );
}

/* =============================== PENGAJUAN PERUBAHAN =============================== */
export function ChangeRequestsPage() {
  const { user } = useAuth();
  const uid = user?.user_id ?? 'anon';
  const qc = useQueryClient();
  const admin = user?.role === 'ADMIN' || user?.role === 'SUPERADMIN';
  const [st, setSt] = useState('MENUNGGU');
  const [notice, setNotice] = useState('');
  const [proses, setProses] = useState<{ id: string; setuju: boolean; nama: string } | null>(null);
  const q = useQuery({ queryKey: [uid, 'abs.changes.list', st], queryFn: () => absService.changes(st) });
  return (
    <div className="flex flex-col gap-5">
      <div><h1 className="text-2xl font-extrabold">Pengajuan Perubahan Absensi</h1><p className="text-sm text-ink-muted">Perubahan status setelah sesi difinalisasi yang diajukan pengajar.{admin ? ' Setujui atau tolak.' : ''}</p></div>
      <Notice text={notice} onClose={() => setNotice('')} />
      <div><FilterSelect label="Status" value={st} onChange={setSt} options={['MENUNGGU', 'DISETUJUI', 'DITOLAK'].map((v) => ({ value: v, label: v }))} /></div>
      {q.isLoading ? <LoadingSkeleton rows={4} /> : q.isError ? <ErrorState message={errorMessage(q.error)} onRetry={() => void q.refetch()} /> : !(q.data ?? []).length ? <EmptyState title="Tidak ada pengajuan" description="Belum ada pengajuan dengan status ini." /> : (
        <DataTable rows={q.data ?? []} rowKey={(r) => r.log_id}
          columns={[
            { key: 'siswa', header: 'Siswa', cell: (r) => <span className="font-semibold">{r.nama_siswa || r.siswa_id}</span> },
            { key: 'ubah', header: 'Perubahan', cell: (r) => <span className="text-[13px]">{r.status_sebelum} → <b>{r.status_baru}</b></span> },
            { key: 'alasan', header: 'Alasan', cell: (r) => <span className="text-[13px]">{r.alasan || '-'}</span> },
            { key: 'waktu', header: 'Diajukan', cell: (r) => <span className="text-[13px]">{r.waktu ? formatTanggal(r.waktu) : '-'}</span> },
            { key: 'st', header: 'Status', cell: (r) => <StatusBadge tone={r.status_persetujuan === 'DISETUJUI' ? 'success' : r.status_persetujuan === 'DITOLAK' ? 'danger' : 'warning'}>{r.status_persetujuan}</StatusBadge> },
          ]}
          actions={admin && st === 'MENUNGGU' ? (r) => (
            <div className="flex justify-end gap-2">
              <Button size="sm" onClick={() => setProses({ id: r.log_id, setuju: true, nama: r.nama_siswa || '' })} aria-label={`Setujui pengajuan ${r.nama_siswa}`}><Check className="h-4 w-4" aria-hidden="true" /> Setujui</Button>
              <Button size="sm" variant="danger" onClick={() => setProses({ id: r.log_id, setuju: false, nama: r.nama_siswa || '' })} aria-label={`Tolak pengajuan ${r.nama_siswa}`}><X className="h-4 w-4" aria-hidden="true" /> Tolak</Button>
            </div>
          ) : undefined}
          card={(r) => <div className="flex flex-col gap-1"><div className="flex justify-between gap-2"><b>{r.nama_siswa}</b><StatusBadge tone="warning">{r.status_persetujuan}</StatusBadge></div><div className="text-[13px]">{r.status_sebelum} → <b>{r.status_baru}</b></div><div className="text-xs text-ink-muted">{r.alasan}</div></div>}
        />
      )}
      <ConfirmationDialog open={!!proses} title={proses?.setuju ? 'Setujui pengajuan?' : 'Tolak pengajuan?'} tone={proses?.setuju ? 'primary' : 'danger'} confirmLabel={proses?.setuju ? 'Setujui' : 'Tolak'} reasonLabel="Catatan" reasonRequired={!proses?.setuju}
        message={<>Pengajuan untuk <b>{proses?.nama}</b>{proses?.setuju ? ' akan diterapkan ke data absensi.' : ' ditolak; status tetap.'}</>}
        onClose={() => setProses(null)}
        onConfirm={async (catatan) => {
          if (!proses) return;
          try { await absService.process(proses.id, proses.setuju, catatan); } catch (e) { throw new Error(errorMessage(e)); }
          setProses(null);
          setNotice(proses.setuju ? 'Pengajuan disetujui.' : 'Pengajuan ditolak.');
          await Promise.all(['abs.changes.list', 'dashboard.summary'].map((k) => qc.invalidateQueries({ queryKey: [uid, k] })));
        }} />
    </div>
  );
}

/* =============================== HAK PENGGANTI =============================== */
export function RightsPage() {
  const { user } = useAuth();
  const uid = user?.user_id ?? 'anon';
  const [st, setSt] = useState('TERSEDIA');
  const q = useQuery({ queryKey: [uid, 'abs.rights.list', st], queryFn: () => absService.rights(st) });
  const kls = useKelasList();
  const nk = (id?: string) => (kls.data ?? []).find((k) => k.kelas_id === id)?.nama_kelas ?? id ?? '-';
  return (
    <div className="flex flex-col gap-5">
      <div><h1 className="text-2xl font-extrabold">Hak Kelas Pengganti</h1><p className="text-sm text-ink-muted">Hak dibuat otomatis saat sesi dibatalkan oleh lembaga/pengajar. Gunakan lewat tombol Peserta → PENGGANTI di halaman absensi sesi.</p></div>
      <div><FilterSelect label="Status" value={st} onChange={setSt} options={[{ value: '', label: 'Semua' }, ...['TERSEDIA', 'DIPAKAI', 'KEDALUWARSA', 'DIBATALKAN'].map((v) => ({ value: v, label: v }))]} /></div>
      {q.isLoading ? <LoadingSkeleton rows={4} /> : q.isError ? <ErrorState message={errorMessage(q.error)} onRetry={() => void q.refetch()} /> : !(q.data ?? []).length ? <EmptyState title="Tidak ada hak pengganti" description="Belum ada hak dengan status ini." /> : (
        <DataTable rows={q.data ?? []} rowKey={(r) => r.hak_id}
          columns={[
            { key: 'siswa', header: 'Siswa', cell: (r) => <span className="font-semibold">{r.nama_siswa || r.siswa_id}</span> },
            { key: 'kelas', header: 'Kelas', cell: (r) => <span className="text-[13px]">{nk(r.kelas_id)}</span> },
            { key: 'alasan', header: 'Alasan', cell: (r) => <span className="text-[13px]">{r.alasan === 'SESI_BATAL' ? 'Sesi dibatalkan' : r.alasan || '-'}</span> },
            { key: 'sampai', header: 'Berlaku sampai', cell: (r) => <span className="text-[13px]">{r.berlaku_sampai ? formatTanggal(r.berlaku_sampai) : '-'}</span> },
            { key: 'st', header: 'Status', cell: (r) => <StatusBadge tone={r.status_hak === 'TERSEDIA' ? 'success' : r.status_hak === 'DIPAKAI' ? 'info' : 'neutral'}>{r.status_hak}</StatusBadge> },
          ]}
          card={(r) => <div className="flex flex-col gap-1"><div className="flex justify-between gap-2"><b>{r.nama_siswa}</b><StatusBadge tone="info">{r.status_hak}</StatusBadge></div><div className="text-xs text-ink-muted">{nk(r.kelas_id)}{r.berlaku_sampai ? ` · s.d. ${formatTanggal(r.berlaku_sampai)}` : ''}</div></div>}
        />
      )}
    </div>
  );
}

/* =============================== LOG ABSENSI =============================== */
export function AbsLogPage() {
  const { user } = useAuth();
  const uid = user?.user_id ?? 'anon';
  const q = useQuery({ queryKey: [uid, 'abs.log.list'], queryFn: () => absService.log() });
  const rows = [...(q.data ?? [])].reverse();
  return (
    <div className="flex flex-col gap-5">
      <div><h1 className="text-2xl font-extrabold">Log Absensi</h1><p className="text-sm text-ink-muted">200 aktivitas absensi terakhir (khusus admin).</p></div>
      {q.isLoading ? <LoadingSkeleton rows={6} /> : q.isError ? <ErrorState message={errorMessage(q.error)} onRetry={() => void q.refetch()} /> : !rows.length ? <EmptyState title="Belum ada log" description="Aktivitas absensi akan tercatat di sini." /> : (
        <DataTable rows={rows} rowKey={(r) => r.log_id}
          columns={[
            { key: 'waktu', header: 'Waktu', cell: (r) => <span className="text-[13px]">{r.waktu ? new Date(r.waktu).toLocaleString('id-ID', { timeZone: 'Asia/Jakarta', dateStyle: 'medium', timeStyle: 'short' }) : '-'}</span> },
            { key: 'aksi', header: 'Aksi', cell: (r) => <span className="text-[13px] font-semibold">{r.aksi.replace(/_/g, ' ').toLowerCase()}</span> },
            { key: 'oleh', header: 'Oleh', cell: (r) => <span className="text-[13px]">{r.user_id}{r.role ? ` (${r.role})` : ''}</span> },
            { key: 'ubah', header: 'Perubahan', cell: (r) => <span className="text-[13px]">{[r.nilai_sebelum, r.nilai_sesudah].some((x) => x !== '' && x !== undefined) ? `${String(r.nilai_sebelum ?? '')} → ${String(r.nilai_sesudah ?? '')}` : '-'}</span> },
            { key: 'alasan', header: 'Alasan', cell: (r) => <span className="text-[13px]">{r.alasan || '-'}</span> },
          ]}
          card={(r) => <div className="flex flex-col gap-0.5 text-[13px]"><b>{r.aksi.replace(/_/g, ' ').toLowerCase()}</b><span className="text-ink-muted">{r.waktu ? formatTanggal(r.waktu) : ''} · {r.user_id}</span>{r.alasan && <span>{r.alasan}</span>}</div>}
        />
      )}
    </div>
  );
}

/* =============================== KONFIGURASI =============================== */
export function AbsConfigPage() {
  const { user } = useAuth();
  const uid = user?.user_id ?? 'anon';
  const qc = useQueryClient();
  const admin = user?.role === 'ADMIN' || user?.role === 'SUPERADMIN';
  const q = useQuery({ queryKey: [uid, 'abs.config.get'], queryFn: absService.config });
  const [edit, setEdit] = useState<KonfigProgram | null>(null);
  const [f, setF] = useState<Record<string, string | boolean>>({});
  const [notice, setNotice] = useState('');
  const SAKLAR: [string, string][] = [['alpa_otomatis', 'ALPA otomatis saat finalisasi'], ['izinkan_pengganti', 'Izinkan kelas pengganti'], ['izinkan_tambahan', 'Izinkan sesi/peserta tambahan'], ['izinkan_susulan', 'Izinkan peserta susulan'], ['status_aktif', 'Konfigurasi aktif']];
  return (
    <div className="flex flex-col gap-5">
      <div><h1 className="text-2xl font-extrabold">Konfigurasi Absensi</h1><p className="text-sm text-ink-muted">Aturan absensi per program.</p></div>
      <Notice text={notice} onClose={() => setNotice('')} />
      {q.isLoading ? <LoadingSkeleton rows={4} /> : q.isError ? <ErrorState message={errorMessage(q.error)} onRetry={() => void q.refetch()} /> : (
        <DataTable rows={q.data ?? []} rowKey={(r) => r.program_id}
          columns={[
            { key: 'p', header: 'Program', cell: (r) => <span className="font-semibold">{r.nama_program || r.kode_program}</span> },
            { key: 'batas', header: 'Batas pengganti', cell: (r) => <span className="text-[13px]">{String(r.batas_hari_pengganti ?? '-')} hari · maks {String(r.maks_pengganti_per_pertemuan ?? '-')}/pertemuan</span> },
            { key: 's', header: 'Aturan', cell: (r) => <div className="flex flex-wrap gap-1">{SAKLAR.slice(0, 4).map(([k, l]) => <StatusBadge key={k} tone={bool(r[k as keyof KonfigProgram]) ? 'success' : 'neutral'}>{l.split(' ').slice(0, 2).join(' ')}</StatusBadge>)}</div> },
          ]}
          actions={admin ? (r) => <Button size="sm" variant="secondary" onClick={() => { setEdit(r); setF({ batas_hari_pengganti: String(r.batas_hari_pengganti ?? ''), maks_pengganti_per_pertemuan: String(r.maks_pengganti_per_pertemuan ?? ''), catatan: String(r.catatan ?? ''), ...Object.fromEntries(SAKLAR.map(([k]) => [k, bool(r[k as keyof KonfigProgram])])) }); }} aria-label={`Ubah konfigurasi ${r.nama_program}`}>Ubah</Button> : undefined}
          card={(r) => <div className="flex flex-col gap-1"><b>{r.nama_program || r.kode_program}</b><span className="text-xs text-ink-muted">Pengganti {String(r.batas_hari_pengganti ?? '-')} hari · ALPA otomatis {bool(r.alpa_otomatis) ? 'ya' : 'tidak'}</span></div>}
        />
      )}
      <FormModal open={!!edit} title={`Konfigurasi ${edit?.nama_program || ''}`} onClose={() => setEdit(null)}
        onSubmit={async () => {
          if (!edit) return;
          const p: Record<string, unknown> = { program_id: edit.program_id };
          for (const k of ['batas_hari_pengganti', 'maks_pengganti_per_pertemuan']) {
            const v = String(f[k] ?? '').trim();
            if (!/^\d{1,3}$/.test(v) || Number(v) > 365) throw new Error('Isi angka bulat 0–365.');
            if (Number(v) !== Number(edit[k as keyof KonfigProgram])) p[k] = Number(v);
          }
          SAKLAR.forEach(([k]) => { if (f[k] !== bool(edit[k as keyof KonfigProgram])) p[k] = f[k]; });
          if (String(f.catatan ?? '') !== String(edit.catatan ?? '')) p.catatan = f.catatan;
          if (Object.keys(p).length === 1) return setEdit(null);
          try { await absService.updateConfig(p); } catch (e) { throw new Error(errorMessage(e)); }
          setEdit(null); setNotice('Konfigurasi diperbarui.');
          await qc.invalidateQueries({ queryKey: [uid, 'abs.config.get'] });
        }}>
        <div className="grid gap-4 min-[480px]:grid-cols-2">
          <Field label="Batas hari pengganti">{(id) => <Input id={id} inputMode="numeric" value={String(f.batas_hari_pengganti ?? '')} onChange={(e) => setF((x) => ({ ...x, batas_hari_pengganti: e.target.value }))} />}</Field>
          <Field label="Maks pengganti per pertemuan">{(id) => <Input id={id} inputMode="numeric" value={String(f.maks_pengganti_per_pertemuan ?? '')} onChange={(e) => setF((x) => ({ ...x, maks_pengganti_per_pertemuan: e.target.value }))} />}</Field>
        </div>
        {SAKLAR.map(([k, l]) => (
          <label key={k} className="flex cursor-pointer items-center gap-3 rounded-input border border-line px-3.5 py-3"><input type="checkbox" className="h-5 w-5 accent-[#5B3CC4]" checked={!!f[k]} onChange={(e) => setF((x) => ({ ...x, [k]: e.target.checked }))} /><span className="text-sm font-semibold">{l}</span></label>
        ))}
        <Field label="Catatan">{(id) => <Input id={id} value={String(f.catatan ?? '')} onChange={(e) => setF((x) => ({ ...x, catatan: e.target.value }))} />}</Field>
      </FormModal>
    </div>
  );
}
