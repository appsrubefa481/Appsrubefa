import { useMemo } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { visibleStaffNav } from '@/config/navigation';
import {
  AnnouncementList, DashboardGrid, IncomeExpenseChart, InvoiceList, MoreLink, PendingChangeList, QueryBody, QueryStat,
  QuickAccessGrid, SectionCard, SessionList, StatisticCard, WeekStrip, WelcomeBanner,
} from '@/components/dashboard/Widgets';
import { StatusBadge } from '@/components/ui';
import { TeacherQualitySection } from '@/components/dashboard/TeacherQuality';
import {
  useAnnouncements, useCashBalance, useClasses, useFinanceOverview, useInvoices, usePayments, usePendingChanges, useSessions, useStudents, useTeachers,
} from '@/hooks/useDashboardData';
import {
  hitungAktif, jumlahMenungguVerifikasi, rupiahRingkas, pembayaranTerbaru, pengumumanAktif, persenKehadiran, ringkasTagihan, sesiBelumSelesai, sesiPadaTanggal,
} from '@/utils/dashboard';
import { tanggalJakarta } from '@/utils/dates';
import { formatRupiah, formatTanggal, sapaan } from '@/utils/format';
import type { Pembayaran } from '@/types/entities';

function useQuickItems(limit: number) {
  const { user, menus } = useAuth();
  return useMemo(
    () => (user ? visibleStaffNav(user.role, menus).flatMap((g) => g.items).filter((i) => i.path !== '/').slice(0, limit) : []),
    [user, menus, limit],
  );
}

/** Ringkasan sesi dan kalender yang dipakai SUPERADMIN, ADMIN, dan PENGAJAR (satu query: 30 hari lalu s.d. 7 hari ke depan). */
function useSessionSummary() {
  const q = useSessions();
  const hariIni = tanggalJakarta();
  const sesi = q.data?.sesi;
  return {
    q,
    hariIni,
    hariIniList: sesiPadaTanggal(sesi, hariIni),
    belumSelesai: sesiBelumSelesai(sesi, hariIni),
    kehadiran: persenKehadiran(sesi?.filter((s) => s.tanggal <= hariIni)),
    tanggalBerSesi: Array.from(new Set((sesi ?? []).filter((s) => s.status_sesi !== 'BATAL').map((s) => s.tanggal))),
  };
}

function AnnouncementsCard() {
  const { can } = useAuth();
  const allowed = can('PENGUMUMAN'); // PENGAJAR tidak punya menu PENGUMUMAN di MASTER_HAK_AKSES
  const q = useAnnouncements(allowed);
  if (!allowed) return null;
  return (
    <SectionCard title="Pengumuman terbaru" action={<MoreLink to="/komunikasi/pengumuman" />}>
      <QueryBody q={q} empty="Belum ada pengumuman aktif." isEmpty={(d) => pengumumanAktif(d).length === 0}>
        {(d) => <AnnouncementList items={pengumumanAktif(d)} />}
      </QueryBody>
    </SectionCard>
  );
}

function PendingChangesCard({ to = '/absensi/pengajuan' }: { to?: string }) {
  const q = usePendingChanges();
  return (
    <SectionCard title="Pengajuan perubahan absensi" action={<MoreLink to={to} />}>
      <QueryBody q={q} empty="Tidak ada pengajuan yang menunggu.">
        {(d) => <PendingChangeList items={d.slice(0, 4)} />}
      </QueryBody>
    </SectionCard>
  );
}

