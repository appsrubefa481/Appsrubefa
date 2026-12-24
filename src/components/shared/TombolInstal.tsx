import { useId, useState } from 'react';
import { Smartphone } from 'lucide-react';
import { mintaInstal, useStatusInstal, type StatusInstal } from '@/lib/instalApp';

const LANGKAH: Partial<Record<StatusInstal, string[]>> = {
  ios: ['Buka alamat ini di Safari.', 'Ketuk tombol Bagikan (kotak dengan panah ke atas).', 'Pilih "Tambah ke Layar Utama", lalu ketuk Tambah.'],
  manual: ['Buka alamat ini di Chrome.', 'Ketuk menu titik tiga di kanan atas.', 'Pilih "Instal aplikasi" atau "Tambahkan ke layar utama".'],
  'dalam-app': ['Ketuk menu titik tiga di pojok layar.', 'Pilih "Buka di browser" (Chrome atau Safari).', 'Ketuk lagi "Pasang aplikasi" di sana.'],
};

/** Tombol "Pasang aplikasi di HP". Hilang sendiri bila sudah terpasang atau browser tidak mendukung. */
export function TombolInstal({ gaya }: { gaya: 'menu' | 'kartu' }) {
  const status = useStatusInstal();
  const [buka, setBuka] = useState(false);
  const id = useId();
  if (status === 'terpasang' || status === 'tidak') return null;
  const langkah = LANGKAH[status];

  return (
    <div className={gaya === 'kartu' ? 'w-full max-w-[460px]' : undefined}>
      <button
        type="button"
        onClick={() => (langkah ? setBuka((v) => !v) : void mintaInstal())}
        aria-expanded={langkah ? buka : undefined}
        aria-controls={langkah ? id : undefined}
        className={gaya === 'kartu'
          ? 'flex h-12 w-full items-center justify-center gap-2 rounded-xl border border-line-strong bg-surface text-sm font-semibold text-primary hover:bg-lavender'
          : 'flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left text-sm font-medium text-primary hover:bg-background'}
      >
        <Smartphone className="h-[18px] w-[18px]" aria-hidden="true" /> Pasang aplikasi
      </button>
      {langkah && buka && (
        <ol id={id} className="mt-2 flex list-decimal flex-col gap-1 rounded-xl bg-lavender py-3 pl-8 pr-3.5 text-[13px] leading-relaxed text-ink">
          {langkah.map((t) => <li key={t}>{t}</li>)}
        </ol>
      )}
    </div>
  );
}
