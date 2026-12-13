import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import { Archive, BadgeCheck, CheckCircle2, Copy, Download, Eye, FileUp, ImageIcon, Pencil, Plus, Send, Trash2, Undo2, Upload } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { Button, Card, Field, Input, StatusBadge } from '@/components/ui';
import { ConfirmationDialog, ErrorBox, FormModal, dialogClass, useNativeDialog } from '@/components/shared/Dialogs';
import { DataTable, FilterSelect, Pagination, SearchBar, type Column } from '@/components/tables/ListTools';
import { EmptyState, ErrorState, LoadingSkeleton } from '@/components/shared/States';
import { errorMessage } from '@/services/apiClient';
import { JENJANG, KESULITAN, STATUS_SOAL, aksiSoal, asm, validasiSoal, type FormOpsi, type SoalRingkas } from '@/services/assessmentService';
import { formatTanggal } from '@/utils/format';
import { BulkActions, toggleSatu, toggleSemua } from '@/components/shared/BulkActions';
import { Link } from 'react-router-dom';
import { GambarSoal } from '@/components/shared/GambarSoal';
import { cekPilihanGambar, muatanGambar, PemilihGambar, type PilihanGambar } from '@/components/shared/PemilihGambar';
import { eksporBankSoal, ImporBankSoalDialog } from './BankSoalExcel';

export const label = (s: unknown) => String(s ?? '-').replace(/_/g, ' ');
export const sel = 'h-12 w-full rounded-input border border-line-strong bg-surface px-3 text-[15px]';
export const ST_SOAL: Record<string, 'neutral' | 'warning' | 'info' | 'success'> = { DRAFT: 'neutral', REVIEW: 'warning', APPROVED: 'info', PUBLISHED: 'success', ARCHIVED: 'neutral' };
export function Notice({ text, onClose }: { text: string; onClose: () => void }) {
  if (!text) return null;
  return <div role="status" className="flex items-start justify-between gap-3 rounded-input bg-success-bg px-3.5 py-3 text-[13px] text-success"><span>{text}</span><button className="font-semibold" onClick={onClose}>Tutup</button></div>;
}
export function Judul({ title, sub, action }: { title: string; sub: string; action?: ReactNode }) {
  return <div className="flex flex-wrap items-end justify-between gap-3"><div><h1 className="text-2xl font-extrabold">{title}</h1><p className="text-sm text-ink-muted">{sub}</p></div>{action}</div>;
}
export function useMapel() {
  const { user } = useAuth();
  const q = useQuery({ queryKey: [user?.user_id, 'asm.mapel.list'], queryFn: asm.mapel, staleTime: 300_000, retry: false });
  const peta = useMemo(() => new Map((q.data ?? []).map((m) => [m.mapel_id, m.nama_mapel])), [q.data]);
  return { mapel: q.data ?? [], nama: (id: string) => peta.get(id) ?? id, q };
}

