import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { BookOpen, Clock, PlayCircle, RotateCcw } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { Button, Card, StatusBadge } from '@/components/ui';
import { ConfirmationDialog, ErrorBox } from '@/components/shared/Dialogs';
import { EmptyState, ErrorState, LoadingSkeleton } from '@/components/shared/States';
import { ExamRunner } from '@/components/exam/ExamRunner';
import { ApiError, call, errorMessage } from '@/services/apiClient';
import { asmUjian, kompUjian, tkaUjian, type Keadaan } from '@/services/examService';
import { formatTanggal } from '@/utils/format';
import { cn } from '@/lib/cn';

const label = (s: unknown) => String(s ?? '-').replace(/_/g, ' ');
const STATUS: Record<string, { teks: string; tone: 'success' | 'warning' | 'danger' | 'info' | 'neutral' }> = {
  BELUM_DIKERJAKAN: { teks: 'Belum dikerjakan', tone: 'warning' }, BERJALAN: { teks: 'Sedang dikerjakan', tone: 'info' }, BISA_ULANG: { teks: 'Bisa diulang', tone: 'info' },
  SELESAI: { teks: 'Selesai', tone: 'success' }, BELUM_DIMULAI: { teks: 'Belum dibuka', tone: 'neutral' }, TERLEWAT: { teks: 'Terlewat', tone: 'danger' }, DIBATALKAN: { teks: 'Dibatalkan', tone: 'neutral' },
};
const waktu = (v?: string) => (v ? `${formatTanggal(v)} ${new Date(v).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Jakarta' })}` : '');

/** Satu alur: daftar → konfirmasi mulai → runner → hasil → kembali. */
function useAlurUjian(kunciDaftar: string) {
  const { user } = useAuth();
  const qc = useQueryClient();
  const [aktif, setAktif] = useState<Keadaan | null>(null);
  const [memuat, setMemuat] = useState('');
  const [galat, setGalat] = useState('');
  async function buka(fn: () => Promise<Keadaan>, id: string) {
    setGalat(''); setMemuat(id);
    try { setAktif(await fn()); }
    catch (e) { setGalat(e instanceof ApiError && e.code === 'TIME_UP' ? 'Waktu ujian sudah habis. Jawaban Anda sudah dinilai; buka lagi untuk melihat hasil.' : errorMessage(e)); }
    finally { setMemuat(''); }
  }
  const keluar = () => { setAktif(null); void qc.invalidateQueries({ queryKey: [user?.user_id, kunciDaftar] }); };
  return { aktif, memuat, galat, buka, keluar, uid: user?.user_id ?? 'anon', role: user?.role };
}

function BukanSiswa() {
  return <EmptyState title="Dikerjakan dari akun siswa" description="Ujian hanya dapat dikerjakan dengan akun SISWA. Orang tua dapat melihat hasilnya di menu Hasil Assessment." />;
}

