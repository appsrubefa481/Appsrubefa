import { useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { CalendarDays, List, Pencil, Plus, RotateCcw, XCircle } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { Button, Field, Input, StatusBadge } from '@/components/ui';
import { ConfirmationDialog, FormModal } from '@/components/shared/Dialogs';
import { DataTable, FilterSelect, type Column } from '@/components/tables/ListTools';
import { EmptyState, ErrorState, LoadingSkeleton } from '@/components/shared/States';
import { jadwalCrud, JENIS_PERTEMUAN, type JadwalInput, type JadwalLengkap } from '@/services/scheduleService';
import { classCrud } from '@/services/classService';
import { teacherCrud } from '@/services/teacherService';
import { useSessions } from '@/hooks/useDashboardData';
import { errorMessage } from '@/services/apiClient';
import { bagianTanggal } from '@/utils/dates';
import { cariBentrok, HARI, jamHHMM, LABEL_HARI, validasiJadwal, type SlotJadwal } from '@/utils/schedule';
import { cn } from '@/lib/cn';

interface Form {
  kelas_id: string;
  pengajar_id: string;
  hari: string[];
  jam_mulai: string;
  jam_selesai: string;
  ruang: string;
  jenis_pertemuan: string;
  tanggal_mulai: string;
  catatan: string;
}
const KOSONG: Form = { kelas_id: '', pengajar_id: '', hari: [], jam_mulai: '', jam_selesai: '', ruang: '', jenis_pertemuan: 'REGULER', tanggal_mulai: '', catatan: '' };

const keForm = (j: JadwalLengkap): Form => ({
  kelas_id: String(j.kelas_id ?? ''),
  pengajar_id: String(j.pengajar_id ?? ''),
  hari: [String(j.hari ?? '').toUpperCase()],
  jam_mulai: jamHHMM(j.jam_mulai),
  jam_selesai: jamHHMM(j.jam_selesai),
  ruang: String(j.ruang ?? ''),
  jenis_pertemuan: String(j.jenis_pertemuan || 'REGULER').toUpperCase(),
  tanggal_mulai: bagianTanggal(j.tanggal_mulai),
  catatan: String(j.catatan ?? ''),
});

/** Data ubah: hanya yang berubah; bila salah satu jam berubah, kedua jam dikirim (lihat scheduleService). */
export function perubahanJadwal(awal: Form, baru: Form): JadwalInput {
  const out: JadwalInput = {};
  (['kelas_id', 'pengajar_id', 'ruang', 'jenis_pertemuan', 'tanggal_mulai', 'catatan'] as const).forEach((k) => {
    if (awal[k].trim() !== baru[k].trim()) out[k] = baru[k].trim();
  });
  if (awal.hari[0] !== baru.hari[0]) out.hari = baru.hari[0];
  if (awal.jam_mulai !== baru.jam_mulai || awal.jam_selesai !== baru.jam_selesai) {
    out.jam_mulai = baru.jam_mulai;
    out.jam_selesai = baru.jam_selesai;
  }
  return out;
}

export function SchedulesPage() {
  const { user, can } = useAuth();
  const uid = user?.user_id ?? 'anon';
  const qc = useQueryClient();
  const q = useQuery({ queryKey: [uid, 'schedules.list'], queryFn: jadwalCrud.list });
  const bolehKelas = can('KELAS');
  const kls = useQuery({ queryKey: [uid, 'classes.list'], queryFn: classCrud.list, enabled: bolehKelas });
  const guru = useQuery({ queryKey: [uid, 'teachers.list'], queryFn: teacherCrud.list, enabled: can('PENGAJAR') });
  // Role tanpa akses classes.list (mis. PENGAJAR): nama kelas diambil dari sesi absensi.
  const sesi = useSessions(!bolehKelas);
  const kelola = user?.role === 'ADMIN' || user?.role === 'SUPERADMIN';
  const bolehTambah = kelola && can('JADWAL', 'tambah');
  const bolehUbah = kelola && can('JADWAL', 'ubah');

  const [mode, setMode] = useState<'minggu' | 'daftar'>('minggu');
  const [fKelas, setFKelas] = useState('');
  const [fGuru, setFGuru] = useState('');
  const [nonaktifTampil, setNonaktifTampil] = useState(false);
  const [form, setForm] = useState<Form>(KOSONG);
  const [tambah, setTambah] = useState(false);
  const [edit, setEdit] = useState<JadwalLengkap | null>(null);
  const [nonaktif, setNonaktif] = useState<JadwalLengkap | null>(null);
  const [aktifkan, setAktifkan] = useState<JadwalLengkap | null>(null);
  const [notice, setNotice] = useState('');

  const kelasList = useMemo(() => [...(kls.data ?? [])].sort((a, b) => a.nama_kelas.localeCompare(b.nama_kelas, 'id', { numeric: true })), [kls.data]);
  const guruList = useMemo(() => [...(guru.data ?? [])].sort((a, b) => a.nama_lengkap.localeCompare(b.nama_lengkap, 'id', { numeric: true })), [guru.data]);
  const namaKelas = useMemo(() => {
    const m = new Map<string, string>();
    (sesi.data?.sesi ?? []).forEach((s) => m.set(s.kelas_id, s.nama_kelas));
    kelasList.forEach((k) => m.set(k.kelas_id, k.nama_kelas));
    return m;
  }, [kelasList, sesi.data]);
  const namaGuru = useMemo(() => {
    const m = new Map(guruList.map((g) => [g.pengajar_id, g.nama_lengkap]));
    if (user?.role === 'PENGAJAR' && user.terkait_id) m.set(String(user.terkait_id), user.nama_lengkap ?? 'Saya');
    return m;
  }, [guruList, user]);
  const nk = (id: string) => namaKelas.get(id) ?? id;
  const ng = (id: string) => namaGuru.get(id) ?? (id || '-');

  type Baris = JadwalLengkap & { mulai: string; selesai: string; status: string; hariU: string };
  const semua: Baris[] = useMemo(
    () => (q.data ?? []).map((j) => ({ ...j, mulai: jamHHMM(j.jam_mulai), selesai: jamHHMM(j.jam_selesai), status: String(j.status_jadwal || 'AKTIF').toUpperCase(), hariU: String(j.hari || '').toUpperCase() })),
    [q.data],
  );
  const aktif = semua.filter((j) => j.status === 'AKTIF');
  const tersaring = semua
    .filter((j) => (nonaktifTampil ? true : j.status === 'AKTIF'))
    .filter((j) => (!fKelas || j.kelas_id === fKelas) && (!fGuru || j.pengajar_id === fGuru))
    .sort((a, b) => HARI.indexOf(a.hariU as never) - HARI.indexOf(b.hariU as never) || a.mulai.localeCompare(b.mulai) || nk(a.kelas_id).localeCompare(nk(b.kelas_id), 'id'));

  const slot = (j: Baris): SlotJadwal => ({ jadwal_id: j.jadwal_id, kelas_id: j.kelas_id, pengajar_id: j.pengajar_id, hari: j.hariU, mulai: j.mulai, selesai: j.selesai, ruang: j.ruang });
  const bentrok = (f: Form, id?: string) =>
    f.hari.flatMap((h) => cariBentrok({ jadwal_id: id, kelas_id: f.kelas_id, pengajar_id: f.pengajar_id, hari: h, mulai: f.jam_mulai, selesai: f.jam_selesai, ruang: f.ruang }, aktif.map(slot), { kelas: nk, guru: ng }));

  const segarkan = async (pesan: string) => {
    setNotice(pesan);
    await Promise.all(['schedules.list', 'dashboard.summary'].map((k) => qc.invalidateQueries({ queryKey: [uid, k] })));
  };

  async function simpanTambah() {
    const v = validasiJadwal(form);
    if (v) throw new Error(v);
    const gagal: string[] = [];
    let ok = 0;
    for (const h of form.hari) {
      try {
        await jadwalCrud.create({
          kelas_id: form.kelas_id, pengajar_id: form.pengajar_id, hari: h, jam_mulai: form.jam_mulai, jam_selesai: form.jam_selesai,
          ruang: form.ruang.trim() || undefined, jenis_pertemuan: form.jenis_pertemuan, tanggal_mulai: form.tanggal_mulai || undefined, catatan: form.catatan.trim() || undefined,
        });
        ok++;
      } catch (e) {
        gagal.push(`${LABEL_HARI[h]}: ${errorMessage(e)}`);
      }
    }
    if (ok) await segarkan(`${ok} jadwal ${nk(form.kelas_id)} ditambahkan.`);
    if (gagal.length) {
      setForm((f) => ({ ...f, hari: f.hari.filter((h) => gagal.some((g) => g.startsWith(LABEL_HARI[h]))) }));
      throw new Error(gagal.join(' • '));
    }
    setTambah(false);
  }
  async function simpanUbah() {
    if (!edit) return;
    const v = validasiJadwal(form);
    if (v) throw new Error(v);
    const data = perubahanJadwal(keForm(edit), form);
    if (!Object.keys(data).length) return setEdit(null);
    try {
      await jadwalCrud.update(edit.jadwal_id, data);
    } catch (e) {
      throw new Error(errorMessage(e));
    }
    setEdit(null);
    await segarkan('Jadwal diperbarui.');
  }

  const aksi = (j: Baris) =>
    !bolehUbah ? null : j.status === 'AKTIF' ? (
      <div className="flex flex-wrap justify-end gap-2">
        <Button variant="secondary" size="sm" onClick={() => { setForm(keForm(j)); setEdit(j); }} aria-label={`Ubah jadwal ${nk(j.kelas_id)} ${LABEL_HARI[j.hariU] ?? j.hari} ${j.mulai}`}>
          <Pencil className="h-4 w-4" aria-hidden="true" /> Ubah
        </Button>
        <Button variant="danger" size="sm" onClick={() => setNonaktif(j)} aria-label={`Nonaktifkan jadwal ${nk(j.kelas_id)} ${LABEL_HARI[j.hariU] ?? j.hari} ${j.mulai}`}>
          <XCircle className="h-4 w-4" aria-hidden="true" /> Nonaktifkan
        </Button>
      </div>
    ) : (
      <Button variant="secondary" size="sm" onClick={() => setAktifkan(j)} aria-label={`Aktifkan jadwal ${nk(j.kelas_id)} ${LABEL_HARI[j.hariU] ?? j.hari} ${j.mulai}`}>
        <RotateCcw className="h-4 w-4" aria-hidden="true" /> Aktifkan
      </Button>
    );

  const kolom: Column<Baris>[] = [
    { key: 'hari', header: 'Hari', cell: (j) => <span className="font-semibold">{LABEL_HARI[j.hariU] ?? j.hari}</span> },
    { key: 'jam', header: 'Jam', cell: (j) => <span className="tabular-nums">{j.mulai || '?'}–{j.selesai || '?'}</span> },
    { key: 'kelas', header: 'Kelas', cell: (j) => nk(j.kelas_id) },
    { key: 'guru', header: 'Pengajar', cell: (j) => <span className="text-[13px]">{ng(String(j.pengajar_id ?? ''))}</span> },
    { key: 'ruang', header: 'Ruang', cell: (j) => <span className="text-[13px]">{j.ruang || '-'}</span> },
    { key: 'jenis', header: 'Jenis', cell: (j) => <span className="text-[13px]">{j.jenis_pertemuan || 'REGULER'}</span> },
    { key: 'status', header: 'Status', cell: (j) => <StatusBadge tone={j.status === 'AKTIF' ? 'success' : 'neutral'}>{j.status}</StatusBadge> },
  ];

  const sel = 'h-12 rounded-input border border-line-strong bg-surface px-3 text-[15px]';
  const formulir = (ubah: boolean) => {
    const peringatan = form.kelas_id && form.hari.length && form.jam_mulai && form.jam_selesai ? bentrok(form, ubah ? edit?.jadwal_id : undefined) : [];
    return (
      <>
        <div className="grid gap-4 min-[480px]:grid-cols-2">
          <Field label="Kelas *">
            {(id) => (
              <select
                id={id}
                className={sel}
                value={form.kelas_id}
                onChange={(e) => {
                  const k = kelasList.find((x) => x.kelas_id === e.target.value);
                  setForm((f) => ({ ...f, kelas_id: e.target.value, pengajar_id: f.pengajar_id || String(k?.pengajar_id ?? ''), ruang: f.ruang || String(k?.lokasi ?? '') }));
                }}
              >
                <option value="">{kls.isLoading ? 'Memuat…' : 'Pilih kelas…'}</option>
                {kelasList.map((k) => <option key={k.kelas_id} value={k.kelas_id}>{k.nama_kelas}</option>)}
                {form.kelas_id && !kelasList.some((k) => k.kelas_id === form.kelas_id) && <option value={form.kelas_id}>{nk(form.kelas_id)} (tidak aktif)</option>}
              </select>
            )}
          </Field>
          <Field label="Pengajar *" hint="Otomatis terisi pengajar kelas; boleh diganti.">
            {(id, d) => (
              <select id={id} aria-describedby={d} className={sel} value={form.pengajar_id} onChange={(e) => setForm((f) => ({ ...f, pengajar_id: e.target.value }))}>
                <option value="">Pilih pengajar…</option>
                {guruList.map((g) => <option key={g.pengajar_id} value={g.pengajar_id}>{g.nama_lengkap}</option>)}
                {form.pengajar_id && !guruList.some((g) => g.pengajar_id === form.pengajar_id) && <option value={form.pengajar_id}>{ng(form.pengajar_id)} (tidak aktif)</option>}
              </select>
            )}
          </Field>
        </div>
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-1 text-[13px] font-semibold">Hari *{!ubah && <span className="font-normal text-ink-muted"> (boleh lebih dari satu; satu jadwal dibuat per hari)</span>}</legend>
          <div className="flex flex-wrap gap-2">
            {HARI.map((h) => {
              const on = form.hari.includes(h);
              return (
                <button
                  key={h}
                  type="button"
                  aria-pressed={on}
                  onClick={() => setForm((f) => ({ ...f, hari: ubah ? [h] : on ? f.hari.filter((x) => x !== h) : [...f.hari, h] }))}
                  className={cn('h-10 rounded-button border px-3.5 text-[13px] font-semibold', on ? 'border-primary bg-primary text-white' : 'border-line-strong bg-surface text-ink hover:bg-background')}
                >
                  {LABEL_HARI[h]}
                </button>
              );
            })}
          </div>
        </fieldset>
        <div className="grid gap-4 min-[480px]:grid-cols-2">
          <Field label="Jam mulai *">{(id) => <Input id={id} type="time" value={form.jam_mulai} onChange={(e) => setForm((f) => ({ ...f, jam_mulai: e.target.value }))} />}</Field>
          <Field label="Jam selesai *">{(id) => <Input id={id} type="time" value={form.jam_selesai} onChange={(e) => setForm((f) => ({ ...f, jam_selesai: e.target.value }))} />}</Field>
          <Field label="Ruang">{(id) => <Input id={id} value={form.ruang} maxLength={60} onChange={(e) => setForm((f) => ({ ...f, ruang: e.target.value }))} />}</Field>
          <Field label="Jenis pertemuan" hint="Hanya REGULER yang otomatis dibuatkan sesi absensi.">
            {(id, d) => (
              <select id={id} aria-describedby={d} className={sel} value={form.jenis_pertemuan} onChange={(e) => setForm((f) => ({ ...f, jenis_pertemuan: e.target.value }))}>
                {[...JENIS_PERTEMUAN, ...(form.jenis_pertemuan && !JENIS_PERTEMUAN.includes(form.jenis_pertemuan) ? [form.jenis_pertemuan] : [])].map((j) => <option key={j} value={j}>{j}</option>)}
              </select>
            )}
          </Field>
          <Field label="Berlaku mulai" hint="Kosongkan bila langsung berlaku.">{(id, d) => <Input id={id} aria-describedby={d} type="date" value={form.tanggal_mulai} onChange={(e) => setForm((f) => ({ ...f, tanggal_mulai: e.target.value }))} />}</Field>
          <Field label="Catatan">{(id) => <Input id={id} value={form.catatan} onChange={(e) => setForm((f) => ({ ...f, catatan: e.target.value }))} />}</Field>
        </div>
        {peringatan.length > 0 && (
          <div role="note" className="rounded-input bg-warning-bg px-3.5 py-3 text-[13px] text-warning">
            <b>Bentrok jadwal</b> (tetap bisa disimpan):
            <ul className="mt-1 list-disc pl-5">{peringatan.map((p) => <li key={p}>{p}</li>)}</ul>
          </div>
        )}
      </>
    );
  };

  const loading = q.isLoading || (bolehKelas && kls.isLoading);
  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold">Jadwal</h1>
          <p className="text-sm text-ink-muted">{q.data ? `${aktif.length} jadwal aktif setiap minggu` : 'Memuat data...'}</p>
        </div>
        {bolehTambah && <Button onClick={() => { setForm(KOSONG); setTambah(true); }}><Plus className="h-4 w-4" aria-hidden="true" /> Tambah jadwal</Button>}
      </div>
      {notice && (
        <div role="status" className="flex items-start justify-between gap-3 rounded-input bg-success-bg px-3.5 py-3 text-[13px] text-success">
          <span>{notice}</span>
          <button className="font-semibold" onClick={() => setNotice('')}>Tutup</button>
        </div>
      )}
      <div className="flex flex-wrap items-center gap-2.5">
        <div className="flex h-11 overflow-hidden rounded-button border border-line bg-surface" role="group" aria-label="Tampilan">
          {([['minggu', 'Mingguan', CalendarDays], ['daftar', 'Daftar', List]] as const).map(([v, label, Ic]) => (
            <button key={v} type="button" aria-pressed={mode === v} onClick={() => setMode(v)} className={cn('flex items-center gap-1.5 px-3.5 text-[13px] font-semibold', mode === v ? 'bg-lavender text-primary' : 'text-ink-muted hover:bg-background')}>
              <Ic className="h-4 w-4" aria-hidden="true" /> {label}
            </button>
          ))}
        </div>
        {kelasList.length > 0 && <FilterSelect label="Kelas" value={fKelas} onChange={setFKelas} options={[{ value: '', label: 'Semua' }, ...kelasList.map((k) => ({ value: k.kelas_id, label: k.nama_kelas }))]} />}
        {guruList.length > 0 && <FilterSelect label="Pengajar" value={fGuru} onChange={setFGuru} options={[{ value: '', label: 'Semua' }, ...guruList.map((g) => ({ value: g.pengajar_id, label: g.nama_lengkap }))]} />}
        {kelola && (
          <label className="flex h-11 cursor-pointer items-center gap-2 rounded-button border border-line bg-surface px-3.5 text-[13px] text-ink-muted">
            <input type="checkbox" className="h-4 w-4 accent-[#5B3CC4]" checked={nonaktifTampil} onChange={(e) => setNonaktifTampil(e.target.checked)} />
            Tampilkan nonaktif
          </label>
        )}
      </div>

      {loading ? (
        <LoadingSkeleton rows={5} />
      ) : q.isError ? (
        <ErrorState message={errorMessage(q.error)} onRetry={() => void q.refetch()} />
      ) : tersaring.length === 0 ? (
        <EmptyState title={semua.length ? 'Tidak ada jadwal yang cocok' : 'Belum ada jadwal'} description={kelola ? 'Tambahkan jadwal mingguan untuk setiap kelas. Jadwal REGULER otomatis menjadi sesi absensi.' : 'Jadwal kelas Anda akan tampil di sini.'} />
      ) : mode === 'minggu' ? (
        <div className="grid gap-3 tablet:grid-cols-2 desktop:grid-cols-7">
          {HARI.map((h) => {
            const isi = tersaring.filter((j) => j.hariU === h);
            return (
              <section key={h} aria-label={LABEL_HARI[h]} className={cn('flex min-w-0 flex-col gap-2 rounded-card border border-line bg-surface p-3', !isi.length && 'hidden desktop:flex')}>
                <h2 className="flex items-center justify-between text-sm font-bold">{LABEL_HARI[h]}<span className="text-xs font-normal text-ink-muted">{isi.length || ''}</span></h2>
                {isi.length === 0 ? (
                  <p className="text-xs text-ink-soft">Libur</p>
                ) : isi.map((j) => (
                  <article key={j.jadwal_id} className={cn('flex flex-col gap-1 rounded-xl border p-2.5 text-[13px]', j.status === 'AKTIF' ? 'border-[#D9D4F5] bg-lavender/60' : 'border-line bg-background opacity-70')}>
                    <div className="font-bold tabular-nums text-primary">{j.mulai}–{j.selesai}</div>
                    <div className="font-semibold leading-tight">{nk(j.kelas_id)}</div>
                    <div className="text-xs text-ink-muted">{[ng(String(j.pengajar_id ?? '')), j.ruang].filter(Boolean).join(' · ')}</div>
                    {(j.status !== 'AKTIF' || (j.jenis_pertemuan && j.jenis_pertemuan !== 'REGULER')) && <div className="flex gap-1"><StatusBadge tone="neutral">{j.status !== 'AKTIF' ? j.status : j.jenis_pertemuan}</StatusBadge></div>}
                    {bolehUbah && (
                      <div className="mt-1 flex justify-end gap-1">
                        {j.status === 'AKTIF' ? (
                          <>
                            <button type="button" onClick={() => { setForm(keForm(j)); setEdit(j); }} aria-label={`Ubah jadwal ${nk(j.kelas_id)} ${LABEL_HARI[j.hariU] ?? j.hari} ${j.mulai}`} className="flex h-8 w-8 items-center justify-center rounded-lg text-primary hover:bg-surface"><Pencil className="h-4 w-4" aria-hidden="true" /></button>
                            <button type="button" onClick={() => setNonaktif(j)} aria-label={`Nonaktifkan jadwal ${nk(j.kelas_id)} ${LABEL_HARI[j.hariU] ?? j.hari} ${j.mulai}`} className="flex h-8 w-8 items-center justify-center rounded-lg text-danger hover:bg-surface"><XCircle className="h-4 w-4" aria-hidden="true" /></button>
                          </>
                        ) : (
                          <button type="button" onClick={() => setAktifkan(j)} aria-label={`Aktifkan jadwal ${nk(j.kelas_id)} ${LABEL_HARI[j.hariU] ?? j.hari} ${j.mulai}`} className="flex h-8 w-8 items-center justify-center rounded-lg text-primary hover:bg-surface"><RotateCcw className="h-4 w-4" aria-hidden="true" /></button>
                        )}
                      </div>
                    )}
                  </article>
                ))}
              </section>
            );
          })}
        </div>
      ) : (
        <DataTable
          rows={tersaring}
          columns={kolom}
          rowKey={(j) => j.jadwal_id}
          actions={bolehUbah ? (j) => aksi(j) : undefined}
          card={(j) => (
            <div className="flex flex-col gap-1">
              <div className="flex items-start justify-between gap-2"><span className="font-bold">{LABEL_HARI[j.hariU] ?? j.hari} {j.mulai}–{j.selesai}</span><StatusBadge tone={j.status === 'AKTIF' ? 'success' : 'neutral'}>{j.status}</StatusBadge></div>
              <div className="text-[13px]">{nk(j.kelas_id)}</div>
              <div className="text-xs text-ink-muted">{[ng(String(j.pengajar_id ?? '')), j.ruang, j.jenis_pertemuan].filter(Boolean).join(' · ')}</div>
            </div>
          )}
        />
      )}

      <FormModal open={tambah} title="Tambah jadwal" description="Jadwal berulang setiap minggu." submitLabel={form.hari.length > 1 ? `Simpan ${form.hari.length} jadwal` : 'Simpan'} onClose={() => setTambah(false)} onSubmit={simpanTambah}>{formulir(false)}</FormModal>
      <FormModal open={!!edit} title="Ubah jadwal" description={edit?.kode_jadwal ? `Kode ${edit.kode_jadwal}` : undefined} onClose={() => setEdit(null)} onSubmit={simpanUbah}>{formulir(true)}</FormModal>
      <ConfirmationDialog
        open={!!nonaktif}
        title="Nonaktifkan jadwal?"
        message={<>Jadwal <b>{nonaktif && `${nk(nonaktif.kelas_id)}, ${LABEL_HARI[String(nonaktif.hari).toUpperCase()] ?? nonaktif.hari} ${jamHHMM(nonaktif.jam_mulai)}–${jamHHMM(nonaktif.jam_selesai)}`}</b> tidak lagi dibuatkan sesi absensi. Sesi yang sudah ada tidak terhapus. Bisa diaktifkan kembali.</>}
        confirmLabel="Nonaktifkan"
        tone="danger"
        reasonLabel="Alasan"
        reasonRequired
        onClose={() => setNonaktif(null)}
        onConfirm={async (alasan) => {
          if (!nonaktif) return;
          try {
            await jadwalCrud.deactivate(nonaktif.jadwal_id, alasan);
          } catch (e) {
            throw new Error(errorMessage(e));
          }
          setNonaktif(null);
          await segarkan('Jadwal dinonaktifkan.');
        }}
      />
      <ConfirmationDialog
        open={!!aktifkan}
        title="Aktifkan kembali jadwal?"
        message={<>Jadwal <b>{aktifkan && `${nk(aktifkan.kelas_id)}, ${LABEL_HARI[String(aktifkan.hari).toUpperCase()] ?? aktifkan.hari} ${jamHHMM(aktifkan.jam_mulai)}–${jamHHMM(aktifkan.jam_selesai)}`}</b> kembali AKTIF.{aktifkan && bentrok(keForm(aktifkan), aktifkan.jadwal_id).length ? <><br /><br /><b>Perhatian:</b> {bentrok(keForm(aktifkan), aktifkan.jadwal_id).join(' ')}</> : null}</>}
        confirmLabel="Aktifkan"
        onClose={() => setAktifkan(null)}
        onConfirm={async () => {
          if (!aktifkan) return;
          try {
            await jadwalCrud.update(aktifkan.jadwal_id, { status_jadwal: 'AKTIF' });
          } catch (e) {
            throw new Error(errorMessage(e));
          }
          setAktifkan(null);
          await segarkan('Jadwal diaktifkan kembali.');
        }}
      />
    </div>
  );
}
