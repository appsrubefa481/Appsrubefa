import { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Archive, BadgeCheck, CheckCircle2, Download, Eye, FileUp, Lock, Pencil, Plus, RotateCcw, ShieldCheck, Upload, Undo2 } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { Button, StatusBadge } from '@/components/ui';
import { ConfirmationDialog, ErrorBox, dialogClass, useNativeDialog } from '@/components/shared/Dialogs';
import { DataTable, FilterSelect, Pagination, SearchBar, type Column } from '@/components/tables/ListTools';
import { EmptyState, ErrorState, LoadingSkeleton } from '@/components/shared/States';
import { call, errorMessage } from '@/services/apiClient';
import { formatTanggal } from '@/utils/format';
import { Judul, Notice, label } from './AssessmentPages';
import { PaketTkaForm, TulisSoalTka, useRefTka } from './TkaFormulir';
import { eksporBankTka, ImporBankTkaDialog } from './TkaExcel';
import { BulkActions, toggleSatu, toggleSemua } from '@/components/shared/BulkActions';
import { massal } from '@/services/bankMassalService';

/**
 * TKA – pengelolaan (TkaBankSoal.gs, TkaPaket.gs, TkaUjian.gs).
 *  tka.questions.list { status_soal, search, page, limit≤50 } → { items, total } · get { id } → { soal, opsi, riwayat }
 *  validate { id } (DRAFT/DIVALIDASI) · review|approve|publish|reject|archive { id, catatan? } (approve/publish/reject: SUPERADMIN/ADMIN)
 *  tka.packages.list|get { id } · publish|close|archive { id } (publish: ADMIN)
 *  tka.sessions.list { paket_id?, status_sesi?, page } · get { id } · reopen { id, alasan ≥5 } (SUPERADMIN/ADMIN)
 * Penulisan & pengubahan soal serta paket ada di TkaFormulir.tsx (memakai tka.ref.list, Batch 20c).
 */
type Ringkas = { soal_id: string; kode_soal: string; jenjang_id: string; mapel_id: string; bentuk_soal_id: string; level_id: string; tingkat_kesulitan: string; status_soal: string; pembuat: string; versi_soal: unknown; sumber_soal: string; pertanyaan_ringkas: string; tanggal_input: string };
type Detail = { soal: Record<string, unknown> & { hasil_validasi?: { errors?: string[]; warnings?: string[] } }; opsi: { opsi_id: string; kode_opsi: string; teks_opsi: string; kategori_opsi?: string; status_benar: boolean; pembahasan_opsi?: string }[]; riwayat: { aksi?: string; status_dari?: string; status_ke?: string; catatan?: string; tanggal?: string; waktu?: string }[] };
const ST: Record<string, 'neutral' | 'info' | 'warning' | 'success' | 'danger'> = { DRAFT: 'neutral', DIVALIDASI: 'info', DITINJAU: 'warning', DISETUJUI: 'info', DITERBITKAN: 'success', DITOLAK: 'danger', ARSIP: 'neutral', DITUTUP: 'neutral', MULAI: 'warning', SELESAI: 'success', DIBATALKAN: 'neutral' };
type AksiSoal = 'validate' | 'review' | 'approve' | 'publish' | 'reject' | 'archive';
const LABEL: Record<AksiSoal, string> = { validate: 'Validasi otomatis', review: 'Ajukan tinjauan', approve: 'Setujui', publish: 'Terbitkan', reject: 'Tolak', archive: 'Arsipkan' };
/**
 * Aksi yang tersedia per status (sejalan TBS.TRANSISI & tbsValidasiAksi_).
 * superadmin: boleh langsung menerbitkan DRAFT/DIVALIDASI/DITINJAU (lewat rute aksi massal Batch 26b-2; tetap wajib lolos validasi ulang).
 */
export const TKA_TERBIT_LANGSUNG = ['DRAFT', 'DIVALIDASI', 'DITINJAU'];
export function aksiTka(status: string, admin: boolean, superadmin = false): AksiSoal[] {
  const a: AksiSoal[] = [];
  if (status === 'DRAFT' || status === 'DIVALIDASI') a.push('validate');
  if (status === 'DIVALIDASI') a.push('review');
  if (admin && status === 'DITINJAU') a.push('approve');
  if ((admin && status === 'DISETUJUI') || (superadmin && TKA_TERBIT_LANGSUNG.includes(status))) a.push('publish');
  if (admin && ['DIVALIDASI', 'DITINJAU', 'DISETUJUI'].includes(status)) a.push('reject');
  if (['DRAFT', 'DIVALIDASI', 'DITERBITKAN', 'DITOLAK'].includes(status)) a.push('archive');
  return a;
}
const ikon = (a: AksiSoal) => ({ validate: <ShieldCheck className="h-4 w-4" aria-hidden="true" />, review: <Eye className="h-4 w-4" aria-hidden="true" />, approve: <BadgeCheck className="h-4 w-4" aria-hidden="true" />, publish: <Upload className="h-4 w-4" aria-hidden="true" />, reject: <Undo2 className="h-4 w-4" aria-hidden="true" />, archive: <Archive className="h-4 w-4" aria-hidden="true" /> })[a];

