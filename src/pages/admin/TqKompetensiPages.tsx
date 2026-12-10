import { useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Archive, BadgeCheck, BarChart3, CheckCircle2, Eye, Lock, Pencil, Plus, Send, Trash2, Unlock } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { Button, Card, Field, Input, StatusBadge } from '@/components/ui';
import { ConfirmationDialog, ErrorBox, FormModal, dialogClass, useNativeDialog } from '@/components/shared/Dialogs';
import { DataTable, FilterSelect, SearchBar, type Column } from '@/components/tables/ListTools';
import { EmptyState, ErrorState, LoadingSkeleton } from '@/components/shared/States';
import { errorMessage } from '@/services/apiClient';
import { teacherCrud } from '@/services/teacherService';
import { KOMPETENSI, LABEL_KOMPETENSI, tqFormat } from '@/services/tqFormatService';
import {
  bandingKomposisi, BENTUK_KOMP, dariInputWaktu, KATEGORI_JAWAB, keInputWaktu, KESULITAN_KOMP, LABEL_BENTUK, soalKeApi, STATUS_PAKET, STATUS_SOAL, tqKomp,
  validasiPaketKomp, validasiSoalKomp, type PaketKompInput, type PaketKompRingkas, type SoalKompInput, type SoalKompRingkas, type Validasi,
} from '@/services/tqKompService';
import { formatTanggal } from '@/utils/format';

/** Tes Kompetensi Guru (Batch 22b): bank soal + paket & jadwal + hasil. Menu: Kualitas Guru. Hanya SUPERADMIN/ADMIN. */
const sel = 'h-12 w-full rounded-input border border-line-strong bg-surface px-3 text-[15px]';
const area = 'w-full rounded-input border border-line-strong px-3 py-2 text-[15px] focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20';
const lbl = (s: string) => s.charAt(0) + s.slice(1).toLowerCase().replace(/_/g, ' ');
const waktu = (v?: string) => (v ? `${formatTanggal(v)} ${new Date(v).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Jakarta' })}` : '-');
function Pesan({ p, onTutup }: { p: { ok?: boolean; teks: string }; onTutup: () => void }) {
  if (!p.teks) return null;
  return p.ok ? <div role="status" className="flex items-start justify-between gap-3 rounded-card bg-success-bg px-4 py-3 text-sm font-semibold text-success"><span>{p.teks}</span><button type="button" className="text-xs underline" onClick={onTutup}>Tutup</button></div> : <ErrorBox message={p.teks} />;
}
const ringkasValidasi = (v?: Partial<Validasi>) => [...(v?.errors ?? []).map((e) => `✗ ${e.pesan}`), ...(v?.warnings ?? []).map((w) => `! ${w.pesan}`)].join(' ');
function Khusus() { return <EmptyState title="Khusus Superadmin dan Admin" />; }

/* =================== BANK SOAL KOMPETENSI =================== */
const SOAL_KOSONG: SoalKompInput = { kompetensi: 'PEDAGOGIK', bidang: '', materi: '', bentuk: 'PG', tingkat_kesulitan: 'SEDANG', bobot_nilai: 1, pertanyaan: '', pembahasan: '', opsi: [0, 1, 2, 3].map(() => ({ teks_opsi: '', status_benar: false })) };

