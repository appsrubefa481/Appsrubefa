import { call } from './apiClient';

/**
 * Profil Saya (ProfilSaya.gs, Batch 24b). Setiap akun hanya membaca/mengubah dirinya sendiri.
 *  profile.get {} → { akun, profil, ada_profil, kolom_ubah[], pilihan_pendidikan[] }
 *  profile.update { data } → { diubah[] } — backend hanya menerima kolom dalam kolom_ubah sesuai role.
 */
export type Profil = {
  akun: { user_id: string; nama_lengkap: string; email: string; no_whatsapp: string; username: string; role: string; status_akun: string; last_login: string };
  profil: Record<string, string>;
  ada_profil: boolean;
  kolom_ubah: string[];
  pilihan_pendidikan: string[];
};
export const profileService = {
  get: () => call<Profil>('profile.get', {}),
  update: (data: Record<string, string>) => call<{ diubah: string[] }>('profile.update', { data }),
};

export const LABEL_PROFIL: Record<string, string> = {
  nama_lengkap: 'Nama lengkap', email: 'Email', no_whatsapp: 'No. WhatsApp', jenis_kelamin: 'Jenis kelamin', alamat: 'Alamat',
  keahlian_utama: 'Keahlian / mapel utama', pendidikan_terakhir: 'Pendidikan terakhir', jurusan_pendidikan: 'Jurusan / program studi', institusi_pendidikan: 'Kampus / sekolah asal',
  sekolah_asal: 'Sekolah', kode_pengajar: 'Kode guru', kode_orang_tua: 'Kode orang tua', hubungan: 'Hubungan dengan siswa', status_pengajar: 'Status', tanggal_bergabung: 'Bergabung sejak',
  nomor_induk: 'Nomor induk', tempat_lahir: 'Tempat lahir', tanggal_lahir: 'Tanggal lahir', jenjang: 'Jenjang', kelas: 'Kelas sekolah', status_siswa: 'Status', tanggal_daftar: 'Terdaftar sejak',
};

/** Nilai awal formulir: akun untuk kolom umum, profil untuk kolom lain. */
export function nilaiAwal(p: Profil): Record<string, string> {
  const o: Record<string, string> = {};
  p.kolom_ubah.forEach((k) => { o[k] = String((k in p.akun ? (p.akun as Record<string, string>)[k] : p.profil[k]) ?? ''); });
  return o;
}
/** Hanya kolom yang berubah (dipangkas). */
export function perubahan(awal: Record<string, string>, kini: Record<string, string>) {
  const d: Record<string, string> = {};
  Object.keys(kini).forEach((k) => { if ((kini[k] ?? '').trim() !== (awal[k] ?? '').trim()) d[k] = (kini[k] ?? '').trim(); });
  return d;
}
/** Pemeriksaan ringan di sisi aplikasi (backend tetap memvalidasi). */
export function cekProfil(d: Record<string, string>) {
  if ('nama_lengkap' in d && d.nama_lengkap!.length < 3) return 'Nama lengkap minimal 3 karakter.';
  if (d.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(d.email)) return 'Format email tidak valid.';
  if (d.no_whatsapp) { const n = d.no_whatsapp.replace(/\D/g, ''); if (n.length < 10 || n.length > 15) return 'Nomor WhatsApp harus 10–15 digit.'; }
  return '';
}
