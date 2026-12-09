/** Utilitas daftar di sisi browser (pencarian & paginasi tampilan; backend tetap sumber data). */

/** Normalisasi teks untuk pencarian: huruf kecil, tanpa aksen, spasi dirapikan. */
export function normalisasi(s: unknown): string {
  return String(s ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

/** Semua kata kunci harus muncul di salah satu field. */
export function cocokCari<T>(row: T, kueri: string, fields: (keyof T)[]): boolean {
  const kata = normalisasi(kueri).split(' ').filter(Boolean);
  if (!kata.length) return true;
  const teks = fields.map((f) => normalisasi(row[f])).join(' | ');
  return kata.every((k) => teks.includes(k));
}

export function halaman<T>(rows: T[], page: number, size: number): { items: T[]; page: number; pageCount: number } {
  const pageCount = Math.max(1, Math.ceil(rows.length / size));
  const p = Math.min(Math.max(1, page), pageCount);
  return { items: rows.slice((p - 1) * size, p * size), page: p, pageCount };
}

/** Membuang field kosong/tidak berubah sebelum dikirim sebagai `data` update. */
export function perubahan<T extends Record<string, unknown>>(awal: Partial<T>, baru: Partial<T>): Partial<T> {
  const out: Partial<T> = {};
  (Object.keys(baru) as (keyof T)[]).forEach((k) => {
    const a = awal[k] ?? '';
    const b = baru[k] ?? '';
    if (String(a) !== String(b)) out[k] = baru[k];
  });
  return out;
}