/* ================= Ringkasan Assessment ================= */
type Dash = { cakupan: string; bank_soal: { total: number; per_status: Record<string, number> }; paket: { total: number; per_status: Record<string, number> }; penugasan: { aktif_berjalan: number; aktif_akan_datang: number; selesai_waktu: number; dibatalkan: number }; sesi: { berjalan: number; selesai_7_hari: number }; hasil_30_hari: { jumlah: number; rata_persen: number; persen_lulus: number }; materi_terlemah_30_hari: { materi: string; persen: number; n_siswa: number }[]; ambang_penguasaan: number };
export function AssessmentDashboardPage() {
  const { user } = useAuth();
  const q = useQuery({ queryKey: [user?.user_id, 'asm.dashboard'], queryFn: async () => (await asm.dashboard()) as unknown as Dash, retry: false });
  const d = q.data;
  const Kpi = ({ l, v, n, to }: { l: string; v: ReactNode; n?: string; to?: string }) => {
    const isi = <Card className="flex h-full flex-col gap-0.5 p-4"><span className="text-xs font-semibold text-ink-muted">{l}</span><span className="text-2xl font-extrabold">{v}</span>{n && <span className="text-xs text-ink-muted">{n}</span>}</Card>;
    return to ? <Link to={to} className="block rounded-card focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary">{isi}</Link> : isi;
  };
  return (
    <div className="flex flex-col gap-5">
      <Judul title="Ringkasan Assessment" sub={d ? (d.cakupan === 'SEMUA' ? 'Seluruh lembaga' : 'Soal, paket, dan penugasan milik Anda') : 'Memuat data...'} />
      {q.isLoading ? <LoadingSkeleton rows={4} /> : q.isError ? <ErrorState message={errorMessage(q.error)} onRetry={() => void q.refetch()} /> : d && (
        <>
          <div className="grid grid-cols-2 gap-3 min-[900px]:grid-cols-4">
            <Kpi l="Bank soal" v={d.bank_soal.total} n={`${d.bank_soal.per_status.PUBLISHED ?? 0} terbit · ${d.bank_soal.per_status.REVIEW ?? 0} menunggu tinjauan`} to="/assessment/bank-soal" />
            <Kpi l="Paket" v={d.paket.total} n={`${d.paket.per_status.PUBLISHED ?? 0} terbit · ${d.paket.per_status.DRAFT ?? 0} draf`} to="/assessment/paket" />
            <Kpi l="Penugasan berjalan" v={d.penugasan.aktif_berjalan} n={`${d.penugasan.aktif_akan_datang} akan datang · ${d.sesi.berjalan} siswa sedang mengerjakan`} to="/assessment/penugasan" />
            <Kpi l="Hasil 30 hari" v={d.hasil_30_hari.jumlah} n={`rata-rata ${d.hasil_30_hari.rata_persen}% · tuntas ${d.hasil_30_hari.persen_lulus}%`} to="/assessment/hasil" />
          </div>
          <Card className="p-4">
            <h2 className="mb-2 text-sm font-bold">Materi terlemah (30 hari)</h2>
            {!d.materi_terlemah_30_hari.length ? <p className="text-sm text-ink-muted">Belum ada hasil dalam 30 hari terakhir.</p> : (
              <ul className="flex flex-col gap-2">
                {d.materi_terlemah_30_hari.map((m) => (
                  <li key={m.materi} className="grid grid-cols-[1fr_auto] items-center gap-x-3 gap-y-1 text-[13px]">
                    <span className="truncate">{m.materi}</span><span className="font-semibold">{m.persen}% · {m.n_siswa} siswa</span>
                    <span className="col-span-2 h-2 rounded-full bg-[#EEF0F6]"><span className={`block h-2 rounded-full ${m.persen >= d.ambang_penguasaan ? 'bg-success' : 'bg-warning'}`} style={{ width: `${Math.max(2, Math.min(100, m.persen))}%` }} /></span>
                  </li>
                ))}
              </ul>
            )}
            <p className="mt-2 text-xs text-ink-muted">Ambang penguasaan {d.ambang_penguasaan}%.</p>
          </Card>
        </>
      )}
    </div>
  );
}

/* ================= Bank Soal ================= */
type FormSoal = { jenjang: string; kelas: string; mapel_id: string; materi: string; submateri: string; jenis_soal: string; tingkat_kesulitan: string; pertanyaan: string; opsi: FormOpsi[]; pembahasan: string };
const SOAL_KOSONG: FormSoal = { jenjang: 'SD', kelas: '', mapel_id: '', materi: '', submateri: '', jenis_soal: 'PG', tingkat_kesulitan: 'SEDANG', pertanyaan: '', opsi: [{ teks: '', benar: true }, { teks: '', benar: false }, { teks: '', benar: false }, { teks: '', benar: false }], pembahasan: '' };
const PER_HAL = 20;
const LABEL_AKSI: Record<string, string> = { submit_review: 'Ajukan tinjauan', approve: 'Setujui', reject: 'Kembalikan ke draf', publish: 'Terbitkan', archive: 'Arsipkan' };