/* =================== SUPERADMIN & ADMIN =================== */
export function AdminDashboard({ withFinance }: { withFinance: boolean }) {
  const { user } = useAuth();
  const students = useStudents();
  const teachers = useTeachers();
  const classes = useClasses();
  const finance = useFinanceOverview(withFinance);
  const pending = usePendingChanges();
  const s = useSessionSummary();
  const quick = useQuickItems(withFinance ? 12 : 10);

  const ringkas = s.q.isSuccess
    ? `Hari ini ada ${s.hariIniList.length} sesi belajar${pending.data ? ` dan ${pending.data.length} pengajuan perubahan absensi` : ''}.`
    : 'Memuat ringkasan hari ini...';

  return (
    <div className="flex flex-col gap-6">
      <WelcomeBanner title={`${sapaan()}, ${user?.nama_lengkap ?? ''}`} subtitle={ringkas} />

      <div className="grid grid-cols-2 gap-3 tablet:gap-4 desktop:grid-cols-4">
        <QueryStat q={students} label="Siswa aktif" icon="graduation" tone="lavender" render={(d) => ({ value: hitungAktif(d, 'status_siswa'), note: `${d.length} terdaftar` })} />
        <QueryStat q={teachers} label="Pengajar aktif" icon="users" tone="softblue" render={(d) => ({ value: hitungAktif(d, 'status_pengajar'), note: `${d.length} terdaftar` })} />
        <QueryStat q={classes} label="Kelas aktif" icon="layers" tone="mint" render={(d) => ({ value: hitungAktif(d, 'status_kelas'), note: `${d.length} kelas` })} />
        <StatisticCard
          label="Kehadiran 30 hari"
          icon="clipboard"
          tone="peach"
          loading={s.q.isLoading}
          error={s.q.isError}
          value={s.kehadiran.persen === null ? '-' : `${s.kehadiran.persen}%`}
          note={s.kehadiran.diabsen ? `dari ${s.kehadiran.diabsen} catatan absensi` : 'belum ada absensi'}
        />
      </div>

      <DashboardGrid
        main={
          <>
            <section className="flex flex-col gap-3.5">
              <h2 className="text-lg font-bold">Akses cepat</h2>
              <QuickAccessGrid items={quick} />
            </section>

            {withFinance && (
              <SectionCard title="Pemasukan vs pengeluaran" action={<span className="text-xs text-ink-muted">6 bulan terakhir</span>}>
                <QueryBody q={finance} empty="Belum ada transaksi pada periode ini." isEmpty={(d) => d.per_bulan.length === 0}>
                  {(d) => (
                    <>
                      <div className="grid grid-cols-3 gap-3 text-center">
                        <div><div className="text-xs text-ink-muted">Pemasukan</div><div className="text-sm font-bold">{formatRupiah(d.total_pemasukan)}</div></div>
                        <div><div className="text-xs text-ink-muted">Pengeluaran</div><div className="text-sm font-bold">{formatRupiah(d.total_pengeluaran)}</div></div>
                        <div><div className="text-xs text-ink-muted">Piutang</div><div className="text-sm font-bold">{formatRupiah(d.piutang.total)}</div></div>
                      </div>
                      <IncomeExpenseChart data={d.per_bulan} />
                    </>
                  )}
                </QueryBody>
              </SectionCard>
            )}

            <div className="grid gap-6 tablet:grid-cols-2">
              <SectionCard title="Sesi belajar hari ini" action={<MoreLink to="/absensi/sesi" />}>
                <QueryBody q={s.q} empty="Tidak ada sesi hari ini." isEmpty={() => s.hariIniList.length === 0}>
                  {() => <SessionList sesi={s.hariIniList} />}
                </QueryBody>
              </SectionCard>
              <SectionCard title="Absensi belum selesai" action={<MoreLink to="/absensi/siswa" />}>
                <QueryBody q={s.q} empty="Semua sesi yang lewat sudah diabsen." isEmpty={() => s.belumSelesai.length === 0}>
                  {() => <SessionList sesi={s.belumSelesai.slice(-5).reverse()} showDate />}
                </QueryBody>
              </SectionCard>
            </div>
          </>
        }
        side={
          <>
            <SectionCard title="Kalender" action={<span className="text-xs text-ink-muted">{formatTanggal(s.hariIni)}</span>}>
              <WeekStrip marked={s.tanggalBerSesi} />
            </SectionCard>
            <PendingChangesCard />
            <AnnouncementsCard />
          </>
        }
      />

      <TeacherQualitySection />
    </div>
  );
}

/* =================== ADMIN_KEUANGAN =================== */
const VERIF_TONE: Record<string, 'warning' | 'success' | 'danger'> = { MENUNGGU: 'warning', DITERIMA: 'success', DITOLAK: 'danger' };

