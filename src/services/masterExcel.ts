import { call } from './apiClient';
import { studentCrud } from './studentService';
import { parentCrud, relasiOrtuCrud } from './parentService';
import { teacherCrud } from './teacherService';
import { classCrud, relasiKelasCrud } from './classService';
import { jadwalCrud } from './scheduleService';
import { programCrud } from './settingsService';

/**
 * Ekspor/impor Excel data master (Batch 23b).
 *  Ekspor: dari rute *.list yang sudah ada (tanpa backend baru).
 *  Impor : master.import { entitas, baris:[{ no, id?, data }] } (maks 50/kiriman) → diteruskan backend ke fungsi
 *          tambah/ubah modul masing-masing, sehingga validasi & hak akses sama persis dengan form di aplikasi.
 *  Kolom ID kosong → data baru; terisi → ubah data itu (hanya kolom yang berubah dikirim).
 *  Penonaktifan tidak lewat impor.
 */
export type Rec = Record<string, unknown>;
export type JenisRef = 'siswa' | 'orang_tua' | 'pengajar' | 'kelas' | 'program';
export type Tipe = 'teks' | 'tanggal' | 'jam' | 'angka' | 'ya_tidak';
export interface Kolom { f: string; label: string; wajib?: boolean; tipe?: Tipe; pilihan?: string[]; ref?: JenisRef; info?: boolean; tetap?: boolean }
export interface Entitas { kunci: string; judul: string; menu: string; idF: string; kodeF?: string; list: () => Promise<Rec[]>; kolom: Kolom[]; catatan?: string }

const JK = ['L', 'P'];
const JENJANG = ['PAUD', 'TK', 'SD', 'SMP', 'SMA', 'UMUM'];
const HARI = ['SENIN', 'SELASA', 'RABU', 'KAMIS', 'JUMAT', 'SABTU', 'MINGGU'];

