import { useRef, useState, type ClipboardEvent, type DragEvent } from 'react';
import { ImagePlus, Link2, Trash2, Undo2 } from 'lucide-react';
import { Button, Input } from '@/components/ui';
import { GambarSoal } from './GambarSoal';
import { gambarDariClipboard, siapkanGambar, type GambarSiap } from '@/utils/gambar';
import { idDrive } from '@/services/bankSoalExcel';

/** Pilihan gambar soal: tetap (yang lama), baru (unggah/tempel/seret), drive (tautan), hapus. */
export type PilihanGambar = { jenis: 'tetap' } | { jenis: 'baru'; g: GambarSiap } | { jenis: 'drive'; tautan: string } | { jenis: 'hapus' };

/** Isian API dari pilihan gambar (sejalan asmQGambar_: gambar_base64 | gambar_drive | gambar_hapus). */
export function muatanGambar(p: PilihanGambar, adaLama: boolean): Record<string, unknown> {
  if (p.jenis === 'baru') return { gambar_base64: p.g.base64, gambar_mime: p.g.mime, gambar_nama: p.g.nama };
  if (p.jenis === 'drive') return { gambar_drive: idDrive(p.tautan) };
  if (p.jenis === 'hapus' && adaLama) return { gambar_hapus: true };
  return {};
}
export function cekPilihanGambar(p: PilihanGambar): string {
  return p.jenis === 'drive' && !idDrive(p.tautan) ? 'Tautan gambar bukan tautan Google Drive yang dikenali.' : '';
}

export function PemilihGambar({ fileIdLama, nilai, onUbah }: { fileIdLama: string; nilai: PilihanGambar; onUbah: (p: PilihanGambar) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [proses, setProses] = useState(false);
  const [galat, setGalat] = useState('');
  const [modeDrive, setModeDrive] = useState(nilai.jenis === 'drive');

  async function pakai(f: File | null | undefined) {
    if (!f) return;
    setGalat(''); setProses(true);
    try { onUbah({ jenis: 'baru', g: await siapkanGambar(f) }); setModeDrive(false); } catch (e) { setGalat(e instanceof Error ? e.message : 'Gambar gagal diproses.'); } finally { setProses(false); }
  }
  const tempel = (e: ClipboardEvent) => { const f = gambarDariClipboard(e); if (f) { e.preventDefault(); void pakai(f); } };
  const seret = (e: DragEvent) => { e.preventDefault(); void pakai(e.dataTransfer.files?.[0]); };

  const tampil = nilai.jenis === 'baru' ? <img src={nilai.g.pratinjau} alt="Pratinjau gambar soal" className="max-h-56 rounded-input border border-line" />
    : nilai.jenis === 'tetap' && fileIdLama ? <GambarSoal fileId={fileIdLama} alt="Gambar soal saat ini" className="max-h-56 rounded-input border border-line" />
      : null;

  return (
    <fieldset className="flex flex-col gap-2 rounded-input border border-line p-3">
      <legend className="px-1 text-sm font-bold">Gambar, ilustrasi, atau diagram (opsional)</legend>
      {tampil}
      {nilai.jenis === 'baru' && <p className="text-xs text-ink-muted">{nilai.g.nama} · {Math.round(nilai.g.ukuran / 1024)} KB (sudah disesuaikan agar cepat dimuat)</p>}
      {nilai.jenis === 'hapus' && <p className="text-sm text-danger">Gambar akan dihapus dari soal saat disimpan.</p>}
      <div tabIndex={0} role="button" aria-label="Tempel atau seret gambar ke sini" onPaste={tempel} onDragOver={(e) => e.preventDefault()} onDrop={seret}
        onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); input.current?.click(); } }}
        onClick={() => input.current?.click()}
        className="flex min-h-[64px] cursor-pointer flex-col items-center justify-center gap-1 rounded-input border-2 border-dashed border-line-strong px-3 py-3 text-center text-[13px] text-ink-muted hover:bg-[#F7F8FC] focus:border-primary focus:outline-none">
        <ImagePlus className="h-5 w-5" aria-hidden="true" />
        {proses ? 'Menyiapkan gambar…' : 'Klik untuk memilih gambar, seret ke sini, atau klik lalu tekan Ctrl+V untuk menempel tangkapan layar/diagram dari Canva.'}
      </div>
      <input ref={input} type="file" accept="image/png,image/jpeg,image/webp,image/gif" className="hidden" onChange={(e) => { void pakai(e.target.files?.[0]); e.target.value = ''; }} />
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="secondary" size="sm" onClick={() => { setModeDrive((v) => !v); if (modeDrive && nilai.jenis === 'drive') onUbah({ jenis: 'tetap' }); }}><Link2 className="h-4 w-4" aria-hidden="true" /> {modeDrive ? 'Batal tautan Drive' : 'Pakai tautan Google Drive'}</Button>
        {(fileIdLama || nilai.jenis !== 'tetap') && nilai.jenis !== 'hapus' && (
          <Button type="button" variant="secondary" size="sm" onClick={() => { setModeDrive(false); onUbah(fileIdLama ? { jenis: 'hapus' } : { jenis: 'tetap' }); }}><Trash2 className="h-4 w-4" aria-hidden="true" /> Hapus gambar</Button>
        )}
        {nilai.jenis !== 'tetap' && fileIdLama && <Button type="button" variant="ghost" size="sm" onClick={() => { setModeDrive(false); onUbah({ jenis: 'tetap' }); }}><Undo2 className="h-4 w-4" aria-hidden="true" /> Kembalikan gambar lama</Button>}
      </div>
      {modeDrive && (
        <Input aria-label="Tautan gambar Google Drive" placeholder="https://drive.google.com/file/d/…/view" value={nilai.jenis === 'drive' ? nilai.tautan : ''} onChange={(e) => onUbah({ jenis: 'drive', tautan: e.target.value })} />
      )}
      {galat && <p role="alert" className="text-sm text-danger">{galat}</p>}
    </fieldset>
  );
}