export function QuestionBankPage() {
  const { user } = useAuth();
  const uid = user?.user_id ?? 'anon';
  const admin = user?.role === 'SUPERADMIN' || user?.role === 'ADMIN';
  const qc = useQueryClient();
  const { mapel, nama: namaMapel } = useMapel();
  const [cari, setCari] = useState('');
  const [status, setStatus] = useState('');
  const [jenjang, setJenjang] = useState('');
  const [mp, setMp] = useState('');
  const [milik, setMilik] = useState(!admin);
  const [page, setPage] = useState(1);
  // Pencarian dikirim ke server setelah berhenti mengetik 0,4 detik.
  const [cariServer, setCariServer] = useState('');
  useEffect(() => { const t = setTimeout(() => setCariServer(cari.trim()), 400); return () => clearTimeout(t); }, [cari]);
  const f = { status_soal: status, jenjang, mapel_id: mp, milik_saya: milik, termasuk_arsip: status === 'ARCHIVED' };
  // Halaman diambil dari server (20 per halaman) agar jumlah di judul dan tabel selalu sama.
  const q = useQuery({ queryKey: [uid, 'asm.questions.list', f, cariServer, page], queryFn: () => asm.soal.list({ ...f, q: cariServer, halaman: page, limit: PER_HAL }), placeholderData: keepPreviousData });
  // Batch 26b: pilihan soal untuk aksi massal; dikosongkan saat filter berubah.
  const [pilih, setPilih] = useState<Set<string>>(new Set());
  const kunciFilter = JSON.stringify([f, cariServer]);
  useEffect(() => { setPilih(new Set()); }, [kunciFilter]);
  const [form, setForm] = useState<FormSoal>(SOAL_KOSONG);
  const [edit, setEdit] = useState<{ soal_id: string; status: string; gambar: string } | null>(null);
  const [buka, setBuka] = useState(false);
  const [gambar, setGambar] = useState<PilihanGambar>({ jenis: 'tetap' });
  const [impor, setImpor] = useState(false);
  const [mengekspor, setMengekspor] = useState(false);
  const [lihat, setLihat] = useState<string>('');
  const [aksi, setAksi] = useState<{ s: SoalRingkas; a: ReturnType<typeof aksiSoal>[number] } | null>(null);
  const [notice, setNotice] = useState('');
  const [galat, setGalat] = useState('');
  const segarkan = async (p: string) => { setNotice(p); setGalat(''); await Promise.all(['asm.questions.list', 'asm.dashboard'].map((k) => qc.invalidateQueries({ queryKey: [uid, k] }))); };
  const rows = q.data?.soal ?? [];
  const total = q.data?.total ?? 0;
  const hal = { items: rows, page, pageCount: Math.max(1, Math.ceil(total / PER_HAL)) };
  useEffect(() => { if (q.data && page > hal.pageCount) setPage(hal.pageCount); }, [q.data, page, hal.pageCount]);
  const set = (k: keyof FormSoal) => (e: { target: { value: string } }) => setForm((x) => {
    const n = { ...x, [k]: e.target.value };
    if (k === 'jenis_soal' && e.target.value === 'PG') { const i = Math.max(0, x.opsi.findIndex((o) => o.benar)); n.opsi = x.opsi.map((o, j) => ({ ...o, benar: j === i })); }
    return n;
  });

  async function bukaUbah(s: SoalRingkas) {
    setGalat('');
    try {
      const d = await asm.soal.get(s.soal_id);
      setForm({ jenjang: d.jenjang, kelas: d.kelas, mapel_id: d.mapel_id, materi: d.materi, submateri: d.submateri, jenis_soal: d.jenis_soal, tingkat_kesulitan: d.tingkat_kesulitan || 'SEDANG', pertanyaan: d.pertanyaan, opsi: d.opsi.map((o) => ({ teks: o.teks_opsi, benar: !!o.benar })), pembahasan: d.pembahasan ?? '' });
      setGambar({ jenis: 'tetap' });
      setEdit({ soal_id: s.soal_id, status: d.status_soal, gambar: d.gambar_soal ?? '' });
    } catch (e) { setGalat(errorMessage(e)); }
  }
  async function simpan() {
    const v = validasiSoal(form) || cekPilihanGambar(gambar); if (v) throw new Error(v);
    const data = { ...muatanGambar(gambar, !!edit?.gambar), ...form, kelas: form.kelas.trim(), materi: form.materi.trim(), submateri: form.submateri.trim(), pertanyaan: form.pertanyaan.trim(), pembahasan: form.pembahasan.trim(), opsi: form.opsi.map((o) => ({ teks_opsi: o.teks.trim(), benar: o.benar })) };
    let pesan: string;
    try {
      if (edit) { const r = await asm.soal.update(edit.soal_id, data); pesan = r?.versi_baru ? 'Soal sudah terbit, jadi dibuat VERSI BARU (draf). Versi lama tetap dipakai sampai versi baru diterbitkan.' : 'Soal diperbarui dan kembali menjadi draf.'; }
      else { await asm.soal.create(data); pesan = 'Soal disimpan sebagai draf.'; }
    } catch (e) { throw new Error(errorMessage(e)); }
    setBuka(false); setEdit(null); await segarkan(pesan);
  }

  async function ekspor() {
    setMengekspor(true); setGalat('');
    try { setNotice(await eksporBankSoal({ status_soal: status, jenjang, mapel_id: mp, milik_saya: milik, termasuk_arsip: status === 'ARCHIVED' }, mapel, namaMapel)); }
    catch (e) { setGalat(e instanceof Error ? e.message : errorMessage(e)); } finally { setMengekspor(false); }
  }

  const kolom: Column<SoalRingkas>[] = [
    { key: 'soal', header: 'Soal', cell: (s) => <div className="max-w-[420px]"><div className="line-clamp-2 text-[14px] font-semibold">{s.ada_gambar && <ImageIcon className="mr-1 inline h-4 w-4 text-primary" aria-label="Bergambar" />}{s.pertanyaan}</div><div className="text-xs text-ink-muted">{namaMapel(s.mapel_id)} · {s.jenjang}{s.kelas ? ` ${s.kelas}` : ''} · {s.materi}</div></div> },
    { key: 'jenis', header: 'Jenis', cell: (s) => <span className="text-[13px]">{s.jenis_soal === 'MCMA' ? 'PG kompleks' : 'PG'} · {label(s.tingkat_kesulitan)}</span> },
    { key: 'st', header: 'Status', cell: (s) => <div className="flex flex-col items-start gap-1"><StatusBadge tone={ST_SOAL[s.status_soal] ?? 'neutral'}>{label(s.status_soal)}</StatusBadge>{s.versi > 1 && <span className="text-xs text-ink-muted">versi {s.versi}{s.ada_versi_terbit_lama ? ' (versi lama masih terbit)' : ''}</span>}{s.sumber_soal === 'AI' && <span className="text-xs text-warning">buatan AI</span>}</div> },
  ];
  const tindakan = (s: SoalRingkas) => {
    const pemilik = s.pembuat_soal === uid;
    return (
      <div className="flex flex-wrap justify-end gap-2">
        <Button variant="secondary" size="sm" onClick={() => setLihat(s.soal_id)} aria-label={`Lihat soal ${s.soal_id}`}><Eye className="h-4 w-4" aria-hidden="true" /></Button>
        {(admin || pemilik) && s.status_soal !== 'ARCHIVED' && <Button variant="secondary" size="sm" onClick={() => void bukaUbah(s)} aria-label={`Ubah soal ${s.soal_id}`}><Pencil className="h-4 w-4" aria-hidden="true" /></Button>}
        <Button variant="secondary" size="sm" onClick={async () => { try { await asm.soal.duplicate(s.soal_id); await segarkan('Soal diduplikasi sebagai draf baru.'); } catch (e) { setGalat(errorMessage(e)); } }} aria-label={`Duplikat soal ${s.soal_id}`}><Copy className="h-4 w-4" aria-hidden="true" /></Button>
        {aksiSoal(s.status_soal, admin, pemilik).map((a) => (
          <Button key={a} size="sm" variant={a === 'archive' || a === 'reject' ? 'secondary' : 'primary'} onClick={() => setAksi({ s, a })} aria-label={`${LABEL_AKSI[a]} soal ${s.soal_id}`}>
            {a === 'publish' ? <Upload className="h-4 w-4" aria-hidden="true" /> : a === 'approve' ? <BadgeCheck className="h-4 w-4" aria-hidden="true" /> : a === 'submit_review' ? <Send className="h-4 w-4" aria-hidden="true" /> : a === 'reject' ? <Undo2 className="h-4 w-4" aria-hidden="true" /> : <Archive className="h-4 w-4" aria-hidden="true" />} {LABEL_AKSI[a]}
          </Button>
        ))}
      </div>
    );
  };

  return (
    <div className="flex flex-col gap-5">
      <Judul title="Bank Soal Umum" sub={q.data ? `${q.data.total} soal` : 'Memuat data...'} action={(
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" onClick={() => void ekspor()} disabled={mengekspor}><Download className="h-4 w-4" aria-hidden="true" /> {mengekspor ? 'Menyiapkan…' : 'Ekspor Excel'}</Button>
          <Button variant="secondary" onClick={() => setImpor(true)}><FileUp className="h-4 w-4" aria-hidden="true" /> Impor Excel</Button>
          <Button onClick={() => { setForm({ ...SOAL_KOSONG, mapel_id: mp || mapel[0]?.mapel_id || '' }); setGambar({ jenis: 'tetap' }); setEdit(null); setBuka(true); }}><Plus className="h-4 w-4" aria-hidden="true" /> Tulis soal</Button>
        </div>
      )} />
      <Notice text={notice} onClose={() => setNotice('')} />
      {galat && <ErrorBox message={galat} />}
      <div className="flex flex-wrap gap-2.5">
        <SearchBar value={cari} onChange={(v) => { setCari(v); setPage(1); }} placeholder="Cari pertanyaan atau materi..." label="Cari soal" />
        <FilterSelect label="Status" value={status} onChange={(v) => { setStatus(v); setPage(1); }} options={[{ value: '', label: 'Semua aktif' }, ...STATUS_SOAL.map((s) => ({ value: s, label: label(s) }))]} />
        <FilterSelect label="Jenjang" value={jenjang} onChange={(v) => { setJenjang(v); setPage(1); }} options={[{ value: '', label: 'Semua' }, ...JENJANG.map((s) => ({ value: s, label: s }))]} />
        <FilterSelect label="Mapel" value={mp} onChange={(v) => { setMp(v); setPage(1); }} options={[{ value: '', label: 'Semua' }, ...mapel.map((m) => ({ value: m.mapel_id, label: m.nama_mapel }))]} />
        <label className="flex h-12 items-center gap-2 rounded-input border border-line-strong bg-surface px-3 text-[13px]"><input type="checkbox" checked={milik} onChange={(e) => { setMilik(e.target.checked); setPage(1); }} /> Soal saya saja</label>
      </div>
      {q.isLoading ? <LoadingSkeleton rows={5} /> : q.isError ? <ErrorState message={errorMessage(q.error)} onRetry={() => void q.refetch()} /> : !rows.length ? (cariServer || status || jenjang || mp || milik ? <EmptyState title="Tidak ada soal yang cocok" description="Ubah kata kunci atau filter." /> : <EmptyState title="Belum ada soal" description="Tulis soal pertama lewat tombol Tulis soal." />) : (
        <>
          <BulkActions kategori="asm" admin={admin} superadmin={user?.role === 'SUPERADMIN'} terpilih={[...pilih]} filter={{ ...f, q: cariServer }} onBatal={() => setPilih(new Set())} onSelesai={(m) => segarkan(m)} />
          <DataTable rows={hal.items} columns={kolom} rowKey={(s) => s.soal_id} actions={tindakan}
            select={{ selected: pilih, onToggle: (id) => setPilih((x) => toggleSatu(id, x)), onToggleAll: (ids) => setPilih((x) => toggleSemua(ids, x)), label: (s) => `soal ${s.pertanyaan.slice(0, 60)}` }}
            card={(s) => (
              <div className="flex flex-col gap-1.5">
                <div className="flex items-start justify-between gap-2"><div className="line-clamp-3 font-semibold">{s.pertanyaan}</div><StatusBadge tone={ST_SOAL[s.status_soal] ?? 'neutral'}>{label(s.status_soal)}</StatusBadge></div>
                <div className="text-xs text-ink-muted">{namaMapel(s.mapel_id)} · {s.jenjang} · {s.materi} · {s.jenis_soal === 'MCMA' ? 'PG kompleks' : 'PG'} · {label(s.tingkat_kesulitan)}</div>
              </div>
            )} />
          <Pagination page={hal.page} pageCount={hal.pageCount} total={total} onPage={setPage} />
        </>
      )}
      <p className="text-xs text-ink-muted">Ekspor Excel mengambil soal sesuai filter (pengajar: soal sendiri). Impor Excel menambah soal baru atau merevisi soal hasil ekspor. Alur: Draf → Ajukan tinjauan → Disetujui admin → Terbit. Hanya soal terbit yang bisa masuk paket. Mengubah soal terbit membuat versi baru; hasil ujian lama tidak berubah.</p>

      <FormModal open={buka || !!edit} title={edit ? 'Ubah soal' : 'Tulis soal'} description={edit?.status === 'PUBLISHED' ? 'Soal ini sudah terbit: perubahan disimpan sebagai versi baru (draf).' : undefined} submitLabel="Simpan soal" onClose={() => { setBuka(false); setEdit(null); }} onSubmit={simpan}>
        <div className="grid gap-4 min-[480px]:grid-cols-3">
          <Field label="Jenjang *">{(id) => <select id={id} className={sel} value={form.jenjang} onChange={set('jenjang')}>{JENJANG.map((j) => <option key={j} value={j}>{j}</option>)}</select>}</Field>
          <Field label="Kelas">{(id) => <Input id={id} value={form.kelas} onChange={set('kelas')} placeholder="mis. 4" maxLength={100} />}</Field>
          <Field label="Mapel *">{(id) => <select id={id} className={sel} value={form.mapel_id} onChange={set('mapel_id')}><option value="">Pilih…</option>{mapel.map((m) => <option key={m.mapel_id} value={m.mapel_id}>{m.nama_mapel}</option>)}</select>}</Field>
          <Field label="Materi *">{(id) => <Input id={id} value={form.materi} onChange={set('materi')} maxLength={200} />}</Field>
          <Field label="Submateri">{(id) => <Input id={id} value={form.submateri} onChange={set('submateri')} maxLength={200} />}</Field>
          <Field label="Kesulitan">{(id) => <select id={id} className={sel} value={form.tingkat_kesulitan} onChange={set('tingkat_kesulitan')}>{KESULITAN.map((k) => <option key={k} value={k}>{label(k)}</option>)}</select>}</Field>
        </div>
        <Field label="Jenis soal *">{(id) => <select id={id} className={sel} value={form.jenis_soal} onChange={set('jenis_soal')}><option value="PG">Pilihan ganda (1 jawaban benar)</option><option value="MCMA">PG kompleks (beberapa jawaban benar)</option></select>}</Field>
        <Field label="Pertanyaan *">{(id) => <textarea id={id} rows={4} maxLength={2000} className="rounded-input border border-line-strong p-3 text-[15px]" value={form.pertanyaan} onChange={set('pertanyaan')} />}</Field>
        <PemilihGambar fileIdLama={edit?.gambar ?? ''} nilai={gambar} onUbah={setGambar} />
        <fieldset className="flex flex-col gap-2 rounded-input border border-line p-3">
          <legend className="px-1 text-sm font-bold">Pilihan jawaban (tandai yang benar)</legend>
          {form.opsi.map((o, i) => (
            <div key={i} className="flex items-center gap-2">
              <input type={form.jenis_soal === 'PG' ? 'radio' : 'checkbox'} name="kunci" aria-label={`Opsi ${'ABCDE'[i]} benar`} checked={o.benar} className="h-5 w-5 shrink-0"
                onChange={() => setForm((x) => ({ ...x, opsi: x.opsi.map((y, j) => (x.jenis_soal === 'PG' ? { ...y, benar: j === i } : j === i ? { ...y, benar: !y.benar } : y)) }))} />
              <span className="w-5 shrink-0 text-sm font-bold">{'ABCDE'[i]}</span>
              <Input aria-label={`Teks opsi ${'ABCDE'[i]}`} value={o.teks} maxLength={500} onChange={(e) => setForm((x) => ({ ...x, opsi: x.opsi.map((y, j) => (j === i ? { ...y, teks: e.target.value } : y)) }))} />
              <button type="button" disabled={form.opsi.length <= 2} onClick={() => setForm((x) => { const n = x.opsi.filter((_, j) => j !== i); if (x.jenis_soal === 'PG' && !n.some((y) => y.benar) && n[0]) n[0] = { ...n[0], benar: true }; return { ...x, opsi: n }; })} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-button text-danger hover:bg-danger-bg disabled:opacity-40" aria-label={`Hapus opsi ${'ABCDE'[i]}`}><Trash2 className="h-4 w-4" aria-hidden="true" /></button>
            </div>
          ))}
          <Button type="button" variant="secondary" size="sm" className="self-start" disabled={form.opsi.length >= 5} onClick={() => setForm((x) => ({ ...x, opsi: [...x.opsi, { teks: '', benar: false }] }))}><Plus className="h-4 w-4" aria-hidden="true" /> Tambah opsi</Button>
        </fieldset>
        <Field label="Pembahasan">{(id) => <textarea id={id} rows={3} maxLength={3000} className="rounded-input border border-line-strong p-3 text-[15px]" value={form.pembahasan} onChange={set('pembahasan')} />}</Field>
      </FormModal>
      <LihatSoal soal_id={lihat} namaMapel={namaMapel} onClose={() => setLihat('')} />
      <ImporBankSoalDialog open={impor} mapel={mapel} onClose={() => setImpor(false)} onSelesai={segarkan} />
      <ConfirmationDialog open={!!aksi} title={aksi ? `${LABEL_AKSI[aksi.a]}?` : ''} confirmLabel={aksi ? LABEL_AKSI[aksi.a]! : ''} tone={aksi?.a === 'archive' || aksi?.a === 'reject' ? 'danger' : undefined}
        reasonLabel={aksi?.a === 'reject' ? 'Catatan untuk penulis soal' : undefined} reasonRequired={aksi?.a === 'reject'}
        message={<>{aksi?.s.pertanyaan.slice(0, 140)}{aksi?.a === 'publish' && aksi.s.sumber_soal === 'AI' ? <><br /><b>Soal buatan AI:</b> dengan menerbitkan, Anda menyatakan sudah memeriksa isi dan kunci jawabannya.</> : null}{aksi?.a === 'archive' ? <><br />Soal yang diarsipkan tidak bisa dipakai di paket baru.</> : null}</>}
        onClose={() => setAksi(null)}
        onConfirm={async (catatan) => {
          if (!aksi) return;
          try { await asm.soal.transisi(aksi.a, aksi.s.soal_id, aksi.s.versi, { catatan: catatan || '', ...(aksi.a === 'publish' ? { sudah_ditinjau: true } : {}) }); } catch (e) { throw new Error(errorMessage(e)); }
          const a = aksi.a; setAksi(null); await segarkan(`Soal: ${LABEL_AKSI[a]!.toLowerCase()} berhasil.`);
        }} />
    </div>
  );
}

