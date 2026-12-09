import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Pencil, Plus, Users, XCircle } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { Button, Field, Input, StatusBadge } from '@/components/ui';
import { ConfirmationDialog, FormModal } from '@/components/shared/Dialogs';
import { DataTable, FilterSelect, Pagination, SearchBar, type Column } from '@/components/tables/ListTools';
import { EmptyState, ErrorState, LoadingSkeleton } from '@/components/shared/States';
import { classCrud, KELAS_FIELDS, programService, relasiKelasCrud, STATUS_TERISI, type KelasInput, type KelasLengkap } from '@/services/classService';
import { teacherCrud } from '@/services/teacherService';
import { errorMessage } from '@/services/apiClient';
import { cocokCari, halaman, perubahan } from '@/utils/list';

type Form = Record<(typeof KELAS_FIELDS)[number], string>;
const KOSONG: Form = { nama_kelas: '', program_id: '', jenjang: '', mapel: '', pengajar_id: '', kapasitas_maksimal: '', lokasi: '', tahun_ajaran: '', catatan: '' };
export const JENJANG = ['PAUD', 'TK', 'SD', 'SMP', 'SMA', 'UMUM'];

const keForm = (k: KelasLengkap): Form => {
  const f = { ...KOSONG };
  KELAS_FIELDS.forEach((key) => {
    const v = k[key];
    f[key] = v === null || v === undefined ? '' : key === 'kapasitas_maksimal' && Number(v) === 0 ? '' : String(v);
  });
  return f;
};

/** Validasi tampilan, sejalan kelas.gs (nama, program, pengajar wajib; program & pengajar harus aktif). */
export function validasiKelas(f: Form, programIds: string[], pengajarIds: string[]): string {
  if (!f.nama_kelas.trim()) return 'Nama kelas wajib diisi.';
  if (!f.program_id) return 'Pilih program.';
  if (programIds.length && !programIds.includes(f.program_id)) return 'Program tidak ditemukan atau tidak aktif.';
  if (!f.pengajar_id) return 'Pilih pengajar.';
  if (pengajarIds.length && !pengajarIds.includes(f.pengajar_id)) return 'Pengajar tidak ditemukan atau tidak aktif.';
  if (f.kapasitas_maksimal.trim() && !/^\d{1,4}$/.test(f.kapasitas_maksimal.trim())) return 'Kapasitas harus angka bulat (kosongkan bila tidak dibatasi).';
  return '';
}

export function dataKelas(f: Form, mode: 'tambah' | 'ubah', awal?: Form): KelasInput {
  const b: Record<string, string> = {};
  KELAS_FIELDS.forEach((k) => {
    const v = f[k].trim();
    if (mode === 'ubah' || v !== '') b[k] = v;
  });
  const out = (mode === 'ubah' && awal ? perubahan<Record<string, string>>(awal, b) : b) as KelasInput;
  if (out.kapasitas_maksimal !== undefined) out.kapasitas_maksimal = Number(out.kapasitas_maksimal || 0);
  return out;
}

