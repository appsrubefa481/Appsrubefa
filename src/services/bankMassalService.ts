import { call } from './apiClient';

/**
 * Aksi massal Bank Soal (Batch 26b, BankSoalMassal.gs).
 *  {asm|tka}.questions.bulk.preview { aksi, cakupan, soal_ids?, filter? } → dampak, TIDAK mengubah data
 *  {asm|tka}.questions.bulk.process (sama) → { diterbitkan, diarsipkan, dihapus, dilewati, sisa } (maks. 200 per panggilan)
 * Aturan (hapus vs arsip, siapa boleh) seluruhnya diputuskan backend; frontend hanya menampilkan.
 */
export type BankKategori = 'asm' | 'tka';
export type AksiMassal = 'TERBITKAN' | 'ARSIPKAN' | 'HAPUS';
export type Cakupan = 'TERPILIH' | 'SEMUA';
export interface Dilewati { alasan: string; jumlah: number }
export interface Pratinjau { aksi: AksiMassal; cakupan: Cakupan; jumlah_cocok: number; akan_dihapus: number; akan_diarsipkan: number; akan_diterbitkan: number; dilewati: Dilewati[]; maks_per_proses: number }
export interface HasilProses { diterbitkan: number; diarsipkan: number; dihapus: number; dilewati: Dilewati[]; sisa: number }
export interface PermintaanMassal { aksi: AksiMassal; cakupan: Cakupan; soal_ids?: string[]; filter?: Record<string, unknown>; sudah_ditinjau?: boolean }
/** Alasan lewat dari backend (Batch 26b-2) untuk soal AI yang belum dinyatakan ditinjau. */
export const ALASAN_AI = 'Buatan AI, belum dinyatakan sudah ditinjau';
export const adaAiBelumDitinjau = (p: Pick<Pratinjau, 'dilewati'>) => p.dilewati.some((d) => d.alasan === ALASAN_AI);

export const massal = {
  pratinjau: (k: BankKategori, p: PermintaanMassal) => call<Pratinjau>(`${k}.questions.bulk.preview`, { ...p }),
  proses: (k: BankKategori, p: PermintaanMassal) => call<HasilProses>(`${k}.questions.bulk.process`, { ...p }),
};

export const LABEL_AKSI_MASSAL: Record<AksiMassal, string> = { TERBITKAN: 'Terbitkan', ARSIPKAN: 'Arsipkan', HAPUS: 'Hapus' };

export const jumlahBerubah = (p: Pick<Pratinjau, 'akan_dihapus' | 'akan_diarsipkan' | 'akan_diterbitkan'>) => p.akan_dihapus + p.akan_diarsipkan + p.akan_diterbitkan;

/** Baris rincian dampak untuk dialog konfirmasi. */
export function rincianPratinjau(p: Pratinjau): string[] {
  const b: string[] = [];
  if (p.akan_diterbitkan) b.push(`${p.akan_diterbitkan} soal akan diterbitkan`);
  if (p.akan_dihapus) b.push(`${p.akan_dihapus} soal akan dihapus permanen (draf yang belum pernah dipakai)`);
  if (p.akan_diarsipkan) b.push(`${p.akan_diarsipkan} soal akan diarsipkan${p.aksi === 'HAPUS' ? ' (sudah dipakai atau punya riwayat, jadi tidak dihapus permanen)' : ''}`);
  p.dilewati.forEach((d) => b.push(`${d.jumlah} soal dilewati: ${d.alasan}`));
  return b;
}

/** Kalimat hasil akhir. */
export function kalimatHasil(h: Pick<HasilProses, 'diterbitkan' | 'diarsipkan' | 'dihapus' | 'dilewati'>): string {
  const b: string[] = [];
  if (h.diterbitkan) b.push(`${h.diterbitkan} diterbitkan`);
  if (h.dihapus) b.push(`${h.dihapus} dihapus permanen`);
  if (h.diarsipkan) b.push(`${h.diarsipkan} diarsipkan`);
  const lewat = h.dilewati.reduce((s, d) => s + d.jumlah, 0);
  if (lewat) b.push(`${lewat} dilewati`);
  return b.length ? `Selesai: ${b.join(', ')}.` : 'Tidak ada soal yang berubah.';
}

/**
 * Menjalankan proses sampai tidak ada sisa (cakupan SEMUA bisa lebih dari 200 soal).
 * Berhenti bila satu putaran tidak mengubah apa pun, agar tidak berputar tanpa akhir.
 */
export async function prosesSampaiSelesai(k: BankKategori, p: PermintaanMassal, onPutaran?: (total: HasilProses) => void, maksPutaran = 50): Promise<HasilProses> {
  const total: HasilProses = { diterbitkan: 0, diarsipkan: 0, dihapus: 0, dilewati: [], sisa: 0 };
  for (let i = 0; i < maksPutaran; i++) {
    const h = await massal.proses(k, p);
    total.diterbitkan += h.diterbitkan; total.diarsipkan += h.diarsipkan; total.dihapus += h.dihapus;
    if (i === 0) total.dilewati = h.dilewati;
    total.sisa = h.sisa;
    onPutaran?.({ ...total });
    if (!h.sisa || h.diterbitkan + h.diarsipkan + h.dihapus === 0) break;
  }
  return total;
}
