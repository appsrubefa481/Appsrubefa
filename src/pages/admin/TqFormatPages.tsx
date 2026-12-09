import { useEffect, useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowDown, ArrowUp, Plus, Printer, RotateCcw, Save, Trash2 } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { Button, Card, Field, Input, StatusBadge } from '@/components/ui';
import { ConfirmationDialog, ErrorBox } from '@/components/shared/Dialogs';
import { EmptyState, ErrorState, LoadingSkeleton } from '@/components/shared/States';
import { errorMessage } from '@/services/apiClient';
import {
  ASPEK_OBS, geser, KOMPETENSI, LABEL_ASPEK_OBS, LABEL_KOMPETENSI, SKALA_KUESIONER, tqFormat, validasiKomp, validasiKuesioner, validasiRubrik,
  type Indikator, type PertanyaanFormat,
} from '@/services/tqFormatService';
import { cetakHtml, escHtml } from '@/utils/cetak';

/** Pengaturan format instrumen kualitas guru (Batch 22a). Menu: Kualitas Guru. */
const sel = 'h-12 w-full rounded-input border border-line-strong bg-surface px-3 text-[15px]';
const area = 'w-full rounded-input border border-line-strong px-3 py-2 text-[15px] focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20';

function Kepala({ judul, sub, aksi }: { judul: string; sub: string; aksi?: React.ReactNode }) {
  return <div className="flex flex-wrap items-end justify-between gap-3"><div><h1 className="text-2xl font-extrabold">{judul}</h1><p className="text-sm text-ink-muted">{sub}</p></div>{aksi}</div>;
}
function Pesan({ ok, teks, onTutup }: { ok?: boolean; teks: string; onTutup: () => void }) {
  if (!teks) return null;
  return ok ? <div role="status" className="flex items-start justify-between gap-3 rounded-card bg-success-bg px-4 py-3 text-sm font-semibold text-success"><span>{teks}</span><button type="button" onClick={onTutup} className="text-xs underline">Tutup</button></div> : <ErrorBox message={teks} />;
}
function TombolBaris({ i, n, onGeser, onHapus, label }: { i: number; n: number; onGeser: (arah: -1 | 1) => void; onHapus: () => void; label: string }) {
  const k = 'flex h-11 w-11 shrink-0 items-center justify-center rounded-button hover:bg-[#F0F1F6] disabled:opacity-30';
  return (
    <div className="flex shrink-0">
      <button type="button" className={k} disabled={i === 0} onClick={() => onGeser(-1)} aria-label={`Naikkan ${label}`}><ArrowUp className="h-4 w-4" aria-hidden="true" /></button>
      <button type="button" className={k} disabled={i === n - 1} onClick={() => onGeser(1)} aria-label={`Turunkan ${label}`}><ArrowDown className="h-4 w-4" aria-hidden="true" /></button>
      <button type="button" className={`${k} text-danger hover:bg-danger-bg`} onClick={onHapus} aria-label={`Hapus ${label}`}><Trash2 className="h-4 w-4" aria-hidden="true" /></button>
    </div>
  );
}
const kopCetak = (judul: string, sub: string, kolomId: [string, string][]) => `<h1>${escHtml(judul)}</h1><p class="sub">${escHtml(sub)}</p>
  <table class="id">${kolomId.map(([a, b]) => `<tr><td style="width:150px">${escHtml(a)}</td><td>: ${escHtml(b)}</td></tr>`).join('')}</table>`;

