import { useState } from 'react';
import { Archive, Trash2, Upload, X } from 'lucide-react';
import { Button } from '@/components/ui';
import { ConfirmationDialog, ErrorBox } from '@/components/shared/Dialogs';
import { errorMessage } from '@/services/apiClient';
import {
  LABEL_AKSI_MASSAL, adaAiBelumDitinjau, jumlahBerubah, kalimatHasil, massal, prosesSampaiSelesai, rincianPratinjau,
  type AksiMassal, type BankKategori, type Cakupan, type Pratinjau,
} from '@/services/bankMassalService';

/**
 * Bilah aksi massal Bank Soal (Batch 26b).
 * Alur: klik aksi → backend menghitung dampak (pratinjau) → dialog menampilkan jumlah terdampak → konfirmasi → proses.
 * "Semua sesuai filter" hanya ditampilkan untuk admin; backend tetap menolak peran lain.
 */
export function BulkActions({ kategori, terpilih, filter, admin, superadmin = false, onBatal, onSelesai }: {
  kategori: BankKategori;
  terpilih: string[];
  filter: Record<string, unknown>;
  admin: boolean;
  /** Batch 26b-2: superadmin boleh langsung menerbitkan soal yang belum disetujui (aturan di backend). */
  superadmin?: boolean;
  onBatal: () => void;
  onSelesai: (pesan: string) => Promise<void> | void;
}) {
  const [memuat, setMemuat] = useState('');
  const [galat, setGalat] = useState('');
  const [dialog, setDialog] = useState<{ aksi: AksiMassal; cakupan: Cakupan; p: Pratinjau; ditinjau: boolean } | null>(null);
  const permintaan = (aksi: AksiMassal, cakupan: Cakupan, ditinjau: boolean) => ({ ...(cakupan === 'SEMUA' ? { aksi, cakupan, filter } : { aksi, cakupan, soal_ids: terpilih }), ...(ditinjau ? { sudah_ditinjau: true } : {}) });
  /** Centang "sudah ditinjau" untuk soal AI: hitung ulang dampaknya dari backend. */
  async function setDitinjau(v: boolean) {
    if (!dialog) return;
    const { aksi, cakupan } = dialog;
    setDialog((d) => (d ? { ...d, ditinjau: v } : d));
    try { const p = await massal.pratinjau(kategori, permintaan(aksi, cakupan, v)); setDialog((d) => (d && d.ditinjau === v ? { ...d, p } : d)); }
    catch (e) { setDialog((d) => (d ? { ...d, ditinjau: !v } : d)); setGalat(errorMessage(e)); }
  }
  const [kemajuan, setKemajuan] = useState('');

  async function mulai(aksi: AksiMassal, cakupan: Cakupan) {
    setGalat(''); setMemuat(`${aksi}-${cakupan}`);
    try {
      const p = await massal.pratinjau(kategori, permintaan(aksi, cakupan, false));
      if (!jumlahBerubah(p) && !adaAiBelumDitinjau(p)) {
        setGalat(`Tidak ada soal yang dapat di${LABEL_AKSI_MASSAL[aksi].toLowerCase()}. ${rincianPratinjau(p).join('; ')}`.trim());
        return;
      }
      setDialog({ aksi, cakupan, p, ditinjau: false });
    } catch (e) { setGalat(errorMessage(e)); } finally { setMemuat(''); }
  }

  const tombol = (aksi: AksiMassal, cakupan: Cakupan, teks: string, ikon: React.ReactNode, varian: 'primary' | 'secondary' = 'secondary') => (
    <Button size="sm" variant={varian} disabled={!!memuat} onClick={() => void mulai(aksi, cakupan)}>
      {ikon} {memuat === `${aksi}-${cakupan}` ? 'Menghitung…' : teks}
    </Button>
  );
  const I = { t: <Upload className="h-4 w-4" aria-hidden="true" />, a: <Archive className="h-4 w-4" aria-hidden="true" />, h: <Trash2 className="h-4 w-4" aria-hidden="true" /> };

  return (
    <div className="flex flex-col gap-2">
      {terpilih.length > 0 && (
        <div role="region" aria-label="Aksi untuk soal terpilih" className="flex flex-wrap items-center gap-2 rounded-input border border-primary/30 bg-primary/5 px-3 py-2.5">
          <span className="mr-1 text-[13px] font-bold">{terpilih.length} soal dipilih</span>
          {tombol('TERBITKAN', 'TERPILIH', 'Terbitkan terpilih', I.t, 'primary')}
          {tombol('ARSIPKAN', 'TERPILIH', 'Arsipkan terpilih', I.a)}
          {tombol('HAPUS', 'TERPILIH', 'Hapus terpilih', I.h)}
          <Button size="sm" variant="secondary" onClick={() => { setGalat(''); onBatal(); }}><X className="h-4 w-4" aria-hidden="true" /> Batalkan pilihan</Button>
        </div>
      )}
      {admin && (
        <div className="flex flex-wrap items-center gap-2 text-[13px]">
          <span className="text-ink-muted">Semua soal sesuai filter:</span>
          {tombol('TERBITKAN', 'SEMUA', 'Terbitkan semua', I.t)}
          {tombol('HAPUS', 'SEMUA', 'Hapus semua', I.h)}
        </div>
      )}
      {galat && <ErrorBox message={galat} />}
      {kemajuan && <p role="status" className="text-[13px] text-ink-muted">{kemajuan}</p>}
      <ConfirmationDialog open={!!dialog} tone={dialog?.aksi === 'TERBITKAN' ? 'primary' : 'danger'}
        title={dialog ? `${LABEL_AKSI_MASSAL[dialog.aksi]} ${dialog.cakupan === 'SEMUA' ? 'semua soal sesuai filter' : 'soal terpilih'}?` : ''}
        confirmLabel={dialog ? `Ya, proses ${jumlahBerubah(dialog.p)} soal` : ''}
        message={dialog && (
          <div className="flex flex-col gap-2">
            <p>{dialog.p.jumlah_cocok} soal {dialog.cakupan === 'SEMUA' ? 'cocok dengan filter' : 'dipilih'}. Dampaknya:</p>
            <ul className="list-disc pl-5">{rincianPratinjau(dialog.p).map((b) => <li key={b}>{b}</li>)}</ul>
            {dialog.p.akan_dihapus > 0 && <p className="font-semibold text-danger">Soal yang dihapus permanen tidak dapat dikembalikan.</p>}
            {superadmin && dialog.aksi === 'TERBITKAN' && <p className="text-[13px] text-ink-muted">Sebagai superadmin, draf dan soal yang belum disetujui ikut diterbitkan langsung.{kategori === 'tka' ? ' Soal TKA tetap diperiksa ulang kisi-kisi dan kuncinya.' : ''}</p>}
            {dialog.aksi === 'TERBITKAN' && (adaAiBelumDitinjau(dialog.p) || dialog.ditinjau) && (
              <label className="flex items-start gap-2 rounded-input bg-warning-bg px-3 py-2.5 text-[13px]">
                <input type="checkbox" className="mt-0.5 h-4 w-4 accent-primary" checked={dialog.ditinjau} onChange={(e) => void setDitinjau(e.target.checked)} />
                <span>Saya sudah meninjau isi dan kunci jawaban soal buatan AI yang ikut diterbitkan.</span>
              </label>
            )}
          </div>
        )}
        onClose={() => setDialog(null)}
        onConfirm={async () => {
          if (!dialog) return;
          if (!jumlahBerubah(dialog.p)) throw new Error('Belum ada soal yang dapat diproses. Centang pernyataan tinjauan soal AI bila sudah memeriksanya.');
          const req = permintaan(dialog.aksi, dialog.cakupan, dialog.ditinjau);
          let hasil;
          try {
            hasil = await prosesSampaiSelesai(kategori, req, (t) => setKemajuan(t.sisa ? `Memproses… ${t.diterbitkan + t.diarsipkan + t.dihapus} selesai, ${t.sisa} lagi.` : ''));
          } catch (e) { setKemajuan(''); throw new Error(`${errorMessage(e)} Muat ulang daftar untuk melihat soal yang sudah terproses.`); }
          setKemajuan(''); setDialog(null); onBatal();
          await onSelesai(kalimatHasil(hasil) + (hasil.sisa ? ` Masih ada ${hasil.sisa} soal; jalankan lagi.` : ''));
        }} />
    </div>
  );
}

/** Kotak centang "pilih semua di halaman ini" + per baris untuk DataTable. */
export function toggleSemua(halaman: string[], terpilih: Set<string>): Set<string> {
  const semua = halaman.length > 0 && halaman.every((id) => terpilih.has(id));
  const n = new Set(terpilih);
  halaman.forEach((id) => (semua ? n.delete(id) : n.add(id)));
  return n;
}
export function toggleSatu(id: string, terpilih: Set<string>): Set<string> {
  const n = new Set(terpilih);
  if (n.has(id)) n.delete(id); else n.add(id);
  return n;
}