export function FinanceDashboard() {
  const { user } = useAuth();
  const finance = useFinanceOverview();
  const cash = useCashBalance();
  const invoices = useInvoices();
  const payments = usePayments();
  const quick = useQuickItems(10);
  const hariIni = tanggalJakarta();
  const tagihan = invoices.data ? ringkasTagihan(invoices.data, hariIni) : null;
  const menunggu = jumlahMenungguVerifikasi(payments.data);

  return (
    <div className="flex flex-col gap-6">
      <WelcomeBanner
        title={`${sapaan()}, ${user?.nama_lengkap ?? ''}`}
        subtitle={
          payments.isSuccess && tagihan
            ? `${menunggu} pembayaran menunggu verifikasi dan ${tagihan.jatuhTempo7Hari.length} tagihan jatuh tempo dalam 7 hari.`
            : 'Memuat ringkasan keuangan...'
        }
      />

      <div className="grid grid-cols-2 gap-3 tablet:gap-4 desktop:grid-cols-4">
        <QueryStat q={finance} label="Pemasukan (6 bulan)" icon="trend" tone="mint" render={(d) => ({ value: `Rp${rupiahRingkas(d.total_pemasukan)}`, note: formatRupiah(d.total_pemasukan) })} />
        <QueryStat q={finance} label="Pengeluaran (6 bulan)" icon="wallet" tone="peach" render={(d) => ({ value: `Rp${rupiahRingkas(d.total_pengeluaran)}`, note: formatRupiah(d.total_pengeluaran) })} />
        <QueryStat q={cash} label="Saldo kas" icon="card" tone="lavender" render={(d) => ({ value: `Rp${rupiahRingkas(d.total_saldo)}`, note: `${formatRupiah(d.total_saldo)} · ${d.akun.length} akun` })} />
        <QueryStat q={invoices} label="Tagihan belum lunas" icon="receipt" tone="softpink" render={(d) => { const r = ringkasTagihan(d, hariIni); return { value: r.jumlahTerbuka, note: `${formatRupiah(r.totalSisa)} · ${r.jumlahTerlambat} terlambat` }; }} />
      </div>

      <DashboardGrid
        main={
          <>
            <SectionCard title="Pemasukan vs pengeluaran" action={<MoreLink to="/keuangan/laporan" label="Laporan" />}>
              <QueryBody q={finance} empty="Belum ada transaksi pada periode ini." isEmpty={(d) => d.per_bulan.length === 0}>
                {(d) => <IncomeExpenseChart data={d.per_bulan} />}
              </QueryBody>
            </SectionCard>
            <div className="grid gap-6 tablet:grid-cols-2">
              <SectionCard title="Jatuh tempo 7 hari" action={<MoreLink to="/keuangan/tagihan" />}>
                <QueryBody q={invoices} empty="Tidak ada tagihan jatuh tempo dalam 7 hari." isEmpty={(d) => ringkasTagihan(d, hariIni).jatuhTempo7Hari.length === 0}>
                  {(d) => <InvoiceList items={ringkasTagihan(d, hariIni).jatuhTempo7Hari.slice(0, 6)} />}
                </QueryBody>
              </SectionCard>
              <SectionCard title="Pembayaran terbaru" action={<MoreLink to="/keuangan/pembayaran" />}>
                <QueryBody q={payments} empty="Belum ada pembayaran.">
                  {(d) => <PaymentList items={pembayaranTerbaru(d, 6)} />}
                </QueryBody>
              </SectionCard>
            </div>
            <section className="flex flex-col gap-3.5">
              <h2 className="text-lg font-bold">Akses cepat</h2>
              <QuickAccessGrid items={quick} />
            </section>
          </>
        }
        side={
          <>
            <SectionCard title="Umur piutang">
              <QueryBody q={finance} empty="Tidak ada piutang." isEmpty={(d) => d.piutang.total === 0}>
                {(d) => (
                  <ul className="flex flex-col gap-2 text-[13px]">
                    {([
                      ['Belum jatuh tempo', d.piutang.aging.belum_jatuh_tempo],
                      ['1–30 hari', d.piutang.aging.hari_1_30],
                      ['31–60 hari', d.piutang.aging.hari_31_60],
                      ['Lebih dari 60 hari', d.piutang.aging.lebih_60],
                    ] as const).map(([l, v]) => (
                      <li key={l} className="flex justify-between gap-2 rounded-lg bg-background px-3 py-2"><span>{l}</span><b>{formatRupiah(v)}</b></li>
                    ))}
                    <li className="flex justify-between gap-2 px-3 pt-1 font-bold"><span>Total piutang</span><span>{formatRupiah(d.piutang.total)}</span></li>
                  </ul>
                )}
              </QueryBody>
            </SectionCard>
            <SectionCard title="Tunggakan terbesar">
              <QueryBody q={finance} empty="Tidak ada tunggakan lewat tempo." isEmpty={(d) => d.piutang.top_penunggak.length === 0}>
                {(d) => (
                  <ul className="flex flex-col gap-2">
                    {d.piutang.top_penunggak.slice(0, 5).map((p) => (
                      <li key={p.siswa_id} className="flex items-center justify-between gap-2 text-[13px]">
                        <span className="min-w-0 truncate">{p.nama_lengkap || p.siswa_id}<span className="block text-xs text-ink-muted">{p.hari_terlama} hari</span></span>
                        <b>{formatRupiah(p.total_lewat_tempo)}</b>
                      </li>
                    ))}
                  </ul>
                )}
              </QueryBody>
            </SectionCard>
          </>
        }
      />
    </div>
  );
}

