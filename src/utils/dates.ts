/** Utilitas tanggal berbasis zona Asia/Jakarta (format yyyy-MM-dd seperti backend). */

const TZ = 'Asia/Jakarta';
const ymd = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' });
const hariNama = new Intl.DateTimeFormat('id-ID', { timeZone: TZ, weekday: 'long' });

/** Tanggal hari ini di Jakarta, yyyy-MM-dd. */
export function tanggalJakarta(now: Date = new Date()): string {
  return ymd.format(now);
}

/** Menambah n hari ke tanggal yyyy-MM-dd (aman dari pergeseran zona waktu). */
export function tambahHari(tgl: string, n: number): string {
  const [y, m, d] = tgl.split('-').map(Number);
  const t = new Date(Date.UTC(y!, m! - 1, d! + n));
  return t.toISOString().slice(0, 10);
}

/** Nama hari backend (SENIN..MINGGU) untuk tanggal yyyy-MM-dd. */
export function hariBackend(tgl: string): string {
  const [y, m, d] = tgl.split('-').map(Number);
  // Jam 12 UTC = 19 WIB, tetap di tanggal yang sama.
  return hariNama.format(new Date(Date.UTC(y!, m! - 1, d!, 12))).toUpperCase();
}

/** Bagian tanggal yyyy-MM-dd dari nilai apa pun (string ISO, yyyy-MM-dd, Date). */
export function bagianTanggal(v: unknown): string {
  if (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}/.test(v)) {
    // String ISO lengkap dengan jam harus dikonversi ke Jakarta dulu.
    if (v.length > 10 && /T/.test(v)) {
      const d = new Date(v);
      return isNaN(d.getTime()) ? v.slice(0, 10) : tanggalJakarta(d);
    }
    return v.slice(0, 10);
  }
  if (v instanceof Date && !isNaN(v.getTime())) return tanggalJakarta(v);
  return '';
}

/** "HH:mm" dari string jam ("15:30", "15.30") atau ISO waktu (Apps Script menyimpan jam sebagai 1899-12-30T...). */
export function jamTeks(v: unknown): string {
  if (typeof v === 'string') {
    const m = /^(\d{1,2})[:.](\d{2})/.exec(v.trim());
    if (m) return `${m[1]!.padStart(2, '0')}:${m[2]}`;
    const d = new Date(v);
    if (!isNaN(d.getTime())) {
      return new Intl.DateTimeFormat('en-GB', { timeZone: TZ, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(d);
    }
  }
  return '';
}

/** Selisih hari (b - a) antar tanggal yyyy-MM-dd. */
export function selisihHari(a: string, b: string): number {
  const pa = a.split('-').map(Number), pb = b.split('-').map(Number);
  return Math.round((Date.UTC(pb[0]!, pb[1]! - 1, pb[2]!) - Date.UTC(pa[0]!, pa[1]! - 1, pa[2]!)) / 86400000);
}
