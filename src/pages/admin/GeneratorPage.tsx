import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Bot, ClipboardCopy, FileInput, RotateCw } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { Button, Card, Field, Input, StatusBadge } from '@/components/ui';
import { ErrorBox } from '@/components/shared/Dialogs';
import { EmptyState, ErrorState, LoadingSkeleton } from '@/components/shared/States';
import { call, errorMessage } from '@/services/apiClient';
import { JENJANG, KESULITAN } from '@/services/assessmentService';
import { formatRupiah, formatTanggal } from '@/utils/format';
import { Judul, label, sel, useMapel } from './AssessmentPages';

/**
 * Generator Soal AI (AsmGenerator.gs, AsmAIAuto.gs).
 *  asm.gen.auto { jenjang, mapel_id, kelas?, materi_id?|materi, submateri?, jenis_soal, tingkat_kesulitan, jumlah ≤10, catatan? } → soal DRAFT (sumber AI) + biaya
 *  asm.gen.prompt {…} → { gen_id, prompt } untuk ditempel ke chatbot mana pun; asm.questions.import_ai { gen_id, teks } → impor hasil
 *  asm.gen.log.list → riwayat. Semua soal AI berhenti di DRAFT dan wajib ditinjau manusia sebelum terbit.
 */
type Hasil = { gen_id: string; tersimpan: unknown[]; duplikat: unknown[]; ditolak: { alasan?: string }[]; sisa: number; jumlah_diminta: number; jumlah_valid_total: number; catatan: string; ai?: { provider: string; model: string; biaya_idr: number } };
type Log = { gen_id: string; materi: string; jumlah_diminta: number; jumlah_valid: number; jumlah_duplikat: number; status: string; tanggal: string };
export function validasiGenerator(f: { mapel_id: string; materi: string; jumlah: string }, otomatis: boolean): string {
  if (!f.mapel_id) return 'Pilih mata pelajaran.';
  if (!f.materi.trim()) return 'Materi wajib diisi.';
  const n = Number(f.jumlah);
  if (!Number.isInteger(n) || n < 1) return 'Jumlah soal minimal 1.';
  if (otomatis && n > 10) return 'Pembuatan otomatis maksimal 10 soal per proses.';
  if (n > 50) return 'Maksimal 50 soal per proses.';
  return '';
}