/* =================== FORMAT LEMBAR OBSERVASI =================== */
/** Urutkan indikator per aspek (stabil), agar nomor mengikuti urutan aspek. */
const urutAspek = (d: Indikator[]) => d.map((x, i) => ({ x, i })).sort((p, q) => ASPEK_OBS.indexOf(p.x.aspek as typeof ASPEK_OBS[number]) - ASPEK_OBS.indexOf(q.x.aspek as typeof ASPEK_OBS[number]) || p.i - q.i).map((y) => y.x);
export function ObservationFormatPage() {
  const { user } = useAuth();
  const uid = user?.user_id ?? 'anon';
  const owner = user?.role === 'SUPERADMIN';
  const qc = useQueryClient();
  const q = useQuery({ queryKey: [uid, 'tq.obs.rubric.get'], queryFn: tqFormat.rubrik, retry: false });
  const nObs = useQuery({ queryKey: [uid, 'tq.obs.list', 'jumlah'], queryFn: tqFormat.jumlahObservasi, retry: false });
  const [ind, setInd] = useState<Indikator[] | null>(null);
  const [pesan, setPesan] = useState<{ ok?: boolean; teks: string }>({ teks: '' });
  const [simpan, setSimpan] = useState(false);
  useEffect(() => { if (q.data && ind === null) setInd(urutAspek(q.data.indikator.map((x) => ({ aspek: String(x.aspek).toUpperCase(), indikator: x.indikator })))); }, [q.data, ind]);
  const terkunci = (nObs.data ?? 0) > 0;
  const bolehUbah = owner && !terkunci;
  const daftar = ind ?? [];
  const berubah = useMemo(() => JSON.stringify(daftar) !== JSON.stringify(urutAspek((q.data?.indikator ?? []).map((x) => ({ aspek: String(x.aspek).toUpperCase(), indikator: x.indikator })))), [daftar, q.data]);
  const arti = q.data?.skala.arti ?? { 1: 'Perlu bimbingan', 2: 'Berkembang', 3: 'Baik', 4: 'Sangat baik' };

  function cetak() {
    let no = 0;
    const baris = ASPEK_OBS.map((a) => {
      const item = daftar.filter((x) => x.aspek === a);
      if (!item.length) return '';
      return `<tr class="aspek"><td colspan="6">${escHtml(LABEL_ASPEK_OBS[a])}</td></tr>` + item.map((x) => `<tr><td class="c">${++no}</td><td>${escHtml(x.indikator)}</td>${[1, 2, 3, 4].map(() => '<td class="c">☐</td>').join('')}</tr>`).join('');
    }).join('');
    const ok = cetakHtml('Lembar Observasi Kelas', `${kopCetak('LEMBAR OBSERVASI KELAS', 'Rumah Belajar Fatihah (RUBEFA)', [['Nama guru', '....................................'], ['Kelas / Mapel', '....................................'], ['Tanggal', '....................................'], ['Observer', '....................................']])}
      <table><thead><tr><th style="width:34px">No</th><th>Indikator</th>${[1, 2, 3, 4].map((n) => `<th class="c">${n}</th>`).join('')}</tr></thead><tbody>${baris}</tbody></table>
      <p class="ket">Skala: ${[1, 2, 3, 4].map((n) => `${n} = ${escHtml(arti[String(n)] ?? '')}`).join(' · ')}</p>
      <p><b>Catatan kekuatan:</b></p><div class="garis"></div><div class="garis"></div><p><b>Catatan perbaikan:</b></p><div class="garis"></div><div class="garis"></div><p><b>Tindak lanjut:</b></p><div class="garis"></div>
      <table class="ttd"><tr><td>Guru,<br><br><br>(..............................)</td><td>Observer,<br><br><br>(..............................)</td></tr></table>`);
    if (!ok) setPesan({ teks: 'Jendela cetak diblokir browser. Izinkan pop-up untuk situs ini lalu coba lagi.' });
  }

  async function lakukanSimpan() {
    try { await tqFormat.simpanRubrik(daftar); } catch (e) { throw new Error(errorMessage(e)); }
    setSimpan(false);
    await qc.invalidateQueries({ queryKey: [uid, 'tq.obs.rubric.get'] });
    setInd(null);
    setPesan({ ok: true, teks: `Format lembar observasi disimpan (${daftar.length} indikator).` });
  }

  return (
    <div className="flex flex-col gap-5">
      <Kepala judul="Format Lembar Observasi Kelas" sub="Indikator yang dinilai owner saat mengamati guru mengajar, skala 1–4."
        aksi={<div className="flex flex-wrap gap-2"><Button variant="secondary" onClick={cetak} disabled={!daftar.length}><Printer className="h-4 w-4" aria-hidden="true" /> Cetak lembar kosong</Button>
          {bolehUbah && <Button onClick={() => { const v = validasiRubrik(daftar); if (v) setPesan({ teks: v }); else setSimpan(true); }} disabled={!berubah}><Save className="h-4 w-4" aria-hidden="true" /> Simpan format</Button>}</div>} />
      <Pesan {...pesan} onTutup={() => setPesan({ teks: '' })} />
      {!owner && <p className="rounded-card bg-info-bg px-4 py-3 text-sm text-info">Hanya Superadmin (owner) yang dapat mengubah format observasi. Anda dapat melihat dan mencetaknya.</p>}
      {owner && terkunci && <p className="rounded-card bg-warning-bg px-4 py-3 text-sm text-warning">Format terkunci karena sudah ada {nObs.data} observasi tercatat. Ini menjaga nilai antarperiode tetap sebanding.</p>}
      {q.isLoading ? <LoadingSkeleton rows={6} /> : q.isError ? <ErrorState message={errorMessage(q.error)} onRetry={() => void q.refetch()} /> : (
        <>
          <div className="flex flex-wrap gap-2 text-[13px]">
            <StatusBadge tone={daftar.length >= 8 && daftar.length <= 20 ? 'info' : 'danger'}>{daftar.length} indikator (8–20)</StatusBadge>
            {[1, 2, 3, 4].map((n) => <StatusBadge key={n} tone="neutral">{n} = {arti[String(n)]}</StatusBadge>)}
          </div>
          {ASPEK_OBS.map((a) => {
            const idx = daftar.map((x, i) => (x.aspek === a ? i : -1)).filter((i) => i >= 0);
            return (
              <Card key={a} className="flex flex-col gap-2 p-4">
                <div className="flex items-center justify-between gap-2"><h2 className="font-bold">{LABEL_ASPEK_OBS[a]}</h2><span className="text-xs text-ink-muted">{idx.length} indikator</span></div>
                {!idx.length && <p className="text-sm text-danger">Aspek ini wajib punya minimal 1 indikator.</p>}
                {idx.map((i, k) => (
                  <div key={i} className="flex items-start gap-2">
                    <span className="mt-3 w-6 shrink-0 text-sm font-bold text-ink-muted">{i + 1}.</span>
                    {bolehUbah ? (
                      <>
                        <Input aria-label={`Indikator ${i + 1}`} value={daftar[i]!.indikator} maxLength={150} onChange={(e) => setInd((d) => (d ?? []).map((x, j) => (j === i ? { ...x, indikator: e.target.value } : x)))} />
                        <TombolBaris i={k} n={idx.length} label={`indikator ${i + 1}`} onHapus={() => setInd((d) => (d ?? []).filter((_, j) => j !== i))}
                          onGeser={(arah) => { const t = idx[k + arah]; if (t === undefined) return; setInd((d) => { const b = [...(d ?? [])]; [b[i], b[t]] = [b[t]!, b[i]!]; return b; }); }} />
                      </>
                    ) : <p className="py-2.5 text-[15px]">{daftar[i]!.indikator}</p>}
                  </div>
                ))}
                {bolehUbah && <Button variant="secondary" size="sm" className="self-start" disabled={daftar.length >= 20}
                  onClick={() => setInd((d) => urutAspek([...(d ?? []), { aspek: a, indikator: '' }]))}>
                  <Plus className="h-4 w-4" aria-hidden="true" /> Tambah indikator {LABEL_ASPEK_OBS[a]}</Button>}
              </Card>
            );
          })}
        </>
      )}
      <ConfirmationDialog open={simpan} title="Simpan format observasi?" confirmLabel="Simpan"
        message={<>Format lama diganti dengan {daftar.length} indikator ini. Setelah ada observasi pertama, format tidak bisa diubah lagi.</>}
        onClose={() => setSimpan(false)} onConfirm={lakukanSimpan} />
    </div>
  );
}