/* ================= Bank Soal TKA ================= */
export function TkaBankPage() {
  const { user } = useAuth();
  const uid = user?.user_id ?? 'anon';
  const admin = user?.role === 'SUPERADMIN' || user?.role === 'ADMIN';
  const superadmin = user?.role === 'SUPERADMIN';
  const qc = useQueryClient();
  const [status, setStatus] = useState('');
  const [cari, setCari] = useState('');
  const [page, setPage] = useState(1);
  const f = { status_soal: status, search: cari, page, limit: 20 };
  const q = useQuery({ queryKey: [uid, 'tka.questions.list', f], queryFn: () => call<{ items: Ringkas[]; total: number }>('tka.questions.list', f) });
  // Batch 26b: pilihan soal untuk aksi massal; dikosongkan saat filter berubah (tetap saat pindah halaman).
  const [pilih, setPilih] = useState<Set<string>>(new Set());
  useEffect(() => { setPilih(new Set()); }, [status, cari]);
  // Batch 20d: ekspor/impor Excel
  const [impor, setImpor] = useState(false);
  const [mengekspor, setMengekspor] = useState(false);
  const refTka = useRefTka(true);
  async function ekspor() {
    setMengekspor(true); setNotice(''); setGalatEkspor('');
    try { setNotice(await eksporBankTka({ status_soal: status, search: cari, termasuk_arsip: status === 'ARSIP' }, refTka.data)); }
    catch (e) { setNotice(''); setGalatEkspor(errorMessage(e)); }
    finally { setMengekspor(false); }
  }
  const [galatEkspor, setGalatEkspor] = useState('');
  const [lihat, setLihat] = useState('');
  const [aksi, setAksi] = useState<{ s: Ringkas; a: AksiSoal } | null>(null);
  const [notice, setNotice] = useState('');
  const [tulis, setTulis] = useState<{ id?: string } | null>(null);
  const total = q.data?.total ?? 0;
  const kolom: Column<Ringkas>[] = [
    { key: 'soal', header: 'Soal', cell: (s) => <div className="max-w-[440px]"><div className="line-clamp-2 text-[14px] font-semibold">{s.pertanyaan_ringkas}</div><div className="text-xs text-ink-muted">{s.kode_soal} · {s.mapel_id} · {s.jenjang_id} · {s.bentuk_soal_id || '-'}</div></div> },
    { key: 'lv', header: 'Level', cell: (s) => <span className="text-[13px]">{s.level_id || '-'} · {label(s.tingkat_kesulitan)}</span> },
    { key: 'st', header: 'Status', cell: (s) => <div className="flex flex-col items-start gap-1"><StatusBadge tone={ST[s.status_soal] ?? 'neutral'}>{label(s.status_soal)}</StatusBadge>{s.sumber_soal === 'AI' && <span className="text-xs text-warning">buatan AI</span>}</div> },
  ];
  return (
    <div className="flex flex-col gap-5">
      <Judul title="Bank Soal TKA" sub={q.data ? `${total} soal` : 'Memuat data...'} action={
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" disabled={mengekspor} onClick={() => void ekspor()}><Download className="h-4 w-4" aria-hidden="true" /> {mengekspor ? 'Menyiapkan…' : 'Ekspor Excel'}</Button>
          <Button variant="secondary" onClick={() => setImpor(true)}><FileUp className="h-4 w-4" aria-hidden="true" /> Impor Excel</Button>
          <Button onClick={() => setTulis({})}><Plus className="h-4 w-4" aria-hidden="true" /> Tulis soal</Button>
        </div>} />
      <Notice text={notice} onClose={() => setNotice('')} />
      <div className="flex flex-wrap gap-2.5">
        <SearchBar value={cari} onChange={(v) => { setCari(v); setPage(1); }} placeholder="Cari pertanyaan atau kode..." label="Cari soal TKA" />
        <FilterSelect label="Status" value={status} onChange={(v) => { setStatus(v); setPage(1); }} options={[{ value: '', label: 'Semua' }, ...['DRAFT', 'DIVALIDASI', 'DITINJAU', 'DISETUJUI', 'DITERBITKAN', 'DITOLAK', 'ARSIP'].map((s) => ({ value: s, label: label(s) }))]} />
      </div>
      {q.isLoading ? <LoadingSkeleton rows={5} /> : q.isError ? <ErrorState message={errorMessage(q.error)} onRetry={() => void q.refetch()} /> : !(q.data?.items ?? []).length ? <EmptyState title="Belum ada soal" description="Klik Tulis soal, atau gunakan Generator Soal AI." /> : (
        <>
          <BulkActions kategori="tka" admin={admin} superadmin={superadmin} terpilih={[...pilih]} filter={{ status_soal: status, search: cari }} onBatal={() => setPilih(new Set())}
            onSelesai={async (m) => { setNotice(m); await qc.invalidateQueries({ queryKey: [uid, 'tka.questions.list'] }); }} />
          <DataTable rows={q.data!.items} columns={kolom} rowKey={(s) => s.soal_id}
            select={{ selected: pilih, onToggle: (id) => setPilih((x) => toggleSatu(id, x)), onToggleAll: (ids) => setPilih((x) => toggleSemua(ids, x)), label: (s) => s.kode_soal }}
            actions={(s) => (
              <div className="flex flex-wrap justify-end gap-2">
                <Button variant="secondary" size="sm" onClick={() => setLihat(s.soal_id)} aria-label={`Lihat ${s.kode_soal}`}><Eye className="h-4 w-4" aria-hidden="true" /></Button>
                {['DRAFT', 'DIVALIDASI', 'DITOLAK'].includes(s.status_soal) && <Button variant="secondary" size="sm" onClick={() => setTulis({ id: s.soal_id })} aria-label={`Ubah ${s.kode_soal}`}><Pencil className="h-4 w-4" aria-hidden="true" /></Button>}
                {aksiTka(s.status_soal, admin, superadmin).map((a) => <Button key={a} size="sm" variant={a === 'reject' || a === 'archive' ? 'secondary' : 'primary'} onClick={() => setAksi({ s, a })} aria-label={`${LABEL[a]} ${s.kode_soal}`}>{ikon(a)} {LABEL[a]}</Button>)}
              </div>
            )}
            card={(s) => <div className="flex flex-col gap-1"><div className="flex items-start justify-between gap-2"><div className="line-clamp-3 font-semibold">{s.pertanyaan_ringkas}</div><StatusBadge tone={ST[s.status_soal] ?? 'neutral'}>{label(s.status_soal)}</StatusBadge></div><div className="text-xs text-ink-muted">{s.kode_soal} · {s.mapel_id} · {s.jenjang_id}</div></div>} />
          <Pagination page={page} pageCount={Math.max(1, Math.ceil(total / 20))} total={total} onPage={setPage} />
        </>
      )}
      <p className="text-xs text-ink-muted">Alur: Draf → Validasi otomatis → Ajukan tinjauan → Disetujui admin → Terbit. Soal hanya bisa diubah saat berstatus Draf, Divalidasi, atau Ditolak.</p>
      <LihatSoalTka id={lihat} onClose={() => setLihat('')} />
      {galatEkspor && <ErrorBox message={galatEkspor} />}
      <ImporBankTkaDialog open={impor} refTka={refTka.data} onClose={() => setImpor(false)} onSelesai={async (m) => { setNotice(m); await qc.invalidateQueries({ queryKey: [uid, 'tka.questions.list'] }); }} />
      <TulisSoalTka open={!!tulis} editId={tulis?.id} onClose={() => setTulis(null)} onSaved={async (m) => { setTulis(null); setNotice(m); await qc.invalidateQueries({ queryKey: [uid, 'tka.questions.list'] }); await qc.invalidateQueries({ queryKey: [uid, 'tka.questions.get'] }); }} />
      <ConfirmationDialog open={!!aksi} title={aksi ? `${LABEL[aksi.a]}?` : ''} confirmLabel={aksi ? LABEL[aksi.a] : ''} tone={aksi?.a === 'reject' || aksi?.a === 'archive' ? 'danger' : undefined}
        reasonLabel={aksi?.a === 'reject' ? 'Catatan penolakan' : aksi?.a === 'review' || aksi?.a === 'approve' ? 'Catatan (opsional)' : undefined} reasonRequired={aksi?.a === 'reject'}
        message={<>{aksi?.s.kode_soal}: {aksi?.s.pertanyaan_ringkas.slice(0, 140)}{aksi?.a === 'publish' && aksi.s.status_soal !== 'DISETUJUI' && <span className="mt-2 block text-[13px] text-ink-muted">Sebagai superadmin, soal berstatus {label(aksi.s.status_soal).toLowerCase()} ini diterbitkan langsung tanpa tahap persetujuan. Sistem tetap memeriksa ulang kisi-kisi dan kunci jawaban.</span>}</>} onClose={() => setAksi(null)}
        onConfirm={async (catatan) => {
          if (!aksi) return;
          if (aksi.a === 'publish' && aksi.s.status_soal !== 'DISETUJUI') {
            // Batch 26b-2: terbit langsung superadmin lewat rute aksi massal (satu soal).
            let h;
            try { h = await massal.proses('tka', { aksi: 'TERBITKAN', cakupan: 'TERPILIH', soal_ids: [aksi.s.soal_id] }); } catch (e) { throw new Error(errorMessage(e)); }
            if (!h.diterbitkan) throw new Error(h.dilewati[0]?.alasan || 'Soal tidak dapat diterbitkan.');
            setAksi(null); setNotice(`${aksi.s.kode_soal} diterbitkan.`);
            await qc.invalidateQueries({ queryKey: [uid, 'tka.questions.list'] });
            return;
          }
          let r: { status_soal?: string; errors?: string[] } | undefined;
          try { r = await call(`tka.questions.${aksi.a}`, { id: aksi.s.soal_id, catatan: catatan || '' }); } catch (e) { throw new Error(errorMessage(e)); }
          const a = aksi.a; setAksi(null);
          setNotice(a === 'validate' ? (r?.status_soal === 'DIVALIDASI' ? 'Soal lolos validasi otomatis.' : `Soal belum lolos validasi: ${(r?.errors ?? []).join(' ')}`) : `${LABEL[a]} berhasil.`);
          await qc.invalidateQueries({ queryKey: [uid, 'tka.questions.list'] });
        }} />
    </div>
  );
}

