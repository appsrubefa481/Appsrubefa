import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { CalendarDays, ChevronDown, ChevronRight, Download, Send, UserRound } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { Button, Card, Field, Input, StatusBadge } from '@/components/ui';
import { ErrorBox, FormModal } from '@/components/shared/Dialogs';
import { EmptyState, ErrorState, LoadingSkeleton } from '@/components/shared/States';
import { call, errorMessage } from '@/services/apiClient';
import { attendanceService } from '@/services/dashboardServices';
import { studentCrud } from '@/services/studentService';
import { jadwalCrud, type JadwalLengkap } from '@/services/scheduleService';
import { gradeCrud, LABEL_JENIS, type Nilai } from '@/services/gradeService';
import { absService } from '@/services/absService';
import { invoiceCrud, rupiahBulat, type TagihanLengkap } from '@/services/financeCrud';
import { TONE_TAGIHAN, bisaDibayar } from '@/pages/admin/FinancePages';
import { bagianTanggal, hariBackend, tambahHari, tanggalJakarta } from '@/utils/dates';
import { HARI, LABEL_HARI, jamHHMM } from '@/utils/schedule';
import { formatHariTanggal, formatRupiah, formatTanggal } from '@/utils/format';
import { cekBerkas, fileKeBase64, unduhBase64 } from '@/utils/download';
import { cn } from '@/lib/cn';
import type { Siswa } from '@/types/entities';

/**
 * Halaman portal ORANG_TUA & SISWA. Backend (DataScope/AbsApi/Unggah) membatasi data ke anak terhubung atau diri sendiri;
 * halaman hanya menampilkan. Endpoint: students.list, schedules.list, abs.my.list, grades.list (hanya DIPUBLIKASIKAN),
 * abs.rights.list, invoices.list, payments.proof.accounts/submit.
 */
const label = (s: unknown) => String(s ?? '-').replace(/_/g, ' ');
const ABS_TONE: Record<string, 'success' | 'warning' | 'danger' | 'info' | 'neutral'> = { HADIR: 'success', TERLAMBAT: 'warning', IZIN: 'info', SAKIT: 'info', ALPA: 'danger', 'BELUM DIABSEN': 'neutral' };

/* ---------- pemilih anak ---------- */
function useAnak() {
  const { user } = useAuth();
  const uid = user?.user_id ?? 'anon';
  const q = useQuery({ queryKey: [uid, 'students.list'], queryFn: studentCrud.list });
  const anak = useMemo(() => (q.data ?? []) as Siswa[], [q.data]);
  const [pilih, setPilih] = useState(() => { try { return sessionStorage.getItem('portal.anak') ?? ''; } catch { return ''; } });
  useEffect(() => { if (anak.length && !anak.some((a) => a.siswa_id === pilih)) setPilih(anak[0]!.siswa_id); }, [anak, pilih]);
  const ganti = (id: string) => { setPilih(id); try { sessionStorage.setItem('portal.anak', id); } catch { /* abaikan */ } };
  const aktif = anak.find((a) => a.siswa_id === pilih) ?? anak[0];
  return { q, anak, aktif, ganti, ortu: user?.role === 'ORANG_TUA' };
}

function PortalShell({ title, sub, children }: { title: string; sub?: string; children: (s: Siswa, jumlahAnak: number) => ReactNode }) {
  const { q, anak, aktif, ganti, ortu } = useAnak();
  return (
    <div className="flex flex-col gap-4">
      <div>
        <h1 className="text-2xl font-extrabold">{title}</h1>
        {sub && <p className="text-sm text-ink-muted">{sub}</p>}
      </div>
      {anak.length > 1 && (
        <div role="tablist" aria-label="Pilih anak" className="flex gap-2 overflow-x-auto pb-1">
          {anak.map((a) => (
            <button key={a.siswa_id} role="tab" aria-selected={a.siswa_id === aktif?.siswa_id} onClick={() => ganti(a.siswa_id)}
              className={cn('h-10 shrink-0 rounded-full px-4 text-[13px] font-bold', a.siswa_id === aktif?.siswa_id ? 'bg-primary text-white' : 'border border-line-strong bg-surface text-ink')}>
              {a.nama_lengkap}
            </button>
          ))}
        </div>
      )}
      {q.isLoading ? <LoadingSkeleton rows={4} /> : q.isError ? <ErrorState message={errorMessage(q.error)} onRetry={() => void q.refetch()} /> : !aktif ? (
        <EmptyState title={ortu ? 'Belum terhubung ke data anak' : 'Data siswa belum terhubung'} description="Hubungi admin RUBEFA agar akun Anda dihubungkan dengan data siswa." />
      ) : children(aktif, anak.length)}
    </div>
  );
}