export const ENTITAS: Entitas[] = [
  { kunci: 'program', judul: 'Program', menu: 'KELAS', idF: 'program_id', kodeF: 'kode_program', list: async () => ((await programCrud.list(true)) ?? []) as unknown as Rec[],
    kolom: [{ f: 'kode_program', label: 'Kode Program', wajib: true }, { f: 'nama_program', label: 'Nama Program', wajib: true }, { f: 'kategori_program', label: 'Kategori' },
      { f: 'jenjang_target', label: 'Jenjang Sasaran' }, { f: 'urutan', label: 'Urutan', tipe: 'angka' }, { f: 'deskripsi', label: 'Deskripsi' }, { f: 'catatan', label: 'Catatan' },
      { f: 'status_aktif', label: 'Aktif', tipe: 'ya_tidak', info: true }] },
  { kunci: 'pengajar', judul: 'Pengajar', menu: 'PENGAJAR', idF: 'pengajar_id', kodeF: 'kode_pengajar', list: teacherCrud.list as () => Promise<Rec[]>,
    kolom: [{ f: 'kode_pengajar', label: 'Kode Pengajar', info: true }, { f: 'nama_lengkap', label: 'Nama Lengkap', wajib: true }, { f: 'jenis_kelamin', label: 'Jenis Kelamin (L/P)', pilihan: JK },
      { f: 'no_whatsapp', label: 'No WhatsApp' }, { f: 'email', label: 'Email' }, { f: 'alamat', label: 'Alamat' }, { f: 'keahlian_utama', label: 'Keahlian Utama' },
      { f: 'tanggal_bergabung', label: 'Tanggal Bergabung', tipe: 'tanggal' }, { f: 'catatan', label: 'Catatan' }, { f: 'status_pengajar', label: 'Status', info: true }] },
  { kunci: 'kelas', judul: 'Kelas', menu: 'KELAS', idF: 'kelas_id', kodeF: 'kode_kelas', list: classCrud.list as unknown as () => Promise<Rec[]>,
    kolom: [{ f: 'kode_kelas', label: 'Kode Kelas', info: true }, { f: 'nama_kelas', label: 'Nama Kelas', wajib: true }, { f: 'program_id', label: 'Program (kode/ID)', ref: 'program', wajib: true },
      { f: 'jenjang', label: 'Jenjang', pilihan: JENJANG }, { f: 'mapel', label: 'Mapel' }, { f: 'pengajar_id', label: 'Pengajar (kode/ID)', ref: 'pengajar' },
      { f: 'kapasitas_maksimal', label: 'Kapasitas', tipe: 'angka' }, { f: 'lokasi', label: 'Lokasi' }, { f: 'tahun_ajaran', label: 'Tahun Ajaran' }, { f: 'catatan', label: 'Catatan' },
      { f: 'status_kelas', label: 'Status', info: true }] },
  { kunci: 'siswa', judul: 'Siswa', menu: 'SISWA', idF: 'siswa_id', kodeF: 'nomor_induk', list: studentCrud.list as () => Promise<Rec[]>,
    kolom: [{ f: 'nomor_induk', label: 'Nomor Induk' }, { f: 'nama_lengkap', label: 'Nama Lengkap', wajib: true }, { f: 'jenis_kelamin', label: 'Jenis Kelamin (L/P)', pilihan: JK },
      { f: 'tempat_lahir', label: 'Tempat Lahir' }, { f: 'tanggal_lahir', label: 'Tanggal Lahir', tipe: 'tanggal' }, { f: 'jenjang', label: 'Jenjang', pilihan: JENJANG },
      { f: 'kelas', label: 'Kelas Sekolah' }, { f: 'sekolah_asal', label: 'Sekolah Asal' }, { f: 'alamat', label: 'Alamat' }, { f: 'catatan', label: 'Catatan' }, { f: 'status_siswa', label: 'Status', info: true }] },
  { kunci: 'orang_tua', judul: 'Orang Tua', menu: 'ORANG_TUA', idF: 'orang_tua_id', kodeF: 'kode_orang_tua', list: parentCrud.list as unknown as () => Promise<Rec[]>,
    kolom: [{ f: 'kode_orang_tua', label: 'Kode Orang Tua', info: true }, { f: 'nama_lengkap', label: 'Nama Lengkap', wajib: true }, { f: 'hubungan', label: 'Hubungan' },
      { f: 'no_whatsapp', label: 'No WhatsApp' }, { f: 'email', label: 'Email' }, { f: 'alamat', label: 'Alamat' }, { f: 'catatan', label: 'Catatan' }],
    catatan: 'Wajib nama dan (email atau WhatsApp). Ekspor hanya berisi orang tua berstatus aktif.' },
  { kunci: 'relasi_orang_tua', judul: 'Relasi Siswa & Orang Tua', menu: 'RELASI_SISWA_ORANG_TUA', idF: 'relasi_id', list: relasiOrtuCrud.list as unknown as () => Promise<Rec[]>,
    kolom: [{ f: 'siswa_id', label: 'Siswa (nomor induk/ID)', ref: 'siswa', wajib: true, tetap: true }, { f: 'orang_tua_id', label: 'Orang Tua (kode/ID)', ref: 'orang_tua', wajib: true, tetap: true },
      { f: 'hubungan', label: 'Hubungan' }, { f: 'wali_utama', label: 'Wali Utama (YA/TIDAK)', tipe: 'ya_tidak' }, { f: 'izin_akses_nilai', label: 'Lihat Nilai (YA/TIDAK)', tipe: 'ya_tidak' },
      { f: 'izin_akses_laporan', label: 'Lihat Laporan (YA/TIDAK)', tipe: 'ya_tidak' }, { f: 'izin_notifikasi', label: 'Notifikasi (YA/TIDAK)', tipe: 'ya_tidak' }, { f: 'catatan', label: 'Catatan' }] },
  { kunci: 'relasi_kelas', judul: 'Relasi Siswa & Kelas', menu: 'RELASI_SISWA_KELAS', idF: 'relasi_kelas_id', list: () => relasiKelasCrud.list(false) as unknown as Promise<Rec[]>,
    kolom: [{ f: 'siswa_id', label: 'Siswa (nomor induk/ID)', ref: 'siswa', wajib: true, tetap: true }, { f: 'kelas_id', label: 'Kelas (kode/ID)', ref: 'kelas', wajib: true, tetap: true },
      { f: 'tanggal_mulai', label: 'Tanggal Mulai', tipe: 'tanggal' }, { f: 'tanggal_selesai', label: 'Tanggal Selesai', tipe: 'tanggal' }, { f: 'status_keikutsertaan', label: 'Status Keikutsertaan' },
      { f: 'jenis_pendaftaran', label: 'Jenis Pendaftaran' }, { f: 'nominal_biaya', label: 'Nominal Biaya', tipe: 'angka' }, { f: 'catatan', label: 'Catatan' }] },
  { kunci: 'jadwal', judul: 'Jadwal', menu: 'JADWAL', idF: 'jadwal_id', kodeF: 'kode_jadwal', list: jadwalCrud.list as unknown as () => Promise<Rec[]>,
    kolom: [{ f: 'kode_jadwal', label: 'Kode Jadwal', info: true }, { f: 'kelas_id', label: 'Kelas (kode/ID)', ref: 'kelas', wajib: true }, { f: 'pengajar_id', label: 'Pengajar (kode/ID)', ref: 'pengajar', wajib: true },
      { f: 'hari', label: 'Hari', pilihan: HARI, wajib: true }, { f: 'jam_mulai', label: 'Jam Mulai (HH:MM)', tipe: 'jam', wajib: true }, { f: 'jam_selesai', label: 'Jam Selesai (HH:MM)', tipe: 'jam', wajib: true },
      { f: 'tanggal_mulai', label: 'Tanggal Mulai', tipe: 'tanggal' }, { f: 'ruang', label: 'Ruang' }, { f: 'jenis_pertemuan', label: 'Jenis Pertemuan', pilihan: ['REGULER', 'TAMBAHAN'] },
      { f: 'catatan', label: 'Catatan' }, { f: 'status_jadwal', label: 'Status', info: true }] },
];
export const entitas = (k: string) => ENTITAS.find((e) => e.kunci === k)!;
/** Hanya data yang MERUJUK data lain yang perlu urutan. Siswa, Orang Tua, Pengajar, Program bisa kapan saja. */
export const URUTAN_IMPOR = 'Siswa, Orang Tua, Pengajar, dan Program bisa diimpor kapan saja, termasuk paling awal. Yang perlu menunggu hanya data yang merujuk data lain: Kelas (butuh Program & Pengajar), Relasi Siswa & Kelas (butuh Siswa & Kelas), dan Jadwal (butuh Kelas & Pengajar).';