/* =================== FORMAT KUESIONER SISWA =================== */
export function SurveyFormatPage() {
  const { user } = useAuth();
  const uid = user?.user_id ?? 'anon';
  const qc = useQueryClient();
  const q = useQuery({ queryKey: [uid, 'tq.format.survey.get'], queryFn: tqFormat.kuesioner, retry: false });
  const per = useQuery({ queryKey: [uid, 'tq.survey.periods.list'], queryFn: tqFormat.periode, retry: false });
  const [daftar, setDaftar] = useState<PertanyaanFormat[] | null>(null);
  const [pesan, setPesan] = useState<{ ok?: boolean; teks: string }>({ teks: '' });
  const [reset, setReset] = useState(false);
  const [terapkan, setTerapkan] = useState<{ periode_id: string; nama_periode: string } | null>(null);
  const [sibuk, setSibuk] = useState(false);
  useEffect(() => { if (q.data && daftar === null) setDaftar(q.data.pertanyaan.map((p) => ({ ...p }))); }, [q.data, daftar]);
  const p = daftar ?? [];
  const aspekAda = useMemo(() => [...new Set(p.map((x) => x.aspek.trim()).filter(Boolean))], [p]);
  const berubah = JSON.stringify(p) !== JSON.stringify(q.data?.pertanyaan ?? []);
  const draf = (per.data ?? []).filter((x) => x.status_periode === 'DRAFT');

  async function simpan() {
    const v = validasiKuesioner(p); if (v) return setPesan({ teks: v });
    setSibuk(true);
    try { await tqFormat.simpanKuesioner(p); await qc.invalidateQueries({ queryKey: [uid, 'tq.format.survey.get'] }); setDaftar(null); setPesan({ ok: true, teks: 'Format kuesioner disimpan. Dipakai otomatis untuk periode kuesioner baru.' }); }
    catch (e) { setPesan({ teks: errorMessage(e) }); } finally { setSibuk(false); }
  }
  function cetak() {
    const baris = p.map((x, i) => `<tr><td class="c">${i + 1}</td><td><span class="ket">${escHtml(x.aspek)}</span><br>${escHtml(x.teks_pertanyaan)}</td>${SKALA_KUESIONER.map(() => '<td class="c">☐</td>').join('')}</tr>`).join('');
    const ok = cetakHtml('Lembar Kuesioner Siswa', `${kopCetak('KUESIONER SISWA TENTANG GURU', 'Jawaban bersifat rahasia (anonim). Pilih satu angka untuk setiap pernyataan.', [['Nama guru', '....................................'], ['Kelas', '....................................'], ['Periode', '....................................']])}
      <table><thead><tr><th style="width:34px">No</th><th>Pernyataan</th>${SKALA_KUESIONER.map((_, i) => `<th class="c">${i + 1}</th>`).join('')}</tr></thead><tbody>${baris}</tbody></table>
      <p class="ket">Skala: ${SKALA_KUESIONER.map((t, i) => `${i + 1} = ${escHtml(t)}`).join(' · ')}</p>
      <p><b>Saran atau komentar:</b></p><div class="garis"></div><div class="garis"></div><div class="garis"></div>`);
    if (!ok) setPesan({ teks: 'Jendela cetak diblokir browser. Izinkan pop-up untuk situs ini lalu coba lagi.' });
  }

  if (q.data === null) return <EmptyState title="Backend Batch 22a belum dipasang" description="Pasang paket backend Batch 22a (TqFormat.gs, TqKuesioner.gs, TqKompetensi.gs, api.gs), lalu deploy versi baru." />;
  return (
    <div className="flex flex-col gap-5">
      <Kepala judul="Format Kuesioner Siswa" sub="Pernyataan bawaan yang dinilai siswa untuk gurunya (skala 1–5, anonim)."
        aksi={<div className="flex flex-wrap gap-2"><Button variant="secondary" onClick={cetak} disabled={!p.length}><Printer className="h-4 w-4" aria-hidden="true" /> Cetak lembar kosong</Button>
          <Button onClick={() => void simpan()} disabled={!berubah || sibuk}><Save className="h-4 w-4" aria-hidden="true" /> {sibuk ? 'Menyimpan…' : 'Simpan format'}</Button></div>} />
      <Pesan {...pesan} onTutup={() => setPesan({ teks: '' })} />
      {q.isLoading ? <LoadingSkeleton rows={6} /> : q.isError ? <ErrorState message={errorMessage(q.error)} onRetry={() => void q.refetch()} /> : (
        <>
          <div className="flex flex-wrap items-center gap-2 text-[13px]">
            <StatusBadge tone={q.data?.sumber === 'KUSTOM' ? 'info' : 'neutral'}>{q.data?.sumber === 'KUSTOM' ? 'Format buatan sendiri' : 'Format bawaan sistem'}</StatusBadge>
            <StatusBadge tone={p.length >= 5 && p.length <= 20 ? 'info' : 'danger'}>{p.length} pernyataan (5–20)</StatusBadge>
            {q.data?.sumber === 'KUSTOM' && <Button variant="ghost" size="sm" onClick={() => setReset(true)}><RotateCcw className="h-4 w-4" aria-hidden="true" /> Kembalikan ke bawaan</Button>}
          </div>
          <Card className="flex flex-col gap-3 p-4">
            <datalist id="aspek-kuesioner">{aspekAda.map((a) => <option key={a} value={a} />)}</datalist>
            {p.map((x, i) => (
              <div key={i} className="flex flex-col gap-2 border-b border-line pb-3 last:border-0 min-[700px]:flex-row min-[700px]:items-start">
                <span className="mt-3 w-6 shrink-0 text-sm font-bold text-ink-muted">{i + 1}.</span>
                <div className="min-[700px]:w-48"><Input aria-label={`Aspek pernyataan ${i + 1}`} list="aspek-kuesioner" placeholder="Aspek" value={x.aspek} maxLength={50} onChange={(e) => setDaftar((d) => (d ?? []).map((y, j) => (j === i ? { ...y, aspek: e.target.value } : y)))} /></div>
                <textarea aria-label={`Pernyataan ${i + 1}`} rows={2} maxLength={200} className={area} value={x.teks_pertanyaan} onChange={(e) => setDaftar((d) => (d ?? []).map((y, j) => (j === i ? { ...y, teks_pertanyaan: e.target.value } : y)))} />
                <TombolBaris i={i} n={p.length} label={`pernyataan ${i + 1}`} onGeser={(a) => setDaftar((d) => geser(d ?? [], i, a))} onHapus={() => setDaftar((d) => (d ?? []).filter((_, j) => j !== i))} />
              </div>
            ))}
            <Button variant="secondary" size="sm" className="self-start" disabled={p.length >= 20} onClick={() => setDaftar((d) => [...(d ?? []), { aspek: aspekAda[aspekAda.length - 1] ?? '', teks_pertanyaan: '' }])}><Plus className="h-4 w-4" aria-hidden="true" /> Tambah pernyataan</Button>
          </Card>
          <p className="text-xs text-ink-muted">Pernyataan ditulis dari sudut pandang siswa, mis. "Guru menjelaskan dengan contoh yang mudah dipahami." Hasil tampil bila minimal {q.data?.min_responden ?? 5} siswa mengisi.</p>
          <Card className="flex flex-col gap-2 p-4">
            <h2 className="font-bold">Periode kuesioner berstatus draf</h2>
            <p className="text-[13px] text-ink-muted">Periode baru otomatis memakai format tersimpan. Periode draf yang sudah ada dapat diperbarui di sini; periode aktif/selesai tidak berubah.</p>
            {per.isLoading ? <LoadingSkeleton rows={2} /> : !draf.length ? <p className="text-sm text-ink-muted">Tidak ada periode draf.</p> : draf.map((d) => (
              <div key={d.periode_id} className="flex flex-wrap items-center justify-between gap-2 rounded-input border border-line px-3 py-2">
                <span className="font-semibold">{d.nama_periode}</span>
                <Button variant="secondary" size="sm" disabled={berubah} onClick={() => setTerapkan(d)}>Terapkan format tersimpan</Button>
              </div>
            ))}
            {berubah && !!draf.length && <p className="text-xs text-warning">Simpan format dulu sebelum menerapkannya ke periode draf.</p>}
          </Card>
        </>
      )}
      <ConfirmationDialog open={reset} title="Kembalikan ke format bawaan?" confirmLabel="Kembalikan" tone="danger" message="Format buatan sendiri dihapus; periode baru akan memakai 10 pernyataan bawaan sistem."
        onClose={() => setReset(false)} onConfirm={async () => { try { await tqFormat.resetKuesioner(); } catch (e) { throw new Error(errorMessage(e)); } setReset(false); await qc.invalidateQueries({ queryKey: [uid, 'tq.format.survey.get'] }); setDaftar(null); setPesan({ ok: true, teks: 'Format kuesioner kembali ke bawaan.' }); }} />
      <ConfirmationDialog open={!!terapkan} title="Terapkan format ke periode draf?" confirmLabel="Terapkan" message={<>Pertanyaan periode <b>{terapkan?.nama_periode}</b> diganti dengan {p.length} pernyataan format tersimpan.</>}
        onClose={() => setTerapkan(null)} onConfirm={async () => { if (!terapkan) return; try { await tqFormat.terapkanKePeriode(terapkan.periode_id, p); } catch (e) { throw new Error(errorMessage(e)); } const n = terapkan.nama_periode; setTerapkan(null); setPesan({ ok: true, teks: `Format diterapkan ke periode ${n}.` }); }} />
    </div>
  );
}