export function CompQuestionBankPage() {
  const { user } = useAuth();
  const uid = user?.user_id ?? 'anon';
  const qc = useQueryClient();
  const [f, setF] = useState({ kompetensi: '', status_soal: '', search: '' });
  const q = useQuery({ queryKey: [uid, 'tq.comp.questions.list', f], queryFn: () => tqKomp.soalList(f), retry: false, enabled: user?.role === 'SUPERADMIN' || user?.role === 'ADMIN' });
  const [pesan, setPesan] = useState<{ ok?: boolean; teks: string }>({ teks: '' });
  const [form, setForm] = useState<SoalKompInput | null>(null);
  const [editId, setEditId] = useState('');
  const [aksi, setAksi] = useState<{ a: 'publish' | 'archive' | 'review'; s: SoalKompRingkas } | null>(null);
  const [lihat, setLihat] = useState('');
  if (user?.role !== 'SUPERADMIN' && user?.role !== 'ADMIN') return <Khusus />;
  const segarkan = async (t: string) => { setPesan({ ok: true, teks: t }); await qc.invalidateQueries({ queryKey: [uid, 'tq.comp.questions.list'] }); };

  async function buka(s?: SoalKompRingkas) {
    setPesan({ teks: '' });
    if (!s) { setEditId(''); setForm({ ...SOAL_KOSONG, opsi: SOAL_KOSONG.opsi.map((o) => ({ ...o })) }); return; }
    try {
      const d = await tqKomp.soalGet(s.soal_id);
      setEditId(s.soal_id);
      setForm({ kompetensi: String(d.soal.kompetensi), bidang: d.soal.bidang ?? '', materi: d.soal.materi ?? '', bentuk: d.soal.bentuk || 'PG', tingkat_kesulitan: d.soal.tingkat_kesulitan || '', bobot_nilai: Number(d.soal.bobot_nilai) || 1, pertanyaan: String(d.soal.pertanyaan ?? ''), pembahasan: d.soal.pembahasan ?? '',
        opsi: d.opsi.map((o) => ({ teks_opsi: o.teks_opsi, status_benar: !!o.status_benar, kategori_opsi: o.kategori_opsi ?? '', pembahasan_opsi: o.pembahasan_opsi ?? '' })) });
    } catch (e) { setPesan({ teks: errorMessage(e) }); }
  }
  async function simpan() {
    if (!form) return;
    const v = validasiSoalKomp(form); if (v) throw new Error(v);
    try {
      const r = editId ? await tqKomp.soalUbah(editId, soalKeApi(form)) : (await tqKomp.soalBuat(soalKeApi(form))).hasil[0]!;
      setForm(null);
      await segarkan(`${editId ? 'Soal diperbarui' : `Soal ${('kode_soal' in r && r.kode_soal) || ''} dibuat`} (${lbl(r.status_soal)}). ${r.status_soal === 'DIVALIDASI' ? 'Siap diterbitkan.' : ringkasValidasi(r)}`);
    } catch (e) { throw new Error(errorMessage(e)); }
  }
  const setO = (i: number, p: Partial<SoalKompInput['opsi'][number]>) => form && setForm({ ...form, opsi: form.opsi.map((o, j) => (j === i ? { ...o, ...p } : p.status_benar && form.bentuk === 'PG' ? { ...o, status_benar: false } : o)) });

  const kolom: Column<SoalKompRingkas>[] = [
    { key: 'p', header: 'Soal', cell: (s) => <div><div className="line-clamp-2 text-[14px] font-semibold">{s.pertanyaan}</div><div className="text-xs text-ink-muted">{s.kode_soal} · {LABEL_KOMPETENSI[s.kompetensi] ?? s.kompetensi}{s.bidang ? ` · ${s.bidang}` : ''} · {s.materi}</div></div> },
    { key: 'b', header: 'Bentuk', cell: (s) => <span className="text-[13px]">{LABEL_BENTUK[s.bentuk] ?? s.bentuk}</span> },
    { key: 's', header: 'Status', cell: (s) => <StatusBadge tone={STATUS_SOAL[s.status_soal] ?? 'neutral'}>{lbl(s.status_soal)}</StatusBadge> },
  ];
  const tindakan = (s: SoalKompRingkas) => (
    <div className="flex flex-wrap justify-end gap-1.5">
      <Button variant="ghost" size="sm" onClick={() => setLihat(s.soal_id)} aria-label={`Lihat soal ${s.kode_soal}`}><Eye className="h-4 w-4" aria-hidden="true" /></Button>
      {['DRAFT', 'DIVALIDASI'].includes(s.status_soal) && <Button variant="secondary" size="sm" onClick={() => void buka(s)} aria-label={`Ubah soal ${s.kode_soal}`}><Pencil className="h-4 w-4" aria-hidden="true" /> Ubah</Button>}
      {s.status_soal === 'DRAFT' && <Button variant="secondary" size="sm" onClick={() => setAksi({ a: 'review', s })} aria-label={`Tinjau soal ${s.kode_soal}`}><CheckCircle2 className="h-4 w-4" aria-hidden="true" /> Tinjau</Button>}
      {s.status_soal === 'DIVALIDASI' && <Button size="sm" onClick={() => setAksi({ a: 'publish', s })} aria-label={`Terbitkan soal ${s.kode_soal}`}><Send className="h-4 w-4" aria-hidden="true" /> Terbitkan</Button>}
      {s.status_soal !== 'ARSIP' && <Button variant="ghost" size="sm" onClick={() => setAksi({ a: 'archive', s })} aria-label={`Arsipkan soal ${s.kode_soal}`}><Archive className="h-4 w-4" aria-hidden="true" /></Button>}
    </div>
  );
  const AKSI = { publish: ['Terbitkan soal?', 'Soal siap dipakai dalam paket tes.', 'Terbitkan'], archive: ['Arsipkan soal?', 'Soal tidak bisa dipakai lagi di paket baru. Soal yang dipakai paket DRAFT/terbit tidak bisa diarsipkan.', 'Arsipkan'], review: ['Tandai sudah ditinjau?', 'Soal (mis. buatan AI) sudah Anda periksa isinya; status menjadi DIVALIDASI bila lolos validasi.', 'Tandai ditinjau'] } as const;

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div><h1 className="text-2xl font-extrabold">Bank Soal Kompetensi Guru</h1><p className="text-sm text-ink-muted">{q.data ? `${q.data.total} soal` : 'Soal tes pedagogik, profesional, kepribadian, dan sosial'}</p></div>
        <Button onClick={() => void buka()}><Plus className="h-4 w-4" aria-hidden="true" /> Tulis soal</Button>
      </div>
      <Pesan p={pesan} onTutup={() => setPesan({ teks: '' })} />
      <div className="grid gap-3 min-[700px]:grid-cols-[1fr_200px_200px]">
        <SearchBar value={f.search} onChange={(v) => setF({ ...f, search: v })} placeholder="Cari pertanyaan, kode, atau materi..." label="Cari soal" />
        <FilterSelect label="Kompetensi" value={f.kompetensi} onChange={(v) => setF({ ...f, kompetensi: v })} options={[{ value: '', label: 'Semua' }, ...KOMPETENSI.map((k) => ({ value: k, label: LABEL_KOMPETENSI[k]! }))]} />
        <FilterSelect label="Status" value={f.status_soal} onChange={(v) => setF({ ...f, status_soal: v })} options={[{ value: '', label: 'Semua' }, ...Object.keys(STATUS_SOAL).map((s) => ({ value: s, label: lbl(s) }))]} />
      </div>
      {q.isLoading ? <LoadingSkeleton rows={5} /> : q.isError ? <ErrorState message={errorMessage(q.error)} onRetry={() => void q.refetch()} /> : !q.data?.items.length ? <EmptyState title="Belum ada soal" description="Klik Tulis soal untuk membuat soal tes kompetensi pertama." /> : (
        <>
          <DataTable rows={q.data.items} columns={kolom} rowKey={(s) => s.soal_id} actions={tindakan} />
          {q.data.total > q.data.items.length && <p className="text-xs text-ink-muted">Menampilkan 50 soal pertama dari {q.data.total}. Persempit dengan filter atau pencarian.</p>}
        </>
      )}
      <p className="text-xs text-ink-muted">Alur: Draf → (lolos validasi) Divalidasi → Terbitkan → bisa dipakai di Paket & Jadwal Tes. Soal buatan AI tetap Draf sampai ditinjau.</p>

      <FormModal open={!!form} title={editId ? 'Ubah soal kompetensi' : 'Tulis soal kompetensi'} onClose={() => setForm(null)} onSubmit={simpan}>
        {form && (
          <>
            <div className="grid gap-4 min-[600px]:grid-cols-3">
              <Field label="Kompetensi *">{(id) => <select id={id} className={sel} value={form.kompetensi} onChange={(e) => setForm({ ...form, kompetensi: e.target.value })}>{KOMPETENSI.map((k) => <option key={k} value={k}>{LABEL_KOMPETENSI[k]}</option>)}</select>}</Field>
              <Field label={form.kompetensi === 'PROFESIONAL' ? 'Bidang *' : 'Bidang'} hint="Mis. Matematika, Bahasa Inggris">{(id) => <Input id={id} value={form.bidang} maxLength={60} onChange={(e) => setForm({ ...form, bidang: e.target.value })} />}</Field>
              <Field label="Materi *" hint="Dasar analisis penguasaan">{(id) => <Input id={id} value={form.materi} maxLength={100} onChange={(e) => setForm({ ...form, materi: e.target.value })} />}</Field>
              <Field label="Bentuk soal">{(id) => <select id={id} className={sel} value={form.bentuk} onChange={(e) => setForm({ ...form, bentuk: e.target.value, opsi: form.opsi.map((o) => ({ ...o, status_benar: false, kategori_opsi: '' })) })}>{BENTUK_KOMP.map((b) => <option key={b} value={b}>{LABEL_BENTUK[b]}</option>)}</select>}</Field>
              <Field label="Kesulitan">{(id) => <select id={id} className={sel} value={form.tingkat_kesulitan} onChange={(e) => setForm({ ...form, tingkat_kesulitan: e.target.value })}><option value="">-</option>{KESULITAN_KOMP.map((k) => <option key={k} value={k}>{lbl(k)}</option>)}</select>}</Field>
              <Field label="Bobot">{(id) => <Input id={id} inputMode="decimal" value={String(form.bobot_nilai)} onChange={(e) => setForm({ ...form, bobot_nilai: e.target.value === '' ? '' : Number(e.target.value) })} />}</Field>
            </div>
            <Field label="Pertanyaan *">{(id) => <textarea id={id} rows={4} maxLength={1500} className={area} value={form.pertanyaan} onChange={(e) => setForm({ ...form, pertanyaan: e.target.value })} />}</Field>
            <fieldset className="flex flex-col gap-2">
              <legend className="mb-1 text-sm font-semibold">{form.bentuk === 'PGK-KATEGORI' ? 'Pernyataan & kategori jawaban' : form.bentuk === 'PG' ? 'Pilihan jawaban (tandai 1 yang benar)' : 'Pilihan jawaban (tandai semua yang benar)'}</legend>
              {form.opsi.map((o, i) => (
                <div key={i} className="flex items-center gap-2">
                  <span className="w-6 shrink-0 text-sm font-bold">{form.bentuk === 'PGK-KATEGORI' ? i + 1 : String.fromCharCode(65 + i)}</span>
                  <Input aria-label={`Teks pilihan ${i + 1}`} value={o.teks_opsi} maxLength={500} onChange={(e) => setO(i, { teks_opsi: e.target.value })} />
                  {form.bentuk === 'PGK-KATEGORI'
                    ? <select aria-label={`Kategori pernyataan ${i + 1}`} className="h-12 w-28 shrink-0 rounded-input border border-line-strong bg-surface px-2 text-[14px]" value={o.kategori_opsi ?? ''} onChange={(e) => setO(i, { kategori_opsi: e.target.value })}><option value="">Kategori</option>{KATEGORI_JAWAB.map((k) => <option key={k} value={k}>{lbl(k)}</option>)}</select>
                    : <label className="flex h-12 shrink-0 items-center gap-1.5 px-1 text-[13px]"><input type={form.bentuk === 'PG' ? 'radio' : 'checkbox'} name="benar" className="h-5 w-5" checked={o.status_benar} onChange={(e) => setO(i, { status_benar: e.target.checked })} /> Benar</label>}
                  <button type="button" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-button text-danger hover:bg-danger-bg disabled:opacity-30" disabled={form.opsi.length <= 2} onClick={() => setForm({ ...form, opsi: form.opsi.filter((_, j) => j !== i) })} aria-label={`Hapus pilihan ${i + 1}`}><Trash2 className="h-4 w-4" aria-hidden="true" /></button>
                </div>
              ))}
              <Button type="button" variant="secondary" size="sm" className="self-start" disabled={form.opsi.length >= (form.bentuk === 'PG' ? 5 : 6)} onClick={() => setForm({ ...form, opsi: [...form.opsi, { teks_opsi: '', status_benar: false }] })}><Plus className="h-4 w-4" aria-hidden="true" /> Tambah pilihan</Button>
            </fieldset>
            <Field label="Pembahasan" hint="Disarankan minimal 20 karakter">{(id) => <textarea id={id} rows={3} className={area} value={form.pembahasan} onChange={(e) => setForm({ ...form, pembahasan: e.target.value })} />}</Field>
          </>
        )}
      </FormModal>
      <ConfirmationDialog open={!!aksi} title={aksi ? AKSI[aksi.a][0] : ''} message={aksi ? <>{aksi.s.kode_soal}: {AKSI[aksi.a][1]}</> : ''} confirmLabel={aksi ? AKSI[aksi.a][2] : ''} tone={aksi?.a === 'archive' ? 'danger' : 'primary'}
        onClose={() => setAksi(null)} onConfirm={async () => { if (!aksi) return; try { await tqKomp.soalAksi(aksi.a, aksi.s.soal_id); } catch (e) { throw new Error(errorMessage(e)); } const t = `${aksi.s.kode_soal}: ${AKSI[aksi.a][2].toLowerCase()} berhasil.`; setAksi(null); await segarkan(t); }} />
      <LihatSoalKomp id={lihat} onClose={() => setLihat('')} />
    </div>
  );
}