function LihatSoal({ soal_id, namaMapel, onClose }: { soal_id: string; namaMapel: (id: string) => string; onClose: () => void }) {
  const { user } = useAuth();
  const ref = useNativeDialog(!!soal_id, onClose);
  const q = useQuery({ queryKey: [user?.user_id, 'asm.questions.get', soal_id], queryFn: () => asm.soal.get(soal_id), enabled: !!soal_id, retry: false });
  const d = q.data;
  return (
    <dialog ref={ref} aria-label="Detail soal" className={dialogClass.replace('560px', '680px')}>
      {soal_id && (
        <div className="flex max-h-[calc(100vh-24px)] flex-col">
          <header className="flex items-start justify-between gap-3 border-b border-line px-6 py-4"><h2 className="text-lg font-bold">Detail soal</h2><Button variant="ghost" size="sm" onClick={onClose}>Tutup</Button></header>
          <div className="flex flex-col gap-3 overflow-y-auto px-6 py-5">
            {q.isLoading ? <LoadingSkeleton rows={3} /> : q.isError ? <ErrorBox message={errorMessage(q.error)} /> : d && (
              <>
                <div className="flex flex-wrap gap-1.5"><StatusBadge tone={ST_SOAL[d.status_soal] ?? 'neutral'}>{label(d.status_soal)}</StatusBadge><StatusBadge tone="info">{d.jenis_soal === 'MCMA' ? 'PG kompleks' : 'PG'}</StatusBadge><StatusBadge tone="neutral">{label(d.tingkat_kesulitan)}</StatusBadge></div>
                <p className="text-xs text-ink-muted">{namaMapel(d.mapel_id)} · {d.jenjang}{d.kelas ? ` kelas ${d.kelas}` : ''} · {d.materi}{d.submateri ? ` / ${d.submateri}` : ''} · versi {d.versi} · dibuat {formatTanggal(d.tanggal_dibuat)}</p>
                <div className="whitespace-pre-line text-[15px]">{d.pertanyaan}</div>
                {d.gambar_soal && <GambarSoal fileId={d.gambar_soal} alt="Gambar soal" />}
                <ul className="flex flex-col gap-1.5 text-[14px]">
                  {d.opsi.map((o) => <li key={o.opsi_id} className={`flex items-start gap-2 rounded-input px-2.5 py-1.5 ${o.benar ? 'bg-success-bg' : 'border border-line'}`}><b>{o.kode_opsi}.</b><span className="flex-1 whitespace-pre-line">{o.teks_opsi}</span>{o.benar && <CheckCircle2 className="h-4 w-4 text-success" aria-label="Kunci" />}</li>)}
                </ul>
                {!d.kunci_terlihat && <p className="text-xs text-ink-muted">Kunci jawaban hanya terlihat oleh admin dan pembuat soal.</p>}
                {d.pembahasan && <div className="rounded-input bg-[#F7F8FC] p-3 text-[13px]"><b>Pembahasan:</b> <span className="whitespace-pre-line">{d.pembahasan}</span></div>}
                {d.daftar_versi.length > 1 && <p className="text-xs text-ink-muted">Versi: {d.daftar_versi.map((v) => `v${v.versi} ${label(v.status_soal).toLowerCase()}`).join(' · ')}</p>}
              </>
            )}
          </div>
        </div>
      )}
    </dialog>
  );
}
