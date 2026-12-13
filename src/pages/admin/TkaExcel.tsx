import { useRef, useState } from 'react';
import { FileSpreadsheet, Upload } from 'lucide-react';
import { Button, StatusBadge } from '@/components/ui';
import { dialogClass, ErrorBox, useNativeDialog } from '@/components/shared/Dialogs';
import { ApiError, call, errorMessage } from '@/services/apiClient';
import {
  CREATE_TKA_MAKS, IMPOR_TKA_MAKS, KOLOM_TKA, LEBAR_KOLOM_TKA, PETUNJUK_IMPOR_TKA, muatanTka, rencanaImporTka, soalTkaKeBaris, uraiLembarTka,
  type RencanaTka, type SoalTkaEkspor,
} from '@/services/tkaExcel';
import { bacaXlsx, tulisXlsx, unduhBlob, type LembarXlsx } from '@/utils/excel';
import { nama, type RefTka } from './TkaFormulir';

/**
 * Ekspor/impor Excel Bank Soal TKA (Batch 20d).
 * Ekspor butuh rute tka.questions.export; impor memakai tka.questions.create & tka.questions.update yang sudah ada.
 */
type Ekspor = { total: number; dibatasi: boolean; soal: SoalTkaEkspor[] };
const tgl = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Jakarta' }).replace(/-/g, '');
const pesanBelumPasang = (e: unknown) => (e instanceof ApiError && e.code === 'ACTION_NOT_FOUND' ? 'Fitur ekspor/impor TKA butuh backend Batch 20d. Pasang paketnya lalu deploy versi baru.' : errorMessage(e));
const ekspor = (f: Record<string, unknown>) => call<Ekspor>('tka.questions.export', f);

function lembarRef(ref: RefTka | undefined): LembarXlsx[] {
  const kisi = (ref?.kisi ?? []).filter((k) => k.aktif);
  const bentuk = (id: string) => String((ref?.bentuk ?? []).find((b) => b.id === id)?.kode_bentuk ?? '');
  return [
    { nama: 'Petunjuk', lebar: [130], baris: PETUNJUK_IMPOR_TKA, bekukanHeader: true },
    { nama: 'Daftar Kisi-kisi', lebar: [18, 14, 12, 22, 14, 60], baris: [['ID Kisi-kisi', 'Kode', 'Jenjang', 'Mapel', 'Bentuk', 'Kisi-kisi'],
      ...kisi.map((k) => [k.id, String(k.kode_kisi ?? ''), nama(ref?.jenjang, String(k.jenjang_id ?? '')), nama(ref?.mapel, String(k.mapel_id ?? '')), bentuk(String(k.bentuk_soal_id ?? '')), k.label])] },
    { nama: 'Daftar Stimulus', lebar: [18, 22, 60], baris: [['ID Stimulus', 'Mapel', 'Judul'],
      ...(ref?.stimulus ?? []).filter((s) => s.aktif).map((s) => [s.id, nama(ref?.mapel, String(s.mapel_id ?? '')), s.label])] },
  ];
}

export async function eksporBankTka(f: Record<string, unknown>, ref: RefTka | undefined): Promise<string> {
  let d: Ekspor;
  try { d = await ekspor(f); } catch (e) { throw new Error(pesanBelumPasang(e)); }
  if (!d.soal.length) throw new Error('Tidak ada soal TKA yang bisa diekspor dengan filter ini. Pengajar hanya bisa mengekspor soal buatannya sendiri.');
  unduhBlob(tulisXlsx([{ nama: 'Soal', lebar: LEBAR_KOLOM_TKA, baris: [[...KOLOM_TKA], ...d.soal.map((s) => soalTkaKeBaris(s, ref))] }, ...lembarRef(ref)]), `bank-soal-tka-${tgl()}.xlsx`);
  return `${d.soal.length} soal TKA diekspor${d.dibatasi ? ` (dibatasi 1.000 dari ${d.total}; persempit filter untuk sisanya)` : ''}. Ubah di Excel/Google Sheets lalu impor kembali untuk revisi.`;
}

export function unduhTemplatTka(ref: RefTka | undefined) {
  const kisi = (ref?.kisi ?? []).find((k) => k.aktif);
  const contoh = ['', '', '', kisi?.id ?? 'ID dari lembar Daftar Kisi-kisi', '', '', 'SEDANG', '', 'Belanja Bu Ani', 'Bu Ani membeli 3 buku seharga Rp4.500 per buku. Berapa total belanjanya?',
    'Rp12.500', 'Rp13.500', 'Rp14.500', 'Rp15.000', '', '', '', '', '', '', 'B', '3 × Rp4.500 = Rp13.500, jadi total belanja Bu Ani Rp13.500.'];
  unduhBlob(tulisXlsx([{ nama: 'Soal', lebar: LEBAR_KOLOM_TKA, baris: [[...KOLOM_TKA], contoh] }, ...lembarRef(ref)]), 'templat-impor-soal-tka.xlsx');
}

