import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bell } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { visiblePortalNav } from '@/config/navigation';
import { AnnouncementList, MoreLink, QueryBody, QuickAccessGrid } from '@/components/dashboard/Widgets';
import { Card, StatusBadge } from '@/components/ui';
import { useAnnouncements, useInvoices, useMyAttendance, useMyExams, useStudents } from '@/hooks/useDashboardData';
import { pengumumanAktif, ringkasTagihan, tagihanTerbuka } from '@/utils/dashboard';
import { bagianTanggal, tanggalJakarta } from '@/utils/dates';
import { formatHariTanggal, formatRupiah, formatTanggal, inisial } from '@/utils/format';
import { cn } from '@/lib/cn';
import type { RiwayatAbsensiSaya, TugasUjian } from '@/types/entities';

function PortalHeader({ title, children }: { title: string; children?: React.ReactNode }) {
  const { user } = useAuth();
  if (!user) return null;
  return (
    <header className="flex flex-col gap-4 rounded-b-[28px] bg-gradient-to-br from-primary to-secondary px-5 pb-7 pt-6 text-white">
      <div className="flex items-center justify-between">
        <div className="text-lg font-extrabold">{title}</div>
        <div className="flex items-center gap-2.5">
          <button className="flex h-11 w-11 items-center justify-center rounded-button bg-white/15" aria-label="Notifikasi (belum tersedia)" disabled>
            <Bell className="h-5 w-5" aria-hidden="true" />
          </button>
          <Link to="/akun" className="flex h-11 w-11 items-center justify-center rounded-full bg-white text-sm font-extrabold text-primary" aria-label="Akun saya">
            {inisial(user.nama_lengkap)}
          </Link>
        </div>
      </div>
      <div>
        <p className="text-[15px] font-semibold">Assalamu’alaikum, {user.nama_lengkap}</p>
        <p className="text-[13px] opacity-90">{formatHariTanggal(new Date())}</p>
      </div>
      {children}
    </header>
  );
}