function LihatSoalTka({ id, onClose }: { id: string; onClose: () => void }) {
  const { user } = useAuth();
  const ref = useNativeDialog(!!id, onClose);
  const q = useQuery({ queryKey: [user?.user_id, 'tka.questions.get', id], queryFn: () => call<Detail>('tka.questions.get', { id }), enabled: !!id, retry: false });
  const d = q.data, s = d?.soal ?? {};
  const hv = d?.soal.hasil_validasi;
  return (
    <dialog ref={ref} aria-label="Detail soal TKA" className={dialogClass.replace('560px', '680px')}>
      {id && (
        <div className="flex max-h-[calc(100vh-24px)] flex-col">
          <header className="flex items-start justify-between gap-3 border-b border-line px-6 py-4"><h2 className="text-lg font-bold">{String(s.kode_soal ?? 'Detail soal')}</h2><Button variant="ghost" size="sm" onClick={onClose}>Tutup</Button></header>
          <div className="flex flex-col gap-3 overflow-y-auto px-6 py-5 text-[14px]">
            {q.isLoading ? <LoadingSkeleton rows={3} /> : q.isError ? <ErrorBox message={errorMessage(q.error)} /> : d && (
              <>
                <div className="flex flex-wrap gap-1.5"><StatusBadge tone={ST[String(s.status_soal)] ?? 'neutral'}>{label(s.status_soal)}</StatusBadge><StatusBadge tone="info">{String(s.bentuk_soal_id || '-')}</StatusBadge><StatusBadge tone="neutral">{label(s.tingkat_kesulitan)}</StatusBadge></div>
                <p className="text-xs text-ink-muted">{String(s.mapel_id)} · {String(s.jenjang_id)} · kisi-kisi {String(s.kisi_kisi_id || '-')} · level {String(s.level_id || '-')}{s.stimulus_id ? ` · bacaan ${String(s.stimulus_id)}` : ''}</p>
                <div className="whitespace-pre-line">{String(s.pertanyaan ?? '')}</div>
                <ul className="flex flex-col gap-1.5">
                  {d.opsi.map((o) => <li key={o.opsi_id} className={`flex items-start gap-2 rounded-input px-2.5 py-1.5 ${o.status_benar ? 'bg-success-bg' : 'border border-line'}`}><b>{o.kode_opsi}.</b><span className="flex-1 whitespace-pre-line">{o.teks_opsi}{o.kategori_opsi ? <span className="ml-1 text-xs font-semibold">[{o.kategori_opsi}]</span> : null}</span>{o.status_benar && <CheckCircle2 className="h-4 w-4 text-success" aria-label="Kunci" />}</li>)}
                </ul>
                {s.pembahasan ? <div className="rounded-input bg-[#F7F8FC] p-3 text-[13px]"><b>Pembahasan:</b> <span className="whitespace-pre-line">{String(s.pembahasan)}</span></div> : null}
                {hv && ((hv.errors ?? []).length > 0 || (hv.warnings ?? []).length > 0) && (
                  <div className="text-[13px]"><b>Hasil validasi:</b>{(hv.errors ?? []).length > 0 && <ul className="list-disc pl-5 text-danger">{hv.errors!.map((e) => <li key={e}>{e}</li>)}</ul>}{(hv.warnings ?? []).length > 0 && <ul className="list-disc pl-5 text-warning">{hv.warnings!.map((e) => <li key={e}>{e}</li>)}</ul>}</div>
                )}
                {d.riwayat.length > 0 && <details className="text-[13px]"><summary className="cursor-pointer font-semibold">Riwayat ({d.riwayat.length})</summary><ul className="mt-1 flex flex-col gap-1">{d.riwayat.map((r, i) => <li key={i}>{formatTanggal(r.tanggal ?? r.waktu)} · {label(r.aksi)} {r.status_dari ? `${r.status_dari} → ${r.status_ke}` : ''}{r.catatan ? ` · ${r.catatan}` : ''}</li>)}</ul></details>}
              </>
            )}
          </div>
        </div>
      )}
    </dialog>
  );
}

