/**
 * Tahap 30b: aplikasi yang dibiarkan terbuka saat versi baru terbit masih menunjuk berkas halaman versi lama,
 * yang sudah tidak ada di server. Halaman dimuat ulang SATU kali agar memakai versi baru.
 */
const KUNCI = 'rubefa_muat_ulang';
const JEDA_MS = 60_000;

/** Paling banyak satu kali per menit, supaya tidak berputar terus bila server memang bermasalah. */
export function bolehMuatUlang(terakhir: string | null, sekarang: number): boolean {
  const t = Number(terakhir);
  return !terakhir || !Number.isFinite(t) || sekarang - t > JEDA_MS;
}

export function pasangMuatUlangOtomatis(): void {
  window.addEventListener('vite:preloadError', (e) => {
    try {
      // Tanpa internet jangan muat ulang: pengguna cukup diberi pesan.
      if (!navigator.onLine || !bolehMuatUlang(sessionStorage.getItem(KUNCI), Date.now())) return;
      sessionStorage.setItem(KUNCI, String(Date.now()));
    } catch {
      return; // penyimpanan diblokir: tidak ada cara mencegah putaran, serahkan ke layar galat
    }
    e.preventDefault();
    window.location.reload();
  });
}
