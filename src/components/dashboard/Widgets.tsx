import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import type { UseQueryResult } from '@tanstack/react-query';
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { CircleAlert, RefreshCw } from 'lucide-react';
import { Icon } from '@/components/shared/Icon';
import { StatusBadge } from '@/components/ui';
import type { IconName, NavItem } from '@/config/navigation';
import type { PengajuanPerubahan, Pengumuman, SesiBelajar, Tagihan } from '@/types/entities';
import { errorMessage } from '@/services/apiClient';
import { formatHariTanggal, formatRupiah, formatTanggal } from '@/utils/format';
import { labelBulan, rupiahRingkas } from '@/utils/dashboard';
import { tambahHari, tanggalJakarta } from '@/utils/dates';
import { cn } from '@/lib/cn';

export type Tone = 'lavender' | 'peach' | 'softblue' | 'mint' | 'softpink' | 'softyellow';
const TONE: Record<Tone, { bg: string; icon: string; text: string }> = {
  lavender: { bg: 'bg-lavender', icon: 'bg-lavender-icon', text: 'text-lavender-icon' },
  peach: { bg: 'bg-peach', icon: 'bg-peach-icon', text: 'text-peach-icon' },
  softblue: { bg: 'bg-softblue', icon: 'bg-softblue-icon', text: 'text-softblue-icon' },
  mint: { bg: 'bg-mint', icon: 'bg-mint-icon', text: 'text-mint-icon' },
  softpink: { bg: 'bg-softpink', icon: 'bg-softpink-icon', text: 'text-softpink-icon' },
  softyellow: { bg: 'bg-softyellow', icon: 'bg-softyellow-icon', text: 'text-softyellow-icon' },
};
export const TONE_ORDER: Tone[] = ['lavender', 'peach', 'softblue', 'mint', 'softpink', 'softyellow'];

/* ---------- Banner ---------- */
export function WelcomeBanner({ title, subtitle, action }: { title: string; subtitle?: ReactNode; action?: ReactNode }) {
  return (
    <section className="relative overflow-hidden rounded-card bg-primary px-6 py-7 text-white tablet:px-8">
      <div aria-hidden="true" className="absolute -right-10 -top-12 hidden h-44 w-44 rounded-full bg-secondary/70 tablet:block" />
      <div aria-hidden="true" className="absolute -bottom-10 right-28 hidden h-28 w-28 rounded-[28px] bg-primary-dark/60 tablet:block" />
      <div className="relative flex max-w-[620px] flex-col gap-2">
        <p className="text-[13px] opacity-85">{formatHariTanggal(new Date())}</p>
        <h1 className="text-2xl font-extrabold tablet:text-[28px]">{title}</h1>
        {subtitle && <div className="text-[15px] leading-relaxed opacity-95">{subtitle}</div>}
        {action && <div className="mt-2">{action}</div>}
      </div>
    </section>
  );
}

/* ---------- Kartu statistik ---------- */
export function StatisticCard({
  label, value, note, icon, tone = 'lavender', loading, error,
}: { label: string; value: ReactNode; note?: ReactNode; icon: IconName; tone?: Tone; loading?: boolean; error?: boolean }) {
  const t = TONE[tone];
  return (
    <div className="flex items-center gap-3.5 rounded-card border border-line bg-surface p-4 shadow-soft tablet:p-[18px]">
      <span className={cn('hidden h-12 w-12 shrink-0 items-center justify-center rounded-[14px] min-[440px]:flex', t.bg, t.text)}>
        <Icon name={icon} className="h-[22px] w-[22px]" />
      </span>
      <div className="min-w-0">
        <div className="text-[13px] text-ink-muted">{label}</div>
        {loading ? (
          <div className="my-1 h-7 w-16 animate-pulse rounded-lg bg-line" aria-label="Memuat" />
        ) : error ? (
          <div className="text-sm font-semibold text-danger">Gagal memuat</div>
        ) : (
          <div className="truncate text-xl font-extrabold tablet:text-2xl">{value}</div>
        )}
        {note && !loading && !error && <div className="line-clamp-2 text-xs text-ink-muted">{note}</div>}
      </div>
    </div>
  );
}

/** Kartu statistik yang mengikuti status satu query. */
export function QueryStat<T>({ q, render, ...rest }: { q: UseQueryResult<T>; render: (d: T) => { value: ReactNode; note?: ReactNode } } & Omit<Parameters<typeof StatisticCard>[0], 'value' | 'note' | 'loading' | 'error'>) {
  const r = q.data !== undefined ? render(q.data) : { value: '-' };
  return <StatisticCard {...rest} value={r.value} note={r.note} loading={q.isLoading} error={q.isError} />;
}

