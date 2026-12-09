import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Download, Pencil, Plus, Power } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { Button, Card, Field, Input, StatusBadge } from '@/components/ui';
import { ErrorBox, FormModal } from '@/components/shared/Dialogs';
import { FilterSelect, SearchBar } from '@/components/tables/ListTools';
import { EmptyState, ErrorState, LoadingSkeleton } from '@/components/shared/States';
import { call, errorMessage } from '@/services/apiClient';
import { JENJANG, asm, type Mapel, type Materi } from '@/services/assessmentService';
import { unduhTeks } from '@/utils/download';
import { Judul, Notice, label, sel } from './AssessmentPages';

/* ================= Mapel & Referensi Materi ================= */
/** asm.mapel.list|create|update { nama_mapel, jenjang (boleh "SD;SMP"), kelompok_mapel?, status_aktif? } · asm.materi.list|create|update { jenjang, mapel_id, kelas?, materi, submateri?, cp?, tp?, status_aktif? }. Kelola: SUPERADMIN/ADMIN. */
export function ReferencePage() {
  const { user } = useAuth();
  const uid = user?.user_id ?? 'anon';
  const kelola = user?.role === 'SUPERADMIN' || user?.role === 'ADMIN';
  const qc = useQueryClient();
  const mq = useQuery({ queryKey: [uid, 'asm.mapel.list', 'semua'], queryFn: async () => (await call<Mapel[]>('asm.mapel.list', { termasuk_nonaktif: kelola })) ?? [] });
  const [mp, setMp] = useState('');
  const [jj, setJj] = useState('');
  const [cari, setCari] = useState('');
  const tq = useQuery({ queryKey: [uid, 'asm.materi.list', mp, jj], queryFn: () => asm.materi({ ...(mp ? { mapel_id: mp } : {}), ...(jj ? { jenjang: jj } : {}), termasuk_nonaktif: kelola ? 'true' : '' }) });
  const [fm, setFm] = useState<null | { id?: string; nama_mapel: string; jenjang: string; kelompok_mapel: string }>(null);
  const [ft, setFt] = useState<null | { id?: string; jenjang: string; mapel_id: string; kelas: string; materi: string; submateri: string; cp: string; tp: string }>(null);
  const [notice, setNotice] = useState('');
  const [galat, setGalat] = useState('');
  const segarkan = async (p: string) => { setNotice(p); setGalat(''); await Promise.all(['asm.mapel.list', 'asm.materi.list'].map((k) => qc.invalidateQueries({ queryKey: [uid, k] }))); };
  const mapel = mq.data ?? [];
  const nama = (id: string) => mapel.find((m) => m.mapel_id === id)?.nama_mapel ?? id;
  const materi = (tq.data ?? []).filter((m) => !cari || `${m.materi} ${m.submateri}`.toLowerCase().includes(cari.toLowerCase()));
  async function toggle(kind: 'mapel' | 'materi', id: string, aktif: boolean) {
    try { await call(kind === 'mapel' ? 'asm.mapel.update' : 'asm.materi.update', kind === 'mapel' ? { mapel_id: id, status_aktif: !aktif } : { materi_id: id, status_aktif: !aktif }); await segarkan(aktif ? 'Dinonaktifkan.' : 'Diaktifkan.'); } catch (e) { setGalat(errorMessage(e)); }
  }
  return (
    <div className="flex flex-col gap-5">
      <Judul title="Mapel & Referensi" sub="Mata pelajaran dan daftar materi (CP/TP) untuk bank soal" />
      <Notice text={notice} onClose={() => setNotice('')} />
      {galat && <ErrorBox message={galat} />}
      <Card className="p-4">
        <div className="mb-2 flex items-center justify-between gap-2"><h2 className="text-sm font-bold">Mata pelajaran</h2>{kelola && <Button size="sm" onClick={() => setFm({ nama_mapel: '', jenjang: 'SD', kelompok_mapel: 'AKADEMIK' })}><Plus className="h-4 w-4" aria-hidden="true" /> Mapel</Button>}</div>
        {mq.isLoading ? <LoadingSkeleton rows={2} /> : mq.isError ? <ErrorState message={errorMessage(mq.error)} onRetry={() => void mq.refetch()} /> : !mapel.length ? <p className="text-sm text-ink-muted">Belum ada mata pelajaran.</p> : (
          <ul className="flex flex-col divide-y divide-line">
            {mapel.map((m) => (
              <li key={m.mapel_id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-[13px]">
                <span><b>{m.nama_mapel}</b> <span className="text-xs text-ink-muted">{m.kode_mapel} · {m.jenjang || 'semua jenjang'}</span></span>
                <span className="flex items-center gap-2">{!m.status_aktif && <StatusBadge tone="neutral">Nonaktif</StatusBadge>}
                  {kelola && <Button variant="secondary" size="sm" onClick={() => setFm({ id: m.mapel_id, nama_mapel: m.nama_mapel, jenjang: m.jenjang, kelompok_mapel: (m as Mapel & { kelompok_mapel?: string }).kelompok_mapel ?? 'AKADEMIK' })} aria-label={`Ubah mapel ${m.nama_mapel}`}><Pencil className="h-4 w-4" aria-hidden="true" /></Button>}
                  {kelola && <Button variant="secondary" size="sm" onClick={() => void toggle('mapel', m.mapel_id, m.status_aktif)} aria-label={`${m.status_aktif ? 'Nonaktifkan' : 'Aktifkan'} mapel ${m.nama_mapel}`}><Power className="h-4 w-4" aria-hidden="true" /></Button>}
                </span>
              </li>
            ))}
          </ul>
        )}
      </Card>
      <div className="flex flex-wrap items-end gap-2.5">
        <SearchBar value={cari} onChange={setCari} placeholder="Cari materi..." label="Cari materi" />
        <FilterSelect label="Mapel" value={mp} onChange={setMp} options={[{ value: '', label: 'Semua' }, ...mapel.map((m) => ({ value: m.mapel_id, label: m.nama_mapel }))]} />
        <FilterSelect label="Jenjang" value={jj} onChange={setJj} options={[{ value: '', label: 'Semua' }, ...JENJANG.map((j) => ({ value: j, label: j }))]} />
        {kelola && <Button onClick={() => setFt({ jenjang: jj || 'SD', mapel_id: mp || mapel[0]?.mapel_id || '', kelas: '', materi: '', submateri: '', cp: '', tp: '' })}><Plus className="h-4 w-4" aria-hidden="true" /> Materi</Button>}
      </div>
      {tq.isLoading ? <LoadingSkeleton rows={4} /> : tq.isError ? <ErrorState message={errorMessage(tq.error)} onRetry={() => void tq.refetch()} /> : !materi.length ? <EmptyState title="Belum ada materi" description="Tambahkan materi agar penulisan soal lebih rapi." /> : (
        <Card className="p-4">
          <ul className="flex flex-col divide-y divide-line">
            {materi.map((m: Materi & { cp?: string; tp?: string }) => (
              <li key={m.materi_id} className="flex flex-wrap items-start justify-between gap-2 py-2.5 text-[13px]">
                <span className="min-w-0 flex-1"><b>{m.materi}</b>{m.submateri ? ` / ${m.submateri}` : ''}<span className="block text-xs text-ink-muted">{nama(m.mapel_id)} · {m.jenjang}{m.kelas ? ` kelas ${m.kelas}` : ''}{m.tp ? ` · TP: ${m.tp.slice(0, 90)}` : ''}</span></span>
                <span className="flex items-center gap-2">{!m.status_aktif && <StatusBadge tone="neutral">Nonaktif</StatusBadge>}
                  {kelola && <Button variant="secondary" size="sm" onClick={() => setFt({ id: m.materi_id, jenjang: m.jenjang, mapel_id: m.mapel_id, kelas: m.kelas, materi: m.materi, submateri: m.submateri, cp: m.cp ?? '', tp: m.tp ?? '' })} aria-label={`Ubah materi ${m.materi}`}><Pencil className="h-4 w-4" aria-hidden="true" /></Button>}
                  {kelola && <Button variant="secondary" size="sm" onClick={() => void toggle('materi', m.materi_id, m.status_aktif)} aria-label={`${m.status_aktif ? 'Nonaktifkan' : 'Aktifkan'} materi ${m.materi}`}><Power className="h-4 w-4" aria-hidden="true" /></Button>}
                </span>
              </li>
            ))}
          </ul>
        </Card>
      )}
      <FormModal open={!!fm} title={fm?.id ? 'Ubah mata pelajaran' : 'Tambah mata pelajaran'} onClose={() => setFm(null)}
        onSubmit={async () => {
          if (!fm) return; if (fm.nama_mapel.trim().length < 2) throw new Error('Nama mata pelajaran wajib diisi.');
          try { await call(fm.id ? 'asm.mapel.update' : 'asm.mapel.create', { ...(fm.id ? { mapel_id: fm.id } : {}), nama_mapel: fm.nama_mapel.trim(), jenjang: fm.jenjang, kelompok_mapel: fm.kelompok_mapel }); } catch (e) { throw new Error(errorMessage(e)); }
          const n = fm.nama_mapel; setFm(null); await segarkan(`Mapel ${n} disimpan.`);
        }}>
        {fm && <>
          <Field label="Nama mata pelajaran *">{(id) => <Input id={id} value={fm.nama_mapel} onChange={(e) => setFm({ ...fm, nama_mapel: e.target.value })} maxLength={100} />}</Field>
          <div className="grid gap-4 min-[480px]:grid-cols-2">
            <Field label="Jenjang" hint="Kosongkan untuk semua jenjang; beberapa jenjang dipisah titik koma, mis. SD;SMP.">{(id, h) => <Input id={id} aria-describedby={h} value={fm.jenjang} onChange={(e) => setFm({ ...fm, jenjang: e.target.value.toUpperCase() })} />}</Field>
            <Field label="Kelompok">{(id) => <Input id={id} value={fm.kelompok_mapel} onChange={(e) => setFm({ ...fm, kelompok_mapel: e.target.value.toUpperCase() })} />}</Field>
          </div>
        </>}
      </FormModal>
      <FormModal open={!!ft} title={ft?.id ? 'Ubah materi' : 'Tambah materi'} onClose={() => setFt(null)}
        onSubmit={async () => {
          if (!ft) return; if (!ft.mapel_id) throw new Error('Pilih mata pelajaran.'); if (!ft.materi.trim()) throw new Error('Materi wajib diisi.');
          const d = { jenjang: ft.jenjang, mapel_id: ft.mapel_id, kelas: ft.kelas.trim(), materi: ft.materi.trim(), submateri: ft.submateri.trim(), cp: ft.cp.trim(), tp: ft.tp.trim() };
          try { await call(ft.id ? 'asm.materi.update' : 'asm.materi.create', ft.id ? { materi_id: ft.id, ...d } : d); } catch (e) { throw new Error(errorMessage(e)); }
          const n = ft.materi; setFt(null); await segarkan(`Materi ${n} disimpan.`);
        }}>
        {ft && <>
          <div className="grid gap-4 min-[480px]:grid-cols-3">
            <Field label="Jenjang *">{(id) => <select id={id} className={sel} value={ft.jenjang} onChange={(e) => setFt({ ...ft, jenjang: e.target.value })}>{JENJANG.map((j) => <option key={j} value={j}>{j}</option>)}</select>}</Field>
            <Field label="Mapel *">{(id) => <select id={id} className={sel} value={ft.mapel_id} onChange={(e) => setFt({ ...ft, mapel_id: e.target.value })}><option value="">Pilih…</option>{mapel.filter((m) => m.status_aktif).map((m) => <option key={m.mapel_id} value={m.mapel_id}>{m.nama_mapel}</option>)}</select>}</Field>
            <Field label="Kelas">{(id) => <Input id={id} value={ft.kelas} onChange={(e) => setFt({ ...ft, kelas: e.target.value })} maxLength={50} />}</Field>
          </div>
          <div className="grid gap-4 min-[480px]:grid-cols-2">
            <Field label="Materi *">{(id) => <Input id={id} value={ft.materi} onChange={(e) => setFt({ ...ft, materi: e.target.value })} maxLength={200} />}</Field>
            <Field label="Submateri">{(id) => <Input id={id} value={ft.submateri} onChange={(e) => setFt({ ...ft, submateri: e.target.value })} maxLength={200} />}</Field>
          </div>
          <Field label="Capaian Pembelajaran (CP)">{(id) => <textarea id={id} rows={2} className="rounded-input border border-line-strong p-3 text-[15px]" value={ft.cp} onChange={(e) => setFt({ ...ft, cp: e.target.value })} maxLength={4000} />}</Field>
          <Field label="Tujuan Pembelajaran (TP)">{(id) => <textarea id={id} rows={2} className="rounded-input border border-line-strong p-3 text-[15px]" value={ft.tp} onChange={(e) => setFt({ ...ft, tp: e.target.value })} maxLength={4000} />}</Field>
        </>}
      </FormModal>
    </div>
  );
}

/* ================= Pengaturan Assessment ================= */
export const ATURAN_ASM: { kunci: string; judul: string; ket: string; tipe: 'bool' | 'enum' | 'int'; daftar?: string[]; min?: number; maks?: number }[] = [
  { kunci: 'wajib_persetujuan_guru', judul: 'Soal guru wajib disetujui admin', ket: 'Bila aktif, soal buatan guru harus disetujui admin sebelum terbit.', tipe: 'bool' },
  { kunci: 'mcma_mode_default', judul: 'Penilaian PG kompleks', ket: 'EXACT: nilai penuh hanya bila semua pilihan tepat.', tipe: 'enum', daftar: ['EXACT', 'PARTIAL_PENALTI', 'PARTIAL_TANPA_PENALTI'] },
  { kunci: 'pengajar_pakai_soal_lain', judul: 'Guru boleh memakai soal guru lain', ket: 'YA: guru dapat memakai soal terbit milik guru lain.', tipe: 'enum', daftar: ['YA', 'TIDAK'] },
  { kunci: 'maks_soal_paket', judul: 'Maks soal per paket', ket: '1–50', tipe: 'int', min: 1, maks: 50 },
  { kunci: 'maks_soal_generasi', judul: 'Maks soal per generate AI', ket: '1–50', tipe: 'int', min: 1, maks: 50 },
  { kunci: 'ambang_penguasaan', judul: 'Ambang penguasaan materi (%)', ket: '1–100', tipe: 'int', min: 1, maks: 100 },
  { kunci: 'toleransi_timer_detik', judul: 'Toleransi waktu kirim jawaban (detik)', ket: '0–120', tipe: 'int', min: 0, maks: 120 },
  { kunci: 'unggah_maks_mb', judul: 'Ukuran unggah dokumen referensi (MB)', ket: '1–10', tipe: 'int', min: 1, maks: 10 },
];
export function validasiAturan(kunci: string, nilai: string): string {
  const a = ATURAN_ASM.find((x) => x.kunci === kunci); if (!a) return 'Pengaturan tidak dikenal.';
  if (a.tipe === 'bool') return ['TRUE', 'FALSE'].includes(nilai) ? '' : `${a.judul}: pilih ya atau tidak.`;
  if (a.tipe === 'enum') return a.daftar!.includes(nilai) ? '' : `${a.judul}: nilai tidak valid.`;
  if (!/^\d+$/.test(nilai)) return `${a.judul} harus bilangan bulat.`;
  const n = Number(nilai); return n < a.min! || n > a.maks! ? `${a.judul} harus ${a.min}–${a.maks}.` : '';
}
export function AsmSettingsPage() {
  const { user } = useAuth();
  const uid = user?.user_id ?? 'anon';
  const superadmin = user?.role === 'SUPERADMIN';
  const qc = useQueryClient();
  const q = useQuery({ queryKey: [uid, 'asm.config.get'], queryFn: async () => (await call<Record<string, string>>('asm.config.get')) ?? {} });
  const [draf, setDraf] = useState<Record<string, string>>({});
  const [galat, setGalat] = useState('');
  const [notice, setNotice] = useState('');
  const [simpan, setSimpan] = useState(false);
  const nilai = (k: string) => draf[k] ?? String(q.data?.[k] ?? '');
  const ubah = Object.keys(draf).filter((k) => draf[k] !== String(q.data?.[k] ?? ''));
  return (
    <div className="flex flex-col gap-5">
      <Judul title="Pengaturan Assessment" sub={superadmin ? 'Hanya Superadmin yang dapat mengubah' : 'Hanya dapat dilihat; perubahan oleh Superadmin'} />
      <Notice text={notice} onClose={() => setNotice('')} />
      {galat && <ErrorBox message={galat} />}
      {q.isLoading ? <LoadingSkeleton rows={6} /> : q.isError ? <ErrorState message={errorMessage(q.error)} onRetry={() => void q.refetch()} /> : (
        <Card className="flex flex-col divide-y divide-line p-0">
          {ATURAN_ASM.filter((a) => q.data?.[a.kunci] !== undefined).map((a) => (
            <div key={a.kunci} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
              <div className="min-w-0 flex-1"><div className="text-[14px] font-semibold">{a.judul}</div><div className="text-xs text-ink-muted">{a.ket}</div></div>
              {a.tipe === 'int' ? <Input aria-label={a.judul} inputMode="numeric" className="w-28" disabled={!superadmin} value={nilai(a.kunci)} onChange={(e) => setDraf((d) => ({ ...d, [a.kunci]: e.target.value }))} />
                : <select aria-label={a.judul} disabled={!superadmin} className={`${sel} w-56`} value={nilai(a.kunci).toUpperCase()} onChange={(e) => setDraf((d) => ({ ...d, [a.kunci]: e.target.value }))}>{(a.tipe === 'bool' ? ['TRUE', 'FALSE'] : a.daftar!).map((x) => <option key={x} value={x}>{x === 'TRUE' ? 'Ya' : x === 'FALSE' ? 'Tidak' : label(x)}</option>)}</select>}
            </div>
          ))}
        </Card>
      )}
      {superadmin && <Button className="self-start" disabled={!ubah.length} loading={simpan} onClick={async () => {
        const v = ubah.map((k) => validasiAturan(k, draf[k]!.trim().toUpperCase())).find(Boolean); if (v) { setGalat(v); return; }
        setSimpan(true); setGalat('');
        try { await call('asm.config.update', { pengaturan: Object.fromEntries(ubah.map((k) => [k, draf[k]!.trim().toUpperCase()])) }); setDraf({}); setNotice(`${ubah.length} pengaturan disimpan.`); await qc.invalidateQueries({ queryKey: [uid, 'asm.config.get'] }); }
        catch (e) { setGalat(errorMessage(e)); } finally { setSimpan(false); }
      }}>Simpan {ubah.length ? `(${ubah.length})` : ''}</Button>}
    </div>
  );
}

/* ================= Laporan & Ekspor ================= */
export function AsmReportPage() {
  const { user } = useAuth();
  const uid = user?.user_id ?? 'anon';
  const tq = useQuery({ queryKey: [uid, 'asm.assign.list', ''], queryFn: () => asm.tugas.list({}) });
  const [pg, setPg] = useState('');
  const [mode, setMode] = useState('TERBAIK');
  const [busy, setBusy] = useState('');
  const [galat, setGalat] = useState('');
  async function unduh(jenis: 'HASIL' | 'BUTIR' | 'MATERI') {
    setGalat(''); setBusy(jenis);
    try { const r = await asm.hasil.ekspor({ jenis, percobaan: mode, ...(pg ? { penugasan_id: pg } : {}) }); unduhTeks(r.isi, r.nama_file, 'text/csv;charset=utf-8'); }
    catch (e) { setGalat(errorMessage(e)); } finally { setBusy(''); }
  }
  return (
    <div className="flex flex-col gap-5">
      <Judul title="Laporan & Ekspor" sub="Unduh data hasil assessment sebagai CSV (bisa dibuka di Excel/Google Sheets)" />
      {galat && <ErrorBox message={galat} />}
      <div className="flex flex-wrap items-end gap-2.5">
        <Field label="Penugasan">{(id) => <select id={id} className={`${sel} min-w-[280px]`} value={pg} onChange={(e) => setPg(e.target.value)}><option value="">Semua penugasan yang saya pantau</option>{(tq.data ?? []).map((t) => <option key={t.penugasan_id} value={t.penugasan_id}>{t.nama_paket} · {t.target_nama || t.target_id}</option>)}</select>}</Field>
        <FilterSelect label="Percobaan" value={mode} onChange={setMode} options={[{ value: 'TERBAIK', label: 'Terbaik' }, { value: 'TERAKHIR', label: 'Terakhir' }, { value: 'SEMUA', label: 'Semua' }]} />
      </div>
      <div className="grid gap-3 min-[700px]:grid-cols-3">
        {([['HASIL', 'Nilai per siswa', 'Nilai, benar/salah/kosong, durasi, tanggal selesai.'], ['BUTIR', 'Analisis butir soal', 'Tingkat kesukaran, daya beda, dan tanda per soal. Pilih satu penugasan.'], ['MATERI', 'Penguasaan materi', 'Persentase penguasaan per materi.']] as const).map(([j, t, k]) => (
          <Card key={j} className="flex flex-col gap-2 p-4">
            <div className="font-bold">{t}</div><p className="flex-1 text-[13px] text-ink-muted">{k}</p>
            <Button variant="secondary" disabled={j === 'BUTIR' && !pg} loading={busy === j} onClick={() => void unduh(j)}><Download className="h-4 w-4" aria-hidden="true" /> Unduh CSV</Button>
          </Card>
        ))}
      </div>
      <p className="text-xs text-ink-muted">Maksimal 2.000 baris per berkas (aturan backend). Setiap unduhan tercatat di audit log.</p>
    </div>
  );
}