export function GeneratorPage() {
  const { user } = useAuth();
  const uid = user?.user_id ?? 'anon';
  const qc = useQueryClient();
  const { mapel } = useMapel();
  const [f, setF] = useState({ jenjang: 'SD', kelas: '', mapel_id: '', materi: '', submateri: '', jenis_soal: 'PG', tingkat_kesulitan: 'SEDANG', jumlah: '5', catatan: '' });
  const [busy, setBusy] = useState('');
  const [galat, setGalat] = useState('');
  const [hasil, setHasil] = useState<Hasil | null>(null);
  const [prompt, setPrompt] = useState<{ gen_id: string; prompt: string } | null>(null);
  const [tempel, setTempel] = useState('');
  const [disalin, setDisalin] = useState(false);
  const log = useQuery({ queryKey: [uid, 'asm.gen.log.list'], queryFn: async () => (await call<Log[]>('asm.gen.log.list')) ?? [], retry: false });
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF((x) => ({ ...x, [k]: e.target.value }));
  const data = () => ({ ...f, mapel_id: f.mapel_id || mapel[0]?.mapel_id || '', materi: f.materi.trim(), jumlah: Number(f.jumlah), catatan: f.catatan.trim() });
  const segarkan = () => Promise.all(['asm.gen.log.list', 'asm.questions.list', 'asm.dashboard'].map((k) => qc.invalidateQueries({ queryKey: [uid, k] })));

  async function jalankan(mode: 'auto' | 'prompt') {
    const d = data(); const v = validasiGenerator({ ...f, mapel_id: d.mapel_id }, mode === 'auto'); if (v) { setGalat(v); return; }
    setGalat(''); setHasil(null); setPrompt(null); setBusy(mode);
    try {
      if (mode === 'auto') { setHasil(await call<Hasil>('asm.gen.auto', d)); await segarkan(); }
      else setPrompt(await call<{ gen_id: string; prompt: string }>('asm.gen.prompt', d));
    } catch (e) { setGalat(errorMessage(e)); } finally { setBusy(''); }
  }
  async function impor() {
    if (!prompt || !tempel.trim()) { setGalat('Tempel jawaban AI terlebih dahulu.'); return; }
    setGalat(''); setBusy('impor');
    try { setHasil(await call<Hasil>('asm.questions.import_ai', { gen_id: prompt.gen_id, teks: tempel })); setTempel(''); await segarkan(); } catch (e) { setGalat(errorMessage(e)); } finally { setBusy(''); }
  }
  return (
    <div className="flex flex-col gap-5">
      <Judul title="Generator Soal AI" sub="Buat draf soal dari materi; semua hasil wajib ditinjau guru sebelum terbit" />
      {galat && <ErrorBox message={galat} />}
      <Card className="flex flex-col gap-4 p-4">
        <div className="grid gap-4 min-[600px]:grid-cols-3">
          <Field label="Jenjang">{(id) => <select id={id} className={sel} value={f.jenjang} onChange={set('jenjang')}>{JENJANG.map((j) => <option key={j} value={j}>{j}</option>)}</select>}</Field>
          <Field label="Mapel *">{(id) => <select id={id} className={sel} value={f.mapel_id || mapel[0]?.mapel_id || ''} onChange={set('mapel_id')}>{mapel.map((m) => <option key={m.mapel_id} value={m.mapel_id}>{m.nama_mapel}</option>)}</select>}</Field>
          <Field label="Kelas">{(id) => <Input id={id} value={f.kelas} onChange={set('kelas')} maxLength={50} />}</Field>
          <Field label="Materi *">{(id) => <Input id={id} value={f.materi} onChange={set('materi')} maxLength={200} />}</Field>
          <Field label="Submateri">{(id) => <Input id={id} value={f.submateri} onChange={set('submateri')} maxLength={200} />}</Field>
          <Field label="Jumlah soal">{(id) => <Input id={id} inputMode="numeric" value={f.jumlah} onChange={set('jumlah')} />}</Field>
          <Field label="Jenis">{(id) => <select id={id} className={sel} value={f.jenis_soal} onChange={set('jenis_soal')}><option value="PG">Pilihan ganda</option><option value="MCMA">PG kompleks</option></select>}</Field>
          <Field label="Kesulitan">{(id) => <select id={id} className={sel} value={f.tingkat_kesulitan} onChange={set('tingkat_kesulitan')}>{KESULITAN.map((k) => <option key={k} value={k}>{label(k)}</option>)}</select>}</Field>
        </div>
        <Field label="Catatan untuk AI">{(id) => <Input id={id} value={f.catatan} onChange={set('catatan')} maxLength={500} placeholder="mis. gunakan konteks sehari-hari" />}</Field>
        <div className="flex flex-wrap gap-2">
          <Button loading={busy === 'auto'} onClick={() => void jalankan('auto')}><Bot className="h-4 w-4" aria-hidden="true" /> Buat otomatis (≤10 soal)</Button>
          <Button variant="secondary" loading={busy === 'prompt'} onClick={() => void jalankan('prompt')}><ClipboardCopy className="h-4 w-4" aria-hidden="true" /> Siapkan prompt manual</Button>
        </div>
        <p className="text-xs text-ink-muted">“Buat otomatis” memakai AI Engine (perlu API key aktif di Pengaturan AI; biaya tercatat). “Prompt manual” tanpa biaya API: salin prompt ke chatbot pilihan Anda, lalu tempel jawabannya di sini.</p>
      </Card>

      {prompt && (
        <Card className="flex flex-col gap-3 p-4">
          <div className="flex items-center justify-between gap-2"><h2 className="text-sm font-bold">Prompt (proses {prompt.gen_id})</h2>
            <Button size="sm" variant="secondary" onClick={async () => { try { await navigator.clipboard.writeText(prompt.prompt); setDisalin(true); window.setTimeout(() => setDisalin(false), 2000); } catch { setDisalin(false); } }}><ClipboardCopy className="h-4 w-4" aria-hidden="true" /> {disalin ? 'Tersalin' : 'Salin prompt'}</Button></div>
          <textarea readOnly aria-label="Prompt" rows={6} className="rounded-input border border-line bg-[#F7F8FC] p-3 font-mono text-[12px]" value={prompt.prompt} />
          <Field label="Tempel jawaban AI (JSON)">{(id) => <textarea id={id} rows={6} className="rounded-input border border-line-strong p-3 font-mono text-[12px]" value={tempel} onChange={(e) => setTempel(e.target.value)} />}</Field>
          <Button className="self-start" loading={busy === 'impor'} onClick={() => void impor()}><FileInput className="h-4 w-4" aria-hidden="true" /> Impor sebagai draf</Button>
        </Card>
      )}

      {hasil && (
        <div role="status" className="flex flex-col gap-1 rounded-input bg-success-bg px-3.5 py-3 text-[13px] text-success">
          <b>{hasil.tersimpan.length} soal tersimpan sebagai draf</b>
          <span>{hasil.duplikat.length} duplikat · {hasil.ditolak.length} ditolak{hasil.sisa > 0 ? ` · masih kurang ${hasil.sisa} soal` : ''}{hasil.ai ? ` · ${hasil.ai.provider} ${hasil.ai.model}, biaya ±${formatRupiah(Math.ceil(hasil.ai.biaya_idr))}` : ''}</span>
          {hasil.ditolak.length > 0 && <span className="text-danger">Alasan ditolak: {hasil.ditolak.slice(0, 3).map((x) => x.alasan).filter(Boolean).join('; ')}</span>}
          <Link to="/assessment/bank-soal" className="font-semibold underline">Tinjau di Bank Soal →</Link>
        </div>
      )}

      <section className="flex flex-col gap-2">
        <h2 className="text-lg font-bold">Riwayat proses</h2>
        {log.isLoading ? <LoadingSkeleton rows={3} /> : log.isError ? <ErrorState message={errorMessage(log.error)} onRetry={() => void log.refetch()} /> : !(log.data ?? []).length ? <EmptyState title="Belum ada proses" description="Riwayat pembuatan soal AI akan muncul di sini." /> : (
          <Card className="p-4">
            <ul className="flex flex-col divide-y divide-line">
              {log.data!.map((l) => (
                <li key={l.gen_id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-[13px]">
                  <span><b>{l.materi || '-'}</b><span className="block text-xs text-ink-muted">{formatTanggal(l.tanggal)} · {l.jumlah_valid}/{l.jumlah_diminta} soal · {l.jumlah_duplikat} duplikat</span></span>
                  <span className="flex items-center gap-2"><StatusBadge tone={l.status === 'SELESAI' ? 'success' : l.status === 'GAGAL' ? 'danger' : 'warning'}>{label(l.status)}</StatusBadge>
                    {l.jumlah_valid < l.jumlah_diminta && <Button size="sm" variant="secondary" loading={busy === l.gen_id} onClick={async () => { setBusy(l.gen_id); setGalat(''); try { setPrompt(await call('asm.gen.prompt', { lanjutkan_gen_id: l.gen_id })); setHasil(null); } catch (e) { setGalat(errorMessage(e)); } finally { setBusy(''); } }} aria-label={`Lanjutkan proses ${l.materi}`}><RotateCw className="h-4 w-4" aria-hidden="true" /> Lanjutkan</Button>}
                  </span>
                </li>
              ))}
            </ul>
          </Card>
        )}
      </section>
    </div>
  );
}
