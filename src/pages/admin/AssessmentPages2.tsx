import { useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Archive, ArrowDown, ArrowUp, CalendarPlus, ClipboardCheck, Copy, Download, ListChecks, Pencil, Plus, Trash2, Upload, XCircle } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { Button, Card, Field, Input, StatusBadge } from '@/components/ui';
import { ConfirmationDialog, ErrorBox, FormModal, dialogClass, useNativeDialog } from '@/components/shared/Dialogs';
import { DataTable, FilterSelect, SearchBar, type Column } from '@/components/tables/ListTools';
import { EmptyState, ErrorState, LoadingSkeleton } from '@/components/shared/States';
import { errorMessage } from '@/services/apiClient';
import { classCrud } from '@/services/classService';
import { studentCrud } from '@/services/studentService';
import { JENIS_PAKET, JENJANG, asm, keIsoWib, keLokalWib, type Paket, type Penugasan } from '@/services/assessmentService';
import { formatTanggal } from '@/utils/format';
import { unduhTeks } from '@/utils/download';
import { Judul, Notice, label, sel, useMapel } from './AssessmentPages';

const ST_PAKET: Record<string, 'neutral' | 'success'> = { DRAFT: 'neutral', PUBLISHED: 'success', ARCHIVED: 'neutral' };
const waktu = (v?: string) => (v ? new Date(v).toLocaleString('id-ID', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Jakarta' }) : '-');

/* ================= Paket Soal ================= */
type FormPaket = { nama_paket: string; jenis_paket: string; jenjang: string; kelas: string; mapel_id: string; materi: string; deskripsi: string; durasi_menit: string; nilai_maksimal: string; nilai_minimal: string; batas_percobaan: string; acak_soal: boolean; acak_jawaban: boolean; metode_bobot: string };
const PAKET_KOSONG: FormPaket = { nama_paket: '', jenis_paket: 'LATIHAN', jenjang: 'SD', kelas: '', mapel_id: '', materi: '', deskripsi: '', durasi_menit: '30', nilai_maksimal: '100', nilai_minimal: '70', batas_percobaan: '1', acak_soal: true, acak_jawaban: true, metode_bobot: 'SAMA' };
export function validasiPaket(f: FormPaket): string {
  if (!f.nama_paket.trim()) return 'Nama paket wajib diisi.';
  if (!f.mapel_id) return 'Pilih mata pelajaran.';
  const d = Number(f.durasi_menit), nm = Number(f.nilai_maksimal), kkm = Number(f.nilai_minimal), bp = Number(f.batas_percobaan);
  if (!Number.isInteger(d) || d < 1 || d > 300) return 'Durasi 1–300 menit.';
  if (!(nm >= 1 && nm <= 1000)) return 'Nilai maksimal 1–1000.';
  if (!(kkm >= 0 && kkm <= nm)) return 'KKM harus 0 sampai nilai maksimal.';
  if (!Number.isInteger(bp) || bp < 1 || bp > 10) return 'Batas percobaan 1–10.';
  return '';
}

export function PackagesPage() {
  const { user } = useAuth();
  const uid = user?.user_id ?? 'anon';
  const admin = user?.role === 'SUPERADMIN' || user?.role === 'ADMIN';
  const qc = useQueryClient();
  const { mapel, nama: namaMapel } = useMapel();
  const [status, setStatus] = useState('');
  const [cari, setCari] = useState('');
  const q = useQuery({ queryKey: [uid, 'asm.packages.list', status], queryFn: () => asm.paket.list({ status_paket: status, termasuk_arsip: status === 'ARCHIVED' }) });
  const [form, setForm] = useState<FormPaket>(PAKET_KOSONG);
  const [edit, setEdit] = useState<Paket | null>(null);
  const [buka, setBuka] = useState(false);
  const [susun, setSusun] = useState<Paket | null>(null);
  const [terbit, setTerbit] = useState<{ p: Paket; cek: { siap_terbit: boolean; jumlah_soal: number; masalah: string[]; peringatan: string[] } } | null>(null);
  const [arsip, setArsip] = useState<Paket | null>(null);
  const [notice, setNotice] = useState('');
  const [galat, setGalat] = useState('');
  const segarkan = async (p: string) => { setNotice(p); setGalat(''); await Promise.all(['asm.packages.list', 'asm.dashboard', 'asm.packages.get'].map((k) => qc.invalidateQueries({ queryKey: [uid, k] }))); };
  const rows = (q.data ?? []).filter((p) => !cari || `${p.nama_paket} ${p.materi}`.toLowerCase().includes(cari.toLowerCase()));
  const set = (k: keyof FormPaket) => (e: { target: { value: string } }) => setForm((x) => ({ ...x, [k]: e.target.value }));
  const data = () => ({ ...form, nama_paket: form.nama_paket.trim(), durasi_menit: Number(form.durasi_menit), nilai_maksimal: Number(form.nilai_maksimal), nilai_minimal: Number(form.nilai_minimal), batas_percobaan: Number(form.batas_percobaan) });

  async function cekTerbit(p: Paket) {
    setGalat('');
    try { const cek = await asm.paket.validate(p.paket_id); if (cek.siap_terbit) setTerbit({ p, cek }); else setGalat(`Paket "${p.nama_paket}" belum siap terbit: ${cek.masalah.join(' ')}`); } catch (e) { setGalat(errorMessage(e)); }
  }
  const kolom: Column<Paket>[] = [
    { key: 'nama', header: 'Paket', cell: (p) => <div><div className="font-semibold">{p.nama_paket}</div><div className="text-xs text-ink-muted">{label(p.jenis_paket)} · {namaMapel(p.mapel_id)} · {p.jenjang}{p.kelas ? ` ${p.kelas}` : ''}{p.materi ? ` · ${p.materi}` : ''}</div></div> },
    { key: 'soal', header: 'Soal', cell: (p) => <span className="text-[13px]">{p.jumlah_soal}/{p.maks_soal} soal · {p.durasi_menit} mnt · KKM {p.nilai_minimal}</span> },
    { key: 'st', header: 'Status', cell: (p) => <StatusBadge tone={ST_PAKET[p.status_paket] ?? 'neutral'}>{label(p.status_paket)}</StatusBadge> },
  ];
  const tindakan = (p: Paket) => {
    const boleh = admin || p.pembuat_paket === uid, draf = p.status_paket === 'DRAFT';
    return (
      <div className="flex flex-wrap justify-end gap-2">
        {boleh && draf && <Button variant="secondary" size="sm" onClick={() => setSusun(p)} aria-label={`Susun soal ${p.nama_paket}`}><ListChecks className="h-4 w-4" aria-hidden="true" /> Soal</Button>}
        {boleh && draf && <Button variant="secondary" size="sm" onClick={() => { setForm({ nama_paket: p.nama_paket, jenis_paket: p.jenis_paket, jenjang: p.jenjang, kelas: p.kelas, mapel_id: p.mapel_id, materi: p.materi, deskripsi: p.deskripsi, durasi_menit: String(p.durasi_menit), nilai_maksimal: String(p.nilai_maksimal), nilai_minimal: String(p.nilai_minimal), batas_percobaan: String(p.batas_percobaan), acak_soal: p.acak_soal, acak_jawaban: p.acak_jawaban, metode_bobot: p.metode_bobot || 'SAMA' }); setEdit(p); }} aria-label={`Ubah ${p.nama_paket}`}><Pencil className="h-4 w-4" aria-hidden="true" /></Button>}
        {boleh && draf && <Button size="sm" onClick={() => void cekTerbit(p)} aria-label={`Terbitkan ${p.nama_paket}`}><Upload className="h-4 w-4" aria-hidden="true" /> Terbitkan</Button>}
        <Button variant="secondary" size="sm" onClick={async () => { try { await asm.paket.duplicate(p.paket_id); await segarkan(`Salinan "${p.nama_paket}" dibuat sebagai draf.`); } catch (e) { setGalat(errorMessage(e)); } }} aria-label={`Duplikat ${p.nama_paket}`}><Copy className="h-4 w-4" aria-hidden="true" /></Button>
        {boleh && p.status_paket !== 'ARCHIVED' && <Button variant="secondary" size="sm" onClick={() => setArsip(p)} aria-label={`Arsipkan ${p.nama_paket}`}><Archive className="h-4 w-4" aria-hidden="true" /></Button>}
      </div>
    );
  };

  return (
    <div className="flex flex-col gap-5">
      <Judul title="Paket Soal" sub={q.data ? `${q.data.length} paket` : 'Memuat data...'} action={<Button onClick={() => { setForm({ ...PAKET_KOSONG, mapel_id: mapel[0]?.mapel_id ?? '' }); setEdit(null); setBuka(true); }}><Plus className="h-4 w-4" aria-hidden="true" /> Buat paket</Button>} />
      <Notice text={notice} onClose={() => setNotice('')} />
      {galat && <ErrorBox message={galat} />}
      <div className="flex flex-wrap gap-2.5">
        <SearchBar value={cari} onChange={setCari} placeholder="Cari nama paket..." label="Cari paket" />
        <FilterSelect label="Status" value={status} onChange={setStatus} options={[{ value: '', label: 'Draf & terbit' }, { value: 'DRAFT', label: 'Draf' }, { value: 'PUBLISHED', label: 'Terbit' }, { value: 'ARCHIVED', label: 'Arsip' }]} />
      </div>
      {q.isLoading ? <LoadingSkeleton rows={4} /> : q.isError ? <ErrorState message={errorMessage(q.error)} onRetry={() => void q.refetch()} /> : !rows.length ? <EmptyState title="Belum ada paket" description="Buat paket, susun soal yang sudah terbit, lalu terbitkan dan tugaskan." /> : (
        <DataTable rows={rows} columns={kolom} rowKey={(p) => p.paket_id} actions={tindakan}
          card={(p) => (
            <div className="flex flex-col gap-1">
              <div className="flex items-start justify-between gap-2"><div className="font-bold">{p.nama_paket}</div><StatusBadge tone={ST_PAKET[p.status_paket] ?? 'neutral'}>{label(p.status_paket)}</StatusBadge></div>
              <div className="text-xs text-ink-muted">{label(p.jenis_paket)} · {namaMapel(p.mapel_id)} · {p.jumlah_soal} soal · {p.durasi_menit} menit · KKM {p.nilai_minimal}</div>
            </div>
          )} />
      )}
      <p className="text-xs text-ink-muted">Paket terbit tidak bisa diubah; buat salinan untuk variasi. Mengarsipkan paket membatalkan penugasan aktifnya.</p>

      <FormModal open={buka || !!edit} title={edit ? 'Ubah paket' : 'Buat paket'} onClose={() => { setBuka(false); setEdit(null); }}
        onSubmit={async () => {
          const v = validasiPaket(form); if (v) throw new Error(v);
          try { if (edit) await asm.paket.update(edit.paket_id, data()); else await asm.paket.create(data()); } catch (e) { throw new Error(errorMessage(e)); }
          const baru = !edit; setBuka(false); setEdit(null); await segarkan(baru ? 'Paket dibuat sebagai draf. Lanjutkan dengan menyusun soal.' : 'Paket diperbarui.');
        }}>
        <Field label="Nama paket *">{(id) => <Input id={id} value={form.nama_paket} onChange={set('nama_paket')} maxLength={200} />}</Field>
        <div className="grid gap-4 min-[480px]:grid-cols-3">
          <Field label="Jenis">{(id) => <select id={id} className={sel} value={form.jenis_paket} onChange={set('jenis_paket')}>{JENIS_PAKET.map((j) => <option key={j} value={j}>{label(j)}</option>)}</select>}</Field>
          <Field label="Jenjang *">{(id) => <select id={id} className={sel} value={form.jenjang} onChange={set('jenjang')}>{JENJANG.map((j) => <option key={j} value={j}>{j}</option>)}</select>}</Field>
          <Field label="Kelas (keterangan)" hint="Tidak membatasi soal: soal bisa diambil dari semua kelas di jenjang yang sama.">{(id) => <Input id={id} value={form.kelas} onChange={set('kelas')} maxLength={100} placeholder="mis. 6 atau 4–6" />}</Field>
          <Field label="Mapel *">{(id) => <select id={id} className={sel} value={form.mapel_id} onChange={set('mapel_id')}><option value="">Pilih…</option>{mapel.map((m) => <option key={m.mapel_id} value={m.mapel_id}>{m.nama_mapel}</option>)}</select>}</Field>
          <Field label="Materi">{(id) => <Input id={id} value={form.materi} onChange={set('materi')} maxLength={200} />}</Field>
          <Field label="Durasi (menit) *">{(id) => <Input id={id} inputMode="numeric" value={form.durasi_menit} onChange={set('durasi_menit')} />}</Field>
          <Field label="Nilai maksimal">{(id) => <Input id={id} inputMode="numeric" value={form.nilai_maksimal} onChange={set('nilai_maksimal')} />}</Field>
          <Field label="KKM">{(id) => <Input id={id} inputMode="numeric" value={form.nilai_minimal} onChange={set('nilai_minimal')} />}</Field>
          <Field label="Batas percobaan">{(id) => <Input id={id} inputMode="numeric" value={form.batas_percobaan} onChange={set('batas_percobaan')} />}</Field>
        </div>
        <div className="flex flex-wrap gap-4 text-[14px]">
          <label className="flex items-center gap-2"><input type="checkbox" checked={form.acak_soal} onChange={(e) => setForm((x) => ({ ...x, acak_soal: e.target.checked }))} /> Acak urutan soal</label>
          <label className="flex items-center gap-2"><input type="checkbox" checked={form.acak_jawaban} onChange={(e) => setForm((x) => ({ ...x, acak_jawaban: e.target.checked }))} /> Acak urutan jawaban</label>
          <label className="flex items-center gap-2"><input type="checkbox" checked={form.metode_bobot === 'BEDA'} onChange={(e) => setForm((x) => ({ ...x, metode_bobot: e.target.checked ? 'BEDA' : 'SAMA' }))} /> Bobot berbeda per soal</label>
        </div>
        <Field label="Deskripsi">{(id) => <Input id={id} value={form.deskripsi} onChange={set('deskripsi')} maxLength={1000} />}</Field>
      </FormModal>
      <SusunSoal paket={susun} namaMapel={namaMapel} onClose={() => setSusun(null)} onDone={(p) => { setSusun(null); void segarkan(p); }} />
      <ConfirmationDialog open={!!terbit} title="Terbitkan paket?" confirmLabel="Terbitkan" onClose={() => setTerbit(null)}
        message={terbit && <><b>{terbit.p.nama_paket}</b>{terbit.cek.peringatan.length > 0 && <ul className="mt-2 list-disc pl-5 text-warning">{terbit.cek.peringatan.map((m) => <li key={m}>{m}</li>)}</ul>}<p className="mt-2">{terbit.cek.jumlah_soal} soal. Setelah terbit, paket tidak bisa diubah dan siap ditugaskan.</p></>}
        onConfirm={async () => { if (!terbit) return; try { await asm.paket.publish(terbit.p.paket_id); } catch (e) { throw new Error(errorMessage(e)); } const n = terbit.p.nama_paket; setTerbit(null); await segarkan(`Paket "${n}" terbit dan siap ditugaskan.`); }} />
      <ConfirmationDialog open={!!arsip} title="Arsipkan paket?" tone="danger" confirmLabel="Arsipkan" onClose={() => setArsip(null)} message={<><b>{arsip?.nama_paket}</b> diarsipkan dan semua penugasan aktifnya dibatalkan. Hasil yang sudah ada tetap tersimpan.</>}
        onConfirm={async () => { if (!arsip) return; let r; try { r = await asm.paket.archive(arsip.paket_id); } catch (e) { throw new Error(errorMessage(e)); } setArsip(null); await segarkan(`Paket diarsipkan${r?.penugasan_dibatalkan ? `; ${r.penugasan_dibatalkan} penugasan dibatalkan` : ''}.`); }} />
    </div>
  );
}

/** Daftar kelas unik, urut angka (4, 5, 6, …); kosong ('') di akhir. */
export function urutKelas(xs: string[]): string[] {
  const u = [...new Set(xs.map((x) => String(x ?? '').trim()))];
  return u.sort((a, b) => (a === '' ? 1 : b === '' ? -1 : (parseFloat(a) || 0) - (parseFloat(b) || 0) || a.localeCompare(b)));
}

/** Menyusun soal paket: pilih dari soal PUBLISHED dengan mapel & jenjang yang sama, dari SEMUA kelas di jenjang itu; urutan bisa diatur. */
function SusunSoal({ paket, namaMapel, onClose, onDone }: { paket: Paket | null; namaMapel: (id: string) => string; onClose: () => void; onDone: (p: string) => void }) {
  const { user } = useAuth();
  const ref = useNativeDialog(!!paket, onClose);
  const det = useQuery({ queryKey: [user?.user_id, 'asm.packages.get', paket?.paket_id], queryFn: () => asm.paket.get(paket!.paket_id), enabled: !!paket, retry: false });
  const bank = useQuery({ queryKey: [user?.user_id, 'asm.questions.list', 'terbit', paket?.mapel_id, paket?.jenjang], queryFn: () => asm.soal.listSemua({ status_soal: 'PUBLISHED', mapel_id: paket!.mapel_id, jenjang: paket!.jenjang }), enabled: !!paket, retry: false });
  const [pilih, setPilih] = useState<{ soal_id: string; pertanyaan: string; bobot: number }[] | null>(null);
  const [cari, setCari] = useState('');
  const [kls, setKls] = useState('');
  const [batas, setBatas] = useState(100);
  const [galat, setGalat] = useState('');
  const [simpan, setSimpan] = useState(false);
  const kunci = paket?.paket_id ?? '';
  const [untuk, setUntuk] = useState('');
  if (paket && det.data && untuk !== kunci) { setUntuk(kunci); setPilih(det.data.soal.map((s) => ({ soal_id: s.soal_id, pertanyaan: s.pertanyaan, bobot: s.bobot || 1 }))); }
  if (!paket && untuk) { setUntuk(''); setPilih(null); setCari(''); setKls(''); setBatas(100); setGalat(''); }
  const daftar = pilih ?? [];
  const ids = new Set(daftar.map((x) => x.soal_id));
  const daftarKelas = urutKelas((bank.data?.soal ?? []).map((s) => s.kelas));
  const tersedia = (bank.data?.soal ?? []).filter((s) => !ids.has(s.soal_id) && (!kls || (kls === '-' ? !s.kelas : s.kelas === kls)) && (!cari || `${s.pertanyaan} ${s.materi}`.toLowerCase().includes(cari.toLowerCase())));
  const pindah = (i: number, d: number) => setPilih((x) => { const n = [...(x ?? [])]; const j = i + d; if (j < 0 || j >= n.length) return n; [n[i], n[j]] = [n[j]!, n[i]!]; return n; });
  const beda = paket?.metode_bobot === 'BEDA';
  return (
    <dialog ref={ref} aria-label="Susun soal paket" className={dialogClass.replace('560px', '900px')}>
      {paket && (
        <div className="flex max-h-[calc(100vh-24px)] flex-col">
          <header className="flex items-start justify-between gap-3 border-b border-line px-6 py-4"><div><h2 className="text-lg font-bold">Susun soal: {paket.nama_paket}</h2><p className="text-sm text-ink-muted">{namaMapel(paket.mapel_id)} · {paket.jenjang} · maks {paket.maks_soal} soal</p></div><Button variant="ghost" size="sm" onClick={onClose}>Tutup</Button></header>
          <div className="grid min-h-0 flex-1 gap-4 overflow-y-auto px-6 py-5 min-[760px]:grid-cols-2">
            <section className="flex min-w-0 flex-col gap-2">
              <h3 className="text-sm font-bold">Soal dalam paket ({daftar.length})</h3>
              {det.isLoading ? <LoadingSkeleton rows={3} /> : !daftar.length ? <p className="text-sm text-ink-muted">Belum ada soal. Tambahkan dari daftar soal terbit.</p> : (
                <ol className="flex flex-col gap-1.5">
                  {daftar.map((s, i) => (
                    <li key={s.soal_id} className="flex items-start gap-2 rounded-input border border-line p-2 text-[13px]">
                      <b className="w-6 shrink-0">{i + 1}.</b><span className="line-clamp-2 flex-1">{s.pertanyaan}</span>
                      {beda && <input aria-label={`Bobot soal ${i + 1}`} inputMode="decimal" className="h-9 w-14 rounded-input border border-line-strong px-2" value={s.bobot} onChange={(e) => setPilih((x) => (x ?? []).map((y, j) => (j === i ? { ...y, bobot: Number(e.target.value) || 0 } : y)))} />}
                      <button type="button" onClick={() => pindah(i, -1)} disabled={i === 0} className="p-1 disabled:opacity-30" aria-label={`Naikkan soal ${i + 1}`}><ArrowUp className="h-4 w-4" aria-hidden="true" /></button>
                      <button type="button" onClick={() => pindah(i, 1)} disabled={i === daftar.length - 1} className="p-1 disabled:opacity-30" aria-label={`Turunkan soal ${i + 1}`}><ArrowDown className="h-4 w-4" aria-hidden="true" /></button>
                      <button type="button" onClick={() => setPilih((x) => (x ?? []).filter((_, j) => j !== i))} className="p-1 text-danger" aria-label={`Keluarkan soal ${i + 1}`}><Trash2 className="h-4 w-4" aria-hidden="true" /></button>
                    </li>
                  ))}
                </ol>
              )}
            </section>
            <section className="flex min-w-0 flex-col gap-2">
              <h3 className="text-sm font-bold">Soal terbit tersedia ({tersedia.length})</h3>
              <p className="text-xs text-ink-muted">Dari semua kelas jenjang {paket.jenjang} untuk mapel ini. Kelas pada paket hanya keterangan, tidak membatasi soal.</p>
              <div className="flex flex-wrap gap-2">
                <div className="min-w-40 flex-1"><Input aria-label="Cari soal tersedia" placeholder="Cari pertanyaan atau materi..." value={cari} onChange={(e) => { setCari(e.target.value); setBatas(100); }} /></div>
                <select aria-label="Saring kelas" className="h-12 rounded-input border border-line-strong bg-surface px-3 text-[14px]" value={kls} onChange={(e) => { setKls(e.target.value); setBatas(100); }}>
                  <option value="">Semua kelas ({paket.jenjang})</option>
                  {daftarKelas.map((k) => <option key={k} value={k || '-'}>{k ? `Kelas ${k}` : 'Tanpa kelas'}</option>)}
                </select>
              </div>
              {bank.isLoading ? <LoadingSkeleton rows={3} /> : bank.isError ? <ErrorBox message={errorMessage(bank.error)} /> : !tersedia.length ? <p className="text-sm text-ink-muted">Tidak ada soal terbit lain untuk mapel dan jenjang ini.</p> : (
                <ul className="flex flex-col gap-1.5">
                  {tersedia.slice(0, batas).map((s) => (
                    <li key={s.soal_id} className="flex items-start gap-2 rounded-input border border-line p-2 text-[13px]">
                      <span className="flex-1"><span className="line-clamp-2">{s.pertanyaan}</span><span className="text-xs text-ink-muted">{s.kelas ? `Kelas ${s.kelas} · ` : ''}{s.materi} · {s.jenis_soal === 'MCMA' ? 'PG kompleks' : 'PG'} · {label(s.tingkat_kesulitan)}</span></span>
                      <Button size="sm" variant="secondary" disabled={daftar.length >= paket.maks_soal} onClick={() => setPilih((x) => [...(x ?? []), { soal_id: s.soal_id, pertanyaan: s.pertanyaan, bobot: 1 }])} aria-label={`Tambahkan soal ${s.soal_id}`}><Plus className="h-4 w-4" aria-hidden="true" /></Button>
                    </li>
                  ))}
                </ul>
              )}
              {tersedia.length > batas && (
                <Button variant="secondary" size="sm" className="self-start" onClick={() => setBatas((b) => b + 100)}>Tampilkan 100 soal lagi (sisa {tersedia.length - batas})</Button>
              )}
            </section>
          </div>
          <footer className="flex flex-col gap-2 border-t border-line px-6 py-4">
            {galat && <ErrorBox message={galat} />}
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={onClose}>Batal</Button>
              <Button loading={simpan} onClick={async () => {
                if (daftar.length > paket.maks_soal) { setGalat(`Maksimal ${paket.maks_soal} soal.`); return; }
                if (beda && daftar.some((s) => !(s.bobot > 0 && s.bobot <= 100))) { setGalat('Bobot tiap soal harus lebih dari 0 dan paling besar 100.'); return; }
                setSimpan(true); setGalat('');
                try { await asm.paket.setSoal(paket.paket_id, daftar.map((s) => (beda ? { soal_id: s.soal_id, bobot: s.bobot } : { soal_id: s.soal_id }))); onDone(`${daftar.length} soal disimpan di paket "${paket.nama_paket}".`); }
                catch (e) { setGalat(errorMessage(e)); } finally { setSimpan(false); }
              }}>Simpan susunan</Button>
            </div>
          </footer>
        </div>
      )}
    </dialog>
  );
}

/* ================= Penugasan ================= */
type FormTugas = { paket_id: string; target_tipe: string; target_id: string; mulai: string; selesai: string; durasi_menit: string; batas_percobaan: string; instruksi: string; buka_hasil: string; buka_tanggal: string };
export function validasiTugas(f: FormTugas): string {
  if (!f.paket_id) return 'Pilih paket.';
  if (!f.target_id) return f.target_tipe === 'KELAS' ? 'Pilih kelas.' : 'Pilih siswa.';
  if (!f.mulai || !f.selesai) return 'Isi waktu mulai dan selesai.';
  if (f.selesai <= f.mulai) return 'Waktu selesai harus setelah waktu mulai.';
  const d = Number(f.durasi_menit), b = Number(f.batas_percobaan);
  if (!Number.isInteger(d) || d < 1 || d > 300) return 'Durasi 1–300 menit.';
  if (!Number.isInteger(b) || b < 1 || b > 10) return 'Batas percobaan 1–10.';
  if (f.buka_hasil === 'TANGGAL' && !f.buka_tanggal) return 'Isi tanggal hasil dibuka.';
  return '';
}
export function AssignmentsPage() {
  const { user, can } = useAuth();
  const uid = user?.user_id ?? 'anon';
  const qc = useQueryClient();
  const [status, setStatus] = useState('AKTIF');
  const q = useQuery({ queryKey: [uid, 'asm.assign.list', status], queryFn: () => asm.tugas.list({ status }) });
  const pk = useQuery({ queryKey: [uid, 'asm.packages.list', 'PUBLISHED'], queryFn: () => asm.paket.list({ status_paket: 'PUBLISHED' }) });
  const kls = useQuery({ queryKey: [uid, 'classes.list'], queryFn: classCrud.list, enabled: can('KELAS'), retry: false });
  const sis = useQuery({ queryKey: [uid, 'students.list'], queryFn: studentCrud.list, enabled: can('SISWA'), retry: false });
  const kosong: FormTugas = { paket_id: '', target_tipe: 'KELAS', target_id: '', mulai: '', selesai: '', durasi_menit: '', batas_percobaan: '', instruksi: '', buka_hasil: 'SETELAH_SELESAI', buka_tanggal: '' };
  const [f, setF] = useState<FormTugas | null>(null);
  const [perpanjang, setPerpanjang] = useState<Penugasan | null>(null);
  const [baru, setBaru] = useState('');
  const [batal, setBatal] = useState<Penugasan | null>(null);
  const [notice, setNotice] = useState('');
  const segarkan = async (p: string) => { setNotice(p); await Promise.all(['asm.assign.list', 'asm.dashboard'].map((k) => qc.invalidateQueries({ queryKey: [uid, k] }))); };
  const set = (k: keyof FormTugas) => (e: { target: { value: string } }) => setF((x) => x && ({ ...x, [k]: e.target.value, ...(k === 'target_tipe' ? { target_id: '' } : {}), ...(k === 'paket_id' ? (() => { const p = pk.data?.find((y) => y.paket_id === e.target.value); return p ? { durasi_menit: String(p.durasi_menit), batas_percobaan: String(p.batas_percobaan) } : {}; })() : {}) }));
  const kolom: Column<Penugasan>[] = [
    { key: 'paket', header: 'Paket', cell: (t) => <div><div className="font-semibold">{t.nama_paket || t.paket_id}</div><div className="text-xs text-ink-muted">{t.target_tipe === 'KELAS' ? 'Kelas' : 'Siswa'}: {t.target_nama || t.target_id}</div></div> },
    { key: 'waktu', header: 'Waktu', cell: (t) => <span className="text-[13px]">{waktu(t.mulai)} – {waktu(t.selesai)}<span className="block text-xs text-ink-muted">{t.durasi_menit} menit · {t.batas_percobaan}× percobaan</span></span> },
    { key: 'hasil', header: 'Hasil dibuka', cell: (t) => <span className="text-[13px]">{t.buka_hasil_pada === 'LANGSUNG' ? 'Langsung' : t.buka_hasil_pada === 'SETELAH_SELESAI' || !t.buka_hasil_pada ? 'Setelah tugas ditutup' : waktu(t.buka_hasil_pada)}</span> },
    { key: 'st', header: 'Status', cell: (t) => <StatusBadge tone={t.status === 'AKTIF' ? 'success' : 'neutral'}>{label(t.status)}</StatusBadge> },
  ];
  return (
    <div className="flex flex-col gap-5">
      <Judul title="Penugasan" sub={q.data ? `${q.data.length} penugasan` : 'Memuat data...'} action={<Button onClick={() => setF(kosong)}><Plus className="h-4 w-4" aria-hidden="true" /> Tugaskan paket</Button>} />
      <Notice text={notice} onClose={() => setNotice('')} />
      <FilterSelect label="Status" value={status} onChange={setStatus} options={[{ value: 'AKTIF', label: 'Aktif' }, { value: 'DIBATALKAN', label: 'Dibatalkan' }, { value: '', label: 'Semua' }]} />
      {q.isLoading ? <LoadingSkeleton rows={4} /> : q.isError ? <ErrorState message={errorMessage(q.error)} onRetry={() => void q.refetch()} /> : !(q.data ?? []).length ? <EmptyState title="Belum ada penugasan" description="Tugaskan paket yang sudah terbit ke kelas atau siswa." /> : (
        <DataTable rows={q.data!} columns={kolom} rowKey={(t) => t.penugasan_id}
          actions={(t) => t.status === 'AKTIF' ? (
            <div className="flex flex-wrap justify-end gap-2">
              <Button variant="secondary" size="sm" onClick={() => { setBaru(keLokalWib(t.selesai)); setPerpanjang(t); }} aria-label={`Perpanjang ${t.nama_paket} ${t.target_nama}`}><CalendarPlus className="h-4 w-4" aria-hidden="true" /> Perpanjang</Button>
              <Button variant="danger" size="sm" onClick={() => setBatal(t)} aria-label={`Batalkan ${t.nama_paket} ${t.target_nama}`}><XCircle className="h-4 w-4" aria-hidden="true" /></Button>
            </div>
          ) : null}
          card={(t) => (
            <div className="flex flex-col gap-1">
              <div className="flex items-start justify-between gap-2"><div className="font-bold">{t.nama_paket}</div><StatusBadge tone={t.status === 'AKTIF' ? 'success' : 'neutral'}>{label(t.status)}</StatusBadge></div>
              <div className="text-xs text-ink-muted">{t.target_tipe === 'KELAS' ? 'Kelas' : 'Siswa'} {t.target_nama} · {waktu(t.mulai)} – {waktu(t.selesai)} · {t.durasi_menit} menit</div>
            </div>
          )} />
      )}
      <FormModal open={!!f} title="Tugaskan paket" description="Hanya paket yang sudah terbit. Waktu dalam WIB." submitLabel="Tugaskan" onClose={() => setF(null)}
        onSubmit={async () => {
          if (!f) return; const v = validasiTugas(f); if (v) throw new Error(v);
          try {
            await asm.tugas.create({ paket_id: f.paket_id, target_tipe: f.target_tipe, target_id: f.target_id, mulai: keIsoWib(f.mulai), selesai: keIsoWib(f.selesai), durasi_menit: Number(f.durasi_menit), batas_percobaan: Number(f.batas_percobaan), instruksi: f.instruksi.trim(), buka_hasil_pada: f.buka_hasil === 'TANGGAL' ? keIsoWib(f.buka_tanggal) : f.buka_hasil });
          } catch (e) { throw new Error(errorMessage(e)); }
          setF(null); await segarkan('Penugasan dibuat. Siswa dapat mengerjakan sesuai jadwal.');
        }}>
        {f && <>
          <Field label="Paket *" hint={pk.data && !pk.data.length ? 'Belum ada paket terbit.' : undefined}>{(id, h) => <select id={id} aria-describedby={h} className={sel} value={f.paket_id} onChange={set('paket_id')}><option value="">Pilih paket…</option>{(pk.data ?? []).map((p) => <option key={p.paket_id} value={p.paket_id}>{p.nama_paket} ({p.jumlah_soal} soal)</option>)}</select>}</Field>
          <div className="grid gap-4 min-[480px]:grid-cols-2">
            <Field label="Ditugaskan ke">{(id) => <select id={id} className={sel} value={f.target_tipe} onChange={set('target_tipe')}><option value="KELAS">Kelas</option><option value="SISWA">Satu siswa</option></select>}</Field>
            <Field label={f.target_tipe === 'KELAS' ? 'Kelas *' : 'Siswa *'} hint={f.target_tipe === 'KELAS' ? (kls.isError ? errorMessage(kls.error) : undefined) : sis.isError ? errorMessage(sis.error) : undefined}>
              {(id, h) => f.target_tipe === 'KELAS'
                ? <select id={id} aria-describedby={h} className={sel} value={f.target_id} onChange={set('target_id')}><option value="">Pilih kelas…</option>{(kls.data ?? []).filter((k) => String(k.status_kelas ?? 'AKTIF').toUpperCase() !== 'NONAKTIF').map((k) => <option key={k.kelas_id} value={k.kelas_id}>{k.nama_kelas}</option>)}</select>
                : <select id={id} aria-describedby={h} className={sel} value={f.target_id} onChange={set('target_id')}><option value="">Pilih siswa…</option>{(sis.data ?? []).map((s) => <option key={s.siswa_id} value={s.siswa_id}>{s.nama_lengkap}</option>)}</select>}
            </Field>
            <Field label="Mulai *">{(id) => <Input id={id} type="datetime-local" value={f.mulai} onChange={set('mulai')} />}</Field>
            <Field label="Selesai *">{(id) => <Input id={id} type="datetime-local" value={f.selesai} min={f.mulai} onChange={set('selesai')} />}</Field>
            <Field label="Durasi (menit)">{(id) => <Input id={id} inputMode="numeric" value={f.durasi_menit} onChange={set('durasi_menit')} />}</Field>
            <Field label="Batas percobaan">{(id) => <Input id={id} inputMode="numeric" value={f.batas_percobaan} onChange={set('batas_percobaan')} />}</Field>
            <Field label="Hasil & pembahasan dibuka">{(id) => <select id={id} className={sel} value={f.buka_hasil} onChange={set('buka_hasil')}><option value="SETELAH_SELESAI">Setelah tugas ditutup</option><option value="LANGSUNG">Langsung setelah siswa selesai</option><option value="TANGGAL">Pada tanggal tertentu</option></select>}</Field>
            {f.buka_hasil === 'TANGGAL' && <Field label="Tanggal dibuka *">{(id) => <Input id={id} type="datetime-local" value={f.buka_tanggal} onChange={set('buka_tanggal')} />}</Field>}
          </div>
          <Field label="Instruksi untuk siswa">{(id) => <Input id={id} value={f.instruksi} onChange={set('instruksi')} maxLength={1000} />}</Field>
        </>}
      </FormModal>
      <FormModal open={!!perpanjang} title="Perpanjang waktu" description={perpanjang ? `${perpanjang.nama_paket} · ${perpanjang.target_nama}` : undefined} submitLabel="Simpan" onClose={() => setPerpanjang(null)}
        onSubmit={async () => {
          if (!perpanjang) return; if (!baru) throw new Error('Isi waktu selesai baru.');
          try { await asm.tugas.update(perpanjang.penugasan_id, { selesai: keIsoWib(baru) }); } catch (e) { throw new Error(errorMessage(e)); }
          setPerpanjang(null); await segarkan('Waktu penugasan diperbarui.');
        }}>
        <Field label="Selesai baru (WIB) *" hint="Setelah ada siswa yang mengerjakan, waktu hanya boleh diperpanjang.">{(id, h) => <Input id={id} aria-describedby={h} type="datetime-local" value={baru} onChange={(e) => setBaru(e.target.value)} />}</Field>
      </FormModal>
      <ConfirmationDialog open={!!batal} title="Batalkan penugasan?" tone="danger" confirmLabel="Batalkan penugasan" onClose={() => setBatal(null)} message={<><b>{batal?.nama_paket}</b> untuk {batal?.target_nama} dibatalkan. Siswa tidak bisa mulai mengerjakan lagi; hasil yang sudah ada tetap tersimpan.</>}
        onConfirm={async () => { if (!batal) return; try { await asm.tugas.cancel(batal.penugasan_id); } catch (e) { throw new Error(errorMessage(e)); } setBatal(null); await segarkan('Penugasan dibatalkan.'); }} />
    </div>
  );
}

/* ================= Hasil & Analisis ================= */
const TANDA: Record<string, string> = { SAMPEL_KECIL: 'Peserta sedikit', TERLALU_SULIT: 'Terlalu sulit', TERLALU_MUDAH: 'Terlalu mudah', DAYA_BEDA_NEGATIF: 'Daya beda negatif', DAYA_BEDA_RENDAH: 'Daya beda rendah' };
export function ResultsPage() {
  const { user } = useAuth();
  const uid = user?.user_id ?? 'anon';
  const tugas = useQuery({ queryKey: [uid, 'asm.assign.list', ''], queryFn: () => asm.tugas.list({}) });
  const [pg, setPg] = useState('');
  const [mode, setMode] = useState('TERBAIK');
  const [tab, setTab] = useState<'siswa' | 'butir' | 'materi'>('siswa');
  const [galat, setGalat] = useState('');
  const pilihan = useMemo(() => (tugas.data ?? []), [tugas.data]);
  const aktif = pg || pilihan[0]?.penugasan_id || '';
  const f = { penugasan_id: aktif, percobaan: mode };
  const sum = useQuery({ queryKey: [uid, 'asm.results.summary', f], queryFn: () => asm.hasil.summary(f), enabled: !!aktif, retry: false });
  const list = useQuery({ queryKey: [uid, 'asm.results.list', f], queryFn: () => asm.hasil.list(f), enabled: !!aktif && tab === 'siswa', retry: false });
  const butir = useQuery({ queryKey: [uid, 'asm.analysis.items', f], queryFn: () => asm.hasil.butir(f), enabled: !!aktif && tab === 'butir', retry: false });
  const materi = useQuery({ queryKey: [uid, 'asm.analysis.materi', f], queryFn: () => asm.hasil.materi(f), enabled: !!aktif && tab === 'materi', retry: false });
  const s = sum.data;
  async function ekspor() {
    setGalat('');
    try { const r = await asm.hasil.ekspor({ ...f, jenis: tab === 'siswa' ? 'HASIL' : tab === 'butir' ? 'BUTIR' : 'MATERI' }); unduhTeks(r.isi, r.nama_file, 'text/csv;charset=utf-8'); } catch (e) { setGalat(errorMessage(e)); }
  }
  return (
    <div className="flex flex-col gap-5">
      <Judul title="Hasil & Analisis" sub="Nilai siswa, analisis butir soal, dan penguasaan materi per penugasan" action={aktif ? <Button variant="secondary" onClick={() => void ekspor()}><Download className="h-4 w-4" aria-hidden="true" /> Unduh CSV</Button> : undefined} />
      {galat && <ErrorBox message={galat} />}
      {tugas.isLoading ? <LoadingSkeleton rows={3} /> : tugas.isError ? <ErrorState message={errorMessage(tugas.error)} onRetry={() => void tugas.refetch()} /> : !pilihan.length ? <EmptyState title="Belum ada penugasan" description="Hasil muncul setelah siswa mengerjakan penugasan." /> : (
        <>
          <div className="flex flex-wrap items-end gap-2.5">
            <Field label="Penugasan">{(id) => <select id={id} className={`${sel} min-w-[280px]`} value={aktif} onChange={(e) => setPg(e.target.value)}>{pilihan.map((t) => <option key={t.penugasan_id} value={t.penugasan_id}>{t.nama_paket} · {t.target_nama || t.target_id}{t.status !== 'AKTIF' ? ' (dibatalkan)' : ''}</option>)}</select>}</Field>
            <FilterSelect label="Percobaan" value={mode} onChange={setMode} options={[{ value: 'TERBAIK', label: 'Terbaik' }, { value: 'TERAKHIR', label: 'Terakhir' }, { value: 'SEMUA', label: 'Semua' }]} />
          </div>
          {sum.isLoading ? <LoadingSkeleton rows={2} /> : sum.isError ? <ErrorBox message={errorMessage(sum.error)} /> : s && (
            <div className="grid grid-cols-2 gap-3 min-[900px]:grid-cols-4">
              <Card className="p-4"><div className="text-xs text-ink-muted">Sudah mengerjakan</div><div className="text-2xl font-extrabold">{s.jumlah_hasil}{s.peserta_target !== undefined ? <span className="text-sm text-ink-muted"> / {s.peserta_target}</span> : null}</div>{s.sedang_mengerjakan ? <div className="text-xs text-ink-muted">{s.sedang_mengerjakan} sedang mengerjakan</div> : null}</Card>
              <Card className="p-4"><div className="text-xs text-ink-muted">Rata-rata</div><div className="text-2xl font-extrabold">{s.statistik_nilai.rata}</div><div className="text-xs text-ink-muted">median {s.statistik_nilai.median} · {s.statistik_nilai.min}–{s.statistik_nilai.maks}</div></Card>
              <Card className="p-4"><div className="text-xs text-ink-muted">Tuntas</div><div className="text-2xl font-extrabold text-success">{s.persen_lulus}%</div><div className="text-xs text-ink-muted">{s.lulus} tuntas · {s.tidak_lulus} belum</div></Card>
              <Card className="p-4"><div className="text-xs text-ink-muted">Belum mengerjakan</div><div className="text-2xl font-extrabold">{s.jumlah_belum_mengerjakan ?? '-'}</div>{s.belum_mengerjakan?.length ? <div className="line-clamp-2 text-xs text-ink-muted">{s.belum_mengerjakan.slice(0, 6).map((x) => x.nama_siswa || x.siswa_id).join(', ')}</div> : null}</Card>
            </div>
          )}
          {s && s.distribusi_persen.some((d) => d.jumlah) && (
            <Card className="p-4">
              <h2 className="mb-2 text-sm font-bold">Sebaran nilai (%)</h2>
              <div className="flex h-28 items-end gap-1.5" role="img" aria-label={`Sebaran nilai: ${s.distribusi_persen.map((d) => `${d.rentang}: ${d.jumlah}`).join(', ')}`}>
                {s.distribusi_persen.map((d) => { const maks = Math.max(1, ...s.distribusi_persen.map((x) => x.jumlah)); return (
                  <div key={d.rentang} className="flex flex-1 flex-col items-center gap-1"><span className="text-[11px] font-semibold">{d.jumlah || ''}</span><span className="w-full rounded-t bg-primary" style={{ height: `${(d.jumlah / maks) * 80}px` }} /><span className="text-[10px] text-ink-muted">{d.rentang}</span></div>
                ); })}
              </div>
            </Card>
          )}
          <div role="tablist" aria-label="Analisis" className="flex gap-2">
            {([['siswa', 'Per siswa'], ['butir', 'Analisis butir'], ['materi', 'Per materi']] as const).map(([k, l]) => <Button key={k} role="tab" aria-selected={tab === k} size="sm" variant={tab === k ? 'primary' : 'secondary'} onClick={() => setTab(k)}>{l}</Button>)}
          </div>
          {tab === 'siswa' && (list.isLoading ? <LoadingSkeleton rows={4} /> : list.isError ? <ErrorBox message={errorMessage(list.error)} /> : !(list.data ?? []).length ? <EmptyState title="Belum ada hasil" description="Belum ada siswa yang menyelesaikan penugasan ini." /> : (
            <Card className="overflow-x-auto p-0">
              <table className="w-full min-w-[560px] text-[13px]">
                <thead><tr className="border-b border-line text-left text-ink-muted"><th className="px-4 py-2.5">Siswa</th><th className="px-2 py-2.5 text-right">Nilai</th><th className="px-2 py-2.5">B/S/K</th><th className="px-2 py-2.5">Selesai</th><th className="px-4 py-2.5">Status</th></tr></thead>
                <tbody>{list.data!.map((r, i) => <tr key={`${r.siswa_id}-${r.percobaan_ke}-${i}`} className="border-b border-line last:border-0"><td className="px-4 py-2"><b>{r.nama_siswa || r.siswa_id}</b>{r.jumlah_percobaan > 1 && <span className="block text-xs text-ink-muted">percobaan {r.percobaan_ke} dari {r.jumlah_percobaan}</span>}</td><td className="px-2 py-2 text-right font-bold">{r.nilai_akhir}</td><td className="px-2 py-2">{r.benar}/{r.salah}/{r.kosong}</td><td className="px-2 py-2">{formatTanggal(r.tanggal_final)}</td><td className="px-4 py-2"><StatusBadge tone={r.lulus ? 'success' : 'danger'}>{r.lulus ? 'Tuntas' : 'Belum'}</StatusBadge></td></tr>)}</tbody>
              </table>
            </Card>
          ))}
          {tab === 'butir' && (butir.isLoading ? <LoadingSkeleton rows={4} /> : butir.isError ? <ErrorBox message={errorMessage(butir.error)} /> : !(butir.data?.butir ?? []).length ? <EmptyState title="Belum ada data" description={butir.data?.catatan || 'Belum ada hasil.'} /> : (
            <div className="flex flex-col gap-2.5">
              {butir.data!.butir.map((b) => (
                <Card key={`${b.soal_id}-${b.versi}`} className="flex flex-col gap-2 p-4">
                  <div className="flex items-start justify-between gap-2"><span className="line-clamp-2 text-[14px]"><b>{b.nomor}.</b> {b.pertanyaan}</span><span className="flex shrink-0 flex-wrap justify-end gap-1">{b.tanda.map((t) => <StatusBadge key={t} tone={t === 'SAMPEL_KECIL' ? 'neutral' : 'warning'}>{TANDA[t] ?? label(t)}</StatusBadge>)}</span></div>
                  <div className="text-xs text-ink-muted">Benar {b.benar}/{b.peserta} · tingkat kesukaran {b.tingkat_kesulitan_empiris} ({label(b.kategori_empiris).toLowerCase()}) · daya beda {b.daya_beda ?? '-'} · kosong {b.kosong}</div>
                  <div className="flex flex-wrap gap-1.5">{b.pilihan.map((o, i) => <span key={o.opsi_id} className={`rounded-full px-2.5 py-1 text-xs font-semibold ${o.kunci ? 'bg-success-bg text-success' : 'bg-[#EEF0F6]'}`}>{'ABCDE'[i]} {o.persen}%{o.kunci ? ' ✓' : ''}</span>)}</div>
                </Card>
              ))}
              <p className="text-xs text-ink-muted">{butir.data!.catatan}</p>
            </div>
          ))}
          {tab === 'materi' && (materi.isLoading ? <LoadingSkeleton rows={4} /> : materi.isError ? <ErrorBox message={errorMessage(materi.error)} /> : !(materi.data?.materi ?? []).length ? <EmptyState title="Belum ada data" description="Belum ada hasil." /> : (
            <Card className="p-4">
              <ul className="flex flex-col gap-3">
                {materi.data!.materi.map((m) => (
                  <li key={m.materi} className="flex flex-col gap-1 text-[13px]">
                    <div className="flex items-center justify-between gap-2"><b>{m.materi}</b><StatusBadge tone={m.status === 'MENGUASAI' ? 'success' : 'warning'}>{m.persen}% · {m.status === 'MENGUASAI' ? 'menguasai' : 'perlu remedial'}</StatusBadge></div>
                    <span className="h-2 rounded-full bg-[#EEF0F6]"><span className={`block h-2 rounded-full ${m.status === 'MENGUASAI' ? 'bg-success' : 'bg-warning'}`} style={{ width: `${Math.max(2, Math.min(100, m.persen))}%` }} /></span>
                    {m.siswa_di_bawah_ambang.length > 0 && <span className="text-xs text-ink-muted">Di bawah ambang: {m.siswa_di_bawah_ambang.slice(0, 8).map((x) => `${x.nama_siswa || x.siswa_id} (${x.persen}%)`).join(', ')}{m.siswa_di_bawah_ambang.length > 8 ? ` +${m.siswa_di_bawah_ambang.length - 8}` : ''}</span>}
                  </li>
                ))}
              </ul>
              <p className="mt-2 text-xs text-ink-muted">Ambang penguasaan {materi.data!.ambang_penguasaan}%.</p>
            </Card>
          ))}
        </>
      )}
      <p className="flex items-center gap-1.5 text-xs text-ink-muted"><ClipboardCheck className="h-3.5 w-3.5" aria-hidden="true" />Guru hanya melihat penugasan yang dibuatnya; admin melihat semua.</p>
    </div>
  );
}
