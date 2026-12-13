import { useRef, useState } from 'react';
import { Download, FileSpreadsheet, FileUp, Upload } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { Button, Card, StatusBadge } from '@/components/ui';
import { dialogClass, ErrorBox, useNativeDialog } from '@/components/shared/Dialogs';
import { ApiError, errorMessage } from '@/services/apiClient';
import {
  ENTITAS, imporMaster, kepala, keBaris, muatRef, uraiMaster, URUTAN_IMPOR, type Entitas, type HasilImpor, type JenisRef, type Rencana,
} from '@/services/masterExcel';
import { bacaXlsx, namaLembar, tulisXlsx, unduhBlob, type LembarXlsx } from '@/utils/excel';
import { ImporSiswaOrtuDialog, KartuSiswaOrtu } from './SiswaOrtuImport';

/** Ekspor & Impor Data Master (Batch 23b). Menu: Data Master → Ekspor & Impor Data. */
const tgl = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Jakarta' }).replace(/-/g, '');
const lebar = (e: Entitas) => kepala(e).map((h) => Math.min(40, Math.max(12, h.length + 2)));
const refDipakai = (e: Entitas) => e.kolom.map((k) => k.ref).filter(Boolean) as JenisRef[];
const petunjuk = (e: Entitas): LembarXlsx => ({ nama: 'Petunjuk', lebar: [110], baris: [
  [`Petunjuk impor ${e.judul} – RUBEFA`],
  ['1. Satu baris = satu data. Jangan ubah baris judul.'],
  ['2. Kolom ID: KOSONGKAN untuk data baru. Biarkan terisi (dari hasil ekspor) untuk mengubah data itu. Baris yang tidak berubah dilewati.'],
  ['3. Kolom bertanda (info) dan kolom Status/Kode hanya informasi; isinya diabaikan saat impor.'],
  ['4. Kolom referensi (Program, Pengajar, Kelas, Siswa, Orang Tua) boleh diisi kode, ID, atau nama persis.'],
  ['5. Tanggal: YYYY-MM-DD atau DD/MM/YYYY. Jam: HH:MM. Ya/Tidak: YA atau TIDAK.'],
  ['6. Menonaktifkan data tidak bisa lewat impor; gunakan tombol Nonaktifkan di aplikasi.'],
  [`7. ${URUTAN_IMPOR}`],
  ...(e.catatan ? [[`8. ${e.catatan}`]] : []),
  ['Kolom wajib untuk data baru: ' + e.kolom.filter((k) => k.wajib).map((k) => k.label).join(', ')],
] });

async function ekspor(e: Entitas, templat: boolean): Promise<string> {
  const rows = templat ? [] : await e.list();
  const peta = templat ? {} : await muatRef(refDipakai(e));
  unduhBlob(tulisXlsx([{ nama: e.judul, lebar: lebar(e), baris: [kepala(e), ...rows.map((r) => keBaris(e, r, peta))] }, petunjuk(e)]), `${templat ? 'templat' : 'data'}-${e.kunci.replace(/_/g, '-')}-${tgl()}.xlsx`);
  return templat ? `Templat ${e.judul} diunduh.` : `${rows.length} data ${e.judul} diekspor.`;
}

