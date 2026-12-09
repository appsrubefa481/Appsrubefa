import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/contexts/AuthContext';
import { MoreLink, QueryBody, SectionCard, StatisticCard } from '@/components/dashboard/Widgets';
import { StatusBadge } from '@/components/ui';
import { DataTable, type Column } from '@/components/tables/ListTools';
import { tqService } from '@/services/tqService';
import { AMBANG, LABEL_BAGIAN, ringkasGuru, type BarisGuru, type RingkasGuru } from '@/utils/teacherQuality';
import { formatTanggal } from '@/utils/format';
import type { DataState } from '@/hooks/useDashboardData';

const STATUS_RENCANA: Record<string, 'success' | 'warning' | 'info' | 'neutral'> = { DISETUJUI: 'info', DRAF: 'warning', SELESAI: 'success' };
/** Guru yang punya minimal satu data mutu. */
const adaData = (g: BarisGuru) => !!(g.observasi || g.kuesioner || g.tes !== null || g.rencana || g.ai.total);
const angka = (v: number | null, d = 2) => (v === null ? '-' : String(Math.round(v * 10 ** d) / 10 ** d).replace('.', ','));

/** Ringkasan Teacher Quality & Development dari tq.dashboard (SUPERADMIN dan ADMIN). */
export function useTeacherQuality(enabled = true): DataState<RingkasGuru> {
  const { user } = useAuth();
  const uid = user?.user_id ?? 'anon';
  const superadmin = user?.role === 'SUPERADMIN';
  return useQuery({
    queryKey: [uid, 'tq.dashboard'],
    queryFn: () => tqService.dashboard(superadmin),
    select: ringkasGuru,
    enabled,
    retry: false,
    retryOnMount: false,
    staleTime: 5 * 60_000,
  });
}

/** Data mentah tq.dashboard (dipakai halaman Analisa AI untuk daftar guru, periode, paket, observasi). */
export function useTqRaw(enabled = true) {
  const { user } = useAuth();
  const uid = user?.user_id ?? 'anon';
  return useQuery({
    queryKey: [uid, 'tq.dashboard'],
    queryFn: () => tqService.dashboard(user?.role === 'SUPERADMIN'),
    enabled,
    retry: false,
    retryOnMount: false,
    staleTime: 5 * 60_000,
  });
}

function Nilai({ v, skala, ambang }: { v: number | null; skala: string; ambang: number }) {
  if (v === null) return <span className="text-ink-muted">-</span>;
  return <span className={v < ambang ? 'font-bold text-danger' : 'font-semibold'}>{angka(v)}<span className="text-xs font-normal text-ink-muted">{skala}</span></span>;
}