function PaymentList({ items }: { items: Pembayaran[] }) {
  return (
    <ul className="flex flex-col divide-y divide-line">
      {items.map((p) => (
        <li key={p.pembayaran_id} className="flex items-center gap-3 py-3">
          <div className="min-w-0 flex-1">
            <div className="truncate text-sm font-semibold">{p.nomor_transaksi || p.pembayaran_id}</div>
            <div className="text-xs text-ink-muted">{formatTanggal(p.tanggal_pembayaran)} · {p.metode_pembayaran || '-'}</div>
          </div>
          <div className="flex flex-col items-end gap-1">
            <span className="text-sm font-bold">{formatRupiah(p.nominal_pembayaran)}</span>
            <StatusBadge tone={VERIF_TONE[String(p.status_verifikasi)] ?? 'neutral'}>{String(p.status_verifikasi)}</StatusBadge>
          </div>
        </li>
      ))}
    </ul>
  );
}

/* =================== PENGAJAR =================== */
export function TeacherDashboard() {
  const { user } = useAuth();
  const students = useStudents();
  const s = useSessionSummary();
  const pending = usePendingChanges();
  const quick = useQuickItems(8);
  const perluDiabsen = s.hariIniList.reduce((n, x) => n + (x.ringkasan?.['BELUM DIABSEN'] ?? 0), 0);

  return (
    <div className="flex flex-col gap-6">
      <WelcomeBanner
        title={`${sapaan()}, ${user?.nama_lengkap ?? ''}`}
        subtitle={s.q.isSuccess ? `Anda mengajar ${s.hariIniList.length} sesi hari ini. ${perluDiabsen ? `${perluDiabsen} siswa belum diabsen.` : ''}` : 'Memuat jadwal mengajar...'}
      />
      <div className="grid grid-cols-2 gap-3 tablet:gap-4 desktop:grid-cols-4">
        <StatisticCard label="Sesi hari ini" icon="calendar" tone="lavender" loading={s.q.isLoading} error={s.q.isError} value={s.hariIniList.length} note={`${perluDiabsen} siswa belum diabsen`} />
        <QueryStat q={students} label="Siswa di kelas saya" icon="graduation" tone="softblue" render={(d) => ({ value: d.length, note: 'siswa aktif di kelas yang diampu' })} />
        <StatisticCard label="Absensi belum selesai" icon="clipboard" tone="peach" loading={s.q.isLoading} error={s.q.isError} value={s.belumSelesai.length} note="sesi lewat yang belum lengkap" />
        <QueryStat q={pending} label="Pengajuan menunggu" icon="pencil" tone="mint" render={(d) => ({ value: d.length, note: 'menunggu persetujuan admin' })} />
      </div>
      <DashboardGrid
        main={
          <>
            <SectionCard title="Jadwal mengajar hari ini" action={<MoreLink to="/absensi/sesi" />}>
              <QueryBody q={s.q} empty="Tidak ada sesi mengajar hari ini." isEmpty={() => s.hariIniList.length === 0}>
                {() => <SessionList sesi={s.hariIniList} />}
              </QueryBody>
            </SectionCard>
            <SectionCard title="Perlu dilengkapi absensinya" action={<MoreLink to="/absensi/siswa" />}>
              <QueryBody q={s.q} empty="Semua sesi Anda sudah diabsen." isEmpty={() => s.belumSelesai.length === 0}>
                {() => <SessionList sesi={s.belumSelesai.slice(-5).reverse()} showDate />}
              </QueryBody>
            </SectionCard>
            <section className="flex flex-col gap-3.5">
              <h2 className="text-lg font-bold">Akses cepat</h2>
              <QuickAccessGrid items={quick} />
            </section>
          </>
        }
        side={
          <>
            <SectionCard title="Pekan ini">
              <WeekStrip marked={s.tanggalBerSesi} />
            </SectionCard>
            <PendingChangesCard />
            <AnnouncementsCard />
          </>
        }
      />
    </div>
  );
}
