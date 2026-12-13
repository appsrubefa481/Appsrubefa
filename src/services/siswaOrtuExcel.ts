import { normNilai, normTanggal, type Kolom, type Rec } from './masterExcel';

/**
 * Impor "Siswa & Orang Tua sekaligus" (Tahap 9e). Fungsi murni, diuji di tests/siswaortu.test.ts.
 * Satu baris = satu siswa + (opsional) orang tuanya. Tidak merujuk Program/Kelas, jadi bisa diimpor paling awal.
 * Disimpan lewat rute yang sudah ada: master.import siswa → orang_tua → relasi_orang_tua
 * (validasi & hak akses sama dengan form aplikasi; nomor induk siswa baru dibuat backend, Batch 25b/23c).
 *
 * Parsial: baris tanpa data orang tua tetap menyimpan siswanya; orang tua tanpa WhatsApp/email dilewati
 * (backend mewajibkan salah satu) dan siswanya tetap tersimpan. Impor ulang file yang sama tidak menggandakan data:
 *   siswa dikenali dari Nomor Induk, atau Nama + Tanggal Lahir; orang tua dari WhatsApp/email; relasi yang sudah ada dilewati.
 */
export const KOLOM_SO = ['Nomor Induk (kosongkan untuk siswa baru)', 'Nama Siswa', 'Jenis Kelamin (L/P)', 'Tempat Lahir', 'Tanggal Lahir', 'Jenjang',
  'Kelas Sekolah', 'Sekolah Asal', 'Alamat', 'Catatan', 'Nama Orang Tua', 'Hubungan', 'No WhatsApp Orang Tua', 'Email Orang Tua'] as const;
export const LEBAR_SO = [22, 28, 10, 16, 14, 10, 12, 24, 32, 24, 28, 12, 20, 26];
export const IMPOR_SO_MAKS = 1000;

const JK = ['L', 'P'];
const JENJANG = ['PAUD', 'TK', 'SD', 'SMP', 'SMA', 'UMUM'];
const s = (v: unknown) => (v === null || v === undefined ? '' : String(v)).trim();
const kunciH = (v: string) => v.toLowerCase().replace(/\(.*?\)/g, '').replace(/[^a-z]/g, '');
const kolomSiswa: Record<string, Kolom> = {
  jenis_kelamin: { f: 'jenis_kelamin', label: 'Jenis Kelamin (L/P)', pilihan: JK },
  tanggal_lahir: { f: 'tanggal_lahir', label: 'Tanggal Lahir', tipe: 'tanggal' },
  jenjang: { f: 'jenjang', label: 'Jenjang', pilihan: JENJANG },
};

/** WhatsApp → 62xxxxxxxx (tanpa simbol); kosong bila tidak berisi angka. */
export function normWa(v: unknown): string {
  let d = s(v).replace(/\D/g, '');
  if (!d) return '';
  if (d.startsWith('0')) d = `62${d.slice(1)}`;
  else if (d.startsWith('8')) d = `62${d}`;
  return d;
}
/** Kunci pengenal orang tua: WhatsApp bila ada, selain itu email. */
export const kunciOrtu = (wa: string, email: string) => (wa ? `wa:${wa}` : email ? `em:${email.toLowerCase()}` : '');
const kunciSiswa = (nama: string, tgl: string) => `${nama.toLowerCase().replace(/\s+/g, ' ')}|${tgl}`;

export interface BarisSO { no: number; nis: string; siswa: Rec; ortu?: Rec; ortuKunci?: string; hubungan: string; catatan: string[]; galat?: string }

