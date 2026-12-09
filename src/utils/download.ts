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
