/** Membuka jendela cetak berisi HTML sederhana (lembar kosong untuk diisi manual). */
export const escHtml = (v: unknown) => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export function halamanCetak(judul: string, isi: string): string {
  return `<!DOCTYPE html><html lang="id"><head><meta charset="utf-8"><title>${escHtml(judul)}</title><style>
  @page{size:A4;margin:14mm}body{font-family:Arial,Helvetica,sans-serif;font-size:11pt;color:#111;margin:0}
  h1{font-size:15pt;margin:0 0 2px}p.sub{margin:0 0 10px;color:#444;font-size:10pt}
  table{border-collapse:collapse;width:100%;margin:8px 0}th,td{border:1px solid #555;padding:5px 6px;vertical-align:top}
  th{background:#eee;font-size:10pt}td.c{text-align:center;width:34px}.id td{border:none;padding:3px 0}.garis{border-bottom:1px solid #555;height:22px}
  .aspek td{background:#f4f4f4;font-weight:bold}.ttd{margin-top:24px;width:100%}.ttd td{border:none;text-align:center;height:70px;vertical-align:bottom}
  .ket{font-size:9.5pt;color:#333}@media print{button{display:none}}</style></head><body>${isi}
  <script>window.onload=function(){setTimeout(function(){window.print()},300)}</script></body></html>`;
}

/** true bila jendela berhasil dibuka. */
export function cetakHtml(judul: string, isi: string): boolean {
  const w = window.open('', '_blank');
  if (!w) return false;
  w.document.open(); w.document.write(halamanCetak(judul, isi)); w.document.close();
  return true;
}
