import { useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Bot, Check, Copy, Eye, Plus, ThumbsDown, ThumbsUp } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { Button, Field, Input, StatusBadge } from '@/components/ui';
import { ConfirmationDialog, ErrorBox, FormModal, dialogClass, useNativeDialog } from '@/components/shared/Dialogs';
import { DataTable, FilterSelect, Pagination, SearchBar, type Column } from '@/components/tables/ListTools';
import { EmptyState, ErrorState, LoadingSkeleton } from '@/components/shared/States';
import { useTqRaw } from '@/components/dashboard/TeacherQuality';
import { aiService, itemsDari, type AnalisaAiDetail, type AnalisaAiRingkas, type JenisAnalisa, type PaketAi, type SumberAnalisa } from '@/services/tqService';
import { errorMessage } from '@/services/apiClient';
import { formatRupiah, formatTanggal } from '@/utils/format';
import { cocokCari, halaman } from '@/utils/list';

/**
 * AI Engine & Analisa Guru (KHUSUS SUPERADMIN – backend menolak role lain).
 * Hasil AI selalu DRAF sampai ditinjau owner. Data yang dikirim ke AI disamarkan oleh backend (nama guru → GURU-XXXXXX).
 */

const STATUS_TONE: Record<string, 'warning' | 'success' | 'danger' | 'neutral'> = { DRAF: 'warning', DISETUJUI: 'success', DITOLAK: 'danger' };
const JENIS_LABEL: Record<string, string> = { ANALISIS: 'Analisis', REKOMENDASI: 'Rekomendasi pelatihan', RENCANA: 'Rencana pengembangan' };
const TUGAS: { value: SumberAnalisa['tugas']; label: string }[] = [
  { value: 'ANALISIS', label: 'Analisis kekuatan & kelemahan' },
  { value: 'REKOMENDASI', label: 'Rekomendasi pelatihan' },
  { value: 'RENCANA', label: 'Rencana pengembangan (butir)' },
  { value: 'SEMUA', label: 'Semua sekaligus' },
];
type Row = Record<string, unknown>;
const s = (v: unknown) => (v === null || v === undefined ? '' : String(v).trim());

interface FormBaru {
  pengajar_id: string;
  periode: string;
  tugas: SumberAnalisa['tugas'];
  kuesioner_periode_id: string;
  paket_id: string;
  observasi_id: string;
  cara: 'ENGINE' | 'MANUAL';
  jenis_simpan: JenisAnalisa;
  jawaban: string;
}
const KOSONG: FormBaru = { pengajar_id: '', periode: '', tugas: 'ANALISIS', kuesioner_periode_id: '', paket_id: '', observasi_id: '', cara: 'ENGINE', jenis_simpan: 'ANALISIS', jawaban: '' };

/** Validasi formulir analisa baru (murni). */
export function validasiAnalisa(f: FormBaru, tahap: 'sumber' | 'jawaban'): string {
  if (!f.pengajar_id) return 'Pilih guru.';
  if (!f.periode.trim()) return 'Isi label periode, misalnya 2026/2027 Ganjil.';
  if (!f.kuesioner_periode_id && !f.paket_id && !f.observasi_id) return 'Pilih minimal satu sumber data: kuesioner, tes, atau observasi.';
  if (tahap === 'jawaban') {
    const n = f.jawaban.trim().length;
    if (n < 20) return 'Tempel jawaban AI (minimal 20 karakter).';
    if (n > 8000) return 'Jawaban AI terlalu panjang (maksimal 8000 karakter).';
  }
  return '';
}

/** Isi RENCANA berupa JSON array butir; selain itu teks biasa. */
export function urai(isi: string): { butir: Row[] } | { teks: string } {
  const t = isi.trim();
  if (t.startsWith('[')) {
    try {
      const v = JSON.parse(t);
      if (Array.isArray(v) && v.every((x) => x && typeof x === 'object')) return { butir: v as Row[] };
    } catch { /* teks biasa */ }
  }
  return { teks: isi };
}