/* ================= Paket TKA ================= */
type PaketTka = { paket_id: string; kode_paket: string; nama_paket: string; jenjang_id: string; mapel_id: string; jenis_paket: string; jumlah_soal: number; durasi_menit: number; tanggal_mulai: string; tanggal_selesai: string; status_paket: string; jenis_akses: string };
type DetailPaket = { paket: PaketTka; deskripsi?: string; acak_soal: boolean; acak_opsi: boolean; tampilkan_pembahasan: boolean; soal: { soal_id: string; nomor_soal: number; bobot_nilai: number; kode_soal: string; pertanyaan: string; status_soal: string }[]; akses: { tipe_akses: string; target_id: string }[]; validasi: { ok: boolean; errors: string[]; warnings: string[] } };
const LABEL_PK: Record<string, string> = { publish: 'Terbitkan', close: 'Tutup ujian', archive: 'Arsipkan' };
export function TkaPackagePage() {
  const { user } = useAuth();
  const uid = user?.user_id ?? 'anon';
  const admin = user?.role === 'SUPERADMIN' || user?.role === 'ADMIN';
  const qc = useQueryClient();
  const [status, setStatus] = useState('');
  const q = useQuery({ queryKey: [uid, 'tka.packages.list', status], queryFn: () => call<{ items: PaketTka[]; total: number }>('tka.packages.list', { status_paket: status, limit: 50 }) });
  const [lihat, setLihat] = useState('');
  const [aksi, setAksi] = useState<{ p: PaketTka; a: 'publish' | 'close' | 'archive' } | null>(null);
  const [notice, setNotice] = useState('');
  const [form, setForm] = useState<{ id?: string } | null>(null);
  const kolom: Column<PaketTka>[] = [
    { key: 'nama', header: 'Paket', cell: (p) => <div><div className="font-semibold">{p.nama_paket}</div><div className="text-xs text-ink-muted">{p.kode_paket} · {label(p.jenis_paket)} · {p.mapel_id} · {p.jenjang_id}</div></div> },
    { key: 'isi', header: 'Isi', cell: (p) => <span className="text-[13px]">{p.jumlah_soal} soal · {p.durasi_menit} menit · akses {label(p.jenis_akses).toLowerCase()}</span> },
    { key: 'jadwal', header: 'Jadwal', cell: (p) => <span className="text-[13px]">{p.tanggal_mulai ? formatTanggal(p.tanggal_mulai) : '-'} – {p.tanggal_selesai ? formatTanggal(p.tanggal_selesai) : '-'}</span> },
    { key: 'st', header: 'Status', cell: (p) => <StatusBadge tone={ST[p.status_paket] ?? 'neutral'}>{label(p.status_paket)}</StatusBadge> },
  ];
  return (
    <div className="flex flex-col gap-5">
      <Judul title="Paket Simulasi TKA" sub={q.data ? `${q.data.total} paket` : 'Memuat data...'} action={<Button onClick={() => setForm({})}><Plus className="h-4 w-4" aria-hidden="true" /> Buat paket</Button>} />
      <Notice text={notice} onClose={() => setNotice('')} />
      <FilterSelect label="Status" value={status} onChange={setStatus} options={[{ value: '', label: 'Semua' }, ...['DRAFT', 'DITERBITKAN', 'DITUTUP', 'ARSIP'].map((s) => ({ value: s, label: label(s) }))]} />
      {q.isLoading ? <LoadingSkeleton rows={4} /> : q.isError ? <ErrorState message={errorMessage(q.error)} onRetry={() => void q.refetch()} /> : !(q.data?.items ?? []).length ? <EmptyState title="Belum ada paket TKA" description="Klik Buat paket lalu pilih soal yang sudah terbit." /> : (
        <DataTable rows={q.data!.items} columns={kolom} rowKey={(p) => p.paket_id}
          actions={(p) => (
            <div className="flex flex-wrap justify-end gap-2">
              <Button variant="secondary" size="sm" onClick={() => setLihat(p.paket_id)} aria-label={`Lihat ${p.nama_paket}`}><Eye className="h-4 w-4" aria-hidden="true" /></Button>
              {p.status_paket === 'DRAFT' && <Button variant="secondary" size="sm" onClick={() => setForm({ id: p.paket_id })} aria-label={`Ubah ${p.nama_paket}`}><Pencil className="h-4 w-4" aria-hidden="true" /></Button>}
              {admin && p.status_paket === 'DRAFT' && <Button size="sm" onClick={() => setAksi({ p, a: 'publish' })} aria-label={`Terbitkan ${p.nama_paket}`}><Upload className="h-4 w-4" aria-hidden="true" /> Terbitkan</Button>}
              {p.status_paket === 'DITERBITKAN' && <Button variant="secondary" size="sm" onClick={() => setAksi({ p, a: 'close' })} aria-label={`Tutup ${p.nama_paket}`}><Lock className="h-4 w-4" aria-hidden="true" /> Tutup</Button>}
              {(p.status_paket === 'DRAFT' || p.status_paket === 'DITUTUP') && <Button variant="secondary" size="sm" onClick={() => setAksi({ p, a: 'archive' })} aria-label={`Arsipkan ${p.nama_paket}`}><Archive className="h-4 w-4" aria-hidden="true" /></Button>}
            </div>
          )}
          card={(p) => <div className="flex flex-col gap-1"><div className="flex items-start justify-between gap-2"><div className="font-bold">{p.nama_paket}</div><StatusBadge tone={ST[p.status_paket] ?? 'neutral'}>{label(p.status_paket)}</StatusBadge></div><div className="text-xs text-ink-muted">{p.kode_paket} · {p.jumlah_soal} soal · {p.durasi_menit} menit</div></div>} />
      )}
      <DetailPaketTka id={lihat} onClose={() => setLihat('')} />
      <PaketTkaForm open={!!form} editId={form?.id} onClose={() => setForm(null)} onSaved={async (m) => { setForm(null); setNotice(m); await qc.invalidateQueries({ queryKey: [uid, 'tka.packages.list'] }); await qc.invalidateQueries({ queryKey: [uid, 'tka.packages.get'] }); }} />
      <ConfirmationDialog open={!!aksi} title={aksi ? `${LABEL_PK[aksi.a]}?` : ''} confirmLabel={aksi ? LABEL_PK[aksi.a]! : ''} tone={aksi?.a === 'archive' ? 'danger' : undefined} onClose={() => setAksi(null)}
        message={<><b>{aksi?.p.nama_paket}</b>{aksi?.a === 'publish' ? ': siswa yang berhak bisa mulai mengerjakan sesuai jadwal.' : aksi?.a === 'close' ? ': siswa tidak bisa memulai ujian baru.' : ': paket disimpan sebagai arsip.'}</>}
        onConfirm={async () => { if (!aksi) return; try { await call(`tka.packages.${aksi.a}`, { id: aksi.p.paket_id }); } catch (e) { throw new Error(errorMessage(e)); } const a = aksi.a; setAksi(null); setNotice(`${LABEL_PK[a]} berhasil.`); await qc.invalidateQueries({ queryKey: [uid, 'tka.packages.list'] }); }} />
    </div>
  );
}
function DetailPaketTka({ id, onClose }: { id: string; onClose: () => void }) {
  const { user } = useAuth();
  const ref = useNativeDialog(!!id, onClose);
  const q = useQuery({ queryKey: [user?.user_id, 'tka.packages.get', id], queryFn: () => call<DetailPaket>('tka.packages.get', { id }), enabled: !!id, retry: false });
  const d = q.data;
  return (
    <dialog ref={ref} aria-label="Detail paket TKA" className={dialogClass.replace('560px', '680px')}>
      {id && (
        <div className="flex max-h-[calc(100vh-24px)] flex-col">
          <header className="flex items-start justify-between gap-3 border-b border-line px-6 py-4"><h2 className="text-lg font-bold">{d?.paket.nama_paket ?? 'Detail paket'}</h2><Button variant="ghost" size="sm" onClick={onClose}>Tutup</Button></header>
          <div className="flex flex-col gap-3 overflow-y-auto px-6 py-5 text-[14px]">
            {q.isLoading ? <LoadingSkeleton rows={3} /> : q.isError ? <ErrorBox message={errorMessage(q.error)} /> : d && (
              <>
                <p className="text-xs text-ink-muted">{d.paket.kode_paket} · {d.paket.jumlah_soal} soal · {d.paket.durasi_menit} menit · acak soal {d.acak_soal ? 'ya' : 'tidak'} · acak opsi {d.acak_opsi ? 'ya' : 'tidak'} · pembahasan {d.tampilkan_pembahasan ? 'ditampilkan' : 'disembunyikan'}</p>
                <div className={`rounded-input px-3 py-2 text-[13px] ${d.validasi.ok ? 'bg-success-bg text-success' : 'bg-danger-bg text-danger'}`}>{d.validasi.ok ? 'Lolos validasi paket.' : `Belum lolos validasi: ${d.validasi.errors.join(' ')}`}{d.validasi.warnings.length ? <span className="block text-warning">{d.validasi.warnings.join(' ')}</span> : null}</div>
                <p className="text-[13px]"><b>Akses:</b> {d.paket.jenis_akses === 'TERBATAS' ? d.akses.map((a) => `${label(a.tipe_akses).toLowerCase()} ${a.target_id}`).join(', ') || '-' : 'semua siswa sesuai jenjang'}</p>
                <ol className="flex flex-col gap-1.5">{d.soal.map((s) => <li key={s.soal_id} className="flex items-start gap-2 rounded-input border border-line p-2 text-[13px]"><b className="w-6 shrink-0">{s.nomor_soal}.</b><span className="flex-1"><span className="line-clamp-2">{s.pertanyaan}</span><span className="text-xs text-ink-muted">{s.kode_soal} · bobot {s.bobot_nilai}</span></span><StatusBadge tone={ST[s.status_soal] ?? 'neutral'}>{label(s.status_soal)}</StatusBadge></li>)}</ol>
              </>
            )}
          </div>
        </div>
      )}
    </dialog>
  );
}

