/** Format standar RUBEFA: Rupiah, DD MMMM YYYY, HH:mm, zona Asia/Jakarta. */

const TZ = 'Asia/Jakarta';

const rupiah = new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 });
const tanggal = new Intl.DateTimeFormat('id-ID', { timeZone: TZ, day: '2-digit', month: 'long', year: 'numeric' });
const hariTanggal = new Intl.DateTimeFormat('id-ID', { timeZone: TZ, weekday: 'long', day: '2-digit', month: 'long', year: 'numeric' });
const jam = new Intl.DateTimeFormat('id-ID', { timeZone: TZ, hour: '2-digit', minute: '2-digit', hour12: false });
const jamAngka = new Intl.DateTimeFormat('en-GB', { timeZone: TZ, hour: '2-digit', hourCycle: 'h23' });

function toDate(v: unknown): Date | null {
  if (v instanceof Date) return isNaN(v.getTime()) ? null : v;
  if (typeof v === 'string' || typeof v === 'number') {
    const d = new Date(v);
    return isNaN(d.getTime()) ? null : d;
  }
  return null;
}

export function formatRupiah(v: unknown): string {
  const n = Number(v);
  return Number.isFinite(n) ? rupiah.format(n).replace(/\s/g, '') : '-';
}

/** 09 Desember 2026 */
export function formatTanggal(v: unknown): string {
  const d = toDate(v);
  return d ? tanggal.format(d) : '-';
}

/** Rabu, 09 Desember 2026 */
export function formatHariTanggal(v: unknown): string {
  const d = toDate(v);
  return d ? hariTanggal.format(d) : '-';
}

/** 14:30 */
export function formatJam(v: unknown): string {
  const d = toDate(v);
  return d ? jam.format(d).replace('.', ':') : '-';
}

/** Sapaan menurut jam di Asia/Jakarta. */
export function sapaan(now: Date = new Date()): string {
  const h = Number(jamAngka.format(now));
  if (h < 11) return 'Selamat pagi';
  if (h < 15) return 'Selamat siang';
  if (h < 18) return 'Selamat sore';
  return 'Selamat malam';
}

export function inisial(nama: string): string {
  return (nama || '?')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((s) => s[0]!.toUpperCase())
    .join('');
}

export const ROLE_LABEL: Record<string, string> = {
  SUPERADMIN: 'Superadmin',
  ADMIN: 'Admin',
  ADMIN_KEUANGAN: 'Admin Keuangan',
  PENGAJAR: 'Pengajar',
  ORANG_TUA: 'Orang Tua',
  SISWA: 'Siswa',
};