/* ================= Profil ================= */
const PROFIL: [string, string][] = [['nomor_induk', 'Nomor induk'], ['jenis_kelamin', 'Jenis kelamin'], ['tempat_lahir', 'Tempat lahir'], ['tanggal_lahir', 'Tanggal lahir'], ['jenjang', 'Jenjang'], ['kelas', 'Kelas sekolah'], ['sekolah_asal', 'Sekolah'], ['alamat', 'Alamat'], ['status_siswa', 'Status']];
export function PortalProfilePage() {
  const { user } = useAuth();
  return (
    <PortalShell title={user?.role === 'SISWA' ? 'Profil Saya' : 'Profil Anak'}>
      {(s) => (
        <Card className="flex flex-col gap-4 p-5">
          <div className="flex items-center gap-3">
            <span className="flex h-12 w-12 items-center justify-center rounded-full bg-lavender text-primary"><UserRound className="h-6 w-6" aria-hidden="true" /></span>
            <div><div className="text-lg font-bold">{s.nama_lengkap}</div><div className="text-xs text-ink-muted">{s.nomor_induk || s.siswa_id}</div></div>
          </div>
          <dl className="grid gap-x-4 gap-y-2.5 text-[14px] min-[480px]:grid-cols-[160px_1fr]">
            {PROFIL.filter(([k]) => s[k] !== undefined && s[k] !== '' && s[k] !== null).map(([k, l]) => (
              <div key={k} className="contents">
                <dt className="text-ink-muted">{l}</dt>
                <dd className="font-semibold">{k === 'tanggal_lahir' ? formatTanggal(s[k]) : k === 'jenis_kelamin' ? (s[k] === 'L' ? 'Laki-laki' : s[k] === 'P' ? 'Perempuan' : String(s[k])) : label(s[k])}</dd>
              </div>
            ))}
          </dl>
          <p className="text-xs text-ink-muted">Ada data yang keliru? Hubungi admin RUBEFA untuk memperbaikinya.</p>
        </Card>
      )}
    </PortalShell>
  );
}