/* ================= Ujian & Latihan (Assessment) ================= */
export function PortalExamPage() {
  const a = useAlurUjian('asm.exam.list');
  const q = useQuery({ queryKey: [a.uid, 'asm.exam.list'], queryFn: asmUjian.list, enabled: a.role === 'SISWA' && !a.aktif, retry: false });
  const [mulai, setMulai] = useState<null | { id: string; nama: string; durasi: number; jumlah: number; instruksi: string; ulang: boolean }>(null);
  if (a.role !== 'SISWA') return <BukanSiswa />;
  if (a.aktif) return <ExamRunner layanan={asmUjian} awal={a.aktif} onKeluar={a.keluar} />;
  const items = q.data ?? [];
  return (
    <div className="flex flex-col gap-4">
      <div><h1 className="text-2xl font-extrabold">Ujian & Latihan</h1><p className="text-sm text-ink-muted">Tugas dari guru yang bisa kamu kerjakan</p></div>
      {a.galat && <ErrorBox message={a.galat} />}
      {q.isLoading ? <LoadingSkeleton rows={3} /> : q.isError ? <ErrorState message={errorMessage(q.error)} onRetry={() => void q.refetch()} /> : !items.length ? <EmptyState title="Belum ada tugas" description="Tugas ujian atau latihan dari guru akan muncul di sini." /> : (
        <ul className="flex flex-col gap-3">
          {items.map((t) => {
            const st = STATUS[t.status_saya] ?? { teks: label(t.status_saya), tone: 'neutral' as const };
            return (
              <li key={t.penugasan_id}>
                <Card className="flex flex-col gap-2 p-4">
                  <div className="flex items-start justify-between gap-2"><div><div className="font-bold">{t.nama_paket}</div><div className="text-xs text-ink-muted">{label(t.jenis_paket)} · {t.jumlah_soal} soal · {t.durasi_menit} menit</div></div><StatusBadge tone={st.tone}>{st.teks}</StatusBadge></div>
                  {(t.mulai || t.selesai) && <div className="flex items-center gap-1.5 text-xs text-ink-muted"><Clock className="h-3.5 w-3.5" aria-hidden="true" />{t.mulai ? `Dibuka ${waktu(t.mulai)}` : ''}{t.selesai ? ` · ditutup ${waktu(t.selesai)}` : ''}</div>}
                  {t.instruksi && <p className="text-[13px]">{t.instruksi}</p>}
                  {t.nilai_terakhir !== undefined && <p className="text-[13px]">Nilai terakhir: <b>{t.nilai_terakhir}</b>{t.lulus !== undefined && <> · {t.lulus ? 'tuntas' : 'belum tuntas'}</>}</p>}
                  <div className="flex flex-wrap gap-2">
                    {t.status_saya === 'BERJALAN' && t.sesi_id ? <Button size="sm" loading={a.memuat === t.penugasan_id} onClick={() => void a.buka(() => asmUjian.state(t.sesi_id), t.penugasan_id)}><PlayCircle className="h-4 w-4" aria-hidden="true" /> Lanjutkan</Button>
                      : t.bisa_mulai ? <Button size="sm" onClick={() => setMulai({ id: t.penugasan_id, nama: t.nama_paket, durasi: t.durasi_menit, jumlah: t.jumlah_soal, instruksi: t.instruksi, ulang: t.percobaan_terpakai > 0 })}>{t.percobaan_terpakai ? <RotateCcw className="h-4 w-4" aria-hidden="true" /> : <PlayCircle className="h-4 w-4" aria-hidden="true" />} {t.percobaan_terpakai ? 'Kerjakan ulang' : 'Mulai'}</Button> : null}
                    {t.sesi_id && t.status_saya !== 'BERJALAN' && <Button size="sm" variant="secondary" loading={a.memuat === `h-${t.sesi_id}`} onClick={() => void a.buka(() => asmUjian.state(t.sesi_id), `h-${t.sesi_id}`)}><BookOpen className="h-4 w-4" aria-hidden="true" /> Lihat hasil</Button>}
                  </div>
                  {t.batas_percobaan > 1 && <p className="text-xs text-ink-muted">Percobaan {t.percobaan_terpakai} dari {t.batas_percobaan}</p>}
                </Card>
              </li>
            );
          })}
        </ul>
      )}
      <ConfirmationDialog open={!!mulai} title={mulai?.ulang ? 'Kerjakan ulang?' : 'Mulai mengerjakan?'} confirmLabel="Mulai" onClose={() => setMulai(null)}
        message={<><b>{mulai?.nama}</b>: {mulai?.jumlah} soal, waktu {mulai?.durasi} menit. Waktu berjalan sejak tombol Mulai ditekan dan tetap berjalan walau halaman ditutup. Jawaban tersimpan otomatis.{mulai?.instruksi ? <><br />{mulai.instruksi}</> : null}</>}
        onConfirm={async () => { const m = mulai; setMulai(null); if (m) await a.buka(() => asmUjian.mulai(m.id), m.id); }} />
    </div>
  );
}

