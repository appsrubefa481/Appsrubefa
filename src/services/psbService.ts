import { call } from './apiClient';

/**
 * Pendaftaran siswa baru (PendaftaranSiswa.gs, Batch 25a).
 *  Publik: psb.form {} → { lembaga, program[], jenjang[], hubungan[], maks_program } · psb.submit { data } → { kode_pendaftaran }
 *  Admin (SUPERADMIN/ADMIN): psb.list { status } · psb.get { id } → { pendaftaran, ortu_cocok[], kelas[] }
 *    psb.approve { id, orang_tua_id?, kelas?: string[], nomor_induk?, buat_akun_siswa?, buat_akun_ortu? } → { siswa_id, nomor_induk (Batch 25b, otomatis), orang_tua_id, kelas_ids, akun[] (password_awal sekali tampil) }
 *    psb.reject { id, alasan ≥ 5 }
 */
export type ProgramPsb = { program_id: string; nama_program: string; kategori_program: string; deskripsi: string; jenjang_target: string };
export type FormPsb = { lembaga: string; program: ProgramPsb[]; jenjang: string[]; hubungan: string[]; maks_program: number };
export type IsianPsb = {
  siswa_nama: string; siswa_panggilan: string; siswa_jenis_kelamin: string; siswa_tempat_lahir: string; siswa_tanggal_lahir: string; siswa_jenjang: string; siswa_kelas: string; siswa_sekolah: string; siswa_alamat: string;
  siswa_username: string; siswa_email: string;
  ortu_nama: string; ortu_hubungan: string; ortu_no_whatsapp: string; ortu_email: string; ortu_username: string; ortu_pekerjaan: string; ortu_alamat: string;
  program_ids: string[]; jadwal_diharapkan: string; catatan: string; setuju: boolean; situs_web: string;
};
export type Pendaftaran = Record<string, string> & { pendaftaran_id: string; kode_pendaftaran: string; status_pendaftaran: string; siswa_nama: string; ortu_nama: string; program_nama: string; program_ids: string; tanggal_daftar: string };
export type KelasPsb = { kelas_id: string; nama_kelas: string; program_id: string; jenjang: string; kapasitas_maksimal: string };
export type OrtuCocok = { orang_tua_id: string; nama_lengkap: string; no_whatsapp: string; email: string; login_user_id: string };
export type AkunBaru = { role: string; nama: string; user_id: string; username: string; email: string; password_awal: string };

export const psbService = {
  form: () => call<FormPsb>('psb.form', {}),
  submit: (data: IsianPsb) => call<{ kode_pendaftaran: string }>('psb.submit', { data }),
  list: (status: string) => call<{ items: Pendaftaran[]; total: number }>('psb.list', { status }),
  get: (id: string) => call<{ pendaftaran: Pendaftaran; ortu_cocok: OrtuCocok[]; kelas: KelasPsb[] }>('psb.get', { id }),
  approve: (d: { id: string; orang_tua_id?: string; kelas?: string[]; nomor_induk?: string; buat_akun_siswa: boolean; buat_akun_ortu: boolean }) =>
    call<{ siswa_id: string; nomor_induk?: string; orang_tua_id: string; kelas_ids: string[]; akun: AkunBaru[] }>('psb.approve', d),
  reject: (id: string, alasan: string) => call('psb.reject', { id, alasan }),
};

export const ISIAN_KOSONG: IsianPsb = {
  siswa_nama: '', siswa_panggilan: '', siswa_jenis_kelamin: '', siswa_tempat_lahir: '', siswa_tanggal_lahir: '', siswa_jenjang: '', siswa_kelas: '', siswa_sekolah: '', siswa_alamat: '',
  siswa_username: '', siswa_email: '', ortu_nama: '', ortu_hubungan: '', ortu_no_whatsapp: '', ortu_email: '', ortu_username: '', ortu_pekerjaan: '', ortu_alamat: '',
  program_ids: [], jadwal_diharapkan: '', catatan: '', setuju: false, situs_web: '',
};