/* ---------- Kartu bagian + status query ---------- */
export function SectionCard({ title, action, children, className }: { title: string; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={cn('flex min-w-0 flex-col gap-3.5 rounded-card border border-line bg-surface p-5', className)}>
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-base font-bold">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}

export function QueryBody<T>({ q, empty, isEmpty, children }: { q: UseQueryResult<T>; empty: string; isEmpty?: (d: T) => boolean; children: (d: T) => ReactNode }) {
  if (q.isLoading)
    return (
      <div className="flex flex-col gap-2.5" role="status" aria-label="Memuat">
        {[0, 1, 2].map((i) => <div key={i} className="h-12 animate-pulse rounded-xl bg-line/70" />)}
      </div>
    );
  if (q.isError)
    return (
      <div role="alert" className="flex items-start gap-2.5 rounded-xl bg-danger-bg p-3 text-[13px] text-[#8E1C12]">
        <CircleAlert className="mt-px h-4 w-4 shrink-0" aria-hidden="true" />
        <span className="flex-1">{errorMessage(q.error)}</span>
        <button className="flex items-center gap-1 font-semibold" onClick={() => void q.refetch()}>
          <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" /> Ulangi
        </button>
      </div>
    );
  const d = q.data as T;
  if (isEmpty ? isEmpty(d) : Array.isArray(d) && d.length === 0) return <p className="rounded-xl bg-background p-4 text-center text-[13px] text-ink-muted">{empty}</p>;
  return <>{children(d)}</>;
}

export function MoreLink({ to, label = 'Lihat semua' }: { to: string; label?: string }) {
  return <Link to={to} className="shrink-0 whitespace-nowrap text-[13px] font-semibold text-primary hover:text-primary-dark">{label}</Link>;
}

/* ---------- Akses cepat ---------- */
export function QuickAccessGrid({ items, compact }: { items: NavItem[]; compact?: boolean }) {
  return (
    <div className={cn('grid gap-3', compact ? 'grid-cols-3 tablet:grid-cols-4' : 'grid-cols-2 min-[520px]:grid-cols-[repeat(auto-fill,minmax(136px,1fr))]')}>
      {items.map((i, n) => {
        const t = TONE[TONE_ORDER[n % TONE_ORDER.length]!];
        return (
          <Link
            key={i.key}
            to={i.path}
            className={cn('flex min-w-0 flex-col gap-2 rounded-[18px] transition-shadow hover:shadow-soft', t.bg, compact ? 'min-h-[108px] px-2 py-3 min-[380px]:px-2.5' : 'p-4')}
          >
            <span className={cn('flex shrink-0 items-center justify-center rounded-full text-white', t.icon, compact ? 'h-[42px] w-[42px]' : 'h-11 w-11')}>
              <Icon name={i.icon} className="h-[22px] w-[22px]" />
            </span>
            <span className={cn('font-bold leading-tight text-ink break-words', compact ? 'text-[11px] tracking-[-0.01em] min-[380px]:text-[12px]' : 'text-[13px]')}>{i.label}</span>
          </Link>
        );
      })}
    </div>
  );
}

/* ---------- Sesi belajar ---------- */
const SESI_TONE: Record<string, 'success' | 'info' | 'neutral' | 'danger'> = { SELESAI: 'success', BERLANGSUNG: 'info', TERJADWAL: 'neutral', BATAL: 'danger' };

export function SessionList({ sesi, showDate }: { sesi: SesiBelajar[]; showDate?: boolean }) {
  return (
    <ul className="flex flex-col divide-y divide-line">
      {sesi.map((s) => {
        const r = s.ringkasan;
        const diabsen = r ? r.total - (r['BELUM DIABSEN'] ?? 0) : 0;
        return (
          <li key={s.sesi_id} className="flex items-center gap-3 py-3">
            <div className="w-[60px] shrink-0 text-[13px] font-bold">
              {showDate && <div className="text-[11px] font-semibold text-ink-muted">{formatTanggal(s.tanggal).slice(0, 6)}</div>}
              {s.jam_mulai || '-'}
            </div>
            <div className="min-w-0 flex-1">
              <div className="truncate text-sm font-semibold">{s.nama_kelas || s.kelas_id}</div>
              <div className="text-xs text-ink-muted">
                {s.jam_mulai}–{s.jam_selesai} · {r ? `${diabsen}/${r.total} diabsen` : 'peserta -'}
                {s.jenis_sesi && s.jenis_sesi !== 'REGULER' ? ` · ${s.jenis_sesi.toLowerCase()}` : ''}
              </div>
            </div>
            <StatusBadge tone={SESI_TONE[s.status_sesi] ?? 'neutral'}>{s.status_sesi}</StatusBadge>
          </li>
        );
      })}
    </ul>
  );
}

/* ---------- Pengajuan perubahan absensi ---------- */
export function PendingChangeList({ items }: { items: PengajuanPerubahan[] }) {
  return (
    <ul className="flex flex-col gap-2.5">
      {items.map((p) => (
        <li key={p.log_id} className="rounded-xl bg-background p-3">
          <div className="text-[13px] font-semibold">{p.nama_siswa || p.siswa_id}</div>
          <div className="text-xs text-ink-muted">
            {p.status_sebelum} → {p.status_baru}
            {p.alasan ? ` · ${p.alasan}` : ''}
          </div>
        </li>
      ))}
    </ul>
  );
}

/* ---------- Pengumuman ---------- */
export function AnnouncementList({ items }: { items: Pengumuman[] }) {
  return (
    <ul className="flex flex-col gap-2.5">
      {items.map((p) => (
        <li key={p.pengumuman_id} className="rounded-xl bg-lavender p-3.5">
          <div className="text-[13px] font-bold">{p.judul_pengumuman}</div>
          <p className="mt-1 line-clamp-3 text-xs leading-relaxed text-[#4A4D63]">{p.isi_pengumuman}</p>
        </li>
      ))}
    </ul>
  );
}

/* ---------- Tagihan ---------- */
const TAGIHAN_TONE: Record<string, 'success' | 'warning' | 'danger' | 'neutral' | 'info'> = {
  LUNAS: 'success', TERLAMBAT: 'danger', DIBAYAR_SEBAGIAN: 'info', BELUM_BAYAR: 'warning', DIBATALKAN: 'neutral',
};
export function InvoiceList({ items, namaSiswa }: { items: Tagihan[]; namaSiswa?: (id: string) => string }) {
  return (
    <ul className="flex flex-col divide-y divide-line">
      {items.map((t) => (
        <li key={t.tagihan_id} className="flex items-center gap-3 py-3">
          <div className="min-w-0 flex-1">
            <div className="truncate text-sm font-semibold">{namaSiswa?.(t.siswa_id) || t.periode_tagihan || t.nomor_tagihan}</div>
            <div className="truncate text-xs text-ink-muted">
              {t.nomor_tagihan} · jatuh tempo {formatTanggal(t.tanggal_jatuh_tempo)}
            </div>
          </div>
          <div className="flex flex-col items-end gap-1">
            <span className="text-sm font-bold">{formatRupiah(t.sisa_tagihan)}</span>
            <StatusBadge tone={TAGIHAN_TONE[String(t.status_tagihan)] ?? 'neutral'}>{String(t.status_tagihan).replace('_', ' ')}</StatusBadge>
          </div>
        </li>
      ))}
    </ul>
  );
}

/* ---------- Grafik pemasukan vs pengeluaran ---------- */
export function IncomeExpenseChart({ data }: { data: { bulan: string; pemasukan: number; pengeluaran: number }[] }) {
  const rows = data.map((d) => ({ ...d, label: labelBulan(d.bulan) }));
  return (
    <div className="h-[220px] w-full" role="img" aria-label="Grafik pemasukan dan pengeluaran per bulan">
      <ResponsiveContainer>
        <BarChart data={rows} margin={{ top: 8, right: 4, left: -8, bottom: 0 }} barGap={4}>
          <CartesianGrid vertical={false} stroke="#E8E9F2" />
          <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fontSize: 12, fill: '#6B6E82' }} />
          <YAxis tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: '#6B6E82' }} tickFormatter={(v: number) => rupiahRingkas(v)} width={56} />
          <Tooltip formatter={(v) => formatRupiah(v)} cursor={{ fill: 'rgba(91,60,196,0.06)' }} contentStyle={{ borderRadius: 12, border: '1px solid #E8E9F2', fontSize: 12 }} />
          <Legend iconType="circle" wrapperStyle={{ fontSize: 12 }} />
          <Bar dataKey="pemasukan" name="Pemasukan" fill="#5B3CC4" radius={[6, 6, 2, 2]} maxBarSize={18} />
          <Bar dataKey="pengeluaran" name="Pengeluaran" fill="#F0A36B" radius={[6, 6, 2, 2]} maxBarSize={18} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