export function AiAnalysisPage() {
  const { user } = useAuth();
  const uid = user?.user_id ?? 'anon';
  const qc = useQueryClient();
  const superadmin = user?.role === 'SUPERADMIN';
  const status = useQuery({ queryKey: [uid, 'ai.status'], queryFn: aiService.status, enabled: superadmin, retry: false });
  const list = useQuery({ queryKey: [uid, 'tq.ai.result.list'], queryFn: aiService.list, enabled: superadmin });
  const raw = useTqRaw(superadmin);

  const [cari, setCari] = useState('');
  const [fStatus, setFStatus] = useState('');
  const [page, setPage] = useState(1);
  const [lihat, setLihat] = useState<string | null>(null);
  const [baru, setBaru] = useState(false);
  const [form, setForm] = useState<FormBaru>(KOSONG);
  const [paket, setPaket] = useState<PaketAi | null>(null);
  const [notice, setNotice] = useState('');

  const b = raw.data?.bagian ?? {};
  const guru = useMemo(() => itemsDari<Row>(b['teachers.list']).filter((g) => s(g.status_pengajar).toUpperCase() !== 'NONAKTIF').sort((x, y) => s(x.nama_lengkap).localeCompare(s(y.nama_lengkap), 'id', { numeric: true })), [b]);
  const namaGuru = useMemo(() => new Map(itemsDari<Row>(b['teachers.list']).map((g) => [s(g.pengajar_id), s(g.nama_lengkap)])), [b]);
  const periodeKue = itemsDari<Row>(b['tq.survey.periods.list']);
  const paketTes = itemsDari<Row>(b['tq.comp.packages.list']).filter((p) => ['DITERBITKAN', 'DITUTUP'].includes(s(p.status_paket).toUpperCase()));
  const obsGuru = itemsDari<Row>(b['tq.obs.list']).filter((o) => s(o.status_observasi).toUpperCase() === 'FINAL' && s(o.pengajar_id) === form.pengajar_id);

  type Baris = AnalisaAiRingkas & { nama_guru: string };
  const baris: Baris[] = useMemo(() => (list.data ?? []).map((r) => ({ ...r, nama_guru: namaGuru.get(r.pengajar_id) || r.pengajar_id })), [list.data, namaGuru]);
  const tersaring = useMemo(
    () => baris.filter((r) => !fStatus || r.status_analisis === fStatus).filter((r) => cocokCari(r, cari, ['nama_guru', 'periode', 'jenis_analisis'])).sort((x, y) => s(y.tanggal_input).localeCompare(s(x.tanggal_input))),
    [baris, fStatus, cari],
  );
  const hal = halaman(tersaring, page, 15);
  const nDraf = baris.filter((r) => r.status_analisis === 'DRAF').length;

  const segarkan = async (pesan: string) => {
    setNotice(pesan);
    await Promise.all([qc.invalidateQueries({ queryKey: [uid, 'tq.ai.result.list'] }), qc.invalidateQueries({ queryKey: [uid, 'tq.dashboard'] }), qc.invalidateQueries({ queryKey: [uid, 'ai.status'] })]);
  };
  const sumber = (): SumberAnalisa => ({ pengajar_id: form.pengajar_id, periode: form.periode.trim(), tugas: form.tugas, kuesioner_periode_id: form.kuesioner_periode_id || undefined, paket_id: form.paket_id || undefined, observasi_id: form.observasi_id || undefined });

  async function kirim() {
    const tahap = form.cara === 'MANUAL' && paket ? 'jawaban' : 'sumber';
    const v = validasiAnalisa(form, tahap);
    if (v) throw new Error(v);
    try {
      if (form.cara === 'ENGINE') {
        const h = await aiService.run(sumber());
        setBaru(false);
        await segarkan(`Analisa AI dibuat sebagai DRAF${h.model ? ` (${h.model}${h.biaya_idr ? `, ${formatRupiah(h.biaya_idr)}` : ''})` : ''}. Tinjau sebelum dipakai.${h.peringatan?.length ? ` Catatan: ${h.peringatan.join(' ')}` : ''}`);
        setLihat(h.analisis_id);
      } else if (!paket) {
        setPaket(await aiService.paket(sumber()));
      } else {
        const h = await aiService.simpan({ pengajar_id: form.pengajar_id, periode: form.periode.trim(), jenis: form.jenis_simpan, isi: form.jawaban.trim() });
        setBaru(false);
        setPaket(null);
        await segarkan('Jawaban AI disimpan sebagai DRAF. Tinjau sebelum dipakai.');
        setLihat(h.analisis_id);
      }
    } catch (e) {
      throw new Error(errorMessage(e));
    }
  }

  if (!superadmin) return <EmptyState title="Khusus SUPERADMIN" description="Analisa AI guru hanya dapat dibuka oleh owner (SUPERADMIN)." />;

  const kolom: Column<Baris>[] = [
    { key: 'guru', header: 'Guru', cell: (r) => <span className="font-semibold">{r.nama_guru}</span> },
    { key: 'periode', header: 'Periode', cell: (r) => r.periode || '-' },
    { key: 'jenis', header: 'Jenis', cell: (r) => JENIS_LABEL[r.jenis_analisis] ?? r.jenis_analisis },
    { key: 'sumber', header: 'Sumber', cell: (r) => <span className="text-[13px] text-ink-muted">{r.sumber_ai === 'AI_ENGINE' ? 'AI Engine' : 'Chat AI (manual)'}</span> },
    { key: 'tgl', header: 'Tanggal', cell: (r) => (r.tanggal_input ? formatTanggal(r.tanggal_input) : '-') },
    { key: 'status', header: 'Status', cell: (r) => <StatusBadge tone={STATUS_TONE[r.status_analisis] ?? 'neutral'}>{r.status_analisis}</StatusBadge> },
  ];
  const sel = 'h-12 rounded-input border border-line-strong bg-surface px-3 text-[15px]';
  const st = status.data;

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold">AI Engine &amp; Analisa Guru</h1>
          <p className="text-sm text-ink-muted">Hasil analisa AI tentang guru. Semua hasil berstatus DRAF sampai Anda setujui. Nama guru disamarkan saat dikirim ke AI.</p>
        </div>
        <Button onClick={() => { setForm({ ...KOSONG, cara: st?.ai_aktif ? 'ENGINE' : 'MANUAL' }); setPaket(null); setBaru(true); }}><Plus className="h-4 w-4" aria-hidden="true" /> Buat analisa</Button>
      </div>

      <section className="grid grid-cols-2 gap-3 tablet:gap-4 desktop:grid-cols-4" aria-label="Status AI Engine">
        {[
          ['Status AI Engine', status.isLoading ? '…' : status.isError ? 'Belum siap' : st?.ai_aktif ? 'Aktif' : 'Nonaktif', status.isError ? errorMessage(status.error) : st ? `${st.model.filter((m) => m.siap).length} model siap` : ''],
          ['Terpakai bulan ini', st ? formatRupiah(st.terpakai_idr) : '-', st ? `dari anggaran ${formatRupiah(st.budget_bulanan_idr)}` : ''],
          ['Sisa anggaran', st ? formatRupiah(st.sisa_idr) : '-', st?.periode ?? ''],
          ['Menunggu tinjauan', list.isLoading ? '…' : String(nDraf), `${baris.length} analisa tersimpan`],
        ].map(([label, nilai, ket]) => (
          <div key={label} className="rounded-card border border-line bg-surface p-4 shadow-soft">
            <div className="text-[13px] text-ink-muted">{label}</div>
            <div className="truncate text-xl font-extrabold">{nilai}</div>
            {ket && <div className="line-clamp-2 text-xs text-ink-muted">{ket}</div>}
          </div>
        ))}
      </section>

      {notice && (
        <div role="status" className="flex items-start justify-between gap-3 rounded-input bg-success-bg px-3.5 py-3 text-[13px] text-success">
          <span>{notice}</span>
          <button className="font-semibold" onClick={() => setNotice('')}>Tutup</button>
        </div>
      )}

      <div className="flex flex-wrap gap-2.5">
        <SearchBar value={cari} onChange={(v) => { setCari(v); setPage(1); }} placeholder="Cari guru atau periode..." label="Cari analisa" />
        <FilterSelect label="Status" value={fStatus} onChange={(v) => { setFStatus(v); setPage(1); }} options={[{ value: '', label: 'Semua' }, { value: 'DRAF', label: 'Draf' }, { value: 'DISETUJUI', label: 'Disetujui' }, { value: 'DITOLAK', label: 'Ditolak' }]} />
      </div>

      {list.isLoading ? (
        <LoadingSkeleton rows={4} />
      ) : list.isError ? (
        <ErrorState message={errorMessage(list.error)} onRetry={() => void list.refetch()} />
      ) : tersaring.length === 0 ? (
        <EmptyState title={baris.length ? 'Tidak ada yang cocok' : 'Belum ada analisa AI'} description="Gunakan tombol Buat analisa untuk menganalisis data kuesioner, tes kompetensi, dan observasi seorang guru." />
      ) : (
        <>
          <DataTable
            rows={hal.items}
            columns={kolom}
            rowKey={(r) => r.analisis_id}
            actions={(r) => (
              <Button variant="secondary" size="sm" onClick={() => setLihat(r.analisis_id)} aria-label={`Lihat analisa ${r.nama_guru}`}>
                <Eye className="h-4 w-4" aria-hidden="true" /> {r.status_analisis === 'DRAF' ? 'Tinjau' : 'Lihat'}
              </Button>
            )}
            card={(r) => (
              <div className="flex flex-col gap-1.5">
                <div className="flex items-start justify-between gap-2"><span className="font-bold">{r.nama_guru}</span><StatusBadge tone={STATUS_TONE[r.status_analisis] ?? 'neutral'}>{r.status_analisis}</StatusBadge></div>
                <div className="text-[13px] text-ink-muted">{JENIS_LABEL[r.jenis_analisis] ?? r.jenis_analisis} · {r.periode || '-'} · {r.tanggal_input ? formatTanggal(r.tanggal_input) : '-'}</div>
              </div>
            )}
          />
          <Pagination page={hal.page} pageCount={hal.pageCount} total={tersaring.length} onPage={setPage} />
        </>
      )}

      <DetailDialog id={lihat} namaGuru={(id) => namaGuru.get(id) || id} onClose={() => setLihat(null)} onChanged={segarkan} />

      <FormModal
        open={baru}
        title="Buat analisa AI"
        description="Pilih guru dan sumber data. Backend menyamarkan nama guru dan tidak mengirim komentar siswa."
        submitLabel={form.cara === 'ENGINE' ? 'Jalankan AI' : paket ? 'Simpan sebagai draf' : 'Siapkan prompt'}
        onClose={() => { setBaru(false); setPaket(null); }}
        onSubmit={kirim}
      >
        {!paket ? (
          <>
            {raw.isError && <ErrorBox message={`Daftar guru/sumber gagal dimuat: ${errorMessage(raw.error)}`} />}
            <Field label="Guru *">
              {(id) => (
                <select id={id} className={sel} value={form.pengajar_id} onChange={(e) => setForm((f) => ({ ...f, pengajar_id: e.target.value, observasi_id: '' }))}>
                  <option value="">{raw.isLoading ? 'Memuat…' : 'Pilih guru…'}</option>
                  {guru.map((g) => <option key={s(g.pengajar_id)} value={s(g.pengajar_id)}>{s(g.nama_lengkap)}</option>)}
                </select>
              )}
            </Field>
            <Field label="Label periode *" hint="Untuk laporan, mis. 2026/2027 Ganjil.">
              {(id, d) => <Input id={id} aria-describedby={d} value={form.periode} maxLength={60} onChange={(e) => setForm((f) => ({ ...f, periode: e.target.value }))} />}
            </Field>
            <Field label="Tugas AI">
              {(id) => (
                <select id={id} className={sel} value={form.tugas} onChange={(e) => setForm((f) => ({ ...f, tugas: e.target.value as SumberAnalisa['tugas'] }))}>
                  {TUGAS.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
                </select>
              )}
            </Field>
            <fieldset className="flex flex-col gap-3 rounded-input border border-line p-3.5">
              <legend className="px-1 text-[13px] font-semibold">Sumber data (minimal satu, disarankan dua atau lebih)</legend>
              <Field label="Kuesioner siswa">
                {(id) => (
                  <select id={id} className={sel} value={form.kuesioner_periode_id} onChange={(e) => setForm((f) => ({ ...f, kuesioner_periode_id: e.target.value }))}>
                    <option value="">Tidak disertakan</option>
                    {periodeKue.map((p) => <option key={s(p.periode_id)} value={s(p.periode_id)}>{s(p.nama_periode) || s(p.periode_id)} ({s(p.status_periode)})</option>)}
                  </select>
                )}
              </Field>
              <Field label="Tes kompetensi">
                {(id) => (
                  <select id={id} className={sel} value={form.paket_id} onChange={(e) => setForm((f) => ({ ...f, paket_id: e.target.value }))}>
                    <option value="">Tidak disertakan</option>
                    {paketTes.map((p) => <option key={s(p.paket_id)} value={s(p.paket_id)}>{s(p.nama_paket) || s(p.kode_paket)}</option>)}
                  </select>
                )}
              </Field>
              <Field label="Observasi kelas (FINAL)" hint={form.pengajar_id && !obsGuru.length ? 'Belum ada observasi FINAL untuk guru ini.' : undefined}>
                {(id, d) => (
                  <select id={id} aria-describedby={d} className={sel} value={form.observasi_id} disabled={!form.pengajar_id} onChange={(e) => setForm((f) => ({ ...f, observasi_id: e.target.value }))}>
                    <option value="">Tidak disertakan</option>
                    {obsGuru.map((o) => <option key={s(o.observasi_id)} value={s(o.observasi_id)}>{formatTanggal(s(o.tanggal_observasi))} · {s(o.periode)} · skor {s(o.skor_rata) || '-'}</option>)}
                  </select>
                )}
              </Field>
            </fieldset>
            <fieldset className="flex flex-col gap-2">
              <legend className="mb-1 text-[13px] font-semibold">Cara menjalankan</legend>
              {([
                ['ENGINE', 'AI Engine otomatis', st?.ai_aktif ? 'Memakai anggaran AI bulanan.' : 'AI Engine belum aktif atau belum siap.'],
                ['MANUAL', 'Salin ke chat AI sendiri', 'Gratis: salin prompt ke Claude/ChatGPT/Gemini, lalu tempel jawabannya di sini.'],
              ] as const).map(([v, label, ket]) => (
                <label key={v} className="flex cursor-pointer items-start gap-3 rounded-input border border-line px-3.5 py-3 hover:bg-background">
                  <input type="radio" name="cara" className="mt-0.5 h-5 w-5 accent-[#5B3CC4]" checked={form.cara === v} disabled={v === 'ENGINE' && !st?.ai_aktif} onChange={() => setForm((f) => ({ ...f, cara: v }))} />
                  <span><span className="block text-sm font-semibold">{label}</span><span className="block text-xs text-ink-muted">{ket}</span></span>
                </label>
              ))}
            </fieldset>
          </>
        ) : (
          <PromptStep paket={paket} form={form} setForm={setForm} />
        )}
      </FormModal>
    </div>
  );
}