/* ---------------- normalisasi nilai ---------------- */
const TZ = 'Asia/Jakarta';
const s = (v: unknown) => (v === null || v === undefined ? '' : String(v)).trim();
export function normTanggal(v: unknown): string {
  const t = s(v); if (!t) return '';
  const m = t.match(/^(\d{4})-(\d{2})-(\d{2})$/); if (m) return t;
  const dmy = t.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/); if (dmy) return `${dmy[3]}-${dmy[2]!.padStart(2, '0')}-${dmy[1]!.padStart(2, '0')}`;
  const d = new Date(t); if (isNaN(d.getTime())) return t;
  return d.toLocaleDateString('sv-SE', { timeZone: TZ });
}
export function normJam(v: unknown): string {
  const t = s(v); if (!t) return '';
  const m = t.match(/^(\d{1,2})[:.](\d{2})(?::\d{2})?$/); if (m) return `${m[1]!.padStart(2, '0')}:${m[2]}`;
  const n = Number(t); if (Number.isFinite(n) && n >= 0 && n < 1) { const mnt = Math.round(n * 1440); return `${String(Math.floor(mnt / 60)).padStart(2, '0')}:${String(mnt % 60).padStart(2, '0')}`; }
  const d = new Date(t); if (isNaN(d.getTime())) return t;
  return d.toLocaleTimeString('en-GB', { timeZone: TZ, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
}
export function normBool(v: unknown): '' | 'YA' | 'TIDAK' {
  if (v === true) return 'YA'; if (v === false) return 'TIDAK';
  const t = s(v).toUpperCase(); if (!t) return '';
  if (['YA', 'Y', 'TRUE', '1', 'AKTIF', 'YES'].includes(t)) return 'YA';
  if (['TIDAK', 'T', 'FALSE', '0', 'NONAKTIF', 'NO'].includes(t)) return 'TIDAK';
  return t as 'YA';
}
export function normNilai(k: Kolom, v: unknown): string {
  if (k.tipe === 'tanggal') return normTanggal(v);
  if (k.tipe === 'jam') return normJam(v);
  if (k.tipe === 'ya_tidak') return normBool(v);
  if (k.tipe === 'angka') { const t = s(v).replace(/[^\d.,-]/g, '').replace(/\.(?=\d{3}(\D|$))/g, '').replace(',', '.'); return t; }
  const t = s(v).replace(/\r\n?/g, '\n');
  return k.pilihan ? t.toUpperCase() : t;
}

/* ---------------- referensi (kode ↔ ID) ---------------- */
export type PetaRef = Partial<Record<JenisRef, { id: string; kode: string; nama: string }[]>>;
const REF_SUMBER: Record<JenisRef, { e: string; kode: string; nama: string }> = {
  siswa: { e: 'siswa', kode: 'nomor_induk', nama: 'nama_lengkap' }, orang_tua: { e: 'orang_tua', kode: 'kode_orang_tua', nama: 'nama_lengkap' },
  pengajar: { e: 'pengajar', kode: 'kode_pengajar', nama: 'nama_lengkap' }, kelas: { e: 'kelas', kode: 'kode_kelas', nama: 'nama_kelas' }, program: { e: 'program', kode: 'kode_program', nama: 'nama_program' },
};
export function petaDari(jenis: JenisRef, rows: Rec[]) {
  const r = REF_SUMBER[jenis]; const e = entitas(r.e);
  return rows.map((x) => ({ id: s(x[e.idF]), kode: s(x[r.kode]), nama: s(x[r.nama]) })).filter((x) => x.id);
}
export async function muatRef(jenis: JenisRef[]): Promise<PetaRef> {
  const out: PetaRef = {};
  await Promise.all([...new Set(jenis)].map(async (j) => { out[j] = petaDari(j, await entitas(REF_SUMBER[j].e).list()); }));
  return out;
}
/** Teks kolom referensi → ID. Menerima ID, kode, atau nama persis (bila unik). */
export function cariRef(peta: PetaRef, j: JenisRef, v: string): { id: string; galat?: string } {
  const t = v.trim(); if (!t) return { id: '' };
  const d = peta[j] ?? []; const k = t.toLowerCase();
  const x = d.find((r) => r.id.toLowerCase() === k) ?? d.find((r) => r.kode && r.kode.toLowerCase() === k);
  if (x) return { id: x.id };
  const n = d.filter((r) => r.nama.toLowerCase() === k);
  if (n.length === 1) return { id: n[0]!.id };
  return { id: '', galat: n.length > 1 ? `"${t}" cocok dengan ${n.length} data; pakai kode/ID.` : `"${t}" tidak ditemukan.` };
}
export const tampilRef = (peta: PetaRef, j: JenisRef, id: string) => { const x = (peta[j] ?? []).find((r) => r.id === id); return x ? x.kode || x.id : id; };
export const namaRef = (peta: PetaRef, j: JenisRef, id: string) => (peta[j] ?? []).find((r) => r.id === id)?.nama ?? '';

/* ---------------- ekspor ---------------- */
export const kepala = (e: Entitas) => ['ID (kosongkan untuk data baru)', ...e.kolom.flatMap((k) => (k.ref ? [k.label, `Nama ${k.label.split(' (')[0]} (info)`] : [k.label]))];
export function keBaris(e: Entitas, r: Rec, peta: PetaRef): string[] {
  return [s(r[e.idF]), ...e.kolom.flatMap((k) => (k.ref ? [tampilRef(peta, k.ref, s(r[k.f])), namaRef(peta, k.ref, s(r[k.f]))] : [normNilai(k, r[k.f])]))];
}

/* ---------------- impor ---------------- */
export interface BarisImpor { no: number; id: string; data: Rec; galat?: string }
export interface Rencana { baru: BarisImpor[]; ubah: BarisImpor[]; sama: BarisImpor[]; galat: BarisImpor[] }
const kunciH = (v: string) => v.toLowerCase().replace(/\(.*?\)/g, '').replace(/[^a-z]/g, '');

export function uraiMaster(e: Entitas, rows: string[][], ada: Rec[], peta: PetaRef): { rencana?: Rencana; galatUmum?: string } {
  const iH = rows.slice(0, 10).findIndex((r) => r.some((c) => kunciH(c) === 'id'));
  if (iH < 0) return { galatUmum: 'Kolom "ID" tidak ditemukan. Gunakan berkas hasil ekspor atau templat.' };
  const pos = new Map<string, number>(); rows[iH]!.forEach((c, i) => { const k = kunciH(c); if (k && !pos.has(k)) pos.set(k, i); });
  const ambil = (r: string[], label: string) => { const i = pos.get(kunciH(label)); return i === undefined ? undefined : s(r[i]); };
  const hilang = e.kolom.filter((k) => k.wajib && pos.get(kunciH(k.label)) === undefined).map((k) => k.label);
  if (hilang.length) return { galatUmum: `Kolom wajib tidak ditemukan: ${hilang.join(', ')}.` };
  const petaAda = new Map(ada.map((r) => [s(r[e.idF]), r]));
  const r: Rencana = { baru: [], ubah: [], sama: [], galat: [] };
  const dipakai = new Set<string>();
  for (let n = iH + 1; n < rows.length; n++) {
    const row = rows[n]!; if (!row.some((c) => s(c))) continue;
    const no = n + 1; const id = s(row[pos.get('id')!]);
    const lama = id ? petaAda.get(id) : undefined;
    const tolak = (g: string) => r.galat.push({ no, id, data: {}, galat: g });
    if (id && !lama) { tolak(`ID ${id} tidak ditemukan. Kosongkan ID untuk menambah data baru.`); continue; }
    if (id && dipakai.has(id)) { tolak(`ID ${id} muncul lebih dari sekali.`); continue; }
    if (id) dipakai.add(id);
    const data: Rec = {}; let galat = '';
    for (const k of e.kolom) {
      if (k.info) continue;
      const mentah = ambil(row, k.label); if (mentah === undefined) continue;
      let v = k.ref ? '' : normNilai(k, mentah);
      if (k.ref) { const c = cariRef(peta, k.ref, mentah); if (c.galat) { galat = `${k.label}: ${c.galat}`; break; } v = c.id; }
      if (!lama && k.wajib && !v) { galat = `${k.label} wajib diisi.`; break; }
      if (v && k.pilihan && !k.pilihan.includes(v)) { galat = `${k.label} harus salah satu: ${k.pilihan.join(', ')}.`; break; }
      if (v && k.tipe === 'tanggal' && !/^\d{4}-\d{2}-\d{2}$/.test(v)) { galat = `${k.label} harus tanggal (YYYY-MM-DD atau DD/MM/YYYY).`; break; }
      if (v && k.tipe === 'jam' && !/^([01]\d|2[0-3]):[0-5]\d$/.test(v)) { galat = `${k.label} harus jam HH:MM.`; break; }
      if (v && k.tipe === 'angka' && !Number.isFinite(Number(v))) { galat = `${k.label} harus angka.`; break; }
      if (v && k.tipe === 'ya_tidak' && !['YA', 'TIDAK'].includes(v)) { galat = `${k.label} harus YA atau TIDAK.`; break; }
      if (lama) {
        const lamaV = k.ref ? s(lama[k.f]) : normNilai(k, lama[k.f]);
        if (v === lamaV) continue;
        if (k.tetap) { galat = `${k.label} tidak dapat diubah lewat impor (buat relasi baru dan nonaktifkan yang lama).`; break; }
        if (!v && k.wajib) { galat = `${k.label} tidak boleh dikosongkan.`; break; }
      } else if (!v) continue;
      data[k.f] = k.tipe === 'angka' ? (v === '' ? '' : Number(v)) : k.tipe === 'ya_tidak' ? v === 'YA' : v;
    }
    if (galat) { tolak(galat); continue; }
    if (e.kunci === 'jadwal' && lama && ('jam_mulai' in data || 'jam_selesai' in data)) {
      data.jam_mulai = data.jam_mulai ?? normJam(lama.jam_mulai); data.jam_selesai = data.jam_selesai ?? normJam(lama.jam_selesai);
    }
    if (e.kunci === 'jadwal' && String(data.jam_mulai ?? '') && String(data.jam_selesai ?? '') && String(data.jam_selesai) <= String(data.jam_mulai)) { tolak('Jam selesai harus setelah jam mulai.'); continue; }
    if (!lama) r.baru.push({ no, id: '', data });
    else if (Object.keys(data).length) r.ubah.push({ no, id, data });
    else r.sama.push({ no, id, data });
  }
  return { rencana: r };
}

export interface HasilImpor { berhasil: { no: number; id: string; mode: string }[]; gagal: { no: number; alasan: string }[] }
export const imporMaster = (entitas: string, baris: BarisImpor[]) =>
  call<HasilImpor & { entitas: string }>('master.import', { entitas, baris: baris.map((b) => ({ no: b.no, id: b.id, data: b.data })) });