/* =================== FORMAT TES KOMPETENSI =================== */
type FormKomp = { durasi_menit: string; ambang_lemah: string; acak_soal: boolean; acak_opsi: boolean; tampilkan_pembahasan: boolean; jenis_akses: 'SEMUA' | 'TERBATAS'; komposisi: Record<string, string> };

export function CompetencyFormatPage() {
  const { user } = useAuth();
  const uid = user?.user_id ?? 'anon';
  const qc = useQueryClient();
  const q = useQuery({ queryKey: [uid, 'tq.format.comp.get'], queryFn: tqFormat.komp, retry: false });
  const [f, setF] = useState<FormKomp | null>(null);
  const [pesan, setPesan] = useState<{ ok?: boolean; teks: string }>({ teks: '' });
  const [reset, setReset] = useState(false);
  const [sibuk, setSibuk] = useState(false);
  useEffect(() => {
    if (q.data && f === null) setF({ durasi_menit: String(q.data.durasi_menit), ambang_lemah: String(q.data.ambang_lemah), acak_soal: q.data.acak_soal, acak_opsi: q.data.acak_opsi, tampilkan_pembahasan: q.data.tampilkan_pembahasan, jenis_akses: q.data.jenis_akses, komposisi: Object.fromEntries(KOMPETENSI.map((k) => [k, String(q.data!.komposisi[k] ?? 0)])) });
  }, [q.data, f]);
  const total = f ? KOMPETENSI.reduce((t, k) => t + (Number(f.komposisi[k]) || 0), 0) : 0;

  async function simpan() {
    if (!f) return;
    const v = validasiKomp(f); if (v) return setPesan({ teks: v });
    setSibuk(true);
    try {
      await tqFormat.simpanKomp({ durasi_menit: Number(f.durasi_menit), ambang_lemah: Number(f.ambang_lemah), acak_soal: f.acak_soal, acak_opsi: f.acak_opsi, tampilkan_pembahasan: f.tampilkan_pembahasan, jenis_akses: f.jenis_akses, komposisi: Object.fromEntries(KOMPETENSI.map((k) => [k, Number(f.komposisi[k]) || 0])) });
      await qc.invalidateQueries({ queryKey: [uid, 'tq.format.comp.get'] }); setF(null);
      setPesan({ ok: true, teks: 'Aturan bawaan tes kompetensi disimpan.' });
    } catch (e) { setPesan({ teks: errorMessage(e) }); } finally { setSibuk(false); }
  }

  if (q.data === null) return <EmptyState title="Backend Batch 22a belum dipasang" description="Pasang paket backend Batch 22a, lalu deploy versi baru." />;
  const cek = (k: 'acak_soal' | 'acak_opsi' | 'tampilkan_pembahasan', label: string, hint: string) => f && (
    <label className="flex min-h-[48px] items-start gap-3 rounded-input border border-line px-3 py-2.5"><input type="checkbox" className="mt-0.5 h-5 w-5" checked={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.checked })} /><span><span className="font-semibold">{label}</span><br /><span className="text-xs text-ink-muted">{hint}</span></span></label>
  );
  return (
    <div className="flex flex-col gap-5">
      <Kepala judul="Format Tes Kompetensi Guru" sub="Aturan bawaan saat membuat paket tes dan batas analisis penguasaan materi."
        aksi={<Button onClick={() => void simpan()} disabled={!f || sibuk}><Save className="h-4 w-4" aria-hidden="true" /> {sibuk ? 'Menyimpan…' : 'Simpan aturan'}</Button>} />
      <Pesan {...pesan} onTutup={() => setPesan({ teks: '' })} />
      {q.isLoading || !f ? (q.isError ? <ErrorState message={errorMessage(q.error)} onRetry={() => void q.refetch()} /> : <LoadingSkeleton rows={6} />) : (
        <>
          <div className="flex flex-wrap items-center gap-2"><StatusBadge tone={q.data?.sumber === 'KUSTOM' ? 'info' : 'neutral'}>{q.data?.sumber === 'KUSTOM' ? 'Aturan buatan sendiri' : 'Aturan bawaan sistem'}</StatusBadge>
            {q.data?.sumber === 'KUSTOM' && <Button variant="ghost" size="sm" onClick={() => setReset(true)}><RotateCcw className="h-4 w-4" aria-hidden="true" /> Kembalikan ke bawaan</Button>}</div>
          <Card className="grid gap-4 p-4 min-[700px]:grid-cols-3">
            <Field label="Durasi tes (menit)" hint="5–240 menit">{(id) => <Input id={id} inputMode="numeric" value={f.durasi_menit} onChange={(e) => setF({ ...f, durasi_menit: e.target.value })} />}</Field>
            <Field label='Batas "perlu penguatan" (%)' hint="Materi di bawah batas ini ditandai lemah (30–90)">{(id) => <Input id={id} inputMode="numeric" value={f.ambang_lemah} onChange={(e) => setF({ ...f, ambang_lemah: e.target.value })} />}</Field>
            <Field label="Peserta bawaan">{(id) => <select id={id} className={sel} value={f.jenis_akses} onChange={(e) => setF({ ...f, jenis_akses: e.target.value as FormKomp['jenis_akses'] })}><option value="SEMUA">Semua guru</option><option value="TERBATAS">Guru tertentu saja</option></select>}</Field>
          </Card>
          <div className="grid gap-2 min-[700px]:grid-cols-3">
            {cek('acak_soal', 'Acak urutan soal', 'Setiap guru mendapat urutan soal berbeda')}
            {cek('acak_opsi', 'Acak pilihan jawaban', 'Urutan pilihan A–E diacak')}
            {cek('tampilkan_pembahasan', 'Tampilkan pembahasan', 'Guru melihat pembahasan setelah hasil dibuka')}
          </div>
          <Card className="flex flex-col gap-3 p-4">
            <div className="flex items-center justify-between gap-2"><h2 className="font-bold">Komposisi soal per kompetensi</h2><StatusBadge tone={total >= 1 && total <= 100 ? 'info' : 'danger'}>Total {total} soal</StatusBadge></div>
            <div className="grid gap-3 min-[600px]:grid-cols-4">
              {KOMPETENSI.map((k) => <Field key={k} label={LABEL_KOMPETENSI[k]!}>{(id) => <Input id={id} inputMode="numeric" value={f.komposisi[k]} onChange={(e) => setF({ ...f, komposisi: { ...f.komposisi, [k]: e.target.value } })} />}</Field>)}
            </div>
            <p className="text-xs text-ink-muted">Dipakai sebagai target saat menyusun paket tes. Disarankan minimal 3 soal per materi agar analisis penguasaan andal.</p>
          </Card>
          <p className="text-xs text-ink-muted">Batas "perlu penguatan" langsung dipakai pada analisis hasil tes. Aturan lain menjadi nilai awal formulir paket baru; paket yang sudah ada tidak berubah.</p>
        </>
      )}
      <ConfirmationDialog open={reset} title="Kembalikan ke aturan bawaan?" confirmLabel="Kembalikan" tone="danger" message="Durasi 60 menit, batas 60%, acak soal dan pilihan aktif, komposisi 10/10/5/5."
        onClose={() => setReset(false)} onConfirm={async () => { try { await tqFormat.resetKomp(); } catch (e) { throw new Error(errorMessage(e)); } setReset(false); await qc.invalidateQueries({ queryKey: [uid, 'tq.format.comp.get'] }); setF(null); setPesan({ ok: true, teks: 'Aturan kembali ke bawaan.' }); }} />
    </div>
  );
}