/* ================= Ujian & Hasil TKA ================= */
type SesiTka = { sesi_id: string; paket_id: string; kode_paket: string; nama_paket: string; siswa_id: string; status_sesi: string; ulang_ke: number; waktu_mulai: string; waktu_selesai: string; cara_selesai: string; skor: number | null; jumlah_benar: number | null; jumlah_salah: number | null; jumlah_kosong: number | null };
/**
 * Sesi & hasil TKA. mode 'sesi' = semua sesi peserta (Penjadwalan & Sesi Ujian),
 * mode 'hasil' = hanya sesi SELESAI (Hasil & Analisis TKA). Datanya sama: tka.sessions.list.
 */
export function TkaMonitorPage({ mode = 'sesi' }: { mode?: 'sesi' | 'hasil' }) {
  const { user, can } = useAuth();
  const uid = user?.user_id ?? 'anon';
  const admin = user?.role === 'SUPERADMIN' || user?.role === 'ADMIN';
  const qc = useQueryClient();
  const hasilSaja = mode === 'hasil';
  const [statusPilih, setStatus] = useState('');
  const status = hasilSaja ? 'SELESAI' : statusPilih;
  const [paket, setPaket] = useState('');
  const [page, setPage] = useState(1);
  const f = { status_sesi: status, paket_id: paket, page, limit: 50 };
  const q = useQuery({ queryKey: [uid, 'tka.sessions.list', f], queryFn: () => call<{ items: SesiTka[]; total: number }>('tka.sessions.list', f) });
  const pk = useQuery({ queryKey: [uid, 'tka.packages.list', ''], queryFn: () => call<{ items: PaketTka[] }>('tka.packages.list', { limit: 50 }), retry: false });
  const sis = useQuery({ queryKey: [uid, 'students.list'], queryFn: async () => (await call<{ siswa_id: string; nama_lengkap: string }[]>('students.list')) ?? [], enabled: can('SISWA'), retry: false });
  const nama = (id: string) => (Array.isArray(sis.data) ? sis.data : []).find((s) => s.siswa_id === id)?.nama_lengkap ?? id;
  const [ulang, setUlang] = useState<SesiTka | null>(null);
  const [notice, setNotice] = useState('');
  const items = q.data?.items ?? [];
  const selesai = items.filter((x) => x.status_sesi === 'SELESAI' && x.skor !== null);
  const rata = selesai.length ? Math.round((selesai.reduce((s, x) => s + Number(x.skor), 0) / selesai.length) * 10) / 10 : null;
  const kolom: Column<SesiTka>[] = [
    { key: 'siswa', header: 'Siswa', cell: (s) => <div><div className="font-semibold">{nama(s.siswa_id)}</div><div className="text-xs text-ink-muted">{s.nama_paket}{s.ulang_ke > 1 ? ` · ulang ke-${s.ulang_ke}` : ''}</div></div> },
    { key: 'waktu', header: 'Waktu', cell: (s) => <span className="text-[13px]">{s.waktu_mulai ? new Date(s.waktu_mulai).toLocaleString('id-ID', { timeZone: 'Asia/Jakarta', day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }) : '-'}{s.cara_selesai ? <span className="block text-xs text-ink-muted">{s.cara_selesai === 'WAKTU_HABIS' ? 'waktu habis' : 'dikumpulkan'}</span> : null}</span> },
    { key: 'skor', header: 'Skor', cell: (s) => <span className="text-[13px]">{s.skor !== null ? <b>{s.skor}</b> : '-'}{s.jumlah_benar !== null ? <span className="block text-xs text-ink-muted">B{s.jumlah_benar}/S{s.jumlah_salah}/K{s.jumlah_kosong}</span> : null}</span> },
    { key: 'st', header: 'Status', cell: (s) => <StatusBadge tone={ST[s.status_sesi] ?? 'neutral'}>{label(s.status_sesi)}</StatusBadge> },
  ];
  return (
    <div className="flex flex-col gap-5">
      <Judul title={hasilSaja ? 'Hasil & Analisis TKA' : 'Sesi peserta'} sub={q.data ? `${q.data.total} sesi${hasilSaja ? ' selesai' : ''}${rata !== null ? ` · rata-rata skor halaman ini ${rata}` : ''}` : 'Memuat data...'} />
      {hasilSaja && <p className="text-[13px] text-ink-muted">Analisis butir soal, pembahasan, dan ekspor laporan TKA menyusul pada tahap berikutnya.</p>}
      <Notice text={notice} onClose={() => setNotice('')} />
      <div className="flex flex-wrap gap-2.5">
        <FilterSelect label="Paket" value={paket} onChange={(v) => { setPaket(v); setPage(1); }} options={[{ value: '', label: 'Semua' }, ...(pk.data?.items ?? []).map((p) => ({ value: p.paket_id, label: p.nama_paket }))]} />
        {!hasilSaja && <FilterSelect label="Status" value={statusPilih} onChange={(v) => { setStatus(v); setPage(1); }} options={[{ value: '', label: 'Semua' }, { value: 'MULAI', label: 'Sedang mengerjakan' }, { value: 'SELESAI', label: 'Selesai' }, { value: 'DIBATALKAN', label: 'Dibatalkan' }]} />}
      </div>
      {q.isLoading ? <LoadingSkeleton rows={5} /> : q.isError ? <ErrorState message={errorMessage(q.error)} onRetry={() => void q.refetch()} /> : !items.length ? <EmptyState title={hasilSaja ? 'Belum ada hasil' : 'Belum ada sesi ujian'} description={hasilSaja ? 'Hasil muncul setelah siswa menyelesaikan paket TKA.' : 'Sesi muncul setelah siswa mulai mengerjakan paket TKA.'} /> : (
        <>
          <DataTable rows={items} columns={kolom} rowKey={(s) => s.sesi_id}
            actions={(s) => admin && (s.status_sesi === 'SELESAI' || s.status_sesi === 'MULAI') ? <Button variant="secondary" size="sm" onClick={() => setUlang(s)} aria-label={`Buka pengulangan ${nama(s.siswa_id)}`}><RotateCcw className="h-4 w-4" aria-hidden="true" /> Izinkan ulang</Button> : null}
            card={(s) => <div className="flex flex-col gap-1"><div className="flex items-start justify-between gap-2"><div className="font-bold">{nama(s.siswa_id)}</div><StatusBadge tone={ST[s.status_sesi] ?? 'neutral'}>{label(s.status_sesi)}</StatusBadge></div><div className="text-xs text-ink-muted">{s.nama_paket} · skor {s.skor ?? '-'}</div></div>} />
          <Pagination page={page} pageCount={Math.max(1, Math.ceil((q.data?.total ?? 0) / 50))} total={q.data?.total ?? 0} onPage={setPage} />
        </>
      )}
      <ConfirmationDialog open={!!ulang} title="Izinkan siswa mengulang?" tone="danger" confirmLabel="Izinkan ulang" reasonLabel="Alasan (minimal 5 karakter)" reasonRequired onClose={() => setUlang(null)}
        message={<>Sesi <b>{ulang ? nama(ulang.siswa_id) : ''}</b> pada {ulang?.nama_paket} akan <b>dibatalkan</b> agar siswa dapat memulai ulang. Skor sesi ini tidak dihitung lagi.</>}
        onConfirm={async (alasan) => { if (!ulang) return; if (alasan.trim().length < 5) throw new Error('Alasan minimal 5 karakter.'); try { await call('tka.sessions.reopen', { id: ulang.sesi_id, alasan: alasan.trim() }); } catch (e) { throw new Error(errorMessage(e)); } setUlang(null); setNotice('Sesi dibatalkan; siswa dapat memulai ulang.'); await qc.invalidateQueries({ queryKey: [uid, 'tka.sessions.list'] }); }} />
    </div>
  );
}

