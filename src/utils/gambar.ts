/**
 * Menyiapkan gambar soal sebelum diunggah: foto besar diperkecil (sisi terpanjang maks 1600 px) agar cepat dimuat
 * siswa dan muat batas unggah 3 MB. Gambar kecil (≤ 700 KB dan ≤ 1600 px) dikirim apa adanya agar diagram tetap tajam.
 */
export const GAMBAR_JENIS = ['image/png', 'image/jpeg', 'image/webp', 'image/gif'];
export const GAMBAR_SISI_MAKS = 1600;
export const GAMBAR_LANGSUNG_BYTE = 700 * 1024;
export const GAMBAR_MAKS_BYTE = 3 * 1024 * 1024;

export interface GambarSiap { base64: string; mime: string; nama: string; ukuran: number; pratinjau: string }

/** Ukuran baru dengan sisi terpanjang ≤ maks (rasio tetap). */
export function ukuranBaru(w: number, h: number, maks = GAMBAR_SISI_MAKS): { w: number; h: number } {
  if (w <= maks && h <= maks) return { w, h };
  const k = maks / Math.max(w, h);
  return { w: Math.max(1, Math.round(w * k)), h: Math.max(1, Math.round(h * k)) };
}

/** Pesan galat jenis/ukuran berkas; '' bila sah. */
export function cekGambar(f: { type: string; size: number }): string {
  if (!GAMBAR_JENIS.includes(f.type)) return 'Gambar harus PNG, JPG, WEBP, atau GIF.';
  if (f.size > 15 * 1024 * 1024) return 'Gambar terlalu besar (lebih dari 15 MB).';
  return '';
}

const keDataUrl = (b: Blob) => new Promise<string>((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result)); r.onerror = () => rej(new Error('Gambar tidak dapat dibaca.')); r.readAsDataURL(b); });

export async function siapkanGambar(f: File): Promise<GambarSiap> {
  const g = cekGambar(f); if (g) throw new Error(g);
  const nama = (f.name || 'gambar').replace(/[^A-Za-z0-9 ._()-]/g, '_').slice(0, 100);
  let blob: Blob = f;
  if (f.type !== 'image/gif') {
    const bmp = await createImageBitmap(f);
    const u = ukuranBaru(bmp.width, bmp.height);
    if (f.size > GAMBAR_LANGSUNG_BYTE || u.w !== bmp.width) {
      const c = document.createElement('canvas'); c.width = u.w; c.height = u.h;
      const ctx = c.getContext('2d'); if (!ctx) throw new Error('Browser tidak mendukung pengolahan gambar.');
      if (f.type === 'image/jpeg') { ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, u.w, u.h); }
      ctx.drawImage(bmp, 0, 0, u.w, u.h);
      const webp = await new Promise<Blob | null>((res) => c.toBlob(res, 'image/webp', 0.9));
      blob = webp && webp.type === 'image/webp' ? webp : (await new Promise<Blob | null>((res) => c.toBlob(res, 'image/jpeg', 0.88))) ?? f;
    }
    bmp.close();
  }
  if (blob.size > GAMBAR_MAKS_BYTE) throw new Error('Gambar masih lebih dari 3 MB setelah diperkecil. Gunakan gambar yang lebih kecil.');
  const pratinjau = await keDataUrl(blob);
  const ext = blob.type === 'image/webp' ? '.webp' : blob.type === 'image/jpeg' ? '.jpg' : '';
  return { base64: pratinjau.replace(/^data:[^;]*;base64,/, ''), mime: blob.type || f.type, nama: ext && !nama.toLowerCase().endsWith(ext) ? nama.replace(/\.[^.]+$/, '') + ext : nama, ukuran: blob.size, pratinjau };
}

/** Ambil berkas gambar dari event tempel (Ctrl+V tangkapan layar / gambar yang disalin). */
export function gambarDariClipboard(e: { clipboardData: DataTransfer | null }): File | null {
  const items = e.clipboardData?.items; if (!items) return null;
  for (let i = 0; i < items.length; i++) { const it = items[i]!; if (it.kind === 'file' && it.type.startsWith('image/')) { const f = it.getAsFile(); if (f) return new File([f], f.name && f.name !== 'image.png' ? f.name : `tempel-${Date.now()}.png`, { type: f.type }); } }
  return null;
}

/** Logo lembaga: sisi terpanjang maks 512 px, PNG (transparan tetap), fallback WEBP bila > 300 KB. */
export async function siapkanLogo(f: File): Promise<GambarSiap> {
  if (!['image/png', 'image/jpeg', 'image/webp'].includes(f.type)) throw new Error('Logo harus PNG, JPG, atau WEBP.');
  const bmp = await createImageBitmap(f);
  const u = ukuranBaru(bmp.width, bmp.height, 512);
  const c = document.createElement('canvas'); c.width = u.w; c.height = u.h;
  const ctx = c.getContext('2d'); if (!ctx) throw new Error('Browser tidak mendukung pengolahan gambar.');
  ctx.drawImage(bmp, 0, 0, u.w, u.h); bmp.close();
  const jadi = (mime: string, q?: number) => new Promise<Blob | null>((res) => c.toBlob(res, mime, q));
  let blob = await jadi('image/png');
  if (!blob || blob.size > 300 * 1024) blob = await jadi('image/webp', 0.9);
  if (!blob || blob.size > 300 * 1024) throw new Error('Logo masih lebih dari 300 KB setelah diperkecil. Gunakan logo yang lebih sederhana.');
  const pratinjau = await keDataUrl(blob);
  return { base64: pratinjau.replace(/^data:[^;]*;base64,/, ''), mime: blob.type, nama: blob.type === 'image/png' ? 'logo.png' : 'logo.webp', ukuran: blob.size, pratinjau };
}