function LihatSoalKomp({ id, onClose }: { id: string; onClose: () => void }) {
  const { user } = useAuth();
  const ref = useNativeDialog(!!id, onClose);
  const q = useQuery({ queryKey: [user?.user_id, 'tq.comp.questions.get', id], queryFn: () => tqKomp.soalGet(id), enabled: !!id });
  const d = q.data;
  return (
    <dialog ref={ref} aria-label="Detail soal" className={dialogClass}>
      {id && (
        <div className="flex max-h-[calc(100vh-24px)] flex-col">
          <header className="flex items-start justify-between gap-3 border-b border-line px-6 py-4"><h2 className="text-lg font-bold">{d?.soal.kode_soal ?? 'Soal'}</h2><Button variant="ghost" size="sm" onClick={onClose}>Tutup</Button></header>
          <div className="flex flex-col gap-3 overflow-y-auto px-6 py-5">
            {q.isLoading ? <LoadingSkeleton rows={4} /> : q.isError ? <ErrorBox message={errorMessage(q.error)} /> : d && (
              <>
                <div className="flex flex-wrap gap-1.5"><StatusBadge tone={STATUS_SOAL[d.soal.status_soal] ?? 'neutral'}>{lbl(d.soal.status_soal)}</StatusBadge><StatusBadge tone="info">{LABEL_KOMPETENSI[d.soal.kompetensi] ?? d.soal.kompetensi}</StatusBadge><StatusBadge tone="neutral">{LABEL_BENTUK[d.soal.bentuk] ?? d.soal.bentuk}</StatusBadge></div>
                <p className="text-xs text-ink-muted">{[d.soal.bidang, d.soal.materi, d.soal.tingkat_kesulitan && lbl(d.soal.tingkat_kesulitan), `bobot ${d.soal.bobot_nilai || 1}`].filter(Boolean).join(' · ')}</p>
                <div className="whitespace-pre-line text-[15px]">{d.soal.pertanyaan}</div>
                <ul className="flex flex-col gap-1.5">{d.opsi.map((o, i) => <li key={i} className={`rounded-input border px-3 py-2 text-[14px] ${o.status_benar || o.kategori_opsi === 'BENAR' ? 'border-success bg-success-bg' : 'border-line'}`}><b>{o.kode_opsi}.</b> {o.teks_opsi}{o.kategori_opsi ? ` → ${lbl(o.kategori_opsi)}` : ''}{o.status_benar ? ' ✓' : ''}</li>)}</ul>
                {d.soal.pembahasan && <div className="rounded-input bg-[#F7F8FC] p-3 text-[14px]"><b>Pembahasan:</b> {d.soal.pembahasan}</div>}
              </>
            )}
          </div>
        </div>
      )}
    </dialog>
  );
}

