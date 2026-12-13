import { useRef, useState } from 'react';
import { FileSpreadsheet, Upload, Users } from 'lucide-react';
import { Button, Card, StatusBadge } from '@/components/ui';
import { dialogClass, ErrorBox, useNativeDialog } from '@/components/shared/Dialogs';
import { ApiError, errorMessage } from '@/services/apiClient';
import { entitas, imporMaster, type BarisImpor, type HasilImpor } from '@/services/masterExcel';
import { IMPOR_SO_MAKS, KOLOM_SO, LEBAR_SO, PETUNJUK_SO, rencanaSiswaOrtu, uraiSiswaOrtu, type RencanaSO } from '@/services/siswaOrtuExcel';
import { bacaXlsx, tulisXlsx, unduhBlob } from '@/utils/excel';

/** Impor Siswa & Orang Tua sekaligus (Tahap 9e). Memakai master.import yang sudah ada: siswa → orang_tua → relasi_orang_tua. */
const NAMA_LEMBAR = 'Siswa & Orang Tua';

export function unduhTemplatSiswaOrtu() {
  const contoh = [
    ['', 'Ahmad Fauzan', 'L', 'Bogor', '2016-04-12', 'SD', '4', 'SDN 1 Bogor', 'Jl. Melati 5', '', 'Siti Aminah', 'IBU', '081234567890', ''],
    ['', 'Aisyah Fauziyah', 'P', 'Bogor', '2018-09-03', 'SD', '2', 'SDN 1 Bogor', 'Jl. Melati 5', 'Adik Ahmad', 'Siti Aminah', 'IBU', '081234567890', ''],
    ['', 'Budi Santoso', 'L', '', '', 'SMP', '7', '', '', 'Data orang tua menyusul', '', '', '', ''],
  ];
  unduhBlob(tulisXlsx([{ nama: NAMA_LEMBAR, lebar: LEBAR_SO, baris: [[...KOLOM_SO], ...contoh] }, { nama: 'Petunjuk', lebar: [130], baris: PETUNJUK_SO, bekukanHeader: true }]), 'templat-siswa-dan-orang-tua.xlsx');
}

export function KartuSiswaOrtu({ onImpor }: { onImpor: () => void }) {
  return (
    <Card className="flex flex-col gap-3 border-primary/30 p-4">
      <div className="flex items-center gap-2"><Users className="h-5 w-5 text-primary" aria-hidden="true" /><h2 className="font-bold">Siswa & Orang Tua (sekaligus)</h2></div>
      <p className="text-xs text-ink-muted">Satu baris = siswa + orang tuanya, langsung tersambung. Bisa diimpor paling awal; data orang tua boleh menyusul.</p>
      <div className="mt-auto flex flex-wrap gap-2">
        <Button variant="secondary" size="sm" onClick={onImpor} aria-label="Impor Siswa dan Orang Tua sekaligus"><Upload className="h-4 w-4" aria-hidden="true" /> Impor</Button>
        <Button variant="ghost" size="sm" onClick={unduhTemplatSiswaOrtu} aria-label="Templat Siswa dan Orang Tua sekaligus">Templat</Button>
      </div>
    </Card>
  );
}

type Hasil = { siswa: number; ortu: number; relasi: number; gagal: HasilImpor['gagal'] };