/* ================= Jadwal ujian TKA (Batch 26a) ================= */
const JAM = 3600000, HARI = 24 * JAM;
/** Batas akhir jendela: tanggal tanpa jam (tengah malam WIB) berarti sampai akhir hari, sama dengan TkaUjian.gs. */
export function akhirJendelaTka(v: string): number | null {
  if (!v) return null;
  const s = /^\d{4}-\d{2}-\d{2}$/.test(v) ? `${v}T00:00:00+07:00` : v;
  const ms = Date.parse(s);
  if (Number.isNaN(ms)) return null;
  return (ms + 7 * JAM) % HARI === 0 ? ms + HARI - 1 : ms;
}
export type StatusJadwal = 'DRAFT' | 'TERJADWAL' | 'AKTIF' | 'LEWAT' | 'DITUTUP' | 'ARSIP';
/** Status tampilan jadwal paket TKA. Hanya perkiraan dari jam perangkat; backend memakai waktu server. */
export function statusJadwalTka(p: { status_paket: string; tanggal_mulai?: string; tanggal_selesai?: string }, nowMs: number): StatusJadwal {
  const st = String(p.status_paket || '').toUpperCase();
  if (st === 'ARSIP') return 'ARSIP';
  if (st === 'DITUTUP') return 'DITUTUP';
  if (st !== 'DITERBITKAN') return 'DRAFT';
  const mulai = p.tanggal_mulai ? Date.parse(/^\d{4}-\d{2}-\d{2}$/.test(p.tanggal_mulai) ? `${p.tanggal_mulai}T00:00:00+07:00` : p.tanggal_mulai) : NaN;
  if (!Number.isNaN(mulai) && nowMs < mulai) return 'TERJADWAL';
  const akhir = akhirJendelaTka(p.tanggal_selesai ?? '');
  if (akhir !== null && nowMs > akhir) return 'LEWAT';
  return 'AKTIF';
}
const LABEL_JADWAL: Record<StatusJadwal, string> = { DRAFT: 'Draft', TERJADWAL: 'Terjadwal', AKTIF: 'Berlangsung', LEWAT: 'Lewat jadwal', DITUTUP: 'Ditutup', ARSIP: 'Diarsipkan' };
const TONE_JADWAL: Record<StatusJadwal, 'neutral' | 'info' | 'success' | 'warning' | 'danger'> = { DRAFT: 'neutral', TERJADWAL: 'info', AKTIF: 'success', LEWAT: 'warning', DITUTUP: 'neutral', ARSIP: 'neutral' };
const waktuWib = (v: string) => { const ms = Date.parse(/^\d{4}-\d{2}-\d{2}$/.test(v) ? `${v}T00:00:00+07:00` : v); return Number.isNaN(ms) ? '-' : new Date(ms).toLocaleString('id-ID', { timeZone: 'Asia/Jakarta', day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }); };