export function TeacherQualitySection() {
  const { user } = useAuth();
  const superadmin = user?.role === 'SUPERADMIN';
  const q = useTeacherQuality();

  const kolom: Column<BarisGuru>[] = [
    { key: 'guru', header: 'Guru', cell: (g) => <span className="font-semibold">{g.nama}</span> },
    { key: 'obs', header: 'Observasi', cell: (g) => <div><Nilai v={g.observasi?.skor ?? null} skala="/4" ambang={AMBANG.observasi} />{g.observasi?.tanggal && <div className="text-xs text-ink-muted">{formatTanggal(g.observasi.tanggal)}</div>}</div> },
    { key: 'kue', header: 'Kuesioner siswa', cell: (g) => (g.kuesioner && !g.kuesioner.cukup ? <span className="text-xs text-ink-muted">{g.kuesioner.responden} responden (belum cukup)</span> : <Nilai v={g.kuesioner?.rata ?? null} skala="/5" ambang={AMBANG.kuesioner} />) },
    { key: 'tes', header: 'Tes kompetensi', cell: (g) => <Nilai v={g.tes} skala="%" ambang={AMBANG.tes} /> },
    { key: 'rencana', header: 'Rencana', cell: (g) => (g.rencana ? <StatusBadge tone={STATUS_RENCANA[g.rencana.status] ?? 'neutral'}>{g.rencana.status}</StatusBadge> : <span className="text-xs text-ink-muted">Belum ada</span>) },
    ...(superadmin ? [{ key: 'ai', header: 'Analisa AI', cell: (g: BarisGuru) => (g.ai.total ? <span className="text-[13px]">{g.ai.total}{g.ai.draf ? <StatusBadge tone="warning" className="ml-1.5">{g.ai.draf} draf</StatusBadge> : null}</span> : <span className="text-xs text-ink-muted">-</span>) }] : []),
    { key: 'catatan', header: 'Perlu perhatian', cell: (g) => (g.perhatian.length ? <div className="flex flex-wrap gap-1">{g.perhatian.map((p) => <StatusBadge key={p} tone="danger">{p}</StatusBadge>)}</div> : <span className="text-xs text-ink-muted">-</span>) },
  ];

  return (
    <section className="flex flex-col gap-3.5" aria-labelledby="tq-judul">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 id="tq-judul" className="text-lg font-bold">Teacher Quality &amp; Development</h2>
          <p className="text-[13px] text-ink-muted">Observasi kelas, kuesioner siswa, tes kompetensi, dan rencana pengembangan guru.</p>
        </div>
        {superadmin && <MoreLink to="/sistem/ai" label="Buka Analisa AI" />}
      </div>

      <div className="grid grid-cols-2 gap-3 tablet:gap-4 desktop:grid-cols-4">
        <StatisticCard label="Rata-rata observasi" icon="clipboard" tone="lavender" loading={q.isLoading} error={q.isError}
          value={q.data ? `${angka(q.data.rataObservasi)}${q.data.rataObservasi !== null ? ' / 4' : ''}` : '-'}
          note={q.data ? `${q.data.baris.filter((b) => b.observasi).length} guru diobservasi (FINAL)` : undefined} />
        <StatisticCard label="Kuesioner siswa" icon="star" tone="peach" loading={q.isLoading} error={q.isError}
          value={q.data ? `${angka(q.data.rataKuesioner)}${q.data.rataKuesioner !== null ? ' / 5' : ''}` : '-'}
          note={q.data ? q.data.periodeKuesioner || 'belum ada periode' : undefined} />
        <StatisticCard label="Tes kompetensi" icon="book" tone="softblue" loading={q.isLoading} error={q.isError}
          value={q.data ? (q.data.rataTes === null ? '-' : `${angka(q.data.rataTes, 1)}%`) : '-'}
          note={q.data ? (q.data.paketTes ? `${q.data.paketTes} · ${q.data.nGuruTes} guru` : 'belum ada paket tes') : undefined} />
        {superadmin ? (
          <StatisticCard label="Analisa AI menunggu tinjauan" icon="bot" tone="mint" loading={q.isLoading} error={q.isError}
            value={q.data ? q.data.aiDraf : '-'} note={q.data ? `${q.data.aiTotal} analisa tersimpan` : undefined} />
        ) : (
          <StatisticCard label="Rencana pengembangan" icon="trend" tone="mint" loading={q.isLoading} error={q.isError}
            value={q.data ? q.data.rencana.disetujui : '-'} note={q.data ? `berjalan · ${q.data.rencana.draf} draf · ${q.data.rencana.selesai} selesai` : undefined} />
        )}
      </div>

      <SectionCard title="Per guru" action={<span className="text-xs text-ink-muted">Merah = di bawah ambang</span>}>
        <QueryBody q={q} empty="Belum ada data observasi, kuesioner, tes, atau rencana guru." isEmpty={(d) => !d.baris.some(adaData)}>
          {(d) => (
            <>
              <DataTable
                rows={d.baris.filter(adaData)}
                columns={kolom}
                rowKey={(g) => g.pengajar_id}
                card={(g) => (
                  <div className="flex flex-col gap-2">
                    <div className="flex items-start justify-between gap-2">
                      <span className="font-bold">{g.nama}</span>
                      {g.rencana && <StatusBadge tone={STATUS_RENCANA[g.rencana.status] ?? 'neutral'}>{g.rencana.status}</StatusBadge>}
                    </div>
                    <dl className="grid grid-cols-3 gap-2 text-center text-[13px]">
                      <div className="rounded-xl bg-background p-2"><dt className="text-[11px] text-ink-muted">Observasi</dt><dd><Nilai v={g.observasi?.skor ?? null} skala="/4" ambang={AMBANG.observasi} /></dd></div>
                      <div className="rounded-xl bg-background p-2"><dt className="text-[11px] text-ink-muted">Kuesioner</dt><dd><Nilai v={g.kuesioner?.rata ?? null} skala="/5" ambang={AMBANG.kuesioner} /></dd></div>
                      <div className="rounded-xl bg-background p-2"><dt className="text-[11px] text-ink-muted">Tes</dt><dd><Nilai v={g.tes} skala="%" ambang={AMBANG.tes} /></dd></div>
                    </dl>
                    {g.perhatian.length > 0 && <div className="flex flex-wrap gap-1">{g.perhatian.map((p) => <StatusBadge key={p} tone="danger">{p}</StatusBadge>)}</div>}
                  </div>
                )}
              />
              {d.baris.some((g) => !adaData(g)) && (
                <p className="text-xs text-ink-muted">
                  Belum ada data mutu untuk {d.baris.filter((g) => !adaData(g)).length} guru: {d.baris.filter((g) => !adaData(g)).map((g) => g.nama).join(', ')}.
                </p>
              )}
              {d.materiLemah.length > 0 && (
                <div className="rounded-xl bg-background p-3.5">
                  <h3 className="mb-1.5 text-[13px] font-bold">Materi lemah pada tes kompetensi ({d.paketTes})</h3>
                  <ul className="flex flex-wrap gap-1.5">
                    {d.materiLemah.map((m, i) => (
                      <li key={i}><StatusBadge tone="warning">{[m.kompetensi, m.materi].filter(Boolean).join(' · ')}{m.persen !== undefined ? ` ${angka(m.persen, 0)}%` : ''}</StatusBadge></li>
                    ))}
                  </ul>
                </div>
              )}
              {d.gagal.length > 0 && (
                <p className="text-xs text-ink-muted">
                  Belum tersedia: {d.gagal.map((g) => `${LABEL_BAGIAN[g.kunci] ?? g.kunci} (${g.pesan})`).join('; ')}.
                </p>
              )}
            </>
          )}
        </QueryBody>
      </SectionCard>
    </section>
  );
}