/* =================== PAKET & JADWAL TES =================== */
type FormPaket = PaketKompInput & { soal: { soal_id: string; kode_soal: string; kompetensi: string; materi: string; bobot_nilai: number }[]; peserta: string[] };

export function CompPackagesPage() {
  const { user } = useAuth();
  const uid = user?.user_id ?? 'anon';
  const owner = user?.role === 'SUPERADMIN';
  const qc = useQueryClient();
  const boleh = user?.role === 'SUPERADMIN' || user?.role === 'ADMIN';
  const q = useQuery({ queryKey: [uid, 'tq.comp.packages.list'], queryFn: tqKomp.paketList, retry: false, enabled: boleh });
  const fmt = useQuery({ queryKey: [uid, 'tq.format.comp.get'], queryFn: tqFormat.komp, retry: false, enabled: boleh });
  const [pesan, setPesan] = useState<{ ok?: boolean; teks: string }>({ teks: '' });
  const [form, setForm] = useState<FormPaket | null>(null);
  const [editId, setEditId] = useState('');
  const [aksi, setAksi] = useState<{ a: 'publish' | 'close' | 'archive' | 'release'; p: PaketKompRingkas } | null>(null);
  const [hasil, setHasil] = useState<PaketKompRingkas | null>(null);
  if (!boleh) return <Khusus />;
  const segarkan = async (t: string) => { setPesan({ ok: true, teks: t }); await qc.invalidateQueries({ queryKey: [uid, 'tq.comp.packages.list'] }); };

  async function buka(p?: PaketKompRingkas) {
    setPesan({ teks: '' });
    const f = fmt.data;
    if (!p) {
      setEditId('');
      setForm({ nama_paket: '', periode: '', bidang: '', deskripsi: '', durasi_menit: f?.durasi_menit ?? 60, tanggal_mulai: '', tanggal_selesai: '', acak_soal: f?.acak_soal ?? true, acak_opsi: f?.acak_opsi ?? true, tampilkan_pembahasan: f?.tampilkan_pembahasan ?? false, jenis_akses: f?.jenis_akses ?? 'SEMUA', catatan: '', soal: [], peserta: [] });
      return;
    }
    try {
      const d = await tqKomp.paketGet(p.paket_id);
      setEditId(p.paket_id);
      setForm({ nama_paket: d.paket.nama_paket, periode: d.paket.periode ?? '', bidang: d.paket.bidang ?? '', deskripsi: d.paket.deskripsi ?? '', durasi_menit: Number(d.paket.durasi_menit) || 60,
        tanggal_mulai: keInputWaktu(d.paket.tanggal_mulai), tanggal_selesai: keInputWaktu(d.paket.tanggal_selesai), acak_soal: d.acak_soal, acak_opsi: d.acak_opsi, tampilkan_pembahasan: d.tampilkan_pembahasan,
        jenis_akses: (d.paket.jenis_akses as 'SEMUA' | 'TERBATAS') || 'SEMUA', catatan: d.paket.catatan ?? '',
        soal: d.soal.map((x) => ({ soal_id: x.soal_id, kode_soal: x.kode_soal, kompetensi: x.kompetensi, materi: x.materi, bobot_nilai: Number(x.bobot_nilai) || 1 })), peserta: d.peserta });
    } catch (e) { setPesan({ teks: errorMessage(e) }); }
  }
  async function simpan() {
    if (!form) return;
    const v = validasiPaketKomp(form, form.soal.length, form.peserta); if (v) throw new Error(v);
    const { soal, peserta, ...paket } = form;
    const isi = { ...paket, tanggal_mulai: dariInputWaktu(paket.tanggal_mulai), tanggal_selesai: dariInputWaktu(paket.tanggal_selesai) };
    try {
      const r = editId ? await tqKomp.paketUbah(editId, isi, soal.map((x) => ({ soal_id: x.soal_id, bobot_nilai: x.bobot_nilai })), peserta)
        : await tqKomp.paketBuat(isi, soal.map((x) => ({ soal_id: x.soal_id, bobot_nilai: x.bobot_nilai })), peserta);
      setForm(null);
      await segarkan(`Paket ${editId ? 'diperbarui' : 'dibuat (DRAF)'}. ${r.ok ? 'Lolos validasi, siap diterbitkan.' : ringkasValidasi(r)}${r.ok && r.warnings?.length ? ` ${ringkasValidasi({ warnings: r.warnings })}` : ''}`);
    } catch (e) { throw new Error(errorMessage(e)); }
  }
  const AKSI = { publish: ['Terbitkan paket?', 'Guru peserta dapat mengerjakan tes sesuai jadwal. Paket terbit tidak bisa diubah lagi.', 'Terbitkan'], close: ['Tutup paket?', 'Guru tidak bisa memulai tes lagi. Setelah ditutup, hasil bisa dibuka untuk guru.', 'Tutup'], archive: ['Arsipkan paket?', 'Paket disimpan sebagai arsip.', 'Arsipkan'], release: ['Buka hasil untuk guru?', 'Setiap guru dapat melihat skor dan rincian hasilnya sendiri.', 'Buka hasil'] } as const;

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div><h1 className="text-2xl font-extrabold">Paket & Jadwal Tes</h1><p className="text-sm text-ink-muted">Susun paket tes kompetensi, atur jadwal dan peserta, lalu lihat hasilnya.</p></div>
        <Button onClick={() => void buka()}><Plus className="h-4 w-4" aria-hidden="true" /> Buat paket</Button>
      </div>
      <Pesan p={pesan} onTutup={() => setPesan({ teks: '' })} />
      {q.isLoading ? <LoadingSkeleton rows={4} /> : q.isError ? <ErrorState message={errorMessage(q.error)} onRetry={() => void q.refetch()} /> : !q.data?.length ? <EmptyState title="Belum ada paket" description="Terbitkan soal di Bank Soal Kompetensi, lalu buat paket tes." /> : (
        <div className="grid gap-3 min-[800px]:grid-cols-2">
          {q.data.map((p) => (
            <Card key={p.paket_id} className="flex flex-col gap-2 p-4">
              <div className="flex items-start justify-between gap-2"><div><div className="font-bold">{p.nama_paket}</div><div className="text-xs text-ink-muted">{p.kode_paket} · {p.periode} · {p.jumlah_soal} soal · {p.durasi_menit} menit · {p.jenis_akses === 'TERBATAS' ? 'guru tertentu' : 'semua guru'}</div></div>
                <div className="flex flex-col items-end gap-1"><StatusBadge tone={STATUS_PAKET[p.status_paket] ?? 'neutral'}>{lbl(p.status_paket)}</StatusBadge>{p.hasil_dibuka_guru && <StatusBadge tone="success">Hasil dibuka</StatusBadge>}</div></div>
              <div className="text-[13px] text-ink-muted">Jadwal: {p.tanggal_mulai ? waktu(p.tanggal_mulai) : 'kapan saja'} – {p.tanggal_selesai ? waktu(p.tanggal_selesai) : 'tanpa batas'}</div>
              <div className="flex flex-wrap gap-2">
                {p.status_paket === 'DRAFT' && <Button variant="secondary" size="sm" onClick={() => void buka(p)} aria-label={`Ubah paket ${p.nama_paket}`}><Pencil className="h-4 w-4" aria-hidden="true" /> Ubah</Button>}
                {p.status_paket === 'DRAFT' && <Button size="sm" onClick={() => setAksi({ a: 'publish', p })} aria-label={`Terbitkan paket ${p.nama_paket}`}><Send className="h-4 w-4" aria-hidden="true" /> Terbitkan</Button>}
                {p.status_paket === 'DITERBITKAN' && <Button variant="secondary" size="sm" onClick={() => setAksi({ a: 'close', p })} aria-label={`Tutup paket ${p.nama_paket}`}><Lock className="h-4 w-4" aria-hidden="true" /> Tutup</Button>}
                {p.status_paket === 'DITUTUP' && owner && !p.hasil_dibuka_guru && <Button variant="secondary" size="sm" onClick={() => setAksi({ a: 'release', p })} aria-label={`Buka hasil paket ${p.nama_paket}`}><Unlock className="h-4 w-4" aria-hidden="true" /> Buka hasil</Button>}
                {p.status_paket !== 'DRAFT' && <Button variant="secondary" size="sm" onClick={() => setHasil(p)} aria-label={`Hasil paket ${p.nama_paket}`}><BarChart3 className="h-4 w-4" aria-hidden="true" /> Hasil</Button>}
                {['DRAFT', 'DITUTUP'].includes(p.status_paket) && <Button variant="ghost" size="sm" onClick={() => setAksi({ a: 'archive', p })} aria-label={`Arsipkan paket ${p.nama_paket}`}><Archive className="h-4 w-4" aria-hidden="true" /></Button>}
              </div>
            </Card>
          ))}
        </div>
      )}
      {form && <FormPaketDialog form={form} setForm={setForm} editId={editId} target={fmt.data?.komposisi ?? {}} onSimpan={simpan} />}
      <ConfirmationDialog open={!!aksi} title={aksi ? AKSI[aksi.a][0] : ''} message={aksi ? <><b>{aksi.p.nama_paket}</b>: {AKSI[aksi.a][1]}</> : ''} confirmLabel={aksi ? AKSI[aksi.a][2] : ''} tone={aksi?.a === 'archive' ? 'danger' : 'primary'}
        onClose={() => setAksi(null)} onConfirm={async () => { if (!aksi) return; try { await tqKomp.paketAksi(aksi.a, aksi.p.paket_id); } catch (e) { throw new Error(errorMessage(e)); } const t = `${aksi.p.nama_paket}: ${AKSI[aksi.a][2].toLowerCase()} berhasil.`; setAksi(null); await segarkan(t); }} />
      {hasil && <HasilPaketDialog p={hasil} onClose={() => setHasil(null)} />}
    </div>
  );
}

