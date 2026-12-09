import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, ShieldCheck } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { Button, Card, StatusBadge } from '@/components/ui';
import { ErrorBox } from '@/components/shared/Dialogs';
import { EmptyState, ErrorState, LoadingSkeleton } from '@/components/shared/States';
import { call, errorMessage } from '@/services/apiClient';
import { formatTanggal } from '@/utils/format';
import { cn } from '@/lib/cn';

/**
 * Kuesioner guru untuk SISWA (TqKuesioner.gs): tq.survey.my_tasks → { periode[] { pertanyaan[], guru[] { sudah_diisi } } };
 * tq.survey.submit { periode_id, pengajar_id, skor: { pertanyaan_id: 1..5 }, komentar? (≤500) }. Jawaban disimpan anonim oleh backend.
 */
type Pertanyaan = { pertanyaan_id: string; nomor: number; aspek?: string; teks_pertanyaan: string };
type Periode = { periode_id: string; nama_periode: string; tanggal_selesai?: string; pertanyaan: Pertanyaan[]; guru: { pengajar_id: string; nama_pengajar: string; kelas?: string; sudah_diisi: boolean }[] };
export const SKALA = [
  { n: 1, teks: 'Sangat kurang' }, { n: 2, teks: 'Kurang' }, { n: 3, teks: 'Cukup' }, { n: 4, teks: 'Baik' }, { n: 5, teks: 'Sangat baik' },
];
export function validasiKuesioner(pertanyaan: Pertanyaan[], skor: Record<string, number>, komentar: string): string {
  const kosong = pertanyaan.filter((q) => !(skor[q.pertanyaan_id] >= 1 && skor[q.pertanyaan_id] <= 5));
  if (kosong.length) return `Pertanyaan nomor ${kosong.map((q) => q.nomor).join(', ')} belum dijawab.`;
  if (komentar.length > 500) return 'Komentar maksimal 500 karakter.';
  return '';
}

