import { useState } from 'react';
import { Download } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { Button, StatusBadge } from '@/components/ui';
import { QueryBody } from '@/components/dashboard/Widgets';
import { usePaymentList, useStudents } from '@/hooks/useDashboardData';
import { financeService } from '@/services/dashboardServices';
import { errorMessage } from '@/services/apiClient';
import { unduhBase64 } from '@/utils/download';
import { bagianTanggal } from '@/utils/dates';
import { formatRupiah, formatTanggal } from '@/utils/format';
import type { Pembayaran } from '@/types/entities';

const VERIF: Record<string, { tone: 'warning' | 'success' | 'danger'; label: string }> = {
  MENUNGGU: { tone: 'warning', label: 'Diperiksa' },
  DITERIMA: { tone: 'success', label: 'Diterima' },
  DITOLAK: { tone: 'danger', label: 'Ditolak' },
};

/** Kwitansi bisa diunduh bila pembayaran DITERIMA dan kwitansi TERBIT (backend tetap memeriksa ulang). */
export const kwitansiTersedia = (p: Pembayaran) =>
  String(p.status_verifikasi).toUpperCase() === 'DITERIMA' && String(p.status_kwitansi ?? '').toUpperCase() === 'TERBIT';

/** Portal: riwayat pembayaran anak/siswa + unduh e-kwitansi (payments.receipt.get). */
export function PaymentsPage() {
  const { can } = useAuth();
  const q = usePaymentList();
  const students = useStudents();
  const nama = (id: string) => students.data?.find((s) => s.siswa_id === id)?.nama_lengkap ?? '';
  const bolehKwitansi = can('KWITANSI');
  const urut = (d: Pembayaran[]) => [...d].sort((a, b) => bagianTanggal(b.tanggal_pembayaran).localeCompare(bagianTanggal(a.tanggal_pembayaran)));

  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-2xl font-extrabold">Riwayat pembayaran</h1>
      <QueryBody q={q} empty="Belum ada pembayaran.">
        {(d) => (
          <ul className="flex flex-col gap-3">
            {urut(d).map((p) => (
              <PaymentItem key={p.pembayaran_id} p={p} namaSiswa={(students.data?.length ?? 0) > 1 ? nama(p.siswa_id) : ''} bolehKwitansi={bolehKwitansi} />
            ))}
          </ul>
        )}
      </QueryBody>
    </div>
  );
}

function PaymentItem({ p, namaSiswa, bolehKwitansi }: { p: Pembayaran; namaSiswa: string; bolehKwitansi: boolean }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const v = VERIF[String(p.status_verifikasi).toUpperCase()] ?? { tone: 'warning' as const, label: String(p.status_verifikasi) };

  async function unduh() {
    setBusy(true);
    setErr('');
    try {
      const k = await financeService.receipt(p.pembayaran_id);
      unduhBase64(k.base64, k.mime, k.nama);
    } catch (e) {
      setErr(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <li className="flex flex-col gap-3 rounded-card border border-line bg-surface p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="text-lg font-extrabold">{formatRupiah(p.nominal_pembayaran)}</div>
          <div className="text-xs text-ink-muted">
            {formatTanggal(p.tanggal_pembayaran)} · {p.metode_pembayaran || '-'}
            {namaSiswa ? ` · ${namaSiswa}` : ''}
          </div>
          {p.nomor_kwitansi && <div className="truncate text-xs text-ink-muted">{p.nomor_kwitansi}</div>}
        </div>
        <StatusBadge tone={v.tone}>{v.label}</StatusBadge>
      </div>
      {bolehKwitansi && kwitansiTersedia(p) && (
        <Button variant="secondary" size="sm" className="self-start" loading={busy} onClick={() => void unduh()}>
          {!busy && <Download className="h-4 w-4" aria-hidden="true" />} Unduh kwitansi
        </Button>
      )}
      {err && <p role="alert" className="text-xs text-danger">{err}</p>}
    </li>
  );
}