function Section({ title, action, children }: { title: string; action?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-3 px-5 pt-6">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-bold">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}

const ABS_LABEL: [keyof RiwayatAbsensiSaya['ringkasan'], string, string][] = [
  ['HADIR', 'Hadir', 'bg-mint text-success'],
  ['TERLAMBAT', 'Terlambat', 'bg-softblue text-info'],
  ['IZIN', 'Izin', 'bg-softyellow text-[#8A6400]'],
  ['SAKIT', 'Sakit', 'bg-peach text-warning'],
  ['ALPA', 'Alpa', 'bg-danger-bg text-danger'],
];

function AttendanceAndSchedule({ siswaId }: { siswaId?: string }) {
  const { can } = useAuth();
  const allowed = can('ABS_RIWAYAT_SAYA');
  const q = useMyAttendance(siswaId, allowed);
  const hariIni = tanggalJakarta();
  if (!allowed) return null;
  return (
    <>
      <Section title="Jadwal mendatang" action={<MoreLink to="/portal/jadwal" label="Kalender" />}>
        <Card className="px-4 py-1.5">
          <QueryBody q={q} empty="Belum ada jadwal dalam 30 hari ke depan." isEmpty={(d) => d.riwayat.filter((r) => r.tanggal >= hariIni).length === 0}>
            {(d) => (
              <ul className="divide-y divide-line">
                {d.riwayat
                  .filter((r) => r.tanggal >= hariIni)
                  .slice(0, 3)
                  .map((r) => {
                    const [, m, dd] = r.tanggal.split('-');
                    const batal = r.status_sesi === 'BATAL';
                    return (
                      <li key={`${r.sesi_id}-${r.siswa_id}`} className="flex items-center gap-3 py-3">
                        <div className={cn('w-14 shrink-0 rounded-[14px] py-2 text-center', batal ? 'bg-[#F0F1F6] text-[#4A4D63]' : 'bg-lavender text-primary-dark')}>
                          <div className="text-[10px] font-bold uppercase">{['JAN', 'FEB', 'MAR', 'APR', 'MEI', 'JUN', 'JUL', 'AGU', 'SEP', 'OKT', 'NOV', 'DES'][Number(m) - 1]}</div>
                          <div className="text-xl font-extrabold leading-none">{Number(dd)}</div>
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-sm font-bold">{r.nama_kelas}</div>
                          <div className="text-xs text-ink-muted">{r.jam_mulai}–{r.jam_selesai}{!siswaId && r.nama_siswa ? ` · ${r.nama_siswa}` : ''}</div>
                        </div>
                        {batal ? <StatusBadge tone="danger">Batal</StatusBadge> : r.jenis_keikutsertaan && r.jenis_keikutsertaan !== 'REGULER' ? <StatusBadge tone="warning">{r.jenis_keikutsertaan}</StatusBadge> : null}
                      </li>
                    );
                  })}
              </ul>
            )}
          </QueryBody>
        </Card>
      </Section>
      <Section title="Kehadiran 60 hari terakhir" action={<MoreLink to="/portal/absensi" />}>
        <QueryBody q={q} empty="Belum ada catatan absensi." isEmpty={(d) => !d.ringkasan || d.ringkasan.total === 0}>
          {(d) => (
            <div className="grid grid-cols-5 gap-2">
              {ABS_LABEL.map(([k, l, c]) => (
                <div key={k} className={cn('rounded-[14px] py-2.5 text-center', c)}>
                  <div className="text-lg font-extrabold">{d.ringkasan[k] ?? 0}</div>
                  <div className="text-[11px] font-semibold">{l}</div>
                </div>
              ))}
            </div>
          )}
        </QueryBody>
      </Section>
    </>
  );
}

function BillCard({ siswaId }: { siswaId?: string }) {
  const { can } = useAuth();
  const allowed = can('TAGIHAN');
  const q = useInvoices(allowed);
  if (!allowed) return null;
  const pilih = (d: NonNullable<typeof q.data>) => (siswaId ? d.filter((t) => t.siswa_id === siswaId) : d);
  return (
    <Section title="Tagihan" action={<MoreLink to="/portal/tagihan" />}>
      <QueryBody q={q} empty="Tidak ada tagihan yang perlu dibayar." isEmpty={(d) => tagihanTerbuka(pilih(d)).length === 0}>
        {(d) => {
          const r = ringkasTagihan(pilih(d), tanggalJakarta());
          const terdekat = [...tagihanTerbuka(pilih(d))].sort((a, b) => bagianTanggal(a.tanggal_jatuh_tempo).localeCompare(bagianTanggal(b.tanggal_jatuh_tempo)))[0]!;
          return (
            <Card className="flex flex-col gap-2.5 p-[18px]">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-sm text-ink-muted">{r.jumlahTerbuka} tagihan belum lunas</span>
                {r.jumlahTerlambat > 0 ? <StatusBadge tone="danger">{r.jumlahTerlambat} terlambat</StatusBadge> : <StatusBadge tone="warning">Jatuh tempo {formatTanggal(terdekat.tanggal_jatuh_tempo)}</StatusBadge>}
              </div>
              <div className="text-[26px] font-extrabold">{formatRupiah(r.totalSisa)}</div>
              <div className="truncate text-xs text-ink-muted">{terdekat.nomor_tagihan}{terdekat.periode_tagihan ? ` · ${terdekat.periode_tagihan}` : ''}</div>
              <Link to="/portal/tagihan" className="mt-1 flex h-11 items-center justify-center rounded-button bg-primary text-sm font-bold text-white hover:bg-primary-dark">
                Lihat & kirim bukti pembayaran
              </Link>
            </Card>
          );
        }}
      </QueryBody>
    </Section>
  );
}

function AnnouncementSection() {
  const { can } = useAuth();
  const allowed = can('PENGUMUMAN');
  const q = useAnnouncements(allowed);
  if (!allowed) return null;
  return (
    <Section title="Pengumuman" action={<MoreLink to="/portal/pengumuman" />}>
      <QueryBody q={q} empty="Belum ada pengumuman." isEmpty={(d) => pengumumanAktif(d).length === 0}>
        {(d) => <AnnouncementList items={pengumumanAktif(d)} />}
      </QueryBody>
    </Section>
  );
}

/* =================== ORANG_TUA =================== */
export function ParentDashboard() {
  const { user, menus } = useAuth();
  const students = useStudents();
  const anak = useMemo(() => students.data ?? [], [students.data]);
  const [pilih, setPilih] = useState('');
  useEffect(() => {
    if (!pilih && anak.length) setPilih(anak[0]!.siswa_id);
  }, [anak, pilih]);
  const items = user ? visiblePortalNav(user.role, menus) : [];
  const siswaId = anak.length ? pilih || anak[0]!.siswa_id : undefined;

  return (
    <div className="flex flex-col">
      <PortalHeader title="Portal Orang Tua">
        {anak.length > 1 && (
          <div role="tablist" aria-label="Pilih anak" className="flex gap-2 overflow-x-auto pb-1">
            {anak.map((a) => (
              <button
                key={a.siswa_id}
                role="tab"
                aria-selected={a.siswa_id === siswaId}
                onClick={() => setPilih(a.siswa_id)}
                className={cn('h-9 shrink-0 rounded-full px-3.5 text-[13px] font-bold', a.siswa_id === siswaId ? 'bg-white text-primary-dark' : 'border border-white/50 text-white')}
              >
                {a.nama_lengkap}
              </button>
            ))}
          </div>
        )}
        {anak.length === 1 && <p className="text-[13px] font-semibold opacity-95">Anak: {anak[0]!.nama_lengkap}</p>}
      </PortalHeader>

      {students.isSuccess && anak.length === 0 ? (
        <div className="px-5 pt-6">
          <Card className="p-5 text-sm text-ink-muted">Akun Anda belum terhubung ke data anak. Hubungi admin RUBEFA agar relasi orang tua–siswa diaktifkan.</Card>
        </div>
      ) : (
        <>
          <Section title="Akses cepat"><QuickAccessGrid items={items} compact /></Section>
          <BillCard siswaId={siswaId} />
          {siswaId && <AttendanceAndSchedule siswaId={siswaId} />}
          <AnnouncementSection />
        </>
      )}
    </div>
  );
}

/* =================== SISWA =================== */
const UJIAN_TONE: Record<string, 'info' | 'warning' | 'success' | 'neutral' | 'danger'> = {
  BERJALAN: 'info', BELUM_DIKERJAKAN: 'warning', BISA_ULANG: 'info', SELESAI: 'success', BELUM_DIMULAI: 'neutral', TERLEWAT: 'danger', DIBATALKAN: 'neutral',
};

function ExamList({ items }: { items: TugasUjian[] }) {
  return (
    <ul className="flex flex-col gap-2.5">
      {items.map((u) => (
        <li key={u.penugasan_id} className="flex items-center gap-3 rounded-card border border-line bg-surface p-4">
          <div className="min-w-0 flex-1">
            <div className="truncate text-sm font-bold">{u.nama_paket}</div>
            <div className="text-xs text-ink-muted">
              {u.jumlah_soal} soal{u.durasi_menit ? ` · ${u.durasi_menit} menit` : ''}{u.selesai ? ` · sampai ${formatTanggal(u.selesai)}` : ''}
            </div>
          </div>
          {typeof u.nilai_terakhir === 'number' ? (
            <span className="text-sm font-extrabold">{u.nilai_terakhir}</span>
          ) : (
            <StatusBadge tone={UJIAN_TONE[u.status_saya] ?? 'neutral'}>{u.status_saya.replace(/_/g, ' ')}</StatusBadge>
          )}
        </li>
      ))}
    </ul>
  );
}

export function StudentDashboard() {
  const { user, menus, can } = useAuth();
  const exams = useMyExams(can('ASM_UJIAN'));
  const items = user ? visiblePortalNav(user.role, menus) : [];
  const aktif = (d: TugasUjian[]) => d.filter((u) => ['BERJALAN', 'BELUM_DIKERJAKAN', 'BISA_ULANG', 'BELUM_DIMULAI'].includes(u.status_saya));

  return (
    <div className="flex flex-col">
      <PortalHeader title="Portal Siswa" />
      <Section title="Akses cepat"><QuickAccessGrid items={items} compact /></Section>
      {can('ASM_UJIAN') && (
        <Section title="Ujian & latihan" action={<MoreLink to="/portal/ujian" />}>
          <QueryBody q={exams} empty="Tidak ada ujian atau latihan yang perlu dikerjakan." isEmpty={(d) => aktif(d).length === 0}>
            {(d) => <ExamList items={aktif(d).slice(0, 4)} />}
          </QueryBody>
        </Section>
      )}
      <AttendanceAndSchedule />
      <AnnouncementSection />
    </div>
  );
}
