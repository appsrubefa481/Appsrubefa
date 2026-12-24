import { useSyncExternalStore } from 'react';

/** Tahap 30a: pemasangan RUBEFA sebagai aplikasi di HP (PWA). */

interface TawaranInstal extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

/**
 * terpasang : sudah dibuka sebagai aplikasi / baru saja dipasang → tombol disembunyikan
 * siap      : browser menawarkan instal langsung (Chrome, Edge, Samsung Internet)
 * ios       : iPhone/iPad, pemasangan lewat menu Bagikan
 * dalam-app : dibuka di dalam WhatsApp/Instagram/Facebook/TikTok, harus pindah ke browser
 * manual    : Android tanpa tawaran otomatis → lewat menu browser
 * tidak     : komputer tanpa dukungan → tombol disembunyikan
 */
export type StatusInstal = 'terpasang' | 'siap' | 'ios' | 'dalam-app' | 'manual' | 'tidak';

export function tentukanStatus(k: { terpasang: boolean; adaTawaran: boolean; ua: string; titikSentuh: number }): StatusInstal {
  if (k.terpasang) return 'terpasang';
  if (k.adaTawaran) return 'siap';
  if (/FBAN|FBAV|Instagram|WhatsApp|musical_ly|TikTok|BytedanceWebview|Line\/|; wv\)/i.test(k.ua)) return 'dalam-app';
  // iPadOS menyamar sebagai Macintosh; dibedakan dari titik sentuh layar.
  if (/iPhone|iPad|iPod/i.test(k.ua) || (/Macintosh/i.test(k.ua) && k.titikSentuh > 1)) return 'ios';
  if (/Android/i.test(k.ua)) return 'manual';
  return 'tidak';
}

let tawaran: TawaranInstal | null = null;
let baruDipasang = false;
const pendengar = new Set<() => void>();
const kabari = () => pendengar.forEach((f) => f());

function dibukaSebagaiAplikasi(): boolean {
  return window.matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
}

function statusSekarang(): StatusInstal {
  return tentukanStatus({ terpasang: baruDipasang || dibukaSebagaiAplikasi(), adaTawaran: !!tawaran, ua: navigator.userAgent, titikSentuh: navigator.maxTouchPoints });
}

/** Dipanggil sekali di main.tsx. */
export function siapkanInstalasi(): void {
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); tawaran = e as TawaranInstal; kabari(); });
  window.addEventListener('appinstalled', () => { tawaran = null; baruDipasang = true; kabari(); });
  if (import.meta.env.PROD && 'serviceWorker' in navigator) {
    // Gagal mendaftar tidak boleh mengganggu aplikasi: hanya halaman offline yang tidak tersedia.
    window.addEventListener('load', () => { navigator.serviceWorker.register('/sw.js').catch(() => undefined); });
  }
}

export function useStatusInstal(): StatusInstal {
  return useSyncExternalStore((f) => { pendengar.add(f); return () => { pendengar.delete(f); }; }, statusSekarang);
}

/** Membuka dialog instal bawaan browser. Satu tawaran hanya bisa dipakai sekali. */
export async function mintaInstal(): Promise<void> {
  const t = tawaran;
  if (!t) return;
  tawaran = null;
  try { await t.prompt(); await t.userChoice; } finally { kabari(); }
}