const USER_RE = /^[a-z0-9._-]{4,30}$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
/** Saran username dari nama: "Aisyah Putri" → "aisyah.putri". */
export function saranUsername(nama: string) {
  return nama.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9 ]/g, '').trim().split(/\s+/).slice(0, 2).join('.').slice(0, 30);
}
/** Pemeriksaan per bagian (sejalan psbValidasi_). bagian: 0 siswa, 1 orang tua, 2 program & kirim. */
export function cekBagian(b: number, f: IsianPsb, maksProgram = 5): string[] {
  const e: string[] = [];
  if (b === 0) {
    if (f.siswa_nama.trim().length < 3) e.push('Nama lengkap siswa minimal 3 karakter.');
    if (!['L', 'P'].includes(f.siswa_jenis_kelamin)) e.push('Pilih jenis kelamin siswa.');
    if (!f.siswa_tempat_lahir.trim()) e.push('Tempat lahir wajib diisi.');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(f.siswa_tanggal_lahir)) e.push('Tanggal lahir wajib diisi.');
    if (!f.siswa_jenjang) e.push('Pilih jenjang sekolah.');
    if (f.siswa_alamat.trim().length < 5) e.push('Alamat minimal 5 karakter.');
    if (!USER_RE.test(f.siswa_username.trim().toLowerCase())) e.push('Username siswa 4–30 karakter: huruf kecil, angka, titik, garis bawah, atau strip.');
    if (f.siswa_email.trim() && !EMAIL_RE.test(f.siswa_email.trim())) e.push('Format email siswa tidak valid.');
  } else if (b === 1) {
    if (f.ortu_nama.trim().length < 3) e.push('Nama orang tua/wali minimal 3 karakter.');
    if (!f.ortu_hubungan) e.push('Pilih hubungan dengan siswa.');
    const wa = f.ortu_no_whatsapp.replace(/\D/g, '');
    if (wa.length < 10 || wa.length > 15) e.push('Nomor WhatsApp 10–15 digit.');
    if (f.ortu_email.trim() && !EMAIL_RE.test(f.ortu_email.trim())) e.push('Format email orang tua tidak valid.');
    if (f.ortu_username.trim() && !USER_RE.test(f.ortu_username.trim().toLowerCase())) e.push('Username orang tua 4–30 karakter: huruf kecil, angka, titik, garis bawah, atau strip.');
    if (!f.ortu_email.trim() && !f.ortu_username.trim()) e.push('Isi email atau username untuk akun orang tua.');
    if (f.ortu_username.trim() && f.ortu_username.trim().toLowerCase() === f.siswa_username.trim().toLowerCase()) e.push('Username orang tua harus berbeda dari username siswa.');
    if (f.ortu_email.trim() && f.ortu_email.trim().toLowerCase() === f.siswa_email.trim().toLowerCase()) e.push('Email orang tua harus berbeda dari email siswa.');
  } else {
    if (!f.program_ids.length) e.push('Pilih minimal satu program.');
    if (f.program_ids.length > maksProgram) e.push(`Maksimal ${maksProgram} program.`);
    if (!f.setuju) e.push('Centang pernyataan bahwa data sudah benar.');
  }
  return e;
}
/** Isian siap kirim (dipangkas, huruf kecil untuk akun). */
export function rapikan(f: IsianPsb): IsianPsb {
  const o = { ...f } as Record<string, unknown>;
  Object.keys(o).forEach((k) => { if (typeof o[k] === 'string') o[k] = (o[k] as string).trim(); });
  const r = o as IsianPsb;
  return { ...r, siswa_username: r.siswa_username.toLowerCase(), siswa_email: r.siswa_email.toLowerCase(), ortu_username: r.ortu_username.toLowerCase(), ortu_email: r.ortu_email.toLowerCase() };
}
/** Kelas yang cocok per program pilihan (untuk persetujuan admin). */
export function kelasPerProgram(programIds: string, kelas: KelasPsb[]) {
  return programIds.split(',').filter(Boolean).map((p) => ({ program_id: p, kelas: kelas.filter((k) => k.program_id === p) }));
}
