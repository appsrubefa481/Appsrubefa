/**
 * Batch 28a: antrean jawaban ujian di perangkat siswa.
 * Jawaban disimpan dulu di perangkat (localStorage, per sesi) lalu dikirim berkelompok ke server.
 * Bila koneksi/server sibuk, jawaban tetap aman di perangkat dan dicoba ulang otomatis.
 * Yang disimpan hanya pilihan jawaban (bukan password/token).
 */
import type { Jawaban } from '@/services/examService';

export type Tertunda = Record<string, { jawaban: Jawaban | null; versi: number }>;
export interface ItemKirim { soal_id: string; jawaban: Jawaban | null }

const AWALAN = 'rubefa-ujian-';
export const kunciLokal = (sesi: string) => AWALAN + sesi;

function penyimpanan(): Storage | null { try { return window.localStorage; } catch { return null; } }

export function bacaLokal(sesi: string): Tertunda {
  try {
    const raw = penyimpanan()?.getItem(kunciLokal(sesi));
    const o = raw ? JSON.parse(raw) as { tertunda?: Tertunda } : null;
    return o && o.tertunda && typeof o.tertunda === 'object' ? o.tertunda : {};
  } catch { return {}; }
}
export function tulisLokal(sesi: string, t: Tertunda) {
  try {
    const s = penyimpanan(); if (!s) return;
    if (!Object.keys(t).length) s.removeItem(kunciLokal(sesi));
    else s.setItem(kunciLokal(sesi), JSON.stringify({ tertunda: t, diperbarui: Date.now() }));
  } catch { /* penyimpanan penuh/diblokir: jawaban tetap ada di memori */ }
}
export function hapusLokal(sesi: string) { try { penyimpanan()?.removeItem(kunciLokal(sesi)); } catch { /* abaikan */ } }

/** Jawaban awal = jawaban server, ditimpa jawaban yang belum terkirim (null = dikosongkan). */
export function gabungAwal(server: Record<string, Jawaban>, t: Tertunda): Record<string, Jawaban> {
  const o = { ...server };
  for (const [k, v] of Object.entries(t)) { if (v.jawaban === null) delete o[k]; else o[k] = v.jawaban; }
  return o;
}

export function tambahTertunda(t: Tertunda, soal_id: string, jawaban: Jawaban | null, versi: number): Tertunda {
  return { ...t, [soal_id]: { jawaban, versi } };
}

/** Isi kiriman + versi yang dikirim (untuk mengetahui jawaban mana yang berubah lagi selama pengiriman). */
export function ambilKiriman(t: Tertunda, maks = 80): { item: ItemKirim[]; versi: Record<string, number> } {
  const item: ItemKirim[] = [], versi: Record<string, number> = {};
  for (const [k, v] of Object.entries(t).slice(0, maks)) { item.push({ soal_id: k, jawaban: v.jawaban }); versi[k] = v.versi; }
  return { item, versi };
}

/** Buang yang sudah terkirim (atau ditolak) kecuali bila jawabannya diubah lagi selama pengiriman. */
export function setelahTerkirim(t: Tertunda, versi: Record<string, number>): Tertunda {
  const o: Tertunda = {};
  for (const [k, v] of Object.entries(t)) if (versi[k] === undefined || versi[k] !== v.versi) o[k] = v;
  return o;
}

/** Jeda pengiriman normal: berkelompok tiap ±10 detik; di 30 detik terakhir hampir langsung. */
export function jedaNormal(sisaDetik: number, acak = Math.random()): number {
  return sisaDetik <= 30 ? 800 : 8000 + Math.round(acak * 4000);
}
/** Jeda coba ulang setelah gagal: 2, 4, 8, 16, 30 detik (+ acak agar tidak serentak). */
export function jedaCoba(n: number, acak = Math.random()): number {
  return Math.min(30, 2 ** Math.max(1, n)) * 1000 + Math.round(acak * 2000);
}
