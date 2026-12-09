import { useId, useState } from 'react';
import { Check, Copy, KeyRound, TriangleAlert } from 'lucide-react';
import { Button } from '@/components/ui';
import { dialogClass, useNativeDialog } from './Dialogs';
import { pesanAkun, type DataAkun, type JenisAkun } from '@/services/parentService';

/**
 * Menampilkan akun login yang baru dibuat beserta password awalnya – SEKALI saja.
 * Password hanya ada di memori komponen ini; tidak disimpan di browser dan hilang saat dialog ditutup.
 */
export function AkunBaruDialog({ akun, nama, jenis = 'ORANG_TUA', onClose }: { akun: DataAkun | null; nama: string; jenis?: JenisAkun; onClose: () => void }) {
  const siapa = jenis === 'PENGAJAR' ? 'pengajar' : jenis === 'ORANG_TUA' ? 'orang tua' : 'pemilik akun';
  const Siapa = jenis === 'PENGAJAR' ? 'Pengajar' : jenis === 'ORANG_TUA' ? 'Orang tua' : 'Pemilik akun';
  const ref = useNativeDialog(!!akun, onClose);
  const titleId = useId();
  const [disalin, setDisalin] = useState('');

  async function salin(kunci: string, teks: string) {
    try {
      await navigator.clipboard.writeText(teks);
      setDisalin(kunci);
      window.setTimeout(() => setDisalin((k) => (k === kunci ? '' : k)), 2000);
    } catch {
      setDisalin('');
    }
  }

  const alamat = typeof window !== 'undefined' ? window.location.origin : '';
  const baris = akun
    ? ([
        ['Username', akun.username],
        ...(akun.email ? [['Email (bisa untuk login)', akun.email]] : []),
        [jenis === 'RESET' ? 'Password sementara' : 'Password awal', akun.password_awal],
      ] as [string, string][])
    : [];

  return (
    <dialog ref={ref} aria-labelledby={titleId} className={dialogClass}>
      {akun && (
        <div className="flex flex-col gap-4 p-6">
          <div className="flex items-start gap-3">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-success-bg text-success"><KeyRound className="h-5 w-5" aria-hidden="true" /></span>
            <div>
              <h2 id={titleId} className="text-lg font-bold">{jenis === 'RESET' ? 'Password direset' : 'Akun login dibuat'}</h2>
              <p className="text-sm text-ink-muted">Untuk {nama}. Berikan data ini ke {siapa}.</p>
            </div>
          </div>
          <dl className="flex flex-col divide-y divide-line rounded-input border border-line">
            {baris.map(([label, nilai]) => (
              <div key={label} className="flex items-center justify-between gap-3 px-3.5 py-2.5">
                <div className="min-w-0">
                  <dt className="text-xs text-ink-muted">{label}</dt>
                  <dd className="break-all font-mono text-[15px] font-semibold">{nilai}</dd>
                </div>
                <Button type="button" variant="ghost" size="sm" onClick={() => void salin(label, nilai)} aria-label={`Salin ${label}`}>
                  {disalin === label ? <Check className="h-4 w-4" aria-hidden="true" /> : <Copy className="h-4 w-4" aria-hidden="true" />}
                </Button>
              </div>
            ))}
          </dl>
          <div role="note" className="flex gap-2.5 rounded-input bg-warning-bg px-3.5 py-3 text-[13px] leading-snug text-warning">
            <TriangleAlert className="mt-px h-[18px] w-[18px] shrink-0" aria-hidden="true" />
            <span>Password awal <b>hanya tampil sekali</b>. Catat atau salin sekarang. {Siapa} wajib menggantinya saat login pertama. Bila hilang, minta SUPERADMIN mereset password.</span>
          </div>
          <div className="flex flex-col-reverse gap-2.5 sm:flex-row sm:justify-end">
            <Button type="button" variant="secondary" onClick={() => void salin('pesan', pesanAkun(nama, akun, alamat, jenis))}>
              {disalin === 'pesan' ? <Check className="h-4 w-4" aria-hidden="true" /> : <Copy className="h-4 w-4" aria-hidden="true" />}
              {disalin === 'pesan' ? 'Pesan disalin' : 'Salin pesan untuk WhatsApp'}
            </Button>
            <Button type="button" onClick={onClose}>Sudah dicatat</Button>
          </div>
        </div>
      )}
    </dialog>
  );
}
