import { useRef, useState } from 'react';
import { FileSpreadsheet, Upload } from 'lucide-react';
import { Button, StatusBadge } from '@/components/ui';
import { dialogClass, ErrorBox, useNativeDialog } from '@/components/shared/Dialogs';
import { ApiError, errorMessage } from '@/services/apiClient';
import { asm, idSoalKembar, type Mapel, type SoalDetail } from '@/services/assessmentService';
import {
  BULK_MAKS, IMPOR_MAKS, KOLOM, LEBAR_KOLOM, muatanKirim, PETUNJUK_IMPOR, rencanaImpor, sidikSoal, soalKeBaris, uraiLembar, type RencanaImpor,
} from '@/services/bankSoalExcel';
import { bacaXlsx, tulisXlsx, unduhBlob, type LembarXlsx } from '@/utils/excel';

const tgl = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Jakarta' }).replace(/-/g, '');
const lembarMapel = (mapel: Mapel[]): LembarXlsx => ({ nama: 'Daftar Mapel', lebar: [18, 14, 32, 10], baris: [['ID Mapel', 'Kode', 'Nama Mapel', 'Jenjang'], ...mapel.map((m) => [m.mapel_id, m.kode_mapel ?? '', m.nama_mapel, m.jenjang ?? ''])] });
const lembarPetunjuk: LembarXlsx = { nama: 'Petunjuk', lebar: [120], baris: PETUNJUK_IMPOR, bekukanHeader: true };
const pesanBelumPasang = (e: unknown) => (e instanceof ApiError && e.code === 'ACTION_NOT_FOUND' ? 'Fitur ekspor/impor butuh backend Batch 21a. Pasang paketnya lalu deploy versi baru.' : errorMessage(e));

/** Ekspor soal (sesuai filter halaman) ke .xlsx. */
export async function eksporBankSoal(f: Record<string, unknown>, mapel: Mapel[], namaMapel: (id: string) => string): Promise<string> {
  let d: { total: number; dibatasi: boolean; soal: SoalDetail[] };
  try { d = await asm.soal.ekspor(f); } catch (e) { throw new Error(pesanBelumPasang(e)); }
  if (!d.soal.length) throw new Error('Tidak ada soal yang bisa diekspor dengan filter ini. Pengajar hanya bisa mengekspor soal buatannya sendiri.');
  unduhBlob(tulisXlsx([{ nama: 'Soal', lebar: LEBAR_KOLOM, baris: [[...KOLOM], ...d.soal.map((s) => soalKeBaris(s, namaMapel))] }, lembarPetunjuk, lembarMapel(mapel)]), `bank-soal-${tgl()}.xlsx`);
  return `${d.soal.length} soal diekspor${d.dibatasi ? ` (dibatasi 1.000 dari ${d.total}; persempit filter untuk sisanya)` : ''}. Ubah di Excel/Google Sheets lalu impor kembali untuk revisi.`;
}

export function unduhTemplat(mapel: Mapel[]) {
  const contoh = ['', 'SD', '4', mapel[0]?.nama_mapel ?? 'Matematika', 'Pecahan', 'Pecahan senilai', 'PG', 'SEDANG', 'Manakah pecahan yang senilai dengan 1/2?', '2/4', '1/3', '3/5', '2/3', '', 'A', '1/2 = 2/4 karena pembilang dan penyebut dikali 2.', '', '', ''];
  unduhBlob(tulisXlsx([{ nama: 'Soal', lebar: LEBAR_KOLOM, baris: [[...KOLOM], contoh] }, lembarPetunjuk, lembarMapel(mapel)]), 'templat-impor-bank-soal.xlsx');
}

type Kembar = { baris: number; soal_id: string; b: RencanaImpor['baru'][number] };
type Hasil = { tersimpan: number; direvisi: number; versiBaru: number; gagal: { baris: number; alasan: string }[]; kembar: Kembar[] };
type HasilGanti = { diganti: number; versiBaru: number; tidakBerubah: number; gagal: { baris: number; alasan: string }[] };