export function PortalSurveyPage() {
  const { user } = useAuth();
  const uid = user?.user_id ?? 'anon';
  const qc = useQueryClient();
  const q = useQuery({ queryKey: [uid, 'tq.survey.my_tasks'], queryFn: async () => (await call<{ periode: Periode[] }>('tq.survey.my_tasks'))?.periode ?? [], enabled: user?.role === 'SISWA', retry: false });
  const [isi, setIsi] = useState<{ p: Periode; g: Periode['guru'][number] } | null>(null);
  const [skor, setSkor] = useState<Record<string, number>>({});
  const [komentar, setKomentar] = useState('');
  const [galat, setGalat] = useState('');
  const [kirim, setKirim] = useState(false);
  const [notice, setNotice] = useState('');
  if (user?.role !== 'SISWA') return <EmptyState title="Khusus siswa" description="Kuesioner guru diisi oleh siswa." />;

  if (isi) {
    const { p, g } = isi;
    return (
      <div className="flex flex-col gap-4">
        <div><h1 className="text-2xl font-extrabold">Kuesioner untuk {g.nama_pengajar}</h1><p className="text-sm text-ink-muted">{p.nama_periode}{g.kelas ? ` · ${g.kelas}` : ''}</p></div>
        <p className="flex items-start gap-2 rounded-input bg-lavender px-3.5 py-3 text-[13px] text-primary"><ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />Jawabanmu anonim: guru tidak bisa melihat siapa yang mengisi. Jawablah dengan jujur.</p>
        {galat && <ErrorBox message={galat} />}
        {p.pertanyaan.map((x) => (
          <Card key={x.pertanyaan_id} className="flex flex-col gap-3 p-4">
            <div>{x.aspek && <div className="text-xs font-semibold text-ink-muted">{x.aspek}</div>}<div className="text-[15px] font-semibold">{x.nomor}. {x.teks_pertanyaan}</div></div>
            <div role="radiogroup" aria-label={`Pertanyaan ${x.nomor}`} className="grid grid-cols-5 gap-1.5">
              {SKALA.map((s) => {
                const aktif = skor[x.pertanyaan_id] === s.n;
                return (
                  <button key={s.n} type="button" role="radio" aria-checked={aktif} aria-label={`${s.n} – ${s.teks}`} onClick={() => setSkor((k) => ({ ...k, [x.pertanyaan_id]: s.n }))}
                    className={cn('flex flex-col items-center gap-0.5 rounded-input border px-1 py-2 text-center', aktif ? 'border-primary bg-primary text-white' : 'border-line-strong bg-surface')}>
                    <span className="text-lg font-extrabold">{s.n}</span><span className="text-[10px] leading-tight">{s.teks}</span>
                  </button>
                );
              })}
            </div>
          </Card>
        ))}
        <Card className="flex flex-col gap-2 p-4">
          <label htmlFor="komentar" className="text-sm font-semibold">Saran atau komentar (opsional)</label>
          <textarea id="komentar" rows={3} maxLength={500} value={komentar} onChange={(e) => setKomentar(e.target.value)} className="rounded-input border border-line-strong p-3 text-[15px]" />
          <span className="self-end text-xs text-ink-muted">{komentar.length}/500</span>
        </Card>
        <div className="flex gap-2">
          <Button variant="secondary" onClick={() => setIsi(null)}>Batal</Button>
          <Button loading={kirim} onClick={async () => {
            const v = validasiKuesioner(p.pertanyaan, skor, komentar.trim()); if (v) { setGalat(v); window.scrollTo({ top: 0, behavior: 'smooth' }); return; }
            setGalat(''); setKirim(true);
            try { await call('tq.survey.submit', { periode_id: p.periode_id, pengajar_id: g.pengajar_id, skor, komentar: komentar.trim() }); setIsi(null); setNotice(`Terima kasih! Kuesioner untuk ${g.nama_pengajar} tersimpan secara anonim.`); await qc.invalidateQueries({ queryKey: [uid, 'tq.survey.my_tasks'] }); }
            catch (e) { setGalat(errorMessage(e)); } finally { setKirim(false); }
          }}>Kirim jawaban</Button>
        </div>
      </div>
    );
  }

  const periode = q.data ?? [];
  return (
    <div className="flex flex-col gap-4">
      <div><h1 className="text-2xl font-extrabold">Kuesioner Guru</h1><p className="text-sm text-ink-muted">Bantu gurumu mengajar lebih baik</p></div>
      {notice && <div role="status" className="flex items-start justify-between gap-3 rounded-input bg-success-bg px-3.5 py-3 text-[13px] text-success"><span>{notice}</span><button className="font-semibold" onClick={() => setNotice('')}>Tutup</button></div>}
      {q.isLoading ? <LoadingSkeleton rows={3} /> : q.isError ? <ErrorState message={errorMessage(q.error)} onRetry={() => void q.refetch()} /> : !periode.length ? <EmptyState title="Tidak ada kuesioner" description="Kuesioner akan muncul di sini saat periode pengisian dibuka." /> : (
        periode.map((p) => (
          <Card key={p.periode_id} className="flex flex-col gap-3 p-4">
            <div><div className="font-bold">{p.nama_periode}</div>{p.tanggal_selesai && <div className="text-xs text-ink-muted">Ditutup {formatTanggal(p.tanggal_selesai)} · {p.pertanyaan.length} pertanyaan</div>}</div>
            {!p.guru.length ? <p className="text-sm text-ink-muted">Belum ada guru yang mengampu kelasmu.</p> : (
              <ul className="flex flex-col divide-y divide-line">
                {p.guru.map((g) => (
                  <li key={g.pengajar_id} className="flex items-center justify-between gap-2 py-2.5">
                    <span><b className="text-[14px]">{g.nama_pengajar}</b>{g.kelas && <span className="block text-xs text-ink-muted">{g.kelas}</span>}</span>
                    {g.sudah_diisi ? <StatusBadge tone="success"><CheckCircle2 className="mr-1 inline h-3.5 w-3.5" aria-hidden="true" />Sudah diisi</StatusBadge>
                      : <Button size="sm" onClick={() => { setSkor({}); setKomentar(''); setGalat(''); setIsi({ p, g }); }} aria-label={`Isi kuesioner ${g.nama_pengajar}`}>Isi</Button>}
                  </li>
                ))}
              </ul>
            )}
          </Card>
        ))
      )}
    </div>
  );
}
