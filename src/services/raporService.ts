import { call } from './apiClient';
import { escHtml } from '@/utils/cetak';
import { formatTanggal } from '@/utils/format';

/**
 * Rapor bulanan (Rapor.gs, Batch 32a): SUPERADMIN, ADMIN, PENGAJAR (kelas sendiri).
 *  rapor.get { bulan: 'yyyy-MM', kelas_id } · rapor.catatan.simpan { bulan, siswa_id, catatan (maks 600) }
 */
export const MAKS_CATATAN = 600;
export type Latihan = { sumber: 'APLIKASI' | 'GURU'; jenis: string; nama: string; materi: string; mapel: string; tanggal: string; persen: number; percobaan: number };
export type RaporSiswa = {
  siswa_id: string; nama_lengkap: string; nomor_induk: string; jenjang: string; kelas_sekolah: string; sekolah_asal: string; kelas: string[];
  hadir: { HADIR: number; TERLAMBAT: number; IZIN: number; SAKIT: number; ALPA: number; BELUM: number; total: number; persen: number | null };
  pertemuan: { tanggal: string; nama_kelas: string; status: string; jenis: string }[];
  latihan: Latihan[]; rata: number | null; terlewat: { nama: string; batas: string }[]; materi: { materi: string; persen: number; jumlah: number }[];
  bulan_lalu: { persen_hadir: number | null; rata: number | null };
  catatan: { nama: string; teks: string; milik_saya: boolean }[];
};
export type RaporKelas = { bulan: string; dari: string; sampai: string; sementara: boolean; assessment: boolean; catatan_siap: boolean; siswa: RaporSiswa[] };

export const raporService = {
  kelas: (bulan: string, kelas_id: string) => call<RaporKelas>('rapor.get', { bulan, kelas_id }),
  simpanCatatan: (bulan: string, siswa_id: string, catatan: string) => call<{ catatan: string }>('rapor.catatan.simpan', { bulan, siswa_id, catatan }),
};

const NAMA_BULAN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
/** '2026-12' → 'Desember 2026'. */
export function labelBulan(b: string): string {
  const [y, m] = b.split('-');
  return `${NAMA_BULAN[Number(m) - 1] ?? b} ${y ?? ''}`.trim();
}
/** n bulan terakhir, terbaru di atas. hariIni = 'yyyy-MM-dd'. */
export function pilihanBulan(hariIni: string, n = 12): { value: string; label: string }[] {
  let y = Number(hariIni.slice(0, 4)), m = Number(hariIni.slice(5, 7));
  return Array.from({ length: n }, () => {
    const value = `${y}-${String(m).padStart(2, '0')}`;
    if (--m === 0) { m = 12; y--; }
    return { value, label: labelBulan(value) };
  });
}

/** Skala predikat rapor. Ubah di sini bila lembaga memakai batas lain. */
export const SKALA = [{ min: 90, nama: 'Sangat Baik' }, { min: 75, nama: 'Baik' }, { min: 60, nama: 'Cukup' }, { min: 0, nama: 'Perlu Bimbingan' }] as const;
export function predikat(p: number | null): string {
  return p === null ? 'Belum ada data' : (SKALA.find((s) => p >= s.min) ?? SKALA[3]).nama;
}
export const persen = (p: number | null) => (p === null ? '-' : `${String(p).replace('.', ',')}%`);
export const angka = (p: number | null) => (p === null ? '-' : String(p).replace('.', ','));
export function selisih(kini: number | null, lalu: number | null): string {
  if (kini === null || lalu === null) return '';
  const d = Math.round((kini - lalu) * 10) / 10;
  return d === 0 ? 'sama dengan bulan lalu' : `${d > 0 ? 'naik' : 'turun'} ${angka(Math.abs(d))} dari bulan lalu`;
}

/** Materi terkuat (≥ 75) dan yang perlu dilatih (< 75), paling banyak 3. */
export function sorotan(r: RaporSiswa): { kuat: string[]; latih: string[] } {
  return { kuat: r.materi.filter((m) => m.persen >= 75).slice(0, 3).map((m) => m.materi), latih: r.materi.filter((m) => m.persen < 75).slice(-3).reverse().map((m) => m.materi) };
}

/** Ringkasan teks untuk dikirim lewat WhatsApp. */
export function teksWa(r: RaporSiswa, bulan: string, lembaga: string): string {
  const s = sorotan(r), h = r.hadir;
  return [
    `*Rapor ${labelBulan(bulan)}*`, lembaga, '', `Nama: ${r.nama_lengkap}`, r.kelas.length ? `Kelas: ${r.kelas.join(', ')}` : '', '',
    h.total ? `Kehadiran: ${h.HADIR + h.TERLAMBAT} dari ${h.total} pertemuan (${persen(h.persen)})` : 'Kehadiran: belum ada data',
    h.IZIN + h.SAKIT + h.ALPA ? `Izin ${h.IZIN}, sakit ${h.SAKIT}, tanpa keterangan ${h.ALPA}` : '',
    r.rata === null ? 'Latihan dan tugas: belum ada nilai' : `Rata-rata latihan dan tugas: ${angka(r.rata)} (${predikat(r.rata)}) dari ${r.latihan.length} nilai`,
    r.terlewat.length ? `Tugas belum dikerjakan: ${r.terlewat.map((t) => t.nama).join(', ')}` : '',
    s.kuat.length ? `Materi yang dikuasai: ${s.kuat.join(', ')}` : '', s.latih.length ? `Perlu dilatih lagi: ${s.latih.join(', ')}` : '',
    ...r.catatan.map((c) => `\nCatatan ${c.nama}: ${c.teks}`),
  ].filter((x, i) => x !== '' || i === 2 || i === 5).join('\n');
}