export function uraiSiswaOrtu(rows: string[][]): { baris: BarisSO[]; galatUmum?: string } {
  const iH = rows.slice(0, 10).findIndex((r) => r.some((c) => kunciH(s(c)) === 'namasiswa'));
  if (iH < 0) return { baris: [], galatUmum: 'Kolom "Nama Siswa" tidak ditemukan. Gunakan templat Siswa & Orang Tua.' };
  const pos = new Map<string, number>();
  rows[iH]!.forEach((c, i) => { const k = kunciH(s(c)); if (k && !pos.has(k)) pos.set(k, i); });
  const ambil = (r: string[], label: string) => { const i = pos.get(kunciH(label)); return i === undefined ? '' : s(r[i]); };
  const baris: BarisSO[] = [];
  for (let n = iH + 1; n < rows.length; n++) {
    const r = rows[n]!;
    if (!r.some((c) => s(c))) continue;
    const no = n + 1, catatan: string[] = [];
    const nama = ambil(r, 'Nama Siswa');
    const b: BarisSO = { no, nis: ambil(r, 'Nomor Induk'), siswa: {}, hubungan: ambil(r, 'Hubungan').toUpperCase(), catatan };
    if (!nama && !b.nis) { baris.push({ ...b, galat: 'Nama Siswa wajib diisi (atau Nomor Induk untuk siswa yang sudah ada).' }); continue; }
    const siswa: Rec = {};
    if (nama) siswa.nama_lengkap = nama;
    let galat = '';
    for (const [f, label] of [['jenis_kelamin', 'Jenis Kelamin'], ['tempat_lahir', 'Tempat Lahir'], ['tanggal_lahir', 'Tanggal Lahir'], ['jenjang', 'Jenjang'],
      ['kelas', 'Kelas Sekolah'], ['sekolah_asal', 'Sekolah Asal'], ['alamat', 'Alamat'], ['catatan', 'Catatan']] as const) {
      const mentah = ambil(r, label);
      if (!mentah) continue;
      const k = kolomSiswa[f];
      const v = k ? normNilai(k, mentah) : mentah;
      if (k?.pilihan && !k.pilihan.includes(v)) { galat = `${k.label} harus salah satu: ${k.pilihan.join(', ')}.`; break; }
      if (k?.tipe === 'tanggal' && !/^\d{4}-\d{2}-\d{2}$/.test(v)) { galat = 'Tanggal Lahir harus tanggal (YYYY-MM-DD atau DD/MM/YYYY).'; break; }
      siswa[f] = v;
    }
    if (galat) { baris.push({ ...b, galat }); continue; }
    b.siswa = siswa;
    const namaOrtu = ambil(r, 'Nama Orang Tua'), wa = normWa(ambil(r, 'No WhatsApp Orang Tua')), email = ambil(r, 'Email Orang Tua').toLowerCase();
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) catatan.push('Email orang tua tidak valid, orang tua dilewati.');
    else if (wa && (wa.length < 10 || wa.length > 15)) catatan.push('No WhatsApp orang tua tidak valid, orang tua dilewati.');
    else if (namaOrtu || wa || email) {
      if (!namaOrtu) catatan.push('Nama orang tua kosong, orang tua dilewati.');
      else if (!wa && !email) catatan.push('Orang tua dilewati: isi No WhatsApp atau Email (wajib di sistem). Siswa tetap disimpan.');
      else { b.ortu = { nama_lengkap: namaOrtu, ...(wa ? { no_whatsapp: wa } : {}), ...(email ? { email } : {}), ...(b.hubungan ? { hubungan: b.hubungan } : {}) }; b.ortuKunci = kunciOrtu(wa, email); }
    }
    baris.push(b);
  }
  return { baris };
}

export interface LangkahSO { no: number; siswaId?: string; siswaBaru?: Rec; nis: string; ortuKunci?: string; hubungan: string; waliUtama: boolean; catatan: string[] }
export interface RencanaSO {
  langkah: LangkahSO[];
  ortuBaru: { kunci: string; no: number; data: Rec }[];
  ortuAda: Record<string, string>;
  galat: { no: number; galat: string }[];
  ringkas: { siswaBaru: number; siswaAda: number; ortuBaru: number; ortuAda: number; relasiBaru: number; tanpaOrtu: number };
}