/* ================= Ujian TKA ================= */
export function PortalTkaPage() {
  const a = useAlurUjian('tka.exam.list');
  const q = useQuery({ queryKey: [a.uid, 'tka.exam.list'], queryFn: tkaUjian.list, enabled: a.role === 'SISWA' && !a.aktif, retry: false });
  const [mulai, setMulai] = useState<null | { id: string; nama: string; durasi: number; jumlah: number }>(null);
  if (a.role !== 'SISWA') return <BukanSiswa />;
  if (a.aktif) return <ExamRunner layanan={tkaUjian} awal={a.aktif} onKeluar={a.keluar} />;
  const items = q.data ?? [];
  return (
    <div className="flex flex-col gap-4">
      <div><h1 className="text-2xl font-extrabold">Ujian TKA</h1><p className="text-sm text-ink-muted">Latihan dan simulasi Tes Kemampuan Akademik</p></div>
      {a.galat && <ErrorBox message={a.galat} />}
      {q.isLoading ? <LoadingSkeleton rows={3} /> : q.isError ? <ErrorState message={errorMessage(q.error)} onRetry={() => void q.refetch()} /> : !items.length ? <EmptyState title="Belum ada ujian TKA" description="Paket TKA yang dibuka untukmu akan muncul di sini." /> : (
        <ul className="flex flex-col gap-3">
          {items.map((p) => {
            const st = STATUS[p.status_saya] ?? { teks: label(p.status_saya), tone: 'neutral' as const };
            return (
              <li key={p.paket_id}>
                <Card className="flex flex-col gap-2 p-4">
                  <div className="flex items-start justify-between gap-2"><div><div className="font-bold">{p.nama_paket}</div><div className="text-xs text-ink-muted">{[label(p.jenis_paket), p.jumlah_soal ? `${p.jumlah_soal} soal` : '', p.durasi_menit ? `${p.durasi_menit} menit` : ''].filter(Boolean).join(' · ')}</div></div><StatusBadge tone={st.tone}>{st.teks}</StatusBadge></div>
                  {p.tanggal_selesai && <div className="text-xs text-ink-muted">Ditutup {waktu(p.tanggal_selesai)}</div>}
                  {p.skor !== null && p.skor !== undefined && <p className="text-[13px]">Skor: <b>{p.skor}</b></p>}
                  <div className="flex flex-wrap gap-2">
                    {p.status_saya === 'BELUM_DIKERJAKAN' && <Button size="sm" onClick={() => setMulai({ id: p.paket_id, nama: p.nama_paket, durasi: Number(p.durasi_menit) || 0, jumlah: Number(p.jumlah_soal) || 0 })}><PlayCircle className="h-4 w-4" aria-hidden="true" /> Mulai</Button>}
                    {p.status_saya === 'BERJALAN' && p.sesi_id && <Button size="sm" loading={a.memuat === p.paket_id} onClick={() => void a.buka(() => tkaUjian.state(p.sesi_id), p.paket_id)}><PlayCircle className="h-4 w-4" aria-hidden="true" /> Lanjutkan</Button>}
                    {p.status_saya === 'SELESAI' && p.sesi_id && <Button size="sm" variant="secondary" loading={a.memuat === p.paket_id} onClick={() => void a.buka(() => tkaUjian.state(p.sesi_id), p.paket_id)}><BookOpen className="h-4 w-4" aria-hidden="true" /> Lihat hasil</Button>}
                  </div>
                </Card>
              </li>
            );
          })}
        </ul>
      )}
      <ConfirmationDialog open={!!mulai} title="Mulai ujian TKA?" confirmLabel="Mulai" onClose={() => setMulai(null)}
        message={<><b>{mulai?.nama}</b>{mulai?.jumlah ? `: ${mulai.jumlah} soal` : ''}{mulai?.durasi ? `, waktu ${mulai.durasi} menit` : ''}. Waktu berjalan sejak dimulai dan tetap berjalan walau halaman ditutup. Ujian hanya bisa dikerjakan sekali.</>}
        onConfirm={async () => { const m = mulai; setMulai(null); if (m) await a.buka(() => tkaUjian.mulai(m.id), m.id); }} />
    </div>
  );
}