function FormPaketDialog({ form, setForm, editId, target, onSimpan }: { form: FormPaket; setForm: (f: FormPaket | null) => void; editId: string; target: Record<string, number>; onSimpan: () => Promise<void> }) {
  const { user } = useAuth();
  const uid = user?.user_id ?? 'anon';
  const [cari, setCari] = useState(''); const [komp, setKomp] = useState('');
  const bank = useQuery({ queryKey: [uid, 'tq.comp.questions.list', 'terbit', komp, cari], queryFn: () => tqKomp.soalList({ status_soal: 'DITERBITKAN', kompetensi: komp, search: cari }) });
  const guru = useQuery({ queryKey: [uid, 'teachers.list'], queryFn: teacherCrud.list, enabled: form.jenis_akses === 'TERBATAS' });
  const dipilih = useMemo(() => new Set(form.soal.map((x) => x.soal_id)), [form.soal]);
  const komposisi = bandingKomposisi(form.soal, target);
  const set = (p: Partial<FormPaket>) => setForm({ ...form, ...p });
  return (
    <FormModal open title={editId ? 'Ubah paket tes' : 'Buat paket tes'} onClose={() => setForm(null)} onSubmit={onSimpan}>
      <div className="grid gap-4 min-[600px]:grid-cols-2">
        <Field label="Nama paket *">{(id) => <Input id={id} value={form.nama_paket} maxLength={150} onChange={(e) => set({ nama_paket: e.target.value })} />}</Field>
        <Field label="Periode *" hint="Mis. 2026/2027 Ganjil">{(id) => <Input id={id} value={form.periode} onChange={(e) => set({ periode: e.target.value })} />}</Field>
        <Field label="Mulai (WIB)" hint="Kosongkan = langsung setelah terbit">{(id) => <Input id={id} type="datetime-local" value={form.tanggal_mulai} onChange={(e) => set({ tanggal_mulai: e.target.value })} />}</Field>
        <Field label="Selesai (WIB)" hint="Kosongkan = sampai paket ditutup">{(id) => <Input id={id} type="datetime-local" value={form.tanggal_selesai} onChange={(e) => set({ tanggal_selesai: e.target.value })} />}</Field>
        <Field label="Durasi (menit)">{(id) => <Input id={id} inputMode="numeric" value={String(form.durasi_menit)} onChange={(e) => set({ durasi_menit: Number(e.target.value) || 0 })} />}</Field>
        <Field label="Peserta">{(id) => <select id={id} className={sel} value={form.jenis_akses} onChange={(e) => set({ jenis_akses: e.target.value as 'SEMUA' | 'TERBATAS' })}><option value="SEMUA">Semua guru</option><option value="TERBATAS">Guru tertentu</option></select>}</Field>
      </div>
      <div className="flex flex-wrap gap-4 text-[14px]">
        {([['acak_soal', 'Acak soal'], ['acak_opsi', 'Acak pilihan'], ['tampilkan_pembahasan', 'Tampilkan pembahasan']] as const).map(([k, l]) => <label key={k} className="flex min-h-[44px] items-center gap-2"><input type="checkbox" className="h-5 w-5" checked={form[k]} onChange={(e) => set({ [k]: e.target.checked })} /> {l}</label>)}
      </div>
      {form.jenis_akses === 'TERBATAS' && (
        <fieldset className="flex flex-col gap-1.5 rounded-input border border-line p-3"><legend className="px-1 text-sm font-semibold">Guru peserta ({form.peserta.length})</legend>
          {guru.isLoading ? <LoadingSkeleton rows={2} /> : <div className="grid max-h-40 gap-1 overflow-y-auto min-[500px]:grid-cols-2">{((guru.data ?? []) as { pengajar_id: string; nama_lengkap: string; status_pengajar?: string }[]).filter((g) => String(g.status_pengajar ?? 'AKTIF').toUpperCase() !== 'NONAKTIF').map((g) => (
            <label key={g.pengajar_id} className="flex min-h-[40px] items-center gap-2 text-[14px]"><input type="checkbox" className="h-5 w-5" checked={form.peserta.includes(g.pengajar_id)} onChange={(e) => set({ peserta: e.target.checked ? [...form.peserta, g.pengajar_id] : form.peserta.filter((x) => x !== g.pengajar_id) })} /> {g.nama_lengkap}</label>))}</div>}
        </fieldset>
      )}
      <div className="flex flex-col gap-2 rounded-input border border-line p-3">
        <div className="flex flex-wrap items-center justify-between gap-2"><b className="text-sm">Soal dipilih: {form.soal.length}</b>
          <div className="flex flex-wrap gap-1.5">{komposisi.map((k) => <StatusBadge key={k.kompetensi} tone={k.target && k.terpilih !== k.target ? 'warning' : 'neutral'}>{LABEL_KOMPETENSI[k.kompetensi]} {k.terpilih}{k.target ? `/${k.target}` : ''}</StatusBadge>)}</div></div>
        {!!form.soal.length && <ol className="flex max-h-40 list-decimal flex-col gap-1 overflow-y-auto pl-5 text-[13px]">{form.soal.map((x) => <li key={x.soal_id}><span className="font-semibold">{x.kode_soal}</span> · {LABEL_KOMPETENSI[x.kompetensi] ?? x.kompetensi} · {x.materi} <button type="button" className="ml-1 text-danger underline" onClick={() => set({ soal: form.soal.filter((y) => y.soal_id !== x.soal_id) })} aria-label={`Keluarkan soal ${x.kode_soal}`}>keluarkan</button></li>)}</ol>}
        <div className="grid gap-2 min-[600px]:grid-cols-[1fr_180px]">
          <Input aria-label="Cari soal terbit" placeholder="Cari soal terbit..." value={cari} onChange={(e) => setCari(e.target.value)} />
          <select aria-label="Filter kompetensi soal" className={sel} value={komp} onChange={(e) => setKomp(e.target.value)}><option value="">Semua kompetensi</option>{KOMPETENSI.map((k) => <option key={k} value={k}>{LABEL_KOMPETENSI[k]}</option>)}</select>
        </div>
        {bank.isLoading ? <LoadingSkeleton rows={2} /> : !bank.data?.items.length ? <p className="text-[13px] text-ink-muted">Tidak ada soal terbit yang cocok.</p> : (
          <ul className="flex max-h-56 flex-col gap-1 overflow-y-auto">{bank.data.items.map((s) => (
            <li key={s.soal_id}><label className="flex min-h-[44px] items-start gap-2 rounded-input px-2 py-1.5 text-[13px] hover:bg-[#F7F8FC]"><input type="checkbox" className="mt-0.5 h-5 w-5" checked={dipilih.has(s.soal_id)} aria-label={`Pilih soal ${s.kode_soal}`}
              onChange={(e) => set({ soal: e.target.checked ? [...form.soal, { soal_id: s.soal_id, kode_soal: s.kode_soal, kompetensi: s.kompetensi, materi: s.materi, bobot_nilai: 1 }] : form.soal.filter((y) => y.soal_id !== s.soal_id) })} />
              <span><b>{s.kode_soal}</b> · {LABEL_KOMPETENSI[s.kompetensi] ?? s.kompetensi} · {s.materi}<br /><span className="text-ink-muted">{s.pertanyaan}</span></span></label></li>))}</ul>
        )}
      </div>
      <Field label="Deskripsi / petunjuk untuk guru">{(id) => <textarea id={id} rows={2} maxLength={500} className={area} value={form.deskripsi} onChange={(e) => set({ deskripsi: e.target.value })} />}</Field>
    </FormModal>
  );
}