export function TkaJadwalPanel() {
  const { user } = useAuth();
  const uid = user?.user_id ?? 'anon';
  const q = useQuery({ queryKey: [uid, 'tka.packages.list', 'jadwal'], queryFn: () => call<{ items: PaketTka[]; total: number }>('tka.packages.list', { limit: 50 }) });
  const now = Date.now();
  const items = (q.data?.items ?? []).filter((p) => p.status_paket !== 'ARSIP')
    .map((p) => ({ ...p, jd: statusJadwalTka(p, now) }))
    .sort((a, b) => (Date.parse(a.tanggal_mulai || '') || 0) - (Date.parse(b.tanggal_mulai || '') || 0));
  const kolom: Column<(typeof items)[number]>[] = [
    { key: 'nama', header: 'Paket', cell: (p) => <div><div className="font-semibold">{p.nama_paket}</div><div className="text-xs text-ink-muted">{p.kode_paket} · {p.jumlah_soal} soal · {p.durasi_menit} menit</div></div> },
    { key: 'mulai', header: 'Mulai', cell: (p) => <span className="text-[13px]">{p.tanggal_mulai ? waktuWib(p.tanggal_mulai) : 'Tanpa batas'}</span> },
    { key: 'akhir', header: 'Berakhir', cell: (p) => <span className="text-[13px]">{p.tanggal_selesai ? waktuWib(p.tanggal_selesai) : 'Tanpa batas'}</span> },
    { key: 'akses', header: 'Peserta', cell: (p) => <span className="text-[13px]">{p.jenis_akses === 'TERBATAS' ? 'Kelas/siswa tertentu' : 'Semua siswa'}</span> },
    { key: 'st', header: 'Status', cell: (p) => <StatusBadge tone={TONE_JADWAL[p.jd]}>{LABEL_JADWAL[p.jd]}</StatusBadge> },
  ];
  return (
    <div className="flex flex-col gap-4">
      <Judul title="Jadwal ujian" sub="Jadwal diatur di Paket Simulasi TKA (tombol Ubah). Siswa hanya bisa mulai pada paket berstatus Diterbitkan dalam rentang jadwal." />
      {q.isLoading ? <LoadingSkeleton rows={4} /> : q.isError ? <ErrorState message={errorMessage(q.error)} onRetry={() => void q.refetch()} /> : !items.length ? <EmptyState title="Belum ada paket TKA" description="Buat paket di menu Paket Simulasi TKA." /> : (
        <DataTable rows={items} columns={kolom} rowKey={(p) => p.paket_id}
          card={(p) => <div className="flex flex-col gap-1"><div className="flex items-start justify-between gap-2"><div className="font-bold">{p.nama_paket}</div><StatusBadge tone={TONE_JADWAL[p.jd]}>{LABEL_JADWAL[p.jd]}</StatusBadge></div><div className="text-xs text-ink-muted">{p.tanggal_mulai ? waktuWib(p.tanggal_mulai) : 'Tanpa batas'} – {p.tanggal_selesai ? waktuWib(p.tanggal_selesai) : 'Tanpa batas'}</div></div>} />
      )}
      <p className="text-xs text-ink-muted">Status di tabel ini mengikuti jam perangkat Anda. Saat siswa mulai ujian, server memakai waktu server sebagai acuan.</p>
    </div>
  );
}