export function ClassesPage() {
  const { user, can } = useAuth();
  const uid = user?.user_id ?? 'anon';
  const qc = useQueryClient();
  const q = useQuery({ queryKey: [uid, 'classes.list'], queryFn: classCrud.list });
  const prog = useQuery({ queryKey: [uid, 'abs.config.get', 'program'], queryFn: programService.list, retry: false });
  const guru = useQuery({ queryKey: [uid, 'teachers.list'], queryFn: teacherCrud.list, enabled: can('PENGAJAR') });
  const rel = useQuery({ queryKey: [uid, 'student_class.list'], queryFn: () => relasiKelasCrud.list(), enabled: can('RELASI_SISWA_KELAS') });
  const kelola = user?.role === 'ADMIN' || user?.role === 'SUPERADMIN';
  const bolehTambah = kelola && can('KELAS', 'tambah');
  const bolehUbah = kelola && can('KELAS', 'ubah');
  const bolehNonaktif = kelola && can('KELAS', 'hapus');

  const [cari, setCari] = useState('');
  const [fProgram, setFProgram] = useState('');
  const [fGuru, setFGuru] = useState('');
  const [page, setPage] = useState(1);
  const [form, setForm] = useState<Form>(KOSONG);
  const [tambah, setTambah] = useState(false);
  const [edit, setEdit] = useState<KelasLengkap | null>(null);
  const [nonaktif, setNonaktif] = useState<KelasLengkap | null>(null);
  const [notice, setNotice] = useState('');

  const namaProgram = useMemo(() => new Map((prog.data ?? []).map((p) => [p.program_id, p.nama_program || p.kode_program || p.program_id])), [prog.data]);
  const guruAktif = useMemo(() => [...(guru.data ?? [])].sort((a, b) => a.nama_lengkap.localeCompare(b.nama_lengkap, 'id', { numeric: true })), [guru.data]);
  const namaGuru = useMemo(() => new Map(guruAktif.map((g) => [g.pengajar_id, g.nama_lengkap])), [guruAktif]);
  const peserta = useMemo(() => {
    const m = new Map<string, number>();
    (rel.data ?? []).filter((r) => STATUS_TERISI.includes(String(r.status_keikutsertaan).toUpperCase())).forEach((r) => m.set(r.kelas_id, (m.get(r.kelas_id) ?? 0) + 1));
    return m;
  }, [rel.data]);

  type Baris = KelasLengkap & { nama_program: string; nama_guru: string };
  const semua: Baris[] = useMemo(
    () => (q.data ?? []).map((k) => ({ ...k, nama_program: namaProgram.get(String(k.program_id)) ?? String(k.program_id ?? '-'), nama_guru: namaGuru.get(String(k.pengajar_id)) ?? (k.pengajar_id ? `${k.pengajar_id} (tidak aktif)` : '-') })),
    [q.data, namaProgram, namaGuru],
  );
  const tersaring = useMemo(
    () => semua
      .filter((k) => (!fProgram || k.program_id === fProgram) && (!fGuru || k.pengajar_id === fGuru))
      .filter((k) => cocokCari(k, cari, ['nama_kelas', 'kode_kelas', 'nama_program', 'nama_guru', 'mapel', 'lokasi']))
      .sort((a, b) => a.nama_kelas.localeCompare(b.nama_kelas, 'id', { numeric: true })),
    [semua, fProgram, fGuru, cari],
  );
  const hal = halaman(tersaring, page, 20);

  const segarkan = async (pesan: string) => {
    setNotice(pesan);
    await Promise.all(['classes.list', 'dashboard.summary', 'teachers.list'].map((k) => qc.invalidateQueries({ queryKey: [uid, k] })));
  };
  const set = (k: keyof Form) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const progIds = (prog.data ?? []).map((p) => p.program_id);
  const guruIds = guruAktif.map((g) => g.pengajar_id);

  async function simpanTambah() {
    const v = validasiKelas(form, progIds, guruIds);
    if (v) throw new Error(v);
    try {
      const r = await classCrud.create(dataKelas(form, 'tambah'));
      setTambah(false);
      await segarkan(`Kelas ${form.nama_kelas.trim()} ditambahkan${r.kode_kelas ? ` (kode ${r.kode_kelas})` : ''}. Masukkan siswa lewat tombol "Peserta".`);
    } catch (e) {
      throw new Error(errorMessage(e));
    }
  }
  async function simpanUbah() {
    if (!edit) return;
    const v = validasiKelas(form, progIds, guruIds);
    if (v) throw new Error(v);
    const data = dataKelas(form, 'ubah', keForm(edit));
    if (!Object.keys(data).length) return setEdit(null);
    try {
      await classCrud.update(edit.kelas_id, data);
      setEdit(null);
      await segarkan(`Kelas ${form.nama_kelas.trim()} diperbarui.`);
    } catch (e) {
      throw new Error(errorMessage(e));
    }
  }

  const Kursi = ({ k }: { k: KelasLengkap }) => {
    if (!can('RELASI_SISWA_KELAS')) return <span className="text-xs text-ink-muted">-</span>;
    if (rel.isLoading) return <span className="text-xs text-ink-muted">memuat...</span>;
    const n = peserta.get(k.kelas_id) ?? 0;
    const kap = Number(k.kapasitas_maksimal) || 0;
    const penuh = kap > 0 && n >= kap;
    return <span className={penuh ? 'text-[13px] font-bold text-danger' : 'text-[13px]'}>{n}{kap > 0 ? ` / ${kap}` : ''} peserta{penuh ? ' (penuh)' : ''}</span>;
  };

  const kolom: Column<Baris>[] = [
    { key: 'kelas', header: 'Kelas', cell: (k) => <div><div className="font-semibold">{k.nama_kelas}</div><div className="text-xs text-ink-muted">{k.kode_kelas || k.kelas_id}</div></div> },
    { key: 'program', header: 'Program', cell: (k) => <span className="text-[13px]">{k.nama_program}</span> },
    { key: 'guru', header: 'Pengajar', cell: (k) => <span className={k.nama_guru.includes('tidak aktif') ? 'text-[13px] font-semibold text-warning' : 'text-[13px]'}>{k.nama_guru}</span> },
    { key: 'detail', header: 'Jenjang / mapel', cell: (k) => <span className="text-[13px]">{[k.jenjang, k.mapel].filter(Boolean).join(' · ') || '-'}</span> },
    { key: 'peserta', header: 'Peserta', cell: (k) => <Kursi k={k} /> },
    { key: 'lokasi', header: 'Lokasi / TA', cell: (k) => <span className="text-[13px]">{[k.lokasi, k.tahun_ajaran].filter(Boolean).join(' · ') || '-'}</span> },
  ];

  const aksi = (k: Baris) => (
    <div className="flex flex-wrap justify-end gap-2">
      {can('RELASI_SISWA_KELAS') && (
        <Link to={`/data/relasi-kelas?kelas=${encodeURIComponent(k.kelas_id)}`} className="inline-flex h-9 items-center gap-2 rounded-button border border-[#D9D4F5] bg-surface px-3 text-[13px] font-semibold text-primary hover:bg-lavender">
          <Users className="h-4 w-4" aria-hidden="true" /> Peserta
        </Link>
      )}
      {bolehUbah && (
        <Button variant="secondary" size="sm" onClick={() => { setForm(keForm(k)); setEdit(k); }} aria-label={`Ubah ${k.nama_kelas}`}>
          <Pencil className="h-4 w-4" aria-hidden="true" /> Ubah
        </Button>
      )}
      {bolehNonaktif && (
        <Button variant="danger" size="sm" onClick={() => setNonaktif(k)} aria-label={`Nonaktifkan ${k.nama_kelas}`}>
          <XCircle className="h-4 w-4" aria-hidden="true" /> Nonaktifkan
        </Button>
      )}
    </div>
  );

  const sel = 'h-12 rounded-input border border-line-strong bg-surface px-3 text-[15px]';
  const formulir = (
    <>
      <Field label="Nama kelas *" hint="Mis. AHE Level 1 – A, PRISMA Sore.">{(id, d) => <Input id={id} aria-describedby={d} value={form.nama_kelas} onChange={set('nama_kelas')} maxLength={100} autoComplete="off" />}</Field>
      <div className="grid gap-4 min-[480px]:grid-cols-2">
        <Field label="Program *" hint={prog.isError ? `Daftar program gagal dimuat: ${errorMessage(prog.error)}` : undefined}>
          {(id, d) => (
            <select id={id} aria-describedby={d} className={sel} value={form.program_id} onChange={set('program_id')}>
              <option value="">{prog.isLoading ? 'Memuat…' : 'Pilih program…'}</option>
              {(prog.data ?? []).map((p) => <option key={p.program_id} value={p.program_id}>{p.nama_program || p.kode_program || p.program_id}</option>)}
              {form.program_id && !progIds.includes(form.program_id) && <option value={form.program_id}>{form.program_id} (tidak dikenal)</option>}
            </select>
          )}
        </Field>
        <Field label="Pengajar *">
          {(id) => (
            <select id={id} className={sel} value={form.pengajar_id} onChange={set('pengajar_id')}>
              <option value="">{guru.isLoading ? 'Memuat…' : 'Pilih pengajar…'}</option>
              {guruAktif.map((g) => <option key={g.pengajar_id} value={g.pengajar_id}>{g.nama_lengkap}{g.keahlian_utama ? ` · ${g.keahlian_utama}` : ''}</option>)}
              {form.pengajar_id && !guruIds.includes(form.pengajar_id) && <option value={form.pengajar_id}>{form.pengajar_id} (tidak aktif)</option>}
            </select>
          )}
        </Field>
        <Field label="Jenjang">
          {(id) => (
            <select id={id} className={sel} value={form.jenjang} onChange={set('jenjang')}>
              <option value="">-</option>
              {[...JENJANG, ...(form.jenjang && !JENJANG.includes(form.jenjang) ? [form.jenjang] : [])].map((j) => <option key={j} value={j}>{j}</option>)}
            </select>
          )}
        </Field>
        <Field label="Mata pelajaran">{(id) => <Input id={id} value={form.mapel} onChange={set('mapel')} maxLength={60} />}</Field>
        <Field label="Kapasitas maksimal" hint="Kosongkan bila tidak dibatasi.">{(id, d) => <Input id={id} aria-describedby={d} inputMode="numeric" value={form.kapasitas_maksimal} onChange={set('kapasitas_maksimal')} />}</Field>
        <Field label="Tahun ajaran" hint="Mis. 2026/2027.">{(id, d) => <Input id={id} aria-describedby={d} value={form.tahun_ajaran} onChange={set('tahun_ajaran')} maxLength={20} />}</Field>
      </div>
      <Field label="Lokasi / ruang">{(id) => <Input id={id} value={form.lokasi} onChange={set('lokasi')} maxLength={80} />}</Field>
      <Field label="Catatan">{(id) => <Input id={id} value={form.catatan} onChange={set('catatan')} />}</Field>
    </>
  );

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold">Kelas</h1>
          <p className="text-sm text-ink-muted">{q.data ? `${semua.length} kelas aktif` : 'Memuat data...'}</p>
        </div>
        {bolehTambah && <Button onClick={() => { setForm(KOSONG); setTambah(true); }}><Plus className="h-4 w-4" aria-hidden="true" /> Tambah kelas</Button>}
      </div>
      {notice && (
        <div role="status" className="flex items-start justify-between gap-3 rounded-input bg-success-bg px-3.5 py-3 text-[13px] text-success">
          <span>{notice}</span>
          <button className="font-semibold" onClick={() => setNotice('')}>Tutup</button>
        </div>
      )}
      <div className="flex flex-wrap gap-2.5">
        <SearchBar value={cari} onChange={(v) => { setCari(v); setPage(1); }} placeholder="Cari kelas, kode, pengajar, mapel..." label="Cari kelas" />
        {(prog.data ?? []).length > 0 && <FilterSelect label="Program" value={fProgram} onChange={(v) => { setFProgram(v); setPage(1); }} options={[{ value: '', label: 'Semua' }, ...(prog.data ?? []).map((p) => ({ value: p.program_id, label: p.nama_program || p.kode_program || p.program_id }))]} />}
        {guruAktif.length > 0 && <FilterSelect label="Pengajar" value={fGuru} onChange={(v) => { setFGuru(v); setPage(1); }} options={[{ value: '', label: 'Semua' }, ...guruAktif.map((g) => ({ value: g.pengajar_id, label: g.nama_lengkap }))]} />}
      </div>
      {q.isLoading ? (
        <LoadingSkeleton rows={5} />
      ) : q.isError ? (
        <ErrorState message={errorMessage(q.error)} onRetry={() => void q.refetch()} />
      ) : semua.length === 0 ? (
        <EmptyState title="Belum ada kelas" description="Tambahkan kelas, tetapkan pengajarnya, lalu masukkan siswa lewat tombol Peserta." />
      ) : tersaring.length === 0 ? (
        <EmptyState title="Tidak ada yang cocok" description="Ubah kata kunci atau saringan." />
      ) : (
        <>
          <DataTable
            rows={hal.items}
            columns={kolom}
            rowKey={(k) => k.kelas_id}
            actions={aksi}
            card={(k) => (
              <div className="flex flex-col gap-1.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="font-bold">{k.nama_kelas}</div>
                  <StatusBadge tone="info">{k.nama_program}</StatusBadge>
                </div>
                <div className="text-xs text-ink-muted">{[k.nama_guru, k.jenjang, k.mapel, k.lokasi].filter(Boolean).join(' · ')}</div>
                <Kursi k={k} />
              </div>
            )}
          />
          <Pagination page={hal.page} pageCount={hal.pageCount} total={tersaring.length} onPage={setPage} />
        </>
      )}
      <p className="text-xs text-ink-muted">Daftar ini hanya menampilkan kelas AKTIF (aturan backend). Pengajar kelas hanya melihat siswa di kelas yang diampunya.</p>

      <FormModal open={tambah} title="Tambah kelas" onClose={() => setTambah(false)} onSubmit={simpanTambah}>{formulir}</FormModal>
      <FormModal open={!!edit} title="Ubah kelas" description={edit?.kode_kelas ? `Kode ${edit.kode_kelas}` : undefined} onClose={() => setEdit(null)} onSubmit={simpanUbah}>{formulir}</FormModal>
      <ConfirmationDialog
        open={!!nonaktif}
        title="Nonaktifkan kelas?"
        message={
          <>
            Kelas <b>{nonaktif?.nama_kelas}</b> akan NONAKTIF dan hilang dari daftar. Saat ini belum ada cara mengaktifkan kembali dari aplikasi.
            {nonaktif && (peserta.get(nonaktif.kelas_id) ?? 0) > 0 ? <><br /><br />Masih ada <b>{peserta.get(nonaktif.kelas_id)} peserta</b> aktif/cuti. Selesaikan atau pindahkan mereka lebih dulu di halaman Peserta.</> : null}
          </>
        }
        confirmLabel="Nonaktifkan"
        tone="danger"
        reasonLabel="Alasan"
        reasonRequired
        onClose={() => setNonaktif(null)}
        onConfirm={async (alasan) => {
          if (!nonaktif) return;
          try {
            await classCrud.deactivate(nonaktif.kelas_id, alasan);
          } catch (e) {
            throw new Error(errorMessage(e));
          }
          const n = nonaktif.nama_kelas;
          setNonaktif(null);
          await segarkan(`Kelas ${n} dinonaktifkan.`);
        }}
      />
    </div>
  );
}
