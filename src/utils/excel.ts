import { strToU8, zipSync } from 'fflate';

/**
 * Penulis .xlsx kecil (tanpa pustaka berat): teks disimpan sebagai inline string, baris pertama tebal dan dibekukan.
 * Cukup untuk ekspor/templat yang dibuka di Excel, Google Sheets, atau LibreOffice.
 */
export interface LembarXlsx { nama: string; baris: (string | number | null | undefined)[][]; lebar?: number[]; bekukanHeader?: boolean }

const KARAKTER_TERLARANG = /[\u0000-\u0008\u000B\u000C\u000E-\u001F￾￿]/g;
export const escXml = (v: string) => v.replace(KARAKTER_TERLARANG, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** Nama kolom Excel: 0 → A, 25 → Z, 26 → AA. */
export function kolomExcel(i: number): string {
  let s = '';
  let n = i + 1;
  while (n > 0) { const m = (n - 1) % 26; s = String.fromCharCode(65 + m) + s; n = Math.floor((n - 1) / 26); }
  return s;
}

/** Nama lembar sah untuk Excel (maks 31 karakter, tanpa : \ / ? * [ ]). */
export const namaLembar = (n: string) => (n.replace(/[:\\/?*[\]]/g, ' ').trim().slice(0, 31) || 'Lembar');

function xmlLembar(l: LembarXlsx): string {
  const baris = l.baris.map((r, i) => {
    const sel = r.map((v, j) => {
      if (v === null || v === undefined || v === '') return '';
      const ref = `${kolomExcel(j)}${i + 1}`;
      const gaya = i === 0 && l.bekukanHeader !== false ? ' s="1"' : ' s="2"';
      if (typeof v === 'number' && Number.isFinite(v)) return `<c r="${ref}"${gaya}><v>${v}</v></c>`;
      return `<c r="${ref}"${gaya} t="inlineStr"><is><t xml:space="preserve">${escXml(String(v))}</t></is></c>`;
    }).join('');
    return `<row r="${i + 1}">${sel}</row>`;
  }).join('');
  const cols = l.lebar?.length ? `<cols>${l.lebar.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('')}</cols>` : '';
  const beku = l.bekukanHeader !== false ? '<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>' : '';
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">${beku}${cols}<sheetData>${baris}</sheetData></worksheet>`;
}

/** Menyusun berkas .xlsx dari beberapa lembar. */
export function tulisXlsx(lembar: LembarXlsx[]): Blob {
  const ns = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
  const files: Record<string, Uint8Array> = {
    '[Content_Types].xml': strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${lembar.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}</Types>`),
    '_rels/.rels': strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${ns}/officeDocument" Target="xl/workbook.xml"/></Relationships>`),
    'xl/workbook.xml': strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="${ns}"><sheets>${lembar.map((l, i) => `<sheet name="${escXml(namaLembar(l.nama))}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets></workbook>`),
    'xl/_rels/workbook.xml.rels': strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${lembar.map((_, i) => `<Relationship Id="rId${i + 1}" Type="${ns}/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rId${lembar.length + 1}" Type="${ns}/styles" Target="styles.xml"/></Relationships>`),
    'xl/styles.xml': strToU8('<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFEDE9FE"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="3"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf></cellXfs></styleSheet>'),
  };
  lembar.forEach((l, i) => { files[`xl/worksheets/sheet${i + 1}.xml`] = strToU8(xmlLembar(l)); });
  const zip = zipSync(files, { level: 6 });
  return new Blob([zip.buffer.slice(zip.byteOffset, zip.byteOffset + zip.byteLength) as ArrayBuffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
}

/** Mengunduh Blob sebagai berkas. */
export function unduhBlob(blob: Blob, nama: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = nama; a.rel = 'noopener';
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

/** Membaca lembar pertama .xlsx menjadi larik baris teks. */
export async function bacaXlsx(f: File, namaLembar?: string): Promise<string[][]> {
  const { default: readXlsxFile } = await import('read-excel-file/browser');
  const lembar = await readXlsxFile(f);
  const pilih = (namaLembar ? lembar.find((l) => l.sheet.toLowerCase() === namaLembar.toLowerCase()) : lembar.find((l) => /soal/i.test(l.sheet))) ?? lembar.find((l) => !/^(petunjuk|daftar)/i.test(l.sheet)) ?? lembar[0];
  return (pilih?.data ?? []).map((r) => r.map((v) => (v === null || v === undefined ? '' : v instanceof Date ? v.toISOString().slice(0, 10) : String(v))));
}