/** Rencana impor: cocokkan dengan data yang sudah ada agar impor ulang tidak menggandakan. */
export function rencanaSiswaOrtu(baris: BarisSO[], siswaAda: Rec[], ortuAda: Rec[], relasiAda: Rec[]): RencanaSO {
  const byNis = new Map(siswaAda.filter((x) => s(x.nomor_induk)).map((x) => [s(x.nomor_induk), s(x.siswa_id)]));
  const byNamaTgl = new Map<string, string>();
  siswaAda.forEach((x) => { if (s(x.tanggal_lahir)) byNamaTgl.set(kunciSiswa(s(x.nama_lengkap), normTanggal(x.tanggal_lahir)), s(x.siswa_id)); });
  const namaAda = new Map<string, string[]>();
  siswaAda.forEach((x) => { const k = s(x.nama_lengkap).toLowerCase().replace(/\s+/g, ' '); if (k) namaAda.set(k, [...(namaAda.get(k) ?? []), s(x.siswa_id)]); });
  const ortuMap: Record<string, string> = {};
  ortuAda.forEach((o) => {
    const wa = normWa(o.no_whatsapp), em = s(o.email).toLowerCase();
    if (wa) ortuMap[`wa:${wa}`] = s(o.orang_tua_id);
    if (em) ortuMap[`em:${em}`] = s(o.orang_tua_id);
  });
  const aktif = (x: Rec) => !['NONAKTIF', 'TIDAK_AKTIF', 'FALSE'].includes(s(x.status_relasi ?? x.status_aktif ?? 'AKTIF').toUpperCase());
  const relasi = new Set(relasiAda.filter(aktif).map((x) => `${s(x.siswa_id)}|${s(x.orang_tua_id)}`));
  const siswaPunyaWali = new Set(relasiAda.filter(aktif).map((x) => s(x.siswa_id)));

  const r: RencanaSO = { langkah: [], ortuBaru: [], ortuAda: {}, galat: [], ringkas: { siswaBaru: 0, siswaAda: 0, ortuBaru: 0, ortuAda: 0, relasiBaru: 0, tanpaOrtu: 0 } };
  const siswaDiFile = new Map<string, number>(); // kunci siswa baru di file → no baris pertama
  const ortuBaruKunci = new Set<string>();
  const waliDiFile = new Set<string>();
  const pasangan = new Set<string>();

  for (const b of baris) {
    if (b.galat) { r.galat.push({ no: b.no, galat: b.galat }); continue; }
    const catatan = [...b.catatan];
    let siswaId = '';
    const tgl = s(b.siswa.tanggal_lahir);
    if (b.nis) {
      siswaId = byNis.get(b.nis) ?? '';
      if (!siswaId) { r.galat.push({ no: b.no, galat: `Nomor induk ${b.nis} tidak ditemukan. Kosongkan untuk siswa baru (nomor dibuat otomatis).` }); continue; }
    } else if (tgl && byNamaTgl.has(kunciSiswa(s(b.siswa.nama_lengkap), tgl))) {
      siswaId = byNamaTgl.get(kunciSiswa(s(b.siswa.nama_lengkap), tgl))!;
      catatan.push('Siswa sudah terdaftar (nama & tanggal lahir sama), data siswa tidak ditambah lagi.');
    } else if (!tgl) {
      // Tanpa tanggal lahir: dianggap siswa yang sama bila hanya ada SATU siswa bernama sama (agar impor ulang tidak menggandakan).
      const sama = namaAda.get(s(b.siswa.nama_lengkap).toLowerCase().replace(/\s+/g, ' ')) ?? [];
      if (sama.length > 1) { r.galat.push({ no: b.no, galat: `Ada ${sama.length} siswa bernama "${s(b.siswa.nama_lengkap)}". Isi Nomor Induk atau Tanggal Lahir agar tidak tertukar.` }); continue; }
      if (sama.length === 1) { siswaId = sama[0]!; catatan.push('Siswa dengan nama sama sudah terdaftar, data siswa tidak ditambah lagi (isi Tanggal Lahir bila ini siswa berbeda).'); }
    }
    const kunciS = siswaId || `baru:${kunciSiswa(s(b.siswa.nama_lengkap), tgl)}:${tgl ? '' : b.no}`;
    if (!siswaId) {
      if (siswaDiFile.has(kunciS)) { r.galat.push({ no: b.no, galat: `Siswa yang sama sudah ada di baris ${siswaDiFile.get(kunciS)}. Gabungkan barisnya (satu baris per siswa).` }); continue; }
      siswaDiFile.set(kunciS, b.no);
      if (namaAda.has(s(b.siswa.nama_lengkap).toLowerCase().replace(/\s+/g, ' '))) catatan.push('Peringatan: sudah ada siswa dengan nama sama tetapi tanggal lahir berbeda; disimpan sebagai siswa baru.');
      r.ringkas.siswaBaru++;
    } else r.ringkas.siswaAda++;

    let ortuKunci: string | undefined;
    let waliUtama = false;
    if (b.ortu && b.ortuKunci) {
      ortuKunci = b.ortuKunci;
      const idOrtu = ortuMap[ortuKunci] ?? (b.ortu.email ? ortuMap[`em:${s(b.ortu.email)}`] : undefined);
      if (idOrtu) { r.ortuAda[ortuKunci] = idOrtu; if (!ortuBaruKunci.has(`ada:${ortuKunci}`)) { ortuBaruKunci.add(`ada:${ortuKunci}`); r.ringkas.ortuAda++; } }
      else if (!ortuBaruKunci.has(ortuKunci)) { ortuBaruKunci.add(ortuKunci); r.ortuBaru.push({ kunci: ortuKunci, no: b.no, data: b.ortu }); r.ringkas.ortuBaru++; }
      const pas = `${kunciS}|${ortuKunci}`;
      if ((idOrtu && siswaId && relasi.has(`${siswaId}|${idOrtu}`)) || pasangan.has(pas)) { catatan.push('Siswa dan orang tua ini sudah tersambung.'); ortuKunci = undefined; }
      else {
        pasangan.add(pas);
        waliUtama = !(siswaId && siswaPunyaWali.has(siswaId)) && !waliDiFile.has(kunciS);
        waliDiFile.add(kunciS);
        r.ringkas.relasiBaru++;
      }
    } else r.ringkas.tanpaOrtu++;

    r.langkah.push({ no: b.no, siswaId: siswaId || undefined, siswaBaru: siswaId ? undefined : b.siswa, nis: b.nis, ortuKunci, hubungan: b.hubungan, waliUtama, catatan });
  }
  return r;
}

