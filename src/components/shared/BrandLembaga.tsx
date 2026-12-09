import { useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { cn } from '@/lib/cn';
import { LEMBAGA_BAWAAN, lembaga, lembagaTersimpan, logoDataUrl, NAMA_SISTEM, type LembagaPublik } from '@/services/lembagaService';

/** Identitas lembaga untuk semua tampilan (data publik, aman tanpa login). */
export function useLembaga(): LembagaPublik {
  const q = useQuery({ queryKey: ['publik', 'lembaga.public'], queryFn: lembaga.publik, staleTime: 10 * 60_000, retry: 1, initialData: lembagaTersimpan, initialDataUpdatedAt: 0 });
  return q.data ?? LEMBAGA_BAWAAN;
}

/** Judul tab browser dan ikon mengikuti lembaga. Dipasang sekali di akar aplikasi. */
export function EfekLembaga() {
  const l = useLembaga();
  useEffect(() => {
    document.title = `${l.nama_brand || l.nama_lembaga} · ${NAMA_SISTEM}`;
    const url = logoDataUrl(l.logo);
    if (!url) return;
    let link = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
    if (!link) { link = document.createElement('link'); link.rel = 'icon'; document.head.appendChild(link); }
    link.type = l.logo!.mime; link.href = url;
  }, [l]);
  return null;
}

/** Logo bulat/persegi lembaga; tanpa logo → huruf pertama brand. */
export function LogoLembaga({ l, ukuran = 40, terang }: { l: LembagaPublik; ukuran?: number; terang?: boolean }) {
  const url = logoDataUrl(l.logo);
  const s = { width: ukuran, height: ukuran };
  if (url) return <img src={url} alt={`Logo ${l.nama_lembaga}`} style={s} className="shrink-0 rounded-xl bg-white object-contain" />;
  return <div style={s} className={cn('flex shrink-0 items-center justify-center rounded-xl font-extrabold', terang ? 'bg-white text-primary' : 'bg-primary text-white')} aria-hidden="true">{(l.nama_brand || l.nama_lembaga || 'R').trim().charAt(0).toUpperCase()}</div>;
}

/** Nama lembaga + logo + "RUBEFA SMART SYSTEM" kecil (wajib tampil di semua dasbor). */
export function BrandLembaga({ ukuranLogo = 40, terang, className, lengkap }: { ukuranLogo?: number; terang?: boolean; className?: string; lengkap?: boolean }) {
  const l = useLembaga();
  const nama = lengkap ? l.nama_lembaga : l.nama_brand || l.nama_lembaga;
  return (
    <div className={cn('flex min-w-0 items-center gap-2.5', className)}>
      <LogoLembaga l={l} ukuran={ukuranLogo} terang={terang} />
      <div className="min-w-0">
        <div className="truncate text-base font-extrabold leading-tight" title={l.nama_lembaga}>{nama}</div>
        {!lengkap && l.nama_brand && l.nama_lembaga && l.nama_brand.toUpperCase() !== l.nama_lembaga.toUpperCase() && <div className={cn('truncate text-[11px] leading-tight', terang ? 'opacity-90' : 'text-ink-muted')}>{l.nama_lembaga}</div>}
        <div className={cn('mt-0.5 truncate text-[9.5px] font-bold uppercase leading-tight tracking-[0.08em]', terang ? 'opacity-80' : 'text-primary/80')}>{NAMA_SISTEM}</div>
      </div>
    </div>
  );
}