/* ================= Jadwal ================= */
/** Nama kelas untuk jadwal: dicocokkan dari sesi anak (hari + jam mulai) karena portal tidak berhak membaca MASTER_KELAS. */
export function namaKelasDariSesi(j: { hari?: string; jam_mulai?: unknown }, sesi: { tanggal: string; jam_mulai: string; nama_kelas: string }[]): string {
  const jam = jamHHMM(j.jam_mulai);
  const hit = sesi.find((s) => s.nama_kelas && hariBackend(s.tanggal) === String(j.hari).toUpperCase() && jamHHMM(s.jam_mulai) === jam);
  return hit?.nama_kelas ?? '';
}
export function PortalSchedulePage() {
  const { user, can } = useAuth();
  const uid = user?.user_id ?? 'anon';
  const kini = tanggalJakarta();
  return (
    <PortalShell title="Jadwal" sub="Jadwal mingguan dan pertemuan 2 minggu ke depan">
      {(s, n) => <JadwalAnak key={s.siswa_id} s={s} uid={uid} kini={kini} bolehJadwal={can('JADWAL')} banyakAnak={n > 1} />}
    </PortalShell>
  );
}
function JadwalAnak({ s, uid, kini, bolehJadwal, banyakAnak }: { s: Siswa; uid: string; kini: string; bolehJadwal: boolean; banyakAnak: boolean }) {
  const jd = useQuery({ queryKey: [uid, 'schedules.list'], queryFn: jadwalCrud.list, enabled: bolehJadwal, retry: false });
  const ses = useQuery({ queryKey: [uid, 'abs.my.list', s.siswa_id, 'jadwal'], queryFn: () => attendanceService.myHistory(s.siswa_id, tambahHari(kini, -35), tambahHari(kini, 14)), retry: false });
  const riwayat = ses.data?.riwayat.filter((r) => r.siswa_id === s.siswa_id) ?? [];
  const mendatang = riwayat.filter((r) => r.tanggal >= kini);
  // Jadwal disaring backend per kelas anak-anak; bila lebih dari satu anak, hanya yang cocok dengan sesi anak ini yang pasti miliknya.
  const jadwal = ((jd.data ?? []) as JadwalLengkap[]).filter((j) => String(j.status_jadwal ?? 'AKTIF').toUpperCase() === 'AKTIF')
    .map((j) => ({ ...j, nama_kelas: namaKelasDariSesi(j, riwayat) }))
    .sort((a, b) => HARI.indexOf(String(a.hari).toUpperCase() as (typeof HARI)[number]) - HARI.indexOf(String(b.hari).toUpperCase() as (typeof HARI)[number]) || jamHHMM(a.jam_mulai).localeCompare(jamHHMM(b.jam_mulai)));
  const tampil = banyakAnak ? jadwal.filter((j) => j.nama_kelas) : jadwal;
  return (
    <div className="flex flex-col gap-4">
      {bolehJadwal && (
        <Card className="p-4">
          <h2 className="mb-2 text-sm font-bold">Jadwal mingguan</h2>
          {jd.isLoading ? <LoadingSkeleton rows={2} /> : jd.isError ? <ErrorBox message={errorMessage(jd.error)} /> : !tampil.length ? <p className="text-sm text-ink-muted">Belum ada jadwal aktif.</p> : (
            <ul className="flex flex-col divide-y divide-line">
              {tampil.map((j) => (
                <li key={j.jadwal_id} className="flex items-center gap-3 py-2.5">
                  <span className="w-16 shrink-0 text-[13px] font-bold text-primary">{LABEL_HARI[String(j.hari).toUpperCase()] ?? j.hari}</span>
                  <span className="min-w-0 flex-1"><span className="block text-[14px] font-semibold">{j.nama_kelas || 'Kelas'}</span><span className="block text-xs text-ink-muted">{jamHHMM(j.jam_mulai)}–{jamHHMM(j.jam_selesai)}{j.ruang ? ` · ${j.ruang}` : ''}</span></span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      )}
      <Card className="p-4">
        <h2 className="mb-2 text-sm font-bold">Pertemuan mendatang</h2>
        {ses.isLoading ? <LoadingSkeleton rows={3} /> : ses.isError ? <ErrorBox message={errorMessage(ses.error)} /> : !mendatang.length ? <p className="text-sm text-ink-muted">Belum ada pertemuan terjadwal dalam 2 minggu ke depan.</p> : (
          <ul className="flex flex-col divide-y divide-line">
            {mendatang.map((r) => (
              <li key={r.sesi_id} className="flex items-start gap-3 py-2.5">
                <CalendarDays className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
                <span className="min-w-0 flex-1"><span className="block text-[14px] font-semibold">{formatHariTanggal(r.tanggal)}</span><span className="block text-xs text-ink-muted">{r.jam_mulai}–{r.jam_selesai} · {r.nama_kelas}{r.jenis_sesi && r.jenis_sesi !== 'REGULER' ? ` · ${label(r.jenis_sesi)}` : ''}</span></span>
                {r.status_sesi === 'BATAL' && <StatusBadge tone="danger">Batal</StatusBadge>}
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}

/* ================= Absensi ================= */
export function PortalAttendancePage() {
  const { user } = useAuth();
  const uid = user?.user_id ?? 'anon';
  const kini = tanggalJakarta();
  const [dari, setDari] = useState(tambahHari(kini, -60));
  const [sampai, setSampai] = useState(kini);
  return (
    <PortalShell title="Absensi" sub="Riwayat kehadiran per pertemuan">
      {(s) => (
        <AbsensiAnak key={s.siswa_id} s={s} uid={uid} dari={dari} sampai={sampai}
          filter={<div className="flex flex-wrap gap-3">
            <Field label="Dari">{(id) => <Input id={id} type="date" value={dari} max={sampai} onChange={(e) => setDari(e.target.value)} />}</Field>
            <Field label="Sampai">{(id) => <Input id={id} type="date" value={sampai} min={dari} onChange={(e) => setSampai(e.target.value)} />}</Field>
          </div>} />
      )}
    </PortalShell>
  );
}
function AbsensiAnak({ s, uid, dari, sampai, filter }: { s: Siswa; uid: string; dari: string; sampai: string; filter: ReactNode }) {
  const sah = /^\d{4}-\d{2}-\d{2}$/.test(dari) && /^\d{4}-\d{2}-\d{2}$/.test(sampai) && dari <= sampai;
  const q = useQuery({ queryKey: [uid, 'abs.my.list', s.siswa_id, dari, sampai], queryFn: () => attendanceService.myHistory(s.siswa_id, dari, sampai), enabled: sah, retry: false });
  const rows = (q.data?.riwayat ?? []).filter((r) => r.siswa_id === s.siswa_id && r.tanggal <= tanggalJakarta()).reverse();
  const hitung = (st: string) => rows.filter((r) => r.status_sesi !== 'BATAL' && r.status_absensi === st).length;
  const dinilai = rows.filter((r) => r.status_sesi !== 'BATAL' && r.status_absensi !== 'BELUM DIABSEN').length;
  const hadir = hitung('HADIR') + hitung('TERLAMBAT');
  return (
    <div className="flex flex-col gap-4">
      {filter}
      {!sah ? <ErrorBox message="Rentang tanggal tidak valid." /> : q.isLoading ? <LoadingSkeleton rows={4} /> : q.isError ? <ErrorState message={errorMessage(q.error)} onRetry={() => void q.refetch()} /> : (
        <>
          <div className="grid grid-cols-3 gap-2.5 min-[600px]:grid-cols-6">
            {[['Kehadiran', dinilai ? `${Math.round((hadir / dinilai) * 100)}%` : '-'], ['Hadir', hitung('HADIR')], ['Terlambat', hitung('TERLAMBAT')], ['Izin', hitung('IZIN')], ['Sakit', hitung('SAKIT')], ['Alpa', hitung('ALPA')]].map(([l, v]) => (
              <Card key={String(l)} className="flex flex-col items-center gap-0.5 p-3"><span className="text-lg font-extrabold">{v}</span><span className="text-xs text-ink-muted">{l}</span></Card>
            ))}
          </div>
          {!rows.length ? <EmptyState title="Belum ada pertemuan" description="Tidak ada pertemuan pada rentang tanggal ini." /> : (
            <Card className="p-4">
              <ul className="flex flex-col divide-y divide-line">
                {rows.map((r) => (
                  <li key={r.sesi_id} className="flex items-center gap-3 py-2.5">
                    <span className="min-w-0 flex-1"><span className="block text-[14px] font-semibold">{formatHariTanggal(r.tanggal)}</span><span className="block text-xs text-ink-muted">{r.jam_mulai}–{r.jam_selesai} · {r.nama_kelas}{r.jenis_keikutsertaan && r.jenis_keikutsertaan !== 'REGULER' ? ` · ${label(r.jenis_keikutsertaan)}` : ''}</span></span>
                    {r.status_sesi === 'BATAL' ? <StatusBadge tone="neutral">Sesi batal</StatusBadge> : <StatusBadge tone={ABS_TONE[r.status_absensi] ?? 'neutral'}>{label(r.status_absensi)}</StatusBadge>}
                  </li>
                ))}
              </ul>
            </Card>
          )}
          <p className="text-xs text-ink-muted">Ada status yang keliru? Sampaikan ke pengajar atau admin; perubahan absensi diajukan dan disetujui admin.</p>
        </>
      )}
    </div>
  );
}

/* ================= Perkembangan / Nilai ================= */
export function PortalGradesPage() {
  const { user, can } = useAuth();
  const uid = user?.user_id ?? 'anon';
  const q = useQuery({ queryKey: [uid, 'grades.list'], queryFn: gradeCrud.list, enabled: can('NILAI'), retry: false });
  const [buka, setBuka] = useState<string>('');
  return (
    <PortalShell title="Perkembangan Belajar" sub="Nilai dan laporan yang sudah diterbitkan pengajar">
      {(s) => {
        const rows = ((q.data ?? []) as Nilai[]).filter((n) => n.siswa_id === s.siswa_id).sort((a, b) => bagianTanggal(b.tanggal_penilaian).localeCompare(bagianTanggal(a.tanggal_penilaian)));
        if (q.isLoading) return <LoadingSkeleton rows={4} />;
        if (q.isError) return <ErrorState message={errorMessage(q.error)} onRetry={() => void q.refetch()} />;
        if (!rows.length) return <EmptyState title="Belum ada laporan" description={user?.role === 'ORANG_TUA' ? 'Nilai tampil setelah diterbitkan pengajar dan bila izin akses nilai untuk Anda aktif.' : 'Nilai tampil setelah diterbitkan pengajar.'} />;
        return (
          <ul className="flex flex-col gap-2.5">
            {rows.map((n) => {
              const o = buka === n.nilai_id;
              const skor = n.nilai !== undefined && n.nilai !== '' ? `${n.nilai}${n.nilai_maksimal ? ` / ${n.nilai_maksimal}` : ''}` : '';
              return (
                <li key={n.nilai_id}>
                  <Card className="p-0">
                    <button className="flex w-full items-start gap-3 px-4 py-3 text-left" aria-expanded={o} onClick={() => setBuka(o ? '' : n.nilai_id)}>
                      {o ? <ChevronDown className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" /> : <ChevronRight className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />}
                      <span className="min-w-0 flex-1"><span className="block font-semibold">{n.materi || LABEL_JENIS[String(n.jenis_penilaian)] || 'Penilaian'}</span><span className="block text-xs text-ink-muted">{formatTanggal(n.tanggal_penilaian)} · {LABEL_JENIS[String(n.jenis_penilaian)] ?? label(n.jenis_penilaian)}</span></span>
                      <span className="flex flex-col items-end gap-1">{skor && <b className="text-[15px]">{skor}</b>}{n.predikat && <StatusBadge tone="info">{n.predikat}</StatusBadge>}</span>
                    </button>
                    {o && (
                      <dl className="flex flex-col gap-2 border-t border-line px-4 py-3 text-[14px]">
                        {([['indikator_penilaian', 'Indikator'], ['deskripsi_pencapaian', 'Pencapaian'], ['kelebihan_siswa', 'Kelebihan'], ['kendala_siswa', 'Yang perlu dilatih'], ['rekomendasi_tindak_lanjut', 'Saran di rumah']] as const).filter(([k]) => n[k]).map(([k, l]) => (
                          <div key={k}><dt className="text-xs font-semibold text-ink-muted">{l}</dt><dd className="whitespace-pre-line">{String(n[k])}</dd></div>
                        ))}
                      </dl>
                    )}
                  </Card>
                </li>
              );
            })}
          </ul>
        );
      }}
    </PortalShell>
  );
}

/* ================= Hak pengganti ================= */
const HAK_TONE: Record<string, 'success' | 'warning' | 'neutral' | 'info'> = { TERSEDIA: 'success', DIPAKAI: 'info', KEDALUWARSA: 'neutral', DIBATALKAN: 'neutral' };
export function PortalRightsPage() {
  const { user } = useAuth();
  const uid = user?.user_id ?? 'anon';
  const q = useQuery({ queryKey: [uid, 'abs.rights.list', 'portal'], queryFn: () => absService.rights(), retry: false });
  return (
    <PortalShell title="Hak Pengganti" sub="Pertemuan pengganti dari sesi yang batal atau izin">
      {(s) => {
        if (q.isLoading) return <LoadingSkeleton rows={3} />;
        if (q.isError) return <ErrorState message={errorMessage(q.error)} onRetry={() => void q.refetch()} />;
        const rows = (q.data ?? []).filter((h) => h.siswa_id === s.siswa_id).sort((a, b) => Number(b.status_hak === 'TERSEDIA') - Number(a.status_hak === 'TERSEDIA') || String(a.berlaku_sampai).localeCompare(String(b.berlaku_sampai)));
        if (!rows.length) return <EmptyState title="Tidak ada hak pengganti" description="Hak pengganti muncul bila ada sesi yang dibatalkan atau izin yang memenuhi syarat program." />;
        const tersedia = rows.filter((h) => h.status_hak === 'TERSEDIA').length;
        return (
          <div className="flex flex-col gap-3">
            <p className="text-sm"><b>{tersedia}</b> hak pengganti tersedia. Hubungi admin untuk menjadwalkan pertemuan pengganti sebelum masa berlaku habis.</p>
            <Card className="p-4">
              <ul className="flex flex-col divide-y divide-line">
                {rows.map((h) => (
                  <li key={h.hak_id} className="flex items-start gap-3 py-2.5">
                    <span className="min-w-0 flex-1"><span className="block text-[14px] font-semibold">{h.alasan || 'Hak pengganti'}</span><span className="block text-xs text-ink-muted">Berlaku sampai {formatTanggal(h.berlaku_sampai)}</span></span>
                    <StatusBadge tone={HAK_TONE[h.status_hak] ?? 'neutral'}>{label(h.status_hak)}</StatusBadge>
                  </li>
                ))}
              </ul>
            </Card>
          </div>
        );
      }}
    </PortalShell>
  );
}

/* ================= Tagihan + kirim bukti ================= */
type RekPortal = { rekening_id: string; nama_bank: string; nomor_rekening: string; atas_nama: string };
type FormBukti = { nominal: string; rekening: string; tanggal: string; referensi: string; catatan: string };
export function validasiBukti(f: FormBukti, t: TagihanLengkap, berkas: File | null): string {
  const n = rupiahBulat(f.nominal);
  if (!Number.isSafeInteger(n) || n <= 0) return 'Nominal harus Rupiah bulat lebih dari 0.';
  if (n > Number(t.sisa_tagihan)) return `Nominal melebihi sisa tagihan (${formatRupiah(t.sisa_tagihan)}).`;
  if (!f.rekening) return 'Pilih rekening tujuan transfer.';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(f.tanggal)) return 'Tanggal transfer wajib diisi.';
  if (f.tanggal > tanggalJakarta()) return 'Tanggal transfer tidak boleh di masa depan.';
  if (!berkas) return 'Lampirkan foto atau PDF bukti transfer.';
  return cekBerkas(berkas);
}
export function PortalInvoicesPage() {
  const { user, can } = useAuth();
  const uid = user?.user_id ?? 'anon';
  const qc = useQueryClient();
  const q = useQuery({ queryKey: [uid, 'invoices.list'], queryFn: invoiceCrud.list });
  const bayar = useQuery({ queryKey: [uid, 'payments.list'], queryFn: async () => (await call<unknown>('payments.list')) as { tagihan_id: string; status_verifikasi: string; nominal_pembayaran: unknown }[], enabled: can('PEMBAYARAN'), retry: false });
  const [kirim, setKirim] = useState<TagihanLengkap | null>(null);
  const [notice, setNotice] = useState('');
  const [unduh, setUnduh] = useState('');
  const [galat, setGalat] = useState('');
  const menungguUntuk = (id: string) => (Array.isArray(bayar.data) ? bayar.data : []).filter((p) => p.tagihan_id === id && String(p.status_verifikasi).toUpperCase() === 'MENUNGGU').reduce((s, p) => s + (Number(p.nominal_pembayaran) || 0), 0);
  return (
    <PortalShell title="Tagihan" sub="Tagihan belajar dan status pembayarannya">
      {(s) => {
        if (q.isLoading) return <LoadingSkeleton rows={3} />;
        if (q.isError) return <ErrorState message={errorMessage(q.error)} onRetry={() => void q.refetch()} />;
        const rows = (q.data ?? []).filter((t) => t.siswa_id === s.siswa_id && String(t.status_tagihan).toUpperCase() !== 'DIBATALKAN')
          .sort((a, b) => Number(bisaDibayar(b)) - Number(bisaDibayar(a)) || bagianTanggal(b.tanggal_jatuh_tempo).localeCompare(bagianTanggal(a.tanggal_jatuh_tempo)));
        const sisa = rows.filter(bisaDibayar).reduce((x, t) => x + (Number(t.sisa_tagihan) || 0), 0);
        return (
          <div className="flex flex-col gap-3">
            {notice && <div role="status" className="flex items-start justify-between gap-3 rounded-input bg-success-bg px-3.5 py-3 text-[13px] text-success"><span>{notice}</span><button className="font-semibold" onClick={() => setNotice('')}>Tutup</button></div>}
            {galat && <ErrorBox message={galat} />}
            <Card className="flex items-center justify-between p-4"><span className="text-sm text-ink-muted">Total belum dibayar</span><b className="text-xl">{formatRupiah(sisa)}</b></Card>
            {!rows.length ? <EmptyState title="Belum ada tagihan" description="Tagihan akan muncul di sini setelah diterbitkan admin keuangan." /> : (
              <ul className="flex flex-col gap-2.5">
                {rows.map((t) => {
                  const tunggu = menungguUntuk(t.tagihan_id);
                  return (
                    <li key={t.tagihan_id}>
                      <Card className="flex flex-col gap-2 p-4">
                        <div className="flex items-start justify-between gap-2"><div><div className="font-bold">{t.periode_tagihan || t.nomor_tagihan}</div><div className="text-xs text-ink-muted">{t.nomor_tagihan} · jatuh tempo {formatTanggal(t.tanggal_jatuh_tempo)}</div></div><StatusBadge tone={TONE_TAGIHAN[String(t.status_tagihan)] ?? 'neutral'}>{label(t.status_tagihan)}</StatusBadge></div>
                        <div className="text-[14px]">Total {formatRupiah(t.total_tagihan)} · sisa <b>{formatRupiah(t.sisa_tagihan)}</b></div>
                        {tunggu > 0 && bisaDibayar(t) && <p className="rounded-input bg-warning-bg px-3 py-2 text-[13px] text-warning">Bukti transfer {formatRupiah(tunggu)} sedang diperiksa admin.</p>}
                        <div className="flex flex-wrap gap-2">
                          {bisaDibayar(t) && Number(t.sisa_tagihan) - tunggu > 0 && (
                            <Button size="sm" onClick={() => setKirim(t)} aria-label={`Kirim bukti transfer ${t.nomor_tagihan}`}><Send className="h-4 w-4" aria-hidden="true" /> Kirim bukti transfer</Button>
                          )}
                          <Button size="sm" variant="secondary" disabled={unduh === t.tagihan_id} aria-label={`Unduh invoice ${t.nomor_tagihan}`}
                            onClick={async () => { setUnduh(t.tagihan_id); setGalat(''); try { const d = await invoiceCrud.pdf(t.tagihan_id); unduhBase64(d.base64, d.mime, d.nama); } catch (e) { setGalat(errorMessage(e)); } finally { setUnduh(''); } }}>
                            <Download className="h-4 w-4" aria-hidden="true" /> {unduh === t.tagihan_id ? 'Menyiapkan…' : 'Unduh invoice'}</Button>
                        </div>
                      </Card>
                    </li>
                  );
                })}
              </ul>
            )}
            <KirimBuktiModal t={kirim} sisaTersedia={kirim ? Number(kirim.sisa_tagihan) - menungguUntuk(kirim.tagihan_id) : 0} onClose={() => setKirim(null)}
              onDone={async (p) => { setKirim(null); setNotice(p); await Promise.all(['invoices.list', 'payments.list', 'dashboard.summary'].map((k) => qc.invalidateQueries({ queryKey: [uid, k] }))); }} />
          </div>
        );
      }}
    </PortalShell>
  );
}
function KirimBuktiModal({ t, sisaTersedia, onClose, onDone }: { t: TagihanLengkap | null; sisaTersedia: number; onClose: () => void; onDone: (pesan: string) => void }) {
  const { user } = useAuth();
  const rek = useQuery({ queryKey: [user?.user_id, 'payments.proof.accounts'], queryFn: async () => (await call<RekPortal[]>('payments.proof.accounts')) ?? [], enabled: !!t, retry: false });
  const [f, setF] = useState<FormBukti>({ nominal: '', rekening: '', tanggal: tanggalJakarta(), referensi: '', catatan: '' });
  const [berkas, setBerkas] = useState<File | null>(null);
  const [kunci, setKunci] = useState('');
  if (t && kunci !== t.tagihan_id) { setKunci(t.tagihan_id); setF({ nominal: String(Math.max(sisaTersedia, 0) || ''), rekening: '', tanggal: tanggalJakarta(), referensi: '', catatan: '' }); setBerkas(null); }
  const set = (k: keyof FormBukti) => (e: { target: { value: string } }) => setF((x) => ({ ...x, [k]: e.target.value }));
  return (
    <FormModal open={!!t} title="Kirim bukti transfer" description={t ? `${t.nomor_tagihan} · sisa ${formatRupiah(t.sisa_tagihan)}` : undefined} submitLabel="Kirim" onClose={() => { setKunci(''); onClose(); }}
      onSubmit={async () => {
        if (!t) return;
        const v = validasiBukti(f, { ...t, sisa_tagihan: sisaTersedia }, berkas);
        if (v) throw new Error(v);
        try {
          await call('payments.proof.submit', { tagihan_id: t.tagihan_id, nominal_pembayaran: rupiahBulat(f.nominal), rekening_tujuan: f.rekening, tanggal_pembayaran: f.tanggal, referensi_transfer: f.referensi.trim(), catatan: f.catatan.trim(), file_base64: await fileKeBase64(berkas!), file_nama: berkas!.name });
        } catch (e) { throw new Error(errorMessage(e)); }
        setKunci('');
        onDone(`Bukti transfer ${formatRupiah(rupiahBulat(f.nominal))} terkirim dan menunggu pemeriksaan admin. Kwitansi terbit setelah diverifikasi.`);
      }}>
      <Field label="Rekening tujuan *" hint={rek.isError ? errorMessage(rek.error) : 'Pilih rekening yang Anda transfer.'}>
        {(id, d) => (
          <select id={id} aria-describedby={d} className="h-12 w-full rounded-input border border-line-strong bg-surface px-3 text-[15px]" value={f.rekening} onChange={set('rekening')}>
            <option value="">{rek.isLoading ? 'Memuat…' : 'Pilih rekening…'}</option>
            {(rek.data ?? []).map((r) => <option key={r.rekening_id} value={r.rekening_id}>{r.nama_bank} · {r.nomor_rekening} · a.n. {r.atas_nama}</option>)}
          </select>
        )}
      </Field>
      <div className="grid gap-4 min-[480px]:grid-cols-2">
        <Field label="Nominal ditransfer (Rp) *">{(id) => <Input id={id} inputMode="numeric" value={f.nominal} onChange={set('nominal')} />}</Field>
        <Field label="Tanggal transfer *">{(id) => <Input id={id} type="date" max={tanggalJakarta()} value={f.tanggal} onChange={set('tanggal')} />}</Field>
      </div>
      <Field label="No. referensi (opsional)">{(id) => <Input id={id} value={f.referensi} onChange={set('referensi')} maxLength={100} />}</Field>
      <Field label="Foto/PDF bukti transfer *" hint="JPG, PNG, atau PDF, maks 3 MB.">
        {(id, d) => <input id={id} aria-describedby={d} type="file" accept=".jpg,.jpeg,.png,.pdf" className="text-sm" onChange={(e) => setBerkas(e.target.files?.[0] ?? null)} />}
      </Field>
      <Field label="Catatan (opsional)">{(id) => <Input id={id} value={f.catatan} onChange={set('catatan')} maxLength={300} />}</Field>
    </FormModal>
  );
}