function HasilPaketDialog({ p, onClose }: { p: PaketKompRingkas; onClose: () => void }) {
  const { user } = useAuth();
  const uid = user?.user_id ?? 'anon';
  const ref = useNativeDialog(true, onClose);
  const rk = useQuery({ queryKey: [uid, 'tq.comp.results.summary', p.paket_id], queryFn: () => tqKomp.rekap(p.paket_id) });
  const hs = useQuery({ queryKey: [uid, 'tq.comp.results.list', p.paket_id], queryFn: () => tqKomp.hasil(p.paket_id) });
  const r = rk.data;
  return (
    <dialog ref={ref} aria-label={`Hasil ${p.nama_paket}`} className={dialogClass.replace('560px', '760px')}>
      <div className="flex max-h-[calc(100vh-24px)] flex-col">
        <header className="flex items-start justify-between gap-3 border-b border-line px-6 py-4"><div><h2 className="text-lg font-bold">Hasil: {p.nama_paket}</h2><p className="text-sm text-ink-muted">{p.kode_paket} · {p.periode}</p></div><Button variant="ghost" size="sm" onClick={onClose}>Tutup</Button></header>
        <div className="flex flex-col gap-4 overflow-y-auto px-6 py-5">
          {rk.isLoading || hs.isLoading ? <LoadingSkeleton rows={5} /> : rk.isError ? <ErrorBox message={errorMessage(rk.error)} /> : !r?.n_guru ? <EmptyState title="Belum ada guru yang selesai" /> : (
            <>
              <div className="grid grid-cols-2 gap-2 min-[600px]:grid-cols-4">
                {[['Guru selesai', r.n_guru], ['Rata-rata', r.skor_rata_rata], ['Tertinggi', r.skor_tertinggi], ['Terendah', r.skor_terendah]].map(([l, v]) => <Card key={String(l)} className="p-3"><div className="text-xs text-ink-muted">{l}</div><div className="text-xl font-extrabold">{v ?? '-'}</div></Card>)}
              </div>
              <div><h3 className="mb-1.5 font-bold">Penguasaan per kompetensi</h3><ul className="flex flex-col gap-1.5">{(r.per_kompetensi ?? []).map((k) => (
                <li key={k.kompetensi} className="flex items-center gap-2 text-[14px]"><span className="w-28 shrink-0">{LABEL_KOMPETENSI[k.kompetensi] ?? k.kompetensi}</span><span className="h-2.5 flex-1 overflow-hidden rounded-full bg-[#EEF0F6]"><span className="block h-full rounded-full bg-primary" style={{ width: `${Math.max(0, Math.min(100, k.persen))}%` }} /></span><b className="w-12 text-right">{Math.round(k.persen)}%</b></li>))}</ul></div>
              {!!r.materi_lemah?.length && <div className="rounded-input bg-warning-bg p-3 text-[14px] text-warning"><b>Materi perlu penguatan:</b> {r.materi_lemah.map((m) => `${m.materi} (${Math.round(m.persen)}%)`).join(', ')}</div>}
              <div><h3 className="mb-1.5 font-bold">Skor per guru</h3><ul className="flex flex-col gap-1">{(hs.data?.items ?? []).map((h) => <li key={h.sesi_id} className="flex items-center justify-between gap-2 rounded-input border border-line px-3 py-2 text-[14px]"><span>{h.nama_guru || h.pengajar_id}</span><span><b>{h.skor ?? '-'}</b> <span className="text-xs text-ink-muted">({h.jumlah_benar ?? 0} benar)</span></span></li>)}</ul></div>
              <p className="text-xs text-ink-muted"><BadgeCheck className="mr-1 inline h-4 w-4" aria-hidden="true" />Analisis lengkap per guru tersedia di menu AI Engine & Analisa Guru.</p>
            </>
          )}
        </div>
      </div>
    </dialog>
  );
}