function PromptStep({ paket, form, setForm }: { paket: PaketAi; form: FormBaru; setForm: (fn: (f: FormBaru) => FormBaru) => void }) {
  const [disalin, setDisalin] = useState(false);
  return (
    <>
      <div className="rounded-input bg-background p-3.5 text-[13px]">
        <p><b>1.</b> Salin prompt ini dan tempel ke chat AI. Nama guru tampil sebagai <b>{paket.nama_samaran}</b>.</p>
        <p className="mt-1 text-ink-muted">Data disertakan: {paket.disertakan.join(', ') || '-'}</p>
        {paket.peringatan.length > 0 && <ul className="mt-1.5 list-disc pl-5 text-warning">{paket.peringatan.map((p) => <li key={p}>{p}</li>)}</ul>}
      </div>
      <div className="relative">
        <textarea readOnly rows={7} value={paket.prompt} aria-label="Prompt untuk chat AI" className="w-full rounded-input border border-line-strong bg-surface py-2.5 pl-3.5 pr-28 font-mono text-[12px]" />
        <Button type="button" variant="secondary" size="sm" className="absolute right-2 top-2" onClick={() => { void navigator.clipboard.writeText(paket.prompt).then(() => { setDisalin(true); window.setTimeout(() => setDisalin(false), 2000); }).catch(() => undefined); }}>
          {disalin ? <Check className="h-4 w-4" aria-hidden="true" /> : <Copy className="h-4 w-4" aria-hidden="true" />} {disalin ? 'Disalin' : 'Salin'}
        </Button>
      </div>
      <p className="text-[13px]"><b>2.</b> Tempel jawaban AI di bawah, lalu simpan sebagai draf.</p>
      <Field label="Jenis jawaban">
        {(id) => (
          <select id={id} className="h-12 rounded-input border border-line-strong bg-surface px-3 text-[15px]" value={form.jenis_simpan} onChange={(e) => setForm((f) => ({ ...f, jenis_simpan: e.target.value as JenisAnalisa }))}>
            {(['ANALISIS', 'REKOMENDASI', 'RENCANA'] as const).map((j) => <option key={j} value={j}>{JENIS_LABEL[j]}</option>)}
          </select>
        )}
      </Field>
      <Field label="Jawaban AI *" hint={`${form.jawaban.trim().length}/8000 karakter`}>
        {(id, d) => <textarea id={id} aria-describedby={d} rows={8} maxLength={8000} value={form.jawaban} onChange={(e) => setForm((f) => ({ ...f, jawaban: e.target.value }))} className="rounded-input border border-line-strong px-3.5 py-2.5 text-[14px] focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20" />}
      </Field>
    </>
  );
}