/* ================= Tes Kompetensi Guru (pengajar) ================= */
export function TeacherCompetencyTestPage() {
  const a = useAlurUjian('tq.comp.exam.list');
  const q = useQuery({ queryKey: [a.uid, 'tq.comp.exam.list'], queryFn: kompUjian.list, enabled: a.role === 'PENGAJAR' && !a.aktif, retry: false });
  const [mulai, setMulai] = useState<null | { id: string; nama: string; durasi: number; jumlah: number }>(null);
  if (a.role !== 'PENGAJAR') return <EmptyState title="Khusus pengajar" description="Tes kompetensi dikerjakan dari akun pengajar." />;
  if (a.aktif) return <ExamRunner layanan={kompUjian} awal={a.aktif} onKeluar={a.keluar} />;
  const items = q.data ?? [];
  return (
    <div className="flex flex-col gap-4">
      <div><h1 className="text-2xl font-extrabold">Tes Kompetensi Saya</h1><p className="text-sm text-ink-muted">Tes pedagogik, profesional, kepribadian, dan sosial untuk pengembangan diri</p></div>
      {a.galat && <ErrorBox message={a.galat} />}
      {q.isLoading ? <LoadingSkeleton rows={3} /> : q.isError ? <ErrorState message={errorMessage(q.error)} onRetry={() => void q.refetch()} /> : !items.length ? <EmptyState title="Belum ada tes" description="Tes kompetensi yang dibuka untuk Anda akan muncul di sini." /> : (
        <ul className="flex flex-col gap-3">
          {items.map((p) => {
            const st = STATUS[p.status_saya] ?? { teks: label(p.status_saya), tone: 'neutral' as const };
            return (
              <li key={p.paket_id}>
                <Card className="flex flex-col gap-2 p-4">
                  <div className="flex items-start justify-between gap-2"><div><div className="font-bold">{p.nama_paket}</div><div className="text-xs text-ink-muted">{[p.periode, p.jumlah_soal ? `${p.jumlah_soal} soal` : '', p.durasi_menit ? `${p.durasi_menit} menit` : ''].filter(Boolean).join(' · ')}</div></div><StatusBadge tone={st.tone}>{st.teks}</StatusBadge></div>
                  {p.tanggal_selesai && <div className="text-xs text-ink-muted">Ditutup {waktu(p.tanggal_selesai)}</div>}
                  <div className="flex flex-wrap gap-2">
                    {p.status_saya === 'BELUM_DIKERJAKAN' && <Button size="sm" onClick={() => setMulai({ id: p.paket_id, nama: p.nama_paket, durasi: Number(p.durasi_menit) || 0, jumlah: Number(p.jumlah_soal) || 0 })}><PlayCircle className="h-4 w-4" aria-hidden="true" /> Mulai</Button>}
                    {p.status_saya === 'BERJALAN' && p.sesi_id && <Button size="sm" loading={a.memuat === p.paket_id} onClick={() => void a.buka(() => kompUjian.state(p.sesi_id!), p.paket_id)}><PlayCircle className="h-4 w-4" aria-hidden="true" /> Lanjutkan</Button>}
                    {p.status_saya === 'SELESAI' && p.sesi_id && <Button size="sm" variant="secondary" loading={a.memuat === p.paket_id} onClick={() => void a.buka(() => kompUjian.state(p.sesi_id!), p.paket_id)}><BookOpen className="h-4 w-4" aria-hidden="true" /> Lihat hasil</Button>}
                  </div>
                </Card>
              </li>
            );
          })}
        </ul>
      )}
      <ConfirmationDialog open={!!mulai} title="Mulai tes kompetensi?" confirmLabel="Mulai" onClose={() => setMulai(null)}
        message={<><b>{mulai?.nama}</b>{mulai?.jumlah ? `: ${mulai.jumlah} soal` : ''}{mulai?.durasi ? `, waktu ${mulai.durasi} menit` : ''}. Waktu tetap berjalan walau halaman ditutup. Tes hanya bisa dikerjakan sekali; hasil dibuka oleh pengelola.</>}
        onConfirm={async () => { const m = mulai; setMulai(null); if (m) await a.buka(() => kompUjian.mulai(m.id), m.id); }} />
    </div>
  );
}