export const PETUNJUK_SO: string[][] = [
  ['Petunjuk impor Siswa & Orang Tua sekaligus – RUBEFA'],
  ['1. Satu baris = satu siswa beserta orang tuanya. Jangan ubah baris judul.'],
  ['2. Boleh diimpor kapan saja, sebelum Program/Kelas dibuat. Siswa dimasukkan ke kelas nanti lewat Relasi Siswa & Kelas.'],
  ['3. Siswa baru: kosongkan Nomor Induk; nomor dibuat otomatis (tahun + bulan masuk + nomor urut). Isi Nomor Induk hanya untuk menambah orang tua ke siswa yang sudah ada.'],
  ['4. Data orang tua boleh dikosongkan (siswa tetap disimpan) dan dilengkapi nanti dengan mengimpor ulang baris yang sama.'],
  ['5. Orang tua wajib punya No WhatsApp atau Email. Kakak-beradik: tulis WhatsApp/email orang tua yang sama, maka dipakai satu data orang tua.'],
  ['6. Impor ulang file yang sama aman: siswa dikenali dari Nomor Induk, Nama + Tanggal Lahir, atau Nama saja bila tanggal lahir kosong dan namanya unik; orang tua dari WhatsApp/email; sambungan yang sudah ada dilewati.'],
  ['7. Jenis Kelamin: L atau P. Jenjang: PAUD, TK, SD, SMP, SMA, UMUM. Tanggal: YYYY-MM-DD atau DD/MM/YYYY. Hubungan: mis. AYAH, IBU, WALI.'],
  ['8. Orang tua pertama yang tersambung ke siswa menjadi wali utama. Izin lihat nilai, laporan, dan notifikasi aktif (dapat diubah di menu Relasi).'],
];