function DetailDialog({ id, namaGuru, onClose, onChanged }: { id: string | null; namaGuru: (id: string) => string; onClose: () => void; onChanged: (pesan: string) => Promise<void> }) {
  const { user } = useAuth();
  const uid = user?.user_id ?? 'anon';
  const ref = useNativeDialog(!!id, onClose);
  const q = useQuery({ queryKey: [uid, 'tq.ai.result.get', id], queryFn: () => aiService.get(id as string), enabled: !!id });
  const [tolak, setTolak] = useState(false);
  const [busy, setBusy] = useState(false);
  const [galat, setGalat] = useState('');
  const d: AnalisaAiDetail | undefined = q.data;

  async function setujui() {
    if (!d) return;
    setBusy(true); setGalat('');
    try {
      await aiService.review(d.analisis_id, 'DISETUJUI', '');
      await q.refetch();
      await onChanged(`Analisa untuk ${namaGuru(d.pengajar_id)} disetujui.`);
    } catch (e) {
      setGalat(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  const isi = d ? urai(d.isi) : null;
  return (
    <>
      <dialog ref={ref} aria-label="Detail analisa AI" className={dialogClass.replace('560px', '760px')}>
        {id && (
          <div className="flex max-h-[calc(100vh-24px)] flex-col">
            <header className="flex items-start justify-between gap-3 border-b border-line px-6 py-5">
              <div className="flex items-start gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-lavender text-primary"><Bot className="h-5 w-5" aria-hidden="true" /></span>
                <div>
                  <h2 className="text-lg font-bold">{d ? `${JENIS_LABEL[d.jenis_analisis] ?? d.jenis_analisis} – ${namaGuru(d.pengajar_id)}` : 'Memuat…'}</h2>
                  {d && <p className="text-[13px] text-ink-muted">{d.periode} · {d.sumber_ai === 'AI_ENGINE' ? 'AI Engine' : 'Chat AI (manual)'} · {d.tanggal_input ? formatTanggal(d.tanggal_input) : '-'}</p>}
                </div>
              </div>
              {d && <StatusBadge tone={STATUS_TONE[d.status_analisis] ?? 'neutral'}>{d.status_analisis}</StatusBadge>}
            </header>
            <div className="flex flex-col gap-4 overflow-y-auto px-6 py-5">
              {q.isLoading ? <LoadingSkeleton rows={4} /> : q.isError ? <ErrorBox message={errorMessage(q.error)} /> : isi && ('butir' in isi ? (
                <ol className="flex flex-col gap-2.5">
                  {isi.butir.map((x, i) => (
                    <li key={i} className="rounded-xl border border-line p-3.5 text-sm">
                      <div className="mb-1 flex flex-wrap items-center gap-2"><b>{i + 1}. {s(x.materi) || 'Butir rencana'}</b>{s(x.kompetensi) && <StatusBadge tone="info">{s(x.kompetensi)}</StatusBadge>}{s(x.target_tanggal) && <span className="text-xs text-ink-muted">target {formatTanggal(s(x.target_tanggal))}</span>}</div>
                      {s(x.tujuan) && <p><span className="text-ink-muted">Tujuan:</span> {s(x.tujuan)}</p>}
                      {s(x.tindakan) && <p><span className="text-ink-muted">Tindakan:</span> {s(x.tindakan)}</p>}
                    </li>
                  ))}
                </ol>
              ) : (
                <div className="whitespace-pre-wrap rounded-xl bg-background p-4 text-[14px] leading-relaxed">{isi.teks}</div>
              ))}
              {d && d.status_analisis !== 'DRAF' && (d.catatan_tinjau || d.ditinjau_oleh) && (
                <p className="text-[13px] text-ink-muted">Ditinjau{d.ditinjau_oleh ? ` oleh ${d.ditinjau_oleh}` : ''}{d.catatan_tinjau ? `: ${d.catatan_tinjau}` : ''}</p>
              )}
              {d?.status_analisis === 'DRAF' && <p className="rounded-input bg-warning-bg px-3.5 py-3 text-[13px] text-warning">Ini hasil AI yang belum diperiksa. Bacalah dengan kritis: AI bisa salah menafsirkan angka. Setujui hanya bila isinya masuk akal.</p>}
            </div>
            <footer className="flex flex-col gap-3 border-t border-line px-6 py-4">
              {galat && <ErrorBox message={galat} />}
              <div className="flex flex-wrap justify-end gap-2.5">
                <Button variant="ghost" onClick={onClose} disabled={busy}>Tutup</Button>
                {d?.status_analisis === 'DRAF' && (
                  <>
                    <Button variant="danger" onClick={() => setTolak(true)} disabled={busy}><ThumbsDown className="h-4 w-4" aria-hidden="true" /> Tolak</Button>
                    <Button onClick={() => void setujui()} loading={busy}><ThumbsUp className="h-4 w-4" aria-hidden="true" /> Setujui</Button>
                  </>
                )}
              </div>
            </footer>
          </div>
        )}
      </dialog>
      <ConfirmationDialog
        open={tolak}
        title="Tolak hasil AI?"
        message="Hasil ini ditandai DITOLAK dan tidak dipakai. Data tetap tersimpan sebagai riwayat."
        confirmLabel="Tolak"
        tone="danger"
        reasonLabel="Alasan penolakan"
        reasonRequired
        onClose={() => setTolak(false)}
        onConfirm={async (alasan) => {
          if (!d) return;
          try {
            await aiService.review(d.analisis_id, 'DITOLAK', alasan);
          } catch (e) {
            throw new Error(errorMessage(e));
          }
          setTolak(false);
          await q.refetch();
          await onChanged(`Analisa untuk ${namaGuru(d.pengajar_id)} ditolak.`);
        }}
      />
    </>
  );
}
