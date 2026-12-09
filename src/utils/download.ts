/** Mengubah base64 dari backend menjadi file yang diunduh browser. */
export function base64KeBlob(base64: string, mime: string): Blob {
  const bin = atob(base64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new Blob([bytes], { type: mime });
}

export function unduhBase64(base64: string, mime: string, nama: string): void {
  const url = URL.createObjectURL(base64KeBlob(base64, mime));
  const a = document.createElement('a');
  a.href = url;
  a.download = nama;
  a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  a.remove();
  // Beri waktu browser memulai unduhan sebelum URL dilepas.
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

/** Batas unggah lewat proxy Vercel (badan permintaan ±4,5 MB; base64 menambah ±33%). */
export const MAKS_UNGGAH_BYTE = 3 * 1024 * 1024;

/** Membaca berkas pilihan pengguna menjadi base64 (tanpa awalan data:). */
export function fileKeBase64(f: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result).replace(/^data:[^;]*;base64,/, ''));
    r.onerror = () => reject(new Error('Berkas tidak dapat dibaca.'));
    r.readAsDataURL(f);
  });
}

/** Validasi berkas unggahan (jenis dan ukuran). '' bila sah. */
export function cekBerkas(f: File | null, ext: string[] = ['jpg', 'jpeg', 'png', 'pdf']): string {
  if (!f) return '';
  const e = (f.name.split('.').pop() || '').toLowerCase();
  if (!ext.includes(e)) return `Jenis berkas harus ${ext.filter((x) => x !== 'jpeg').map((x) => x.toUpperCase()).join('/')}.`;
  if (f.size > MAKS_UNGGAH_BYTE) return 'Ukuran berkas maksimal 3 MB.';
  return '';
}