type Hasil = { tersimpan: number; lolos: number; direvisi: number; gagal: { baris: number; alasan: string }[] };
type HasilCreate = { hasil: { index: number; ok: boolean; pesan?: string; status_soal?: string }[]; tersimpan: number; lolos_validasi: number };

export function ImporBankTkaDialog({ open, refTka, onClose, onSelesai }: { open: boolean; refTka: RefTka | undefined; onClose: () => void; onSelesai: (pesan: string) => Promise<void> }) {
  const [rencana, setRencana] = useState<RencanaTka | null>(null);
  const [namaFile, setNamaFile] = useState('');
  const [galat, setGalat] = useState('');
  const [sibuk, setSibuk] = useState('');
  const [hasil, setHasil] = useState<Hasil | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const tutup = () => { if (sibuk) return; setRencana(null); setNamaFile(''); setGalat(''); setHasil(null); onClose(); };
  const dlg = useNativeDialog(open, tutup);

  async function pilih(f: File | undefined) {
    if (!f) return;
    setGalat(''); setRencana(null); setHasil(null); setNamaFile(f.name);
    if (!/\.xlsx$/i.test(f.name)) return setGalat('Pilih berkas Excel .xlsx (dari Excel: Simpan sebagai .xlsx; dari Google Sheets: File → Download → Microsoft Excel).');
    if (!refTka) return setGalat('Referensi TKA (kisi-kisi) belum termuat. Tutup lalu coba lagi.');
    setSibuk('Membaca berkas…');
    try {
      const u = uraiLembarTka(await bacaXlsx(f), refTka);
      if (u.galatUmum) return setGalat(u.galatUmum);
      if (!u.hasil.length) return setGalat('Tidak ada baris soal di berkas.');
      if (u.hasil.length > IMPOR_TKA_MAKS) return setGalat(`Maksimal ${IMPOR_TKA_MAKS} baris per impor (berkas berisi ${u.hasil.length}). Bagi menjadi beberapa berkas.`);
      let bank: SoalTkaEkspor[] = [];
      if (u.hasil.some((b) => b.soal_id)) {
        setSibuk('Mencocokkan dengan bank soal TKA…');
        try { bank = (await ekspor({ termasuk_arsip: true })).soal; } catch (e) { return setGalat(pesanBelumPasang(e)); }
      }
      setRencana(rencanaImporTka(u.hasil, bank));
    } catch (e) {
      setGalat(e instanceof Error && /zip|xlsx|sheet/i.test(e.message) ? 'Berkas tidak bisa dibaca sebagai Excel .xlsx.' : errorMessage(e));
    } finally { setSibuk(''); }
  }

  async function proses() {
    if (!rencana) return;
    const h: Hasil = { tersimpan: 0, lolos: 0, direvisi: 0, gagal: [] };
    try {
      for (let i = 0; i < rencana.baru.length; i += CREATE_TKA_MAKS) {
        const potong = rencana.baru.slice(i, i + CREATE_TKA_MAKS);
        setSibuk(`Menyimpan soal baru ${Math.min(i + CREATE_TKA_MAKS, rencana.baru.length)}/${rencana.baru.length}…`);
        try {
          const r = await call<HasilCreate>('tka.questions.create', { soal: potong.map((b) => muatanTka(b.data!)) });
          h.tersimpan += r.tersimpan; h.lolos += r.lolos_validasi;
          r.hasil.filter((x) => !x.ok).forEach((x) => h.gagal.push({ baris: potong[x.index]?.baris ?? 0, alasan: x.pesan || 'Ditolak backend.' }));
        } catch (e) { potong.forEach((b) => h.gagal.push({ baris: b.baris, alasan: errorMessage(e) })); }
      }
      for (let i = 0; i < rencana.revisi.length; i++) {
        const { b, lama } = rencana.revisi[i]!;
        setSibuk(`Merevisi soal ${i + 1}/${rencana.revisi.length}…`);
        try { await call('tka.questions.update', { id: b.soal_id, data: muatanTka(b.data!, lama) }); h.direvisi++; }
        catch (e) { h.gagal.push({ baris: b.baris, alasan: errorMessage(e) }); }
      }
    } finally { setSibuk(''); }
    setHasil(h); setRencana(null);
    await onSelesai(`Impor TKA selesai: ${h.tersimpan} soal baru (${h.lolos} lolos validasi otomatis), ${h.direvisi} soal direvisi${h.gagal.length ? `, ${h.gagal.length} baris gagal` : ''}.`);
  }

  const jml = rencana ? rencana.baru.length + rencana.revisi.length : 0;
  return (
    <dialog ref={dlg} aria-label="Impor soal TKA dari Excel" className={dialogClass.replace('560px', '720px')}>
      {open && (
        <div className="flex max-h-[calc(100vh-24px)] flex-col">
          <header className="flex items-start justify-between gap-3 border-b border-line px-6 py-4">
            <div><h2 className="text-lg font-bold">Impor soal TKA dari Excel</h2><p className="text-sm text-ink-muted">Tambah soal baru sekaligus, atau revisi soal hasil ekspor.</p></div>
            <Button variant="ghost" size="sm" onClick={tutup} disabled={!!sibuk}>Tutup</Button>
          </header>
          <div className="flex flex-col gap-4 overflow-y-auto px-6 py-5">
            <ol className="list-decimal pl-5 text-[14px] leading-relaxed">
              <li>Untuk soal baru: <button type="button" className="font-semibold text-primary underline" onClick={() => unduhTemplatTka(refTka)}>unduh templat</button>, isi satu soal per baris. ID kisi-kisi ada di lembar Daftar Kisi-kisi.</li>
              <li>Untuk revisi: klik <b>Ekspor Excel</b>, ubah isinya, jangan ubah kolom ID Soal. Hanya soal Draf, Divalidasi, atau Ditolak yang bisa direvisi.</li>
              <li>Pilih berkas .xlsx di bawah, periksa ringkasannya, lalu klik Proses impor.</li>
            </ol>
            <div className="flex flex-wrap items-center gap-3">
              <Button variant="secondary" onClick={() => input.current?.click()} disabled={!!sibuk}><FileSpreadsheet className="h-4 w-4" aria-hidden="true" /> Pilih berkas .xlsx</Button>
              {namaFile && <span className="text-sm text-ink-muted">{namaFile}</span>}
              <input ref={input} type="file" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" className="hidden" aria-label="Berkas Excel soal TKA" onChange={(e) => { void pilih(e.target.files?.[0]); e.target.value = ''; }} />
            </div>
            {sibuk && <p role="status" className="rounded-input bg-info-bg px-3 py-2 text-sm font-semibold text-info">{sibuk}</p>}
            {galat && <ErrorBox message={galat} />}
            {rencana && (
              <>
                <div className="flex flex-wrap gap-2">
                  <StatusBadge tone="info">{rencana.baru.length} soal baru</StatusBadge>
                  <StatusBadge tone="warning">{rencana.revisi.length} revisi</StatusBadge>
                  <StatusBadge tone="neutral">{rencana.sama.length} tidak berubah (dilewati)</StatusBadge>
                  <StatusBadge tone={rencana.galat.length ? 'danger' : 'success'}>{rencana.galat.length} baris bermasalah</StatusBadge>
                </div>
                {!!rencana.galat.length && (
                  <div className="rounded-input border border-danger/30 bg-danger-bg p-3 text-[13px]">
                    <b>Baris bermasalah (tidak diimpor):</b>
                    <ul className="mt-1 max-h-48 list-disc overflow-y-auto pl-5">{rencana.galat.map((g) => <li key={g.baris}>Baris {g.baris}{g.soal_id ? ` (${g.soal_id})` : ''}: {g.galat}</li>)}</ul>
                  </div>
                )}
                <Button onClick={() => void proses()} disabled={!jml || !!sibuk} className="self-start"><Upload className="h-4 w-4" aria-hidden="true" /> Proses impor ({jml} soal)</Button>
              </>
            )}
            {hasil && (
              <div role="status" className="flex flex-col gap-1 rounded-input bg-success-bg p-3 text-sm text-success">
                <b>Impor selesai</b>
                <span>{hasil.tersimpan} soal baru tersimpan ({hasil.lolos} lolos validasi otomatis) · {hasil.direvisi} soal direvisi</span>
                {!!hasil.gagal.length && <ul className="mt-1 list-disc pl-5 text-danger">{hasil.gagal.map((g, i) => <li key={i}>Baris {g.baris}: {g.alasan}</li>)}</ul>}
              </div>
            )}
          </div>
        </div>
      )}
    </dialog>
  );
}