export function ImporBankSoalDialog({ open, mapel, onClose, onSelesai }: { open: boolean; mapel: Mapel[]; onClose: () => void; onSelesai: (pesan: string) => Promise<void> }) {
  const [rencana, setRencana] = useState<RencanaImpor | null>(null);
  const [namaFile, setNamaFile] = useState('');
  const [galat, setGalat] = useState('');
  const [sibuk, setSibuk] = useState('');
  const [hasil, setHasil] = useState<Hasil | null>(null);
  const [ganti, setGanti] = useState<HasilGanti | null>(null);
  const [kembarDitangani, setKembarDitangani] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const tutup = () => { if (sibuk) return; setRencana(null); setNamaFile(''); setGalat(''); setHasil(null); setGanti(null); setKembarDitangani(false); onClose(); };
  const ref = useNativeDialog(open, tutup);

  async function pilih(f: File | undefined) {
    if (!f) return;
    setGalat(''); setRencana(null); setHasil(null); setGanti(null); setKembarDitangani(false); setNamaFile(f.name);
    if (!/\.xlsx$/i.test(f.name)) return setGalat('Pilih berkas Excel .xlsx (dari Excel: Simpan sebagai .xlsx; dari Google Sheets: File → Download → Microsoft Excel).');
    setSibuk('Membaca berkas…');
    try {
      const rows = await bacaXlsx(f);
      const u = uraiLembar(rows, mapel);
      if (u.galatUmum) return setGalat(u.galatUmum);
      if (!u.hasil.length) return setGalat('Tidak ada baris soal di berkas.');
      if (u.hasil.length > IMPOR_MAKS) return setGalat(`Maksimal ${IMPOR_MAKS} baris per impor (berkas berisi ${u.hasil.length}). Bagi menjadi beberapa berkas.`);
      setSibuk('Mencocokkan dengan bank soal…');
      let bank: SoalDetail[] = [];
      if (u.hasil.some((b) => b.soal_id)) {
        try { bank = (await asm.soal.ekspor({ termasuk_arsip: true })).soal; } catch (e) { return setGalat(pesanBelumPasang(e)); }
      }
      setRencana(rencanaImpor(u.hasil, bank));
    } catch (e) {
      setGalat(e instanceof Error && /zip|xlsx|sheet/i.test(e.message) ? 'Berkas tidak bisa dibaca sebagai Excel .xlsx.' : errorMessage(e));
    } finally { setSibuk(''); }
  }

  async function proses() {
    if (!rencana) return;
    const h: Hasil = { tersimpan: 0, direvisi: 0, versiBaru: 0, gagal: [], kembar: [] };
    try {
      for (let i = 0; i < rencana.baru.length; i += BULK_MAKS) {
        const potong = rencana.baru.slice(i, i + BULK_MAKS);
        setSibuk(`Menyimpan soal baru ${Math.min(i + BULK_MAKS, rencana.baru.length)}/${rencana.baru.length}…`);
        try {
          const r = await asm.soal.createBulk(potong.map((b) => muatanKirim(b.data!)));
          h.tersimpan += r.tersimpan.length;
          r.ditolak.forEach((x) => {
            const b = potong[x.no - 1], id = idSoalKembar(x);
            if (b && id) h.kembar.push({ baris: b.baris, soal_id: id, b });
            else h.gagal.push({ baris: b?.baris ?? 0, alasan: x.alasan });
          });
        } catch (e) { potong.forEach((b) => h.gagal.push({ baris: b.baris, alasan: errorMessage(e) })); }
      }
      for (let i = 0; i < rencana.revisi.length; i++) {
        const { b, lama } = rencana.revisi[i]!;
        setSibuk(`Merevisi soal ${i + 1}/${rencana.revisi.length}…`);
        try {
          const r = await asm.soal.update(b.soal_id, muatanKirim(b.data!, lama));
          h.direvisi++; if (r?.versi_baru) h.versiBaru++;
        } catch (e) { h.gagal.push({ baris: b.baris, alasan: errorMessage(e) }); }
      }
    } finally { setSibuk(''); }
    setHasil(h); setRencana(null);
    await onSelesai(`Impor selesai: ${h.tersimpan} soal baru (draf), ${h.direvisi} soal direvisi${h.versiBaru ? ` (${h.versiBaru} menjadi versi baru karena sudah terbit)` : ''}${h.kembar.length ? `, ${h.kembar.length} soal sama persis dengan soal yang sudah ada` : ''}${h.gagal.length ? `, ${h.gagal.length} baris gagal` : ''}.`);
  }

  /** Soal kembar: ganti data soal lama dengan data dari Excel (kunci, pembahasan, materi, dll.). */
  async function gantiKembar() {
    if (!hasil) return;
    const g: HasilGanti = { diganti: 0, versiBaru: 0, tidakBerubah: 0, gagal: [] };
    try {
      for (let i = 0; i < hasil.kembar.length; i++) {
        const k = hasil.kembar[i]!;
        setSibuk(`Mengganti data soal ${i + 1}/${hasil.kembar.length}…`);
        try {
          const lama = await asm.soal.get(k.soal_id);
          if (sidikSoal(k.b.data!) === sidikSoal(lama)) { g.tidakBerubah++; continue; }
          const r = await asm.soal.update(k.soal_id, muatanKirim(k.b.data!, lama));
          g.diganti++; if (r?.versi_baru) g.versiBaru++;
        } catch (e) { g.gagal.push({ baris: k.baris, alasan: errorMessage(e) }); }
      }
    } finally { setSibuk(''); }
    setGanti(g); setKembarDitangani(true);
    await onSelesai(`Ganti data: ${g.diganti} soal diganti${g.versiBaru ? ` (${g.versiBaru} menjadi versi baru karena sudah terbit)` : ''}${g.tidakBerubah ? `, ${g.tidakBerubah} sudah sama persis (dilewati)` : ''}${g.gagal.length ? `, ${g.gagal.length} gagal` : ''}.`);
  }

  const jml = rencana ? rencana.baru.length + rencana.revisi.length : 0;
  return (
    <dialog ref={ref} aria-label="Impor bank soal dari Excel" className={dialogClass.replace('560px', '720px')}>
      {open && (
        <div className="flex max-h-[calc(100vh-24px)] flex-col">
          <header className="flex items-start justify-between gap-3 border-b border-line px-6 py-4">
            <div><h2 className="text-lg font-bold">Impor bank soal dari Excel</h2><p className="text-sm text-ink-muted">Tambah soal baru sekaligus, atau revisi soal hasil ekspor.</p></div>
            <Button variant="ghost" size="sm" onClick={tutup} disabled={!!sibuk}>Tutup</Button>
          </header>
          <div className="flex flex-col gap-4 overflow-y-auto px-6 py-5">
            <ol className="list-decimal pl-5 text-[14px] leading-relaxed">
              <li>Untuk soal baru: <button type="button" className="font-semibold text-primary underline" onClick={() => unduhTemplat(mapel)}>unduh templat</button>, isi satu soal per baris.</li>
              <li>Untuk revisi: klik <b>Ekspor Excel</b> di halaman Bank Soal, ubah isinya, jangan ubah kolom ID Soal.</li>
              <li>Pilih berkas .xlsx di bawah, periksa ringkasannya, lalu klik Proses impor.</li>
            </ol>
            <div className="flex flex-wrap items-center gap-3">
              <Button variant="secondary" onClick={() => input.current?.click()} disabled={!!sibuk}><FileSpreadsheet className="h-4 w-4" aria-hidden="true" /> Pilih berkas .xlsx</Button>
              {namaFile && <span className="text-sm text-ink-muted">{namaFile}</span>}
              <input ref={input} type="file" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" className="hidden" aria-label="Berkas Excel bank soal" onChange={(e) => { void pilih(e.target.files?.[0]); e.target.value = ''; }} />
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
                {rencana.revisi.some((r) => r.lama.status_soal === 'PUBLISHED') && <p className="text-[13px] text-ink-muted">{rencana.revisi.filter((r) => r.lama.status_soal === 'PUBLISHED').length} soal yang direvisi sudah terbit: perubahan disimpan sebagai versi baru (draf) dan versi lama tetap dipakai sampai versi baru diterbitkan.</p>}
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
                <span>{hasil.tersimpan} soal baru tersimpan sebagai draf · {hasil.direvisi} soal direvisi{hasil.versiBaru ? ` (${hasil.versiBaru} versi baru)` : ''}</span>
                {!!hasil.gagal.length && <ul className="mt-1 list-disc pl-5 text-danger">{hasil.gagal.map((g, i) => <li key={i}>Baris {g.baris}: {g.alasan}</li>)}</ul>}
              </div>
            )}
            {hasil && !!hasil.kembar.length && !kembarDitangani && (
              <div role="alert" className="flex flex-col gap-2 rounded-input border border-warning/40 bg-warning-bg p-3 text-[13px]">
                <b className="text-[14px]">{hasil.kembar.length} soal sama persis dengan soal yang sudah ada di bank</b>
                <span>Pertanyaan dan pilihan jawabannya sama, jadi tidak disimpan sebagai soal baru. Ganti data soal lama dengan data dari Excel (kunci jawaban, pembahasan, materi, kesulitan, gambar)?</span>
                <ul className="max-h-40 list-disc overflow-y-auto pl-5">{hasil.kembar.map((k) => <li key={k.baris}>Baris {k.baris} = soal {k.soal_id}</li>)}</ul>
                <span className="text-ink-muted">Soal yang sudah terbit akan dibuat versi baru (draf); versi lama tetap dipakai sampai versi baru diterbitkan. Soal milik pengajar lain hanya bisa diganti oleh admin.</span>
                <div className="flex flex-wrap gap-2">
                  <Button size="sm" onClick={() => void gantiKembar()} disabled={!!sibuk}>Ganti data lama ({hasil.kembar.length})</Button>
                  <Button size="sm" variant="secondary" onClick={() => setKembarDitangani(true)} disabled={!!sibuk}>Biarkan data lama</Button>
                </div>
              </div>
            )}
            {ganti && (
              <div role="status" className="flex flex-col gap-1 rounded-input bg-success-bg p-3 text-sm text-success">
                <b>Ganti data selesai</b>
                <span>{ganti.diganti} soal diganti{ganti.versiBaru ? ` (${ganti.versiBaru} versi baru)` : ''}{ganti.tidakBerubah ? ` · ${ganti.tidakBerubah} sudah sama persis, dilewati` : ''}</span>
                {!!ganti.gagal.length && <ul className="mt-1 list-disc pl-5 text-danger">{ganti.gagal.map((g, i) => <li key={i}>Baris {g.baris}: {g.alasan}</li>)}</ul>}
              </div>
            )}
          </div>
        </div>
      )}
    </dialog>
  );
}

