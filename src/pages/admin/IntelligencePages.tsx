import { useMemo, useState, type ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { AlertTriangle, Info } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { Button, Card, Field, Input, StatusBadge } from '@/components/ui';
import { dialogClass, ErrorBox, useNativeDialog } from '@/components/shared/Dialogs';
import { DataTable, FilterSelect, Pagination, SearchBar, type Column } from '@/components/tables/ListTools';
import { EmptyState, ErrorState, LoadingSkeleton } from '@/components/shared/States';
import { IncomeExpenseChart } from '@/components/dashboard/Widgets';
import { call, errorMessage } from '@/services/apiClient';
import { classCrud } from '@/services/classService';
import { tambahHari, tanggalJakarta } from '@/utils/dates';
import { formatRupiah, formatTanggal } from '@/utils/format';
import { cocokCari, halaman } from '@/utils/list';
import type { IntelKeuangan } from '@/types/entities';

/**
 * Intelligence – HANYA MEMBACA (IntelSiswa.gs, IntelOperasional.gs, IntelKeuangan.gs). Semua ambang & penanda dihitung backend;
 * halaman ini hanya menampilkan dan menjelaskan aturannya.
 *  intel.siswa.overview { dari?, sampai?, level?, kelas_id? } · intel.siswa.detail { siswa_id, dari?, sampai? } · intel.kelas.overview { dari?, sampai? }
 *  intel.operasional.overview { dari?, sampai? } · intel.keuangan.overview { dari?, sampai? }
 */
const label = (s: unknown) => String(s ?? '-').replace(/_/g, ' ');
const LEVEL_TONE: Record<string, 'danger' | 'warning' | 'success' | 'neutral'> = { BERISIKO: 'danger', PERHATIAN: 'warning', AMAN: 'success', DATA_BELUM_CUKUP: 'neutral' };
export const PENANDA: Record<string, string> = {
  KEHADIRAN_RENDAH: 'Kehadiran rendah', ALPA_BERUNTUN: 'Alpa beruntun', NILAI_RENDAH: 'Nilai rendah', NILAI_TURUN: 'Nilai menurun', TUNGGAKAN: 'Tunggakan', TKA_RENDAH: 'Skor TKA rendah',
  KELAS_PENUH: 'Kelas penuh', KELAS_SEPI: 'Kelas sepi', TANPA_SISWA: 'Tanpa siswa', TANPA_PENGAJAR: 'Tanpa pengajar', TANPA_JADWAL: 'Tanpa jadwal',
  TANPA_KELAS: 'Tanpa kelas', BEBAN_TINGGI: 'Beban tinggi', NILAI_DRAFT_LAMA: 'Nilai draf lama', TANPA_ABSENSI: 'Belum mengisi absensi',
  KOLEKSI_RENDAH: 'Koleksi tagihan rendah', PIUTANG_LAMA: 'Piutang lama tinggi', DEFISIT_BULAN: 'Ada bulan defisit', PENGELUARAN_NAIK: 'Pengeluaran melonjak',
};
const tandaLabel = (p: string) => PENANDA[p] ?? label(p);

function Rentang({ dari, sampai, setDari, setSampai, extra }: { dari: string; sampai: string; setDari: (v: string) => void; setSampai: (v: string) => void; extra?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-end gap-3">
      <Field label="Dari">{(id) => <Input id={id} type="date" value={dari} max={sampai} onChange={(e) => setDari(e.target.value)} />}</Field>
      <Field label="Sampai">{(id) => <Input id={id} type="date" value={sampai} min={dari} onChange={(e) => setSampai(e.target.value)} />}</Field>
      {extra}
    </div>
  );
}
function Kpi({ label: l, value, note, tone }: { label: string; value: ReactNode; note?: ReactNode; tone?: 'danger' | 'warning' | 'success' }) {
  return (
    <Card className="flex flex-col gap-0.5 p-4">
      <span className="text-xs font-semibold text-ink-muted">{l}</span>
      <span className={`text-2xl font-extrabold ${tone === 'danger' ? 'text-danger' : tone === 'warning' ? 'text-warning' : tone === 'success' ? 'text-success' : ''}`}>{value}</span>
      {note && <span className="text-xs text-ink-muted">{note}</span>}
    </Card>
  );
}
function Batang({ rows }: { rows: { label: string; nilai: number; teks: string }[] }) {
  const maks = Math.max(1, ...rows.map((r) => r.nilai));
  return (
    <ul className="flex flex-col gap-2">
      {rows.map((r, i) => (
        <li key={`${r.label}-${i}`} className="grid grid-cols-[120px_1fr_auto] items-center gap-2 text-[13px] min-[480px]:grid-cols-[170px_1fr_auto]">
          <span className="truncate">{r.label}</span>
          <span className="h-2.5 rounded-full bg-[#EEF0F6]"><span className="block h-2.5 rounded-full bg-primary" style={{ width: `${Math.max(2, (r.nilai / maks) * 100)}%` }} /></span>
          <span className="font-semibold">{r.teks}</span>
        </li>
      ))}
    </ul>
  );
}
function Aturan({ children }: { children: ReactNode }) {
  return <p className="flex items-start gap-1.5 text-xs text-ink-muted"><Info className="mt-px h-3.5 w-3.5 shrink-0" aria-hidden="true" /><span>{children}</span></p>;
}
const sah = (d: string, s: string) => /^\d{4}-\d{2}-\d{2}$/.test(d) && /^\d{4}-\d{2}-\d{2}$/.test(s) && d <= s;

/* ================= Intelligence Siswa ================= */
type SiswaIntel = { siswa_id: string; nama_lengkap: string; jenjang: string; kelas_ids: string[]; kehadiran: { sesi: number; hadir: number; alpa: number; izin_sakit: number; persen: number | null }; nilai: { jumlah: number; rata_rata: number | null; tren: number | null }; tunggakan: { jumlah_tagihan: number; total_sisa: number }; tka: { jumlah_sesi: number; skor_terakhir: number | null; rata_rata: number | null }; penanda: string[]; level: string };
type OverviewSiswa = { rentang: { dari: string; sampai: string }; aturan: Record<string, number>; ringkasan: { total: number; per_level: Record<string, number>; per_penanda: Record<string, number> }; siswa: SiswaIntel[]; terpotong: boolean };
type KelasIntel = { kelas_id: string; jumlah_siswa: number; berisiko: number; perhatian: number; rata_kehadiran: number | null; rata_nilai: number | null };
type DetailSiswa = { ringkasan: SiswaIntel; seri_nilai: { tanggal: string; materi: string; persen: number }[]; absensi_terakhir: { tanggal: string; status: string }[]; tka: { paket_id: string; skor: number; selesai: string }[]; tagihan_terbuka: { nomor: string; sisa: number; jatuh_tempo: string; lewat_tempo: boolean }[] };

export function StudentIntelPage() {
  const { user, can } = useAuth();
  const uid = user?.user_id ?? 'anon';
  const kini = tanggalJakarta();
  const [dari, setDari] = useState(tambahHari(kini, -90));
  const [sampai, setSampai] = useState(kini);
  const [kelas, setKelas] = useState('');
  const [level, setLevel] = useState('');
  const [cari, setCari] = useState('');
  const [page, setPage] = useState(1);
  const [detail, setDetail] = useState<SiswaIntel | null>(null);
  const ok = sah(dari, sampai);
  const p = { dari, sampai, ...(kelas ? { kelas_id: kelas } : {}) };
  const q = useQuery({ queryKey: [uid, 'intel.siswa.overview', p], queryFn: () => call<OverviewSiswa>('intel.siswa.overview', p), enabled: ok, retry: false });
  const kq = useQuery({ queryKey: [uid, 'intel.kelas.overview', dari, sampai], queryFn: () => call<{ kelas: KelasIntel[] }>('intel.kelas.overview', { dari, sampai }), enabled: ok, retry: false });
  const kls = useQuery({ queryKey: [uid, 'classes.list'], queryFn: classCrud.list, enabled: can('KELAS'), retry: false });
  const namaKelas = useMemo(() => new Map((kls.data ?? []).map((k) => [k.kelas_id, k.nama_kelas])), [kls.data]);
  const d = q.data;
  const rows = useMemo(() => (d?.siswa ?? []).filter((s) => !level || s.level === level).filter((s) => cocokCari(s, cari, ['nama_lengkap', 'jenjang'])), [d, level, cari]);
  const hal = halaman(rows, page, 20);

  const kolom: Column<SiswaIntel>[] = [
    { key: 'nama', header: 'Siswa', cell: (s) => <div><div className="font-semibold">{s.nama_lengkap}</div><div className="text-xs text-ink-muted">{[s.jenjang, ...s.kelas_ids.map((k) => namaKelas.get(k) ?? k)].filter(Boolean).join(' · ')}</div></div> },
    { key: 'level', header: 'Status', cell: (s) => <StatusBadge tone={LEVEL_TONE[s.level] ?? 'neutral'}>{label(s.level)}</StatusBadge> },
    { key: 'hadir', header: 'Kehadiran', cell: (s) => <span className="text-[13px]">{s.kehadiran.persen === null ? '-' : `${s.kehadiran.persen}%`} <span className="text-xs text-ink-muted">({s.kehadiran.sesi} sesi)</span></span> },
    { key: 'nilai', header: 'Nilai', cell: (s) => <span className="text-[13px]">{s.nilai.rata_rata ?? '-'}{s.nilai.tren !== null && s.nilai.tren !== 0 ? <span className={s.nilai.tren < 0 ? 'text-danger' : 'text-success'}> ({s.nilai.tren > 0 ? '+' : ''}{s.nilai.tren})</span> : null}</span> },
    { key: 'penanda', header: 'Penanda', cell: (s) => <div className="flex flex-wrap gap-1">{s.penanda.length ? s.penanda.map((x) => <StatusBadge key={x} tone="warning">{tandaLabel(x)}</StatusBadge>) : <span className="text-xs text-ink-muted">-</span>}</div> },
  ];

  return (
    <div className="flex flex-col gap-5">
      <div><h1 className="text-2xl font-extrabold">Intelligence Siswa</h1><p className="text-sm text-ink-muted">Siswa yang perlu perhatian berdasarkan kehadiran, nilai, tunggakan, dan TKA</p></div>
      <Rentang dari={dari} sampai={sampai} setDari={setDari} setSampai={setSampai}
        extra={(kls.data ?? []).length > 0 && <FilterSelect label="Kelas" value={kelas} onChange={(v) => { setKelas(v); setPage(1); }} options={[{ value: '', label: 'Semua' }, ...(kls.data ?? []).map((k) => ({ value: k.kelas_id, label: k.nama_kelas }))]} />} />
      {!ok ? <ErrorBox message="Rentang tanggal tidak valid." /> : q.isLoading ? <LoadingSkeleton rows={6} /> : q.isError ? <ErrorState message={errorMessage(q.error)} onRetry={() => void q.refetch()} /> : d && (
        <>
          <div className="grid grid-cols-2 gap-3 min-[900px]:grid-cols-4">
            <Kpi label="Berisiko" value={d.ringkasan.per_level.BERISIKO ?? 0} note="2+ penanda" tone="danger" />
            <Kpi label="Perlu perhatian" value={d.ringkasan.per_level.PERHATIAN ?? 0} note="1 penanda" tone="warning" />
            <Kpi label="Aman" value={d.ringkasan.per_level.AMAN ?? 0} tone="success" />
            <Kpi label="Data belum cukup" value={d.ringkasan.per_level.DATA_BELUM_CUKUP ?? 0} note={`dari ${d.ringkasan.total} siswa aktif`} />
          </div>
          <div className="grid gap-4 min-[900px]:grid-cols-2">
            <Card className="p-4">
              <h2 className="mb-3 text-sm font-bold">Penanda terbanyak</h2>
              {Object.keys(d.ringkasan.per_penanda).length ? <Batang rows={Object.entries(d.ringkasan.per_penanda).sort((a, b) => b[1] - a[1]).map(([k, v]) => ({ label: tandaLabel(k), nilai: v, teks: `${v} siswa` }))} /> : <p className="text-sm text-ink-muted">Tidak ada penanda pada periode ini.</p>}
            </Card>
            <Card className="p-4">
              <h2 className="mb-3 text-sm font-bold">Per kelas</h2>
              {kq.isLoading ? <LoadingSkeleton rows={3} /> : kq.isError ? <ErrorBox message={errorMessage(kq.error)} /> : !(kq.data?.kelas ?? []).length ? <p className="text-sm text-ink-muted">Belum ada data kelas.</p> : (
                <ul className="flex flex-col divide-y divide-line text-[13px]">
                  {kq.data!.kelas.slice(0, 8).map((k) => (
                    <li key={k.kelas_id} className="flex items-center justify-between gap-2 py-2">
                      <span className="min-w-0 truncate font-semibold">{namaKelas.get(k.kelas_id) ?? k.kelas_id}</span>
                      <span className="flex shrink-0 items-center gap-2 text-xs text-ink-muted">{k.jumlah_siswa} siswa · hadir {k.rata_kehadiran ?? '-'}% · nilai {k.rata_nilai ?? '-'}{k.berisiko > 0 && <StatusBadge tone="danger">{k.berisiko} berisiko</StatusBadge>}</span>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          </div>
          <div className="flex flex-wrap gap-2.5">
            <SearchBar value={cari} onChange={(v) => { setCari(v); setPage(1); }} placeholder="Cari nama siswa..." label="Cari siswa" />
            <FilterSelect label="Status" value={level} onChange={(v) => { setLevel(v); setPage(1); }} options={[{ value: '', label: 'Semua' }, ...Object.keys(LEVEL_TONE).map((l) => ({ value: l, label: label(l) }))]} />
          </div>
          {!rows.length ? <EmptyState title="Tidak ada siswa" description="Ubah saringan." /> : (
            <>
              <DataTable rows={hal.items} columns={kolom} rowKey={(s) => s.siswa_id}
                actions={(s) => <Button variant="secondary" size="sm" onClick={() => setDetail(s)} aria-label={`Detail ${s.nama_lengkap}`}>Detail</Button>}
                card={(s) => (
                  <div className="flex flex-col gap-1.5">
                    <div className="flex items-start justify-between gap-2"><div className="font-bold">{s.nama_lengkap}</div><StatusBadge tone={LEVEL_TONE[s.level] ?? 'neutral'}>{label(s.level)}</StatusBadge></div>
                    <div className="text-xs text-ink-muted">Hadir {s.kehadiran.persen ?? '-'}% · nilai {s.nilai.rata_rata ?? '-'} · tunggakan {formatRupiah(s.tunggakan.total_sisa)}</div>
                    {s.penanda.length > 0 && <div className="flex flex-wrap gap-1">{s.penanda.map((x) => <StatusBadge key={x} tone="warning">{tandaLabel(x)}</StatusBadge>)}</div>}
                  </div>
                )} />
              <Pagination page={hal.page} pageCount={hal.pageCount} total={rows.length} onPage={setPage} />
            </>
          )}
          {d.terpotong && <p className="text-xs text-warning">Daftar dibatasi 500 siswa teratas oleh backend.</p>}
          <Aturan>Aturan: kehadiran &lt; {d.aturan.kehadiran_min_persen}% (min {d.aturan.sesi_min} sesi) · alpa {d.aturan.alpa_beruntun}× berturut · rata-rata nilai &lt; {d.aturan.nilai_min} · nilai turun ≥ {d.aturan.penurunan_nilai_poin} poin · tagihan lewat jatuh tempo · skor TKA &lt; {d.aturan.tka_min}. 1 penanda = perhatian, 2+ = berisiko.</Aturan>
        </>
      )}
      <DetailSiswaDialog s={detail} dari={dari} sampai={sampai} onClose={() => setDetail(null)} />
    </div>
  );
}

function DetailSiswaDialog({ s, dari, sampai, onClose }: { s: SiswaIntel | null; dari: string; sampai: string; onClose: () => void }) {
  const { user } = useAuth();
  const ref = useNativeDialog(!!s, onClose);
  const q = useQuery({ queryKey: [user?.user_id, 'intel.siswa.detail', s?.siswa_id, dari, sampai], queryFn: () => call<DetailSiswa>('intel.siswa.detail', { siswa_id: s!.siswa_id, dari, sampai }), enabled: !!s, retry: false });
  const d = q.data;
  return (
    <dialog ref={ref} aria-label="Detail siswa" className={dialogClass.replace('560px', '720px')}>
      {s && (
        <div className="flex max-h-[calc(100vh-24px)] flex-col">
          <header className="flex items-start justify-between gap-3 border-b border-line px-6 py-4">
            <div><h2 className="text-lg font-bold">{s.nama_lengkap}</h2><p className="text-sm text-ink-muted">{formatTanggal(dari)} – {formatTanggal(sampai)}</p></div>
            <Button variant="ghost" size="sm" onClick={onClose}>Tutup</Button>
          </header>
          <div className="flex flex-col gap-4 overflow-y-auto px-6 py-5">
            <div className="flex flex-wrap gap-1.5"><StatusBadge tone={LEVEL_TONE[s.level] ?? 'neutral'}>{label(s.level)}</StatusBadge>{s.penanda.map((x) => <StatusBadge key={x} tone="warning">{tandaLabel(x)}</StatusBadge>)}</div>
            <div className="grid grid-cols-2 gap-2 text-[13px] min-[480px]:grid-cols-4">
              <Card className="p-3"><div className="text-xs text-ink-muted">Kehadiran</div><b>{s.kehadiran.persen ?? '-'}%</b><div className="text-xs text-ink-muted">{s.kehadiran.hadir}/{s.kehadiran.sesi} · alpa {s.kehadiran.alpa}</div></Card>
              <Card className="p-3"><div className="text-xs text-ink-muted">Rata-rata nilai</div><b>{s.nilai.rata_rata ?? '-'}</b><div className="text-xs text-ink-muted">{s.nilai.jumlah} nilai</div></Card>
              <Card className="p-3"><div className="text-xs text-ink-muted">Tunggakan</div><b>{formatRupiah(s.tunggakan.total_sisa)}</b><div className="text-xs text-ink-muted">{s.tunggakan.jumlah_tagihan} tagihan</div></Card>
              <Card className="p-3"><div className="text-xs text-ink-muted">TKA terakhir</div><b>{s.tka.skor_terakhir ?? '-'}</b><div className="text-xs text-ink-muted">{s.tka.jumlah_sesi} sesi</div></Card>
            </div>
            {q.isLoading ? <LoadingSkeleton rows={3} /> : q.isError ? <ErrorBox message={errorMessage(q.error)} /> : d && (
              <>
                <section><h3 className="mb-2 text-sm font-bold">Perkembangan nilai (%)</h3>
                  {d.seri_nilai.length ? <Batang rows={d.seri_nilai.map((n) => ({ label: `${formatTanggal(n.tanggal)} ${n.materi}`.slice(0, 40), nilai: n.persen, teks: `${n.persen}%` }))} /> : <p className="text-sm text-ink-muted">Belum ada nilai terbit pada periode ini.</p>}
                </section>
                {d.tagihan_terbuka.length > 0 && <section><h3 className="mb-2 text-sm font-bold">Tagihan terbuka</h3>
                  <ul className="flex flex-col divide-y divide-line text-[13px]">{d.tagihan_terbuka.map((t) => <li key={t.nomor} className="flex justify-between py-1.5"><span>{t.nomor} · tempo {formatTanggal(t.jatuh_tempo)}</span><span className={t.lewat_tempo ? 'font-bold text-danger' : 'font-bold'}>{formatRupiah(t.sisa)}</span></li>)}</ul>
                </section>}
                {d.absensi_terakhir.length > 0 && <section><h3 className="mb-2 text-sm font-bold">Absensi terakhir</h3>
                  <div className="flex flex-wrap gap-1.5">{d.absensi_terakhir.slice(0, 20).map((a, i) => <StatusBadge key={i} tone={a.status === 'HADIR' ? 'success' : /ALPA/.test(a.status) ? 'danger' : 'info'}>{formatTanggal(a.tanggal).replace(/ \d{4}$/, '')} {label(a.status)}</StatusBadge>)}</div>
                </section>}
              </>
            )}
          </div>
        </div>
      )}
    </dialog>
  );
}

/* ================= Intelligence Operasional ================= */
type Ops = {
  kelas: { kelas_id: string; nama_kelas: string; kapasitas: number; siswa_aktif: number; okupansi_persen: number | null; pengajar_id: string; penanda: string[] }[];
  guru: { pengajar_id: string; nama_lengkap: string; kelas_aktif: number; siswa_total: number; absensi_dicatat: number; nilai_dipublikasi: number; nilai_draft_lama: number; penanda: string[] }[];
  konflik_jadwal: { jenis: string; kunci: string; hari: string; jadwal_a: string; jadwal_b: string }[];
  ringkasan: { jumlah_kelas: number; jumlah_guru: number; jumlah_konflik: number; penanda_kelas: Record<string, number>; penanda_guru: Record<string, number> };
  aturan: Record<string, number>;
};
export function OpsIntelPage() {
  const { user } = useAuth();
  const uid = user?.user_id ?? 'anon';
  const kini = tanggalJakarta();
  const [dari, setDari] = useState(tambahHari(kini, -30));
  const [sampai, setSampai] = useState(kini);
  const ok = sah(dari, sampai);
  const q = useQuery({ queryKey: [uid, 'intel.operasional.overview', dari, sampai], queryFn: () => call<Ops>('intel.operasional.overview', { dari, sampai }), enabled: ok, retry: false });
  const d = q.data;
  const kelasMasalah = (d?.kelas ?? []).filter((k) => k.penanda.length);
  const guruMasalah = (d?.guru ?? []).filter((g) => g.penanda.length);
  return (
    <div className="flex flex-col gap-5">
      <div><h1 className="text-2xl font-extrabold">Intelligence Operasional</h1><p className="text-sm text-ink-muted">Kapasitas kelas, beban dan aktivitas pengajar, serta bentrok jadwal</p></div>
      <Rentang dari={dari} sampai={sampai} setDari={setDari} setSampai={setSampai} />
      {!ok ? <ErrorBox message="Rentang tanggal tidak valid." /> : q.isLoading ? <LoadingSkeleton rows={6} /> : q.isError ? <ErrorState message={errorMessage(q.error)} onRetry={() => void q.refetch()} /> : d && (
        <>
          <div className="grid grid-cols-2 gap-3 min-[900px]:grid-cols-4">
            <Kpi label="Kelas aktif" value={d.ringkasan.jumlah_kelas} note={`${kelasMasalah.length} perlu ditinjau`} tone={kelasMasalah.length ? 'warning' : undefined} />
            <Kpi label="Pengajar aktif" value={d.ringkasan.jumlah_guru} note={`${guruMasalah.length} perlu ditinjau`} tone={guruMasalah.length ? 'warning' : undefined} />
            <Kpi label="Bentrok jadwal" value={d.ringkasan.jumlah_konflik} tone={d.ringkasan.jumlah_konflik ? 'danger' : 'success'} />
            <Kpi label="Total siswa di kelas" value={d.kelas.reduce((s, k) => s + k.siswa_aktif, 0)} />
          </div>
          {d.konflik_jadwal.length > 0 && (
            <Card className="border-danger/30 p-4">
              <h2 className="mb-2 flex items-center gap-2 text-sm font-bold text-danger"><AlertTriangle className="h-4 w-4" aria-hidden="true" /> Bentrok jadwal</h2>
              <ul className="flex flex-col gap-1 text-[13px]">{d.konflik_jadwal.map((k, i) => <li key={i}>{label(k.hari)} · {k.jenis === 'RUANG' ? `ruang ${k.kunci}` : `pengajar ${d.guru.find((g) => g.pengajar_id === k.kunci)?.nama_lengkap ?? k.kunci}`}: {k.jadwal_a} ↔ {k.jadwal_b}</li>)}</ul>
            </Card>
          )}
          <div className="grid gap-4 min-[900px]:grid-cols-2">
            <Card className="p-4">
              <h2 className="mb-2 text-sm font-bold">Kelas</h2>
              <ul className="flex flex-col divide-y divide-line">
                {d.kelas.map((k) => (
                  <li key={k.kelas_id} className="flex flex-col gap-1 py-2 text-[13px]">
                    <div className="flex items-center justify-between gap-2"><b>{k.nama_kelas}</b><span>{k.siswa_aktif}{k.kapasitas ? ` / ${k.kapasitas}` : ''} siswa{k.okupansi_persen !== null ? ` (${k.okupansi_persen}%)` : ''}</span></div>
                    {k.kapasitas > 0 && <span className="h-1.5 rounded-full bg-[#EEF0F6]"><span className={`block h-1.5 rounded-full ${(k.okupansi_persen ?? 0) >= d.aturan.kelas_penuh_persen ? 'bg-danger' : (k.okupansi_persen ?? 0) < d.aturan.kelas_sepi_persen ? 'bg-warning' : 'bg-success'}`} style={{ width: `${Math.min(100, k.okupansi_persen ?? 0)}%` }} /></span>}
                    {k.penanda.length > 0 && <div className="flex flex-wrap gap-1">{k.penanda.map((x) => <StatusBadge key={x} tone="warning">{tandaLabel(x)}</StatusBadge>)}</div>}
                  </li>
                ))}
              </ul>
            </Card>
            <Card className="p-4">
              <h2 className="mb-2 text-sm font-bold">Pengajar</h2>
              <ul className="flex flex-col divide-y divide-line">
                {d.guru.map((g) => (
                  <li key={g.pengajar_id} className="flex flex-col gap-1 py-2 text-[13px]">
                    <div className="flex items-center justify-between gap-2"><b>{g.nama_lengkap}</b><span className="text-xs text-ink-muted">{g.kelas_aktif} kelas · {g.siswa_total} siswa</span></div>
                    <div className="text-xs text-ink-muted">Absensi dicatat {g.absensi_dicatat} · nilai terbit {g.nilai_dipublikasi}{g.nilai_draft_lama ? ` · draf lama ${g.nilai_draft_lama}` : ''}</div>
                    {g.penanda.length > 0 && <div className="flex flex-wrap gap-1">{g.penanda.map((x) => <StatusBadge key={x} tone="warning">{tandaLabel(x)}</StatusBadge>)}</div>}
                  </li>
                ))}
              </ul>
            </Card>
          </div>
          <Aturan>Aturan: kelas penuh ≥ {d.aturan.kelas_penuh_persen}% kapasitas · sepi &lt; {d.aturan.kelas_sepi_persen}% · beban tinggi ≥ {d.aturan.beban_tinggi_kelas} kelas · nilai draf lama &gt; {d.aturan.nilai_draft_lama_hari} hari · bentrok = pengajar/ruang sama di hari dan jam yang beririsan (jadwal aktif).</Aturan>
        </>
      )}
    </div>
  );
}

/* ================= Intelligence Keuangan ================= */
export function FinanceIntelPage() {
  const { user } = useAuth();
  const uid = user?.user_id ?? 'anon';
  const kini = tanggalJakarta();
  const [dari, setDari] = useState(() => { const [y, m] = kini.split('-').map(Number); const d = new Date(Date.UTC(y!, m! - 6, 1)); return d.toISOString().slice(0, 10); });
  const [sampai, setSampai] = useState(kini);
  const ok = sah(dari, sampai);
  const q = useQuery({ queryKey: [uid, 'intel.keuangan.overview', dari, sampai], queryFn: () => call<IntelKeuangan & { aturan?: Record<string, number> }>('intel.keuangan.overview', { dari, sampai }), enabled: ok, retry: false });
  const d = q.data;
  return (
    <div className="flex flex-col gap-5">
      <div><h1 className="text-2xl font-extrabold">Intelligence Keuangan</h1><p className="text-sm text-ink-muted">Arus kas, koleksi tagihan, dan piutang</p></div>
      <Rentang dari={dari} sampai={sampai} setDari={setDari} setSampai={setSampai} />
      {!ok ? <ErrorBox message="Rentang tanggal tidak valid." /> : q.isLoading ? <LoadingSkeleton rows={6} /> : q.isError ? <ErrorState message={errorMessage(q.error)} onRetry={() => void q.refetch()} /> : d && (
        <>
          {d.penanda.length > 0 && <div role="alert" className="flex flex-wrap items-center gap-2 rounded-input bg-warning-bg px-3.5 py-3 text-[13px] text-warning"><AlertTriangle className="h-4 w-4" aria-hidden="true" /> Perlu perhatian: {d.penanda.map((p) => <StatusBadge key={p} tone="warning">{tandaLabel(p)}</StatusBadge>)}</div>}
          <div className="grid grid-cols-2 gap-3 min-[900px]:grid-cols-4">
            <Kpi label="Pemasukan" value={formatRupiah(d.total_pemasukan)} note="pembayaran diterima" />
            <Kpi label="Pengeluaran" value={formatRupiah(d.total_pengeluaran)} note="disetujui" />
            <Kpi label="Selisih" value={formatRupiah(d.selisih)} tone={d.selisih >= 0 ? 'success' : 'danger'} />
            <Kpi label="Koleksi tagihan" value={d.koleksi.persen === null ? '-' : `${d.koleksi.persen}%`} note={`${formatRupiah(d.koleksi.total_terbayar)} dari ${formatRupiah(d.koleksi.total_ditagih)}`} tone={d.koleksi.persen !== null && d.koleksi.persen < 70 ? 'warning' : undefined} />
          </div>
          <Card className="p-4"><h2 className="mb-2 text-sm font-bold">Pemasukan vs pengeluaran per bulan</h2>{d.per_bulan.length ? <IncomeExpenseChart data={d.per_bulan} /> : <p className="text-sm text-ink-muted">Belum ada transaksi.</p>}</Card>
          <div className="grid gap-4 min-[900px]:grid-cols-2">
            <Card className="p-4">
              <h2 className="mb-3 text-sm font-bold">Umur piutang · total {formatRupiah(d.piutang.total)}</h2>
              <Batang rows={[['Belum jatuh tempo', d.piutang.aging.belum_jatuh_tempo], ['Lewat 1–30 hari', d.piutang.aging.hari_1_30], ['Lewat 31–60 hari', d.piutang.aging.hari_31_60], ['Lewat > 60 hari', d.piutang.aging.lebih_60]].map(([l, v]) => ({ label: String(l), nilai: Number(v), teks: formatRupiah(v) }))} />
            </Card>
            <Card className="p-4">
              <h2 className="mb-3 text-sm font-bold">Pengeluaran per kategori</h2>
              {d.pengeluaran_per_kategori.length ? <Batang rows={d.pengeluaran_per_kategori.map((k) => ({ label: label(k.kategori), nilai: k.total, teks: formatRupiah(k.total) }))} /> : <p className="text-sm text-ink-muted">Belum ada pengeluaran.</p>}
            </Card>
          </div>
          <Card className="p-4">
            <h2 className="mb-2 text-sm font-bold">Penunggak terbesar</h2>
            {!d.piutang.top_penunggak.length ? <p className="text-sm text-ink-muted">Tidak ada tagihan lewat jatuh tempo.</p> : (
              <ul className="flex flex-col divide-y divide-line text-[13px]">
                {d.piutang.top_penunggak.map((t) => <li key={t.siswa_id} className="flex items-center justify-between gap-2 py-2"><span><b>{t.nama_lengkap || t.siswa_id}</b> <span className="text-xs text-ink-muted">· terlama {t.hari_terlama} hari</span></span><b className="text-danger">{formatRupiah(t.total_lewat_tempo)}</b></li>)}
              </ul>
            )}
          </Card>
          <Aturan>{d.catatan} Laporan resmi ada di menu Laporan Keuangan.</Aturan>
        </>
      )}
    </div>
  );
}
