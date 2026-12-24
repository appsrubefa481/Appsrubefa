import { call } from './apiClient';

export type DaftarAkun = { pendaftaran_id: string; tanggal_daftar?: unknown; nama_lengkap: string; email?: string; username?: string; no_whatsapp?: string; role_diminta?: string; keterangan?: string; status_pendaftaran?: string; alasan_tolak?: string; user_id_dibuat?: string; tanggal_putus?: unknown };

/** Pendaftaran akun (khusus SUPERADMIN), terbaru di atas. Dipakai halaman Pendaftaran & Akun dan lonceng notifikasi. */
export async function daftarPendaftaranAkun(status: string): Promise<DaftarAkun[]> {
  const d = await call<{ items: DaftarAkun[] }>('auth.registrations.list', { status });
  return [...(d?.items ?? [])].reverse();
}
