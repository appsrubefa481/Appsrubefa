import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { Card, StatusBadge } from '@/components/ui';
import { EmptyState, ErrorState, LoadingSkeleton } from '@/components/shared/States';
import { errorMessage } from '@/services/apiClient';
import { classCrud, programService } from '@/services/classService';

/**
 * Program – hanya baca. Backend belum punya rute programs.*; daftar program diambil dari abs.config.get
 * (program yang dikonfigurasi absensinya) dan jumlah kelas dari classes.list.
 */
export function ProgramPage() {
  const { user, can } = useAuth();
  const uid = user?.user_id ?? 'anon';
  const q = useQuery({ queryKey: [uid, 'abs.config.get', 'program'], queryFn: programService.list });
  const kq = useQuery({ queryKey: [uid, 'classes.list'], queryFn: classCrud.list, enabled: can('KELAS'), retry: false });
  const hitung = useMemo(() => {
    const m = new Map<string, { kelas: number; aktif: number }>();
    (kq.data ?? []).forEach((k) => { const id = String(k.program_id ?? ''); const x = m.get(id) ?? { kelas: 0, aktif: 0 }; x.kelas++; if (String(k.status_kelas ?? 'AKTIF').toUpperCase() === 'AKTIF') x.aktif++; m.set(id, x); });
    return m;
  }, [kq.data]);
  const data = q.data ?? [];
  return (
    <div className="flex flex-col gap-5">
      <div><h1 className="text-2xl font-extrabold">Program</h1><p className="text-sm text-ink-muted">{q.data ? `${data.length} program` : 'Memuat data...'}</p></div>
      {q.isLoading ? <LoadingSkeleton rows={4} /> : q.isError ? <ErrorState message={errorMessage(q.error)} onRetry={() => void q.refetch()} /> : !data.length ? <EmptyState title="Belum ada program" description="Program muncul setelah konfigurasi absensi dipasang." /> : (
        <div className="grid gap-3 min-[700px]:grid-cols-2 xl:grid-cols-3">
          {data.map((p) => {
            const h = hitung.get(String(p.program_id));
            return (
              <Card key={p.program_id} className="flex flex-col gap-1.5 p-4">
                <div className="flex items-start justify-between gap-2"><div className="font-bold">{p.nama_program || p.kode_program || p.program_id}</div>{p.kode_program && <StatusBadge tone="info">{p.kode_program}</StatusBadge>}</div>
                <div className="text-[13px] text-ink-muted">{h ? `${h.aktif} kelas aktif dari ${h.kelas}` : kq.isLoading ? 'Menghitung kelas…' : 'Belum ada kelas'}</div>
                <Link to="/akademik/kelas" className="text-[13px] font-semibold text-primary">Lihat kelas →</Link>
              </Card>
            );
          })}
        </div>
      )}
      <p className="text-xs text-ink-muted">Menambah atau mengubah program belum bisa dari dashboard karena backend belum menyediakan rute program. Aturan absensi per program diatur di menu Absensi → Konfigurasi.</p>
    </div>
  );
}