export function ImporSiswaOrtuDialog({ onClose }: { onClose: () => void }) {
  const [rencana, setRencana] = useState<RencanaSO | null>(null);
  const [namaFile, setNamaFile] = useState('');
  const [galat, setGalat] = useState('');
  const [sibuk, setSibuk] = useState('');
  const [hasil, setHasil] = useState<Hasil | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const tutup = () => { if (!sibuk) onClose(); };
  const ref = useNativeDialog(true, tutup);

  async function pilih(f?: File) {
    if (!f) return;
    setGalat(''); setRencana(null); setHasil(null); setNamaFile(f.name);
    if (!/\.xlsx$/i.test(f.name)) return setGalat('Pilih berkas Excel .xlsx (dari Google Sheets: File → Download → Microsoft Excel).');
    setSibuk('Membaca berkas dan mencocokkan data…');
    try {
      const [rows, siswa, ortu, relasi] = await Promise.all([bacaXlsx(f, NAMA_LEMBAR), entitas('siswa').list(), entitas('orang_tua').list(), entitas('relasi_orang_tua').list()]);
      const u = uraiSiswaOrtu(rows);
      if (u.galatUmum) return setGalat(u.galatUmum);
      if (!u.baris.length) return setGalat('Tidak ada baris data di berkas.');
      if (u.baris.length > IMPOR_SO_MAKS) return setGalat(`Maksimal ${IMPOR_SO_MAKS} baris per impor. Bagi menjadi beberapa berkas.`);
      setRencana(rencanaSiswaOrtu(u.baris, siswa, ortu, relasi));
    } catch (x) { setGalat(x instanceof Error && /zip|xlsx|sheet/i.test(x.message) ? 'Berkas tidak bisa dibaca sebagai Excel .xlsx.' : errorMessage(x)); }
    finally { setSibuk(''); }
  }

  /** Kirim per 50 baris; berhenti bila backend menolak hak akses. */
  async function kirim(ent: string, baris: BarisImpor[], label: string, h: Hasil): Promise<HasilImpor['berhasil']> {
    const ok: HasilImpor['berhasil'] = [];
    for (let i = 0; i < baris.length; i += 50) {
      const potong = baris.slice(i, i + 50);
      setSibuk(`${label} ${Math.min(i + 50, baris.length)}/${baris.length}…`);
      try {
        const r = await imporMaster(ent, potong);
        ok.push(...r.berhasil); h.gagal.push(...r.gagal);
        if (r.gagal.some((g) => g.alasan.startsWith('Dihentikan'))) throw new Error('berhenti');
      } catch (x) {
        if (x instanceof Error && x.message === 'berhenti') throw x;
        const m = x instanceof ApiError && x.code === 'ACTION_NOT_FOUND' ? 'Fitur impor butuh backend Batch 23b. Pasang paketnya lalu deploy versi baru.' : errorMessage(x);
        potong.forEach((b) => h.gagal.push({ no: b.no, alasan: m }));
      }
    }
    return ok;
  }

  async function proses() {
    if (!rencana) return;
    const h: Hasil = { siswa: 0, ortu: 0, relasi: 0, gagal: [] };
    try {
      // 1. Siswa baru (nomor induk dibuat backend)
      const sBaru = rencana.langkah.filter((l) => l.siswaBaru).map((l) => ({ no: l.no, id: '', data: l.siswaBaru! }));
      const okS = await kirim('siswa', sBaru, 'Menyimpan siswa', h);
      const idSiswa = new Map(okS.map((b) => [b.no, b.id]));
      h.siswa = okS.length;
      // 2. Orang tua baru (satu per WhatsApp/email)
      const okO = await kirim('orang_tua', rencana.ortuBaru.map((o) => ({ no: o.no, id: '', data: o.data })), 'Menyimpan orang tua', h);
      const idOrtu: Record<string, string> = { ...rencana.ortuAda };
      const kunciDariNo = new Map(rencana.ortuBaru.map((o) => [o.no, o.kunci]));
      okO.forEach((b) => { const k = kunciDariNo.get(b.no); if (k && b.id) idOrtu[k] = b.id; });
      h.ortu = okO.length;
      // 3. Sambungkan siswa ↔ orang tua
      const rel: BarisImpor[] = [];
      for (const l of rencana.langkah) {
        if (!l.ortuKunci) continue;
        const sid = l.siswaId ?? idSiswa.get(l.no), oid = idOrtu[l.ortuKunci];
        if (!sid || !oid) { h.gagal.push({ no: l.no, alasan: `Belum disambungkan karena ${!sid ? 'siswa' : 'orang tua'} gagal disimpan. Perbaiki lalu impor ulang baris ini.` }); continue; }
        rel.push({ no: l.no, id: '', data: { siswa_id: sid, orang_tua_id: oid, ...(l.hubungan ? { hubungan: l.hubungan } : {}), wali_utama: l.waliUtama } });
      }
      h.relasi = (await kirim('relasi_orang_tua', rel, 'Menyambungkan siswa & orang tua', h)).length;
    } catch { /* dihentikan: hak akses ditolak, sudah tercatat di h.gagal */ }
    finally { setSibuk(''); }
    setHasil(h); setRencana(null);
  }

  const rk = rencana?.ringkas;
  const jml = rencana ? rencana.langkah.filter((l) => l.siswaBaru || l.ortuKunci).length + rencana.ortuBaru.length : 0;
  const catatan = rencana ? rencana.langkah.filter((l) => l.catatan.length) : [];
  return (
    <dialog ref={ref} aria-label="Impor Siswa dan Orang Tua sekaligus" className={dialogClass.replace('560px', '760px')}>
      <div className="flex max-h-[calc(100vh-24px)] flex-col">
        <header className="flex items-start justify-between gap-3 border-b border-line px-6 py-4">
          <div><h2 className="text-lg font-bold">Impor Siswa & Orang Tua sekaligus</h2><p className="text-sm text-ink-muted">Siswa, orang tua, dan sambungannya dibuat dalam satu proses.</p></div>
          <Button variant="ghost" size="sm" onClick={tutup} disabled={!!sibuk}>Tutup</Button>
        </header>
        <div className="flex flex-col gap-4 overflow-y-auto px-6 py-5">
          <ol className="list-decimal pl-5 text-[14px] leading-relaxed">
            <li><button type="button" className="font-semibold text-primary underline" onClick={unduhTemplatSiswaOrtu}>Unduh templat</button>, isi satu siswa per baris. Kolom orang tua boleh dikosongkan dan dilengkapi nanti.</li>
            <li>Siswa baru: biarkan Nomor Induk kosong (dibuat otomatis). Orang tua wajib punya WhatsApp atau email.</li>
            <li>Pilih berkas, periksa ringkasan, lalu klik Proses impor. Impor ulang file yang sama tidak menggandakan data.</li>
          </ol>
          <div className="flex flex-wrap items-center gap-3">
            <Button variant="secondary" onClick={() => input.current?.click()} disabled={!!sibuk}><FileSpreadsheet className="h-4 w-4" aria-hidden="true" /> Pilih berkas .xlsx</Button>
            {namaFile && <span className="text-sm text-ink-muted">{namaFile}</span>}
            <input ref={input} type="file" accept=".xlsx" className="hidden" aria-label="Berkas Excel siswa dan orang tua" onChange={(x) => { void pilih(x.target.files?.[0]); x.target.value = ''; }} />
          </div>
          {sibuk && <p role="status" className="rounded-input bg-info-bg px-3 py-2 text-sm font-semibold text-info">{sibuk}</p>}
          {galat && <ErrorBox message={galat} />}
          {rencana && rk && (
            <>
              <div className="flex flex-wrap gap-2">
                <StatusBadge tone="info">{rk.siswaBaru} siswa baru</StatusBadge>
                <StatusBadge tone="neutral">{rk.siswaAda} siswa sudah ada</StatusBadge>
                <StatusBadge tone="info">{rk.ortuBaru} orang tua baru</StatusBadge>
                <StatusBadge tone="neutral">{rk.ortuAda} orang tua sudah ada</StatusBadge>
                <StatusBadge tone="success">{rk.relasiBaru} sambungan baru</StatusBadge>
                <StatusBadge tone="warning">{rk.tanpaOrtu} siswa tanpa orang tua</StatusBadge>
                <StatusBadge tone={rencana.galat.length ? 'danger' : 'success'}>{rencana.galat.length} baris bermasalah</StatusBadge>
              </div>
              {!!catatan.length && (
                <details className="text-[13px]"><summary className="cursor-pointer font-semibold">Catatan per baris ({catatan.length})</summary>
                  <ul className="mt-1 max-h-40 list-disc overflow-y-auto pl-5">{catatan.map((l) => <li key={l.no}>Baris {l.no}: {l.catatan.join(' ')}</li>)}</ul></details>
              )}
              {!!rencana.galat.length && (
                <div className="rounded-input border border-danger/30 bg-danger-bg p-3 text-[13px]"><b>Baris bermasalah (tidak diimpor):</b>
                  <ul className="mt-1 max-h-48 list-disc overflow-y-auto pl-5">{rencana.galat.map((g) => <li key={g.no}>Baris {g.no}: {g.galat}</li>)}</ul></div>
              )}
              <Button onClick={() => void proses()} disabled={!jml || !!sibuk} className="self-start"><Upload className="h-4 w-4" aria-hidden="true" /> Proses impor</Button>
            </>
          )}
          {hasil && (
            <div role="status" className="flex flex-col gap-1 rounded-input bg-success-bg p-3 text-sm text-success">
              <b>Impor selesai</b><span>{hasil.siswa} siswa baru · {hasil.ortu} orang tua baru · {hasil.relasi} sambungan{hasil.gagal.length ? ` · ${hasil.gagal.length} gagal` : ''}</span>
              {!!hasil.gagal.length && <ul className="mt-1 max-h-48 list-disc overflow-y-auto pl-5 text-danger">{hasil.gagal.map((g, i) => <li key={i}>Baris {g.no}: {g.alasan}</li>)}</ul>}
            </div>
          )}
        </div>
      </div>
    </dialog>
  );
}