const STATUS_CETAK: Record<string, string> = { HADIR: 'Hadir', TERLAMBAT: 'Terlambat', IZIN: 'Izin', SAKIT: 'Sakit', ALPA: 'Tanpa keterangan' };
export const labelStatus = (s: string) => STATUS_CETAK[s] ?? 'Belum diabsen';

/** Isi cetak: satu siswa per halaman. */
export function htmlRapor(daftar: RaporSiswa[], data: Pick<RaporKelas, 'bulan' | 'sementara'>, l: { nama: string; logo: string }, tanggalCetak: string): string {
  const e = escHtml;
  const gaya = `<style>.r{page-break-after:always}.r:last-of-type{page-break-after:auto}.kop{display:flex;align-items:center;gap:12px;border-bottom:3px solid #5B3CC4;padding-bottom:8px;margin-bottom:10px}
  .kop img{height:52px}.kop h1{color:#392078}.kop p{margin:0;color:#444}h2{font-size:12pt;margin:14px 0 4px;color:#392078}.ring td{width:50%;padding:8px 10px}.ring b{font-size:15pt}
  .r tr,.ct{page-break-inside:avoid}.ct{border:1px solid #555;padding:8px 10px;margin:6px 0;white-space:pre-wrap}*{-webkit-print-color-adjust:exact;print-color-adjust:exact}</style>`;
  return gaya + daftar.map((r) => {
    const h = r.hadir, s = sorotan(r), banding = (a: number | null, b: number | null) => { const t = selisih(a, b); return t ? `<br><span class="ket">${e(t)}</span>` : ''; };
    return `<section class="r"><div class="kop">${l.logo ? `<img src="${e(l.logo)}" alt="">` : ''}<div><h1>RAPOR BULANAN SISWA</h1><p>${e(l.nama)} · ${e(labelBulan(data.bulan))}${data.sementara ? ' (sementara, bulan belum selesai)' : ''}</p></div></div>
    <table class="id"><tr><td style="width:110px">Nama</td><td>: <b>${e(r.nama_lengkap)}</b></td><td style="width:110px">Nomor induk</td><td>: ${e(r.nomor_induk || '-')}</td></tr><tr><td>Kelas bimbel</td><td>: ${e(r.kelas.join(', ') || '-')}</td><td>Jenjang</td><td>: ${e([r.jenjang, r.kelas_sekolah].filter(Boolean).join(' ') || '-')}</td></tr></table>
    <table class="ring"><tr><td>Kehadiran<br><b>${persen(h.persen)}</b>${h.total ? ` (${h.HADIR + h.TERLAMBAT} dari ${h.total} pertemuan)` : ' belum ada data'}${banding(h.persen, r.bulan_lalu.persen_hadir)}</td><td>Rata-rata latihan dan tugas<br><b>${angka(r.rata)}</b> ${e(predikat(r.rata))}${banding(r.rata, r.bulan_lalu.rata)}</td></tr></table>
    <h2>Kehadiran</h2><table><tr><th>Hadir</th><th>Terlambat</th><th>Izin</th><th>Sakit</th><th>Tanpa keterangan</th></tr><tr>${[h.HADIR, h.TERLAMBAT, h.IZIN, h.SAKIT, h.ALPA].map((x) => `<td style="text-align:center">${x}</td>`).join('')}</tr></table>
    <h2>Latihan dan tugas</h2>${r.latihan.length ? `<table><tr><th>Tanggal</th><th>Latihan / tugas</th><th>Materi</th><th>Nilai</th></tr>${r.latihan.map((x) => `<tr><td style="white-space:nowrap">${e(formatTanggal(x.tanggal))}</td><td>${e(x.sumber === 'GURU' ? `${x.jenis === 'EVALUASI' ? 'Evaluasi' : 'Latihan'} ${x.nama}` : x.nama)}</td><td>${e([x.mapel, x.materi].filter(Boolean).join(' - ') || '-')}</td><td style="text-align:center">${angka(x.persen)}</td></tr>`).join('')}</table>` : '<p>Belum ada nilai pada bulan ini.</p>'}
    ${r.terlewat.length ? `<p><b>Belum dikerjakan:</b> ${r.terlewat.map((t) => `${e(t.nama)} (batas ${e(formatTanggal(t.batas))})`).join('; ')}</p>` : ''}
    ${s.kuat.length ? `<p><b>Materi yang dikuasai:</b> ${e(s.kuat.join(', '))}</p>` : ''}${s.latih.length ? `<p><b>Perlu dilatih lagi:</b> ${e(s.latih.join(', '))}</p>` : ''}
    <h2>Catatan guru</h2>${r.catatan.length ? r.catatan.map((c) => `<div class="ct">${e(c.teks)}<br><span class="ket">${e(c.nama)}</span></div>`).join('') : '<div class="garis"></div><div class="garis"></div>'}
    <p class="ket">Nilai memakai skala 0-100: ${SKALA.map((k, i) => `${i === 3 ? 'di bawah 60' : `mulai ${k.min}`} ${k.nama}`).join(', ')}.</p>
    <table class="ttd"><tr><td>Orang tua / wali<br><br><br>(.............................)</td><td>${e(tanggalCetak)}<br>Pengajar<br><br><br>(.............................)</td></tr></table></section>`;
  }).join('');
}