/* ================= Hasil Assessment (siswa & orang tua) ================= */
type Riwayat = { penugasan_id: string; nama_paket: string; jenis_paket: string; percobaan_ke: number; nilai_akhir: number; nilai_maksimal: number; nilai_minimal: number; lulus: boolean; benar: number; salah: number; kosong: number; tanggal_final: string };
type HasilSiswa = { siswa_id: string; nama_siswa: string; ringkasan: { jumlah_hasil: number; rata_persen: number | null; lulus: number; dari: number }; riwayat: Riwayat[]; materi: { materi: string; persen: number; status: string }[] };
const MATERI_TONE: Record<string, 'success' | 'warning' | 'danger'> = { MENGUASAI: 'success', PERLU_REMEDIAL: 'warning' };
export function PortalResultsPage() {
  const { user } = useAuth();
  const uid = user?.user_id ?? 'anon';
  const q = useQuery({ queryKey: [uid, 'asm.my.results'], queryFn: () => call<{ siswa: HasilSiswa[]; catatan?: string }>('asm.my.results'), retry: false });
  const [pilih, setPilih] = useState('');
  const data = q.data?.siswa ?? [];
  const s = data.find((x) => x.siswa_id === pilih) ?? data[0];
  return (
    <div className="flex flex-col gap-4">
      <div><h1 className="text-2xl font-extrabold">Hasil Assessment</h1><p className="text-sm text-ink-muted">Nilai ujian dan latihan yang sudah dibuka guru</p></div>
      {data.length > 1 && (
        <div role="tablist" aria-label="Pilih anak" className="flex gap-2 overflow-x-auto pb-1">
          {data.map((x) => <button key={x.siswa_id} role="tab" aria-selected={x.siswa_id === s?.siswa_id} onClick={() => setPilih(x.siswa_id)} className={cn('h-10 shrink-0 rounded-full px-4 text-[13px] font-bold', x.siswa_id === s?.siswa_id ? 'bg-primary text-white' : 'border border-line-strong bg-surface')}>{x.nama_siswa || x.siswa_id}</button>)}
        </div>
      )}
      {q.isLoading ? <LoadingSkeleton rows={4} /> : q.isError ? <ErrorState message={errorMessage(q.error)} onRetry={() => void q.refetch()} /> : !s ? (
        <EmptyState title="Belum ada hasil" description={user?.role === 'ORANG_TUA' ? 'Hasil tampil setelah dibuka guru dan bila izin akses nilai untuk Anda aktif.' : 'Hasil tampil setelah dibuka guru.'} />
      ) : (
        <>
          <div className="grid grid-cols-3 gap-3">
            <Card className="flex flex-col items-center p-3"><span className="text-xl font-extrabold">{s.ringkasan.jumlah_hasil}</span><span className="text-xs text-ink-muted">Hasil</span></Card>
            <Card className="flex flex-col items-center p-3"><span className="text-xl font-extrabold">{s.ringkasan.rata_persen ?? '-'}{s.ringkasan.rata_persen !== null ? '%' : ''}</span><span className="text-xs text-ink-muted">Rata-rata</span></Card>
            <Card className="flex flex-col items-center p-3"><span className="text-xl font-extrabold">{s.ringkasan.lulus}/{s.ringkasan.dari}</span><span className="text-xs text-ink-muted">Tuntas</span></Card>
          </div>
          {s.materi.length > 0 && (
            <Card className="p-4">
              <h2 className="mb-2 text-sm font-bold">Penguasaan materi</h2>
              <ul className="flex flex-col gap-2">
                {s.materi.map((m) => (
                  <li key={m.materi} className="grid grid-cols-[1fr_auto] items-center gap-x-3 gap-y-1 text-[13px]">
                    <span className="truncate">{m.materi}</span><StatusBadge tone={MATERI_TONE[m.status] ?? 'neutral'}>{m.status === 'MENGUASAI' ? `Menguasai · ${m.persen}%` : `Perlu latihan · ${m.persen}%`}</StatusBadge>
                    <span className="col-span-2 h-2 rounded-full bg-[#EEF0F6]"><span className={`block h-2 rounded-full ${m.status === 'MENGUASAI' ? 'bg-success' : 'bg-warning'}`} style={{ width: `${Math.min(100, Math.max(2, m.persen))}%` }} /></span>
                  </li>
                ))}
              </ul>
            </Card>
          )}
          <Card className="p-4">
            <h2 className="mb-2 text-sm font-bold">Riwayat</h2>
            {!s.riwayat.length ? <p className="text-sm text-ink-muted">Belum ada hasil.</p> : (
              <ul className="flex flex-col divide-y divide-line">
                {s.riwayat.map((r, i) => (
                  <li key={`${r.penugasan_id}-${r.percobaan_ke}-${i}`} className="flex items-center justify-between gap-2 py-2.5 text-[13px]">
                    <span className="min-w-0"><b className="block truncate">{r.nama_paket}</b><span className="text-xs text-ink-muted">{formatTanggal(r.tanggal_final)} · {label(r.jenis_paket)}{r.percobaan_ke > 1 ? ` · percobaan ${r.percobaan_ke}` : ''} · B{r.benar}/S{r.salah}/K{r.kosong}</span></span>
                    <span className="flex shrink-0 flex-col items-end gap-1"><b className="text-[15px]">{r.nilai_akhir}<span className="text-xs text-ink-muted">/{r.nilai_maksimal}</span></b><StatusBadge tone={r.lulus ? 'success' : 'danger'}>{r.lulus ? 'Tuntas' : 'Belum'}</StatusBadge></span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
          {q.data?.catatan && <p className="text-xs text-ink-muted">{q.data.catatan}</p>}
        </>
      )}
    </div>
  );
}