export function MasterExcelPage() {
  const { can } = useAuth();
  const [pesan, setPesan] = useState<{ ok?: boolean; teks: string }>({ teks: '' });
  const [sibuk, setSibuk] = useState('');
  const [impor, setImpor] = useState<Entitas | null>(null);
  const [imporSO, setImporSO] = useState(false);
  const daftar = ENTITAS.filter((e) => can(e.menu));

  async function jalan(e: Entitas, templat: boolean) {
    setSibuk(e.kunci + (templat ? ':t' : ':e')); setPesan({ teks: '' });
    try { setPesan({ ok: true, teks: await ekspor(e, templat) }); } catch (x) { setPesan({ teks: errorMessage(x) }); } finally { setSibuk(''); }
  }

  return (
    <div className="flex flex-col gap-5">
      <div><h1 className="text-2xl font-extrabold">Ekspor & Impor Data</h1><p className="text-sm text-ink-muted">Unduh data master ke Excel, perbaiki atau tambah data di Excel/Google Sheets, lalu impor kembali.</p></div>
      {pesan.teks && (pesan.ok ? <div role="status" className="rounded-card bg-success-bg px-4 py-3 text-sm font-semibold text-success">{pesan.teks}</div> : <ErrorBox message={pesan.teks} />)}
      <p className="rounded-card bg-info-bg px-4 py-3 text-sm text-info">{URUTAN_IMPOR} Untuk data siswa baru, paling mudah pakai <b>Siswa & Orang Tua (sekaligus)</b>.</p>
      <div className="grid gap-3 min-[700px]:grid-cols-2 xl:grid-cols-3">
        {can('SISWA', 'tambah') && can('ORANG_TUA', 'tambah') && <KartuSiswaOrtu onImpor={() => setImporSO(true)} />}
        {daftar.map((e) => {
          const bolehImpor = can(e.menu, 'tambah') || can(e.menu, 'ubah');
          return (
            <Card key={e.kunci} className="flex flex-col gap-3 p-4">
              <div className="flex items-center gap-2"><FileSpreadsheet className="h-5 w-5 text-primary" aria-hidden="true" /><h2 className="font-bold">{e.judul}</h2></div>
              {e.catatan && <p className="text-xs text-ink-muted">{e.catatan}</p>}
              <div className="mt-auto flex flex-wrap gap-2">
                <Button variant="secondary" size="sm" onClick={() => void jalan(e, false)} disabled={!!sibuk} aria-label={`Ekspor ${e.judul}`}><Download className="h-4 w-4" aria-hidden="true" /> {sibuk === e.kunci + ':e' ? 'Menyiapkan…' : 'Ekspor'}</Button>
                {bolehImpor && <Button variant="secondary" size="sm" onClick={() => setImpor(e)} aria-label={`Impor ${e.judul}`}><FileUp className="h-4 w-4" aria-hidden="true" /> Impor</Button>}
                {bolehImpor && <Button variant="ghost" size="sm" onClick={() => void jalan(e, true)} disabled={!!sibuk} aria-label={`Templat ${e.judul}`}>Templat</Button>}
              </div>
            </Card>
          );
        })}
      </div>
      {impor && <ImporMasterDialog e={impor} onClose={() => setImpor(null)} />}
      {imporSO && <ImporSiswaOrtuDialog onClose={() => setImporSO(false)} />}
    </div>
  );
}