/* ---------- Strip kalender pekan ini ---------- */
export function WeekStrip({ marked = [] }: { marked?: string[] }) {
  const hariIni = tanggalJakarta();
  const days = [-2, -1, 0, 1, 2].map((o) => tambahHari(hariIni, o));
  const nama = new Intl.DateTimeFormat('id-ID', { weekday: 'short', timeZone: 'UTC' });
  return (
    <div className="grid grid-cols-5 gap-1.5">
      {days.map((d) => {
        const [y, m, dd] = d.split('-').map(Number);
        const today = d === hariIni;
        return (
          <div key={d} className={cn('relative rounded-[14px] py-2.5 text-center', today ? 'bg-primary text-white' : 'bg-background text-[#4A4D63]')} aria-current={today ? 'date' : undefined}>
            <div className="text-[11px]">{nama.format(new Date(Date.UTC(y!, m! - 1, dd!)))}</div>
            <div className="text-base font-bold">{dd}</div>
            {marked.includes(d) && <span className={cn('absolute bottom-1 left-1/2 h-1.5 w-1.5 -translate-x-1/2 rounded-full', today ? 'bg-white' : 'bg-primary')} aria-label="ada sesi" />}
          </div>
        );
      })}
    </div>
  );
}

/* ---------- Tata letak dashboard staf: konten + panel kanan ---------- */
export function DashboardGrid({ main, side }: { main: ReactNode; side: ReactNode }) {
  return (
    <div className="grid gap-6 desktop:grid-cols-[minmax(0,1fr)_320px]">
      <div className="flex min-w-0 flex-col gap-6">{main}</div>
      <aside aria-label="Panel informasi" className="flex min-w-0 flex-col gap-6">{side}</aside>
    </div>
  );
}