function ImporMasterDialog({ e, onClose }: { e: Entitas; onClose: () => void }) {
  const [rencana, setRencana] = useState<Rencana | null>(null);
  const [namaFile, setNamaFile] = useState('');
  const [galat, setGalat] = useState('');
  const [sibuk, setSibuk] = useState('');
  const [hasil, setHasil] = useState<{ baru: number; ubah: number; gagal: HasilImpor['gagal'] } | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const tutup = () => { if (!sibuk) onClose(); };
  const ref = useNativeDialog(true, tutup);

  async function pilih(f?: File) {
    if (!f) return;
    setGalat(''); setRencana(null); setHasil(null); setNamaFile(f.name);
    if (!/\.xlsx$/i.test(f.name)) return setGalat('Pilih berkas Excel .xlsx (dari Google Sheets: File → Download → Microsoft Excel).');
    setSibuk('Membaca berkas dan mencocokkan data…');
    try {
      const [rows, ada, peta] = await Promise.all([bacaXlsx(f, namaLembar(e.judul)), e.list(), muatRef(refDipakai(e))]);
      const u = uraiMaster(e, rows, ada, peta);
      if (u.galatUmum) return setGalat(u.galatUmum);
      const r = u.rencana!;
      if (r.baru.length + r.ubah.length + r.sama.length + r.galat.length > 1000) return setGalat('Maksimal 1.000 baris per impor. Bagi menjadi beberapa berkas.');
      setRencana(r);
    } catch (x) { setGalat(x instanceof Error && /zip|xlsx|sheet/i.test(x.message) ? 'Berkas tidak bisa dibaca sebagai Excel .xlsx.' : errorMessage(x)); }
    finally { setSibuk(''); }
  }

  async function proses() {
    if (!rencana) return;
    const semua = [...rencana.baru, ...rencana.ubah];
    const h = { baru: 0, ubah: 0, gagal: [] as HasilImpor['gagal'] };
    try {
      for (let i = 0; i < semua.length; i += 50) {
        const potong = semua.slice(i, i + 50);
        setSibuk(`Menyimpan ${Math.min(i + 50, semua.length)}/${semua.length}…`);
        try {
          const r = await imporMaster(e.kunci, potong);
          r.berhasil.forEach((b) => { if (b.mode === 'UBAH') h.ubah++; else h.baru++; });
          h.gagal.push(...r.gagal);
          if (r.gagal.some((g) => g.alasan.startsWith('Dihentikan'))) break;
        } catch (x) {
          const m = x instanceof ApiError && x.code === 'ACTION_NOT_FOUND' ? 'Fitur impor butuh backend Batch 23b. Pasang paketnya lalu deploy versi baru.' : errorMessage(x);
          potong.forEach((b) => h.gagal.push({ no: b.no, alasan: m }));
          if (x instanceof ApiError && x.code === 'ACTION_NOT_FOUND') break;
        }
      }
    } finally { setSibuk(''); }
    setHasil(h); setRencana(null);
  }

  const jml = rencana ? rencana.baru.length + rencana.ubah.length : 0;
  return (
    <dialog ref={ref} aria-label={`Impor ${e.judul}`} className={dialogClass.replace('560px', '720px')}>
      <div className="flex max-h-[calc(100vh-24px)] flex-col">
        <header className="flex items-start justify-between gap-3 border-b border-line px-6 py-4">
          <div><h2 className="text-lg font-bold">Impor {e.judul}</h2><p className="text-sm text-ink-muted">ID kosong = data baru; ID terisi = ubah data itu.</p></div>
          <Button variant="ghost" size="sm" onClick={tutup} disabled={!!sibuk}>Tutup</Button>
        </header>
        <div className="flex flex-col gap-4 overflow-y-auto px-6 py-5">
          <div className="flex flex-wrap items-center gap-3">
            <Button variant="secondary" onClick={() => input.current?.click()} disabled={!!sibuk}><FileSpreadsheet className="h-4 w-4" aria-hidden="true" /> Pilih berkas .xlsx</Button>
            {namaFile && <span className="text-sm text-ink-muted">{namaFile}</span>}
            <input ref={input} type="file" accept=".xlsx" className="hidden" aria-label={`Berkas Excel ${e.judul}`} onChange={(x) => { void pilih(x.target.files?.[0]); x.target.value = ''; }} />
          </div>
          {sibuk && <p role="status" className="rounded-input bg-info-bg px-3 py-2 text-sm font-semibold text-info">{sibuk}</p>}
          {galat && <ErrorBox message={galat} />}
          {rencana && (
            <>
              <div className="flex flex-wrap gap-2">
                <StatusBadge tone="info">{rencana.baru.length} data baru</StatusBadge>
                <StatusBadge tone="warning">{rencana.ubah.length} diubah</StatusBadge>
                <StatusBadge tone="neutral">{rencana.sama.length} tidak berubah (dilewati)</StatusBadge>
                <StatusBadge tone={rencana.galat.length ? 'danger' : 'success'}>{rencana.galat.length} baris bermasalah</StatusBadge>
              </div>
              {!!rencana.ubah.length && (
                <details className="text-[13px]"><summary className="cursor-pointer font-semibold">Lihat perubahan</summary>
                  <ul className="mt-1 max-h-40 list-disc overflow-y-auto pl-5">{rencana.ubah.map((u) => <li key={u.no}>Baris {u.no} ({u.id}): {Object.keys(u.data).join(', ')}</li>)}</ul></details>
              )}
              {!!rencana.galat.length && (
                <div className="rounded-input border border-danger/30 bg-danger-bg p-3 text-[13px]"><b>Baris bermasalah (tidak diimpor):</b>
                  <ul className="mt-1 max-h-48 list-disc overflow-y-auto pl-5">{rencana.galat.map((g) => <li key={g.no}>Baris {g.no}: {g.galat}</li>)}</ul></div>
              )}
              <Button onClick={() => void proses()} disabled={!jml || !!sibuk} className="self-start"><Upload className="h-4 w-4" aria-hidden="true" /> Proses impor ({jml} baris)</Button>
            </>
          )}
          {hasil && (
            <div role="status" className="flex flex-col gap-1 rounded-input bg-success-bg p-3 text-sm text-success">
              <b>Impor selesai</b><span>{hasil.baru} data baru · {hasil.ubah} data diubah{hasil.gagal.length ? ` · ${hasil.gagal.length} gagal` : ''}</span>
              {!!hasil.gagal.length && <ul className="mt-1 max-h-48 list-disc overflow-y-auto pl-5 text-danger">{hasil.gagal.map((g, i) => <li key={i}>Baris {g.no}: {g.alasan}</li>)}</ul>}
            </div>
          )}
        </div>
      </div>
    </dialog>
  );
}
