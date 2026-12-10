import { describe, it, expect } from 'vitest';
import { cekProfil, nilaiAwal, perubahan, type Profil } from '@/services/profileService';

const p: Profil = { akun: { user_id: 'U1', nama_lengkap: 'Bu Sari', email: 'sari@x.id', no_whatsapp: '62812', username: 'sari', role: 'PENGAJAR', status_akun: 'AKTIF', last_login: '' }, profil: { nama_lengkap: 'Sari lama', pendidikan_terakhir: 'S1', kode_pengajar: 'G-01' }, ada_profil: true, kolom_ubah: ['nama_lengkap', 'email', 'pendidikan_terakhir', 'alamat'], pilihan_pendidikan: ['S1'] };

describe('Profil Saya (24b)', () => {
  it('nilai awal: akun untuk kolom umum, profil untuk lainnya', () => {
    expect(nilaiAwal(p)).toEqual({ nama_lengkap: 'Bu Sari', email: 'sari@x.id', pendidikan_terakhir: 'S1', alamat: '' });
  });
  it('perubahan hanya kolom yang beda', () => {
    expect(perubahan(nilaiAwal(p), { ...nilaiAwal(p), alamat: ' Jl. Mawar ', nama_lengkap: 'Bu Sari ' })).toEqual({ alamat: 'Jl. Mawar' });
  });
  it('cek profil', () => {
    expect(cekProfil({ nama_lengkap: 'A' })).toMatch(/Nama/);
    expect(cekProfil({ email: 'x' })).toMatch(/email/);
    expect(cekProfil({ no_whatsapp: '0812' })).toMatch(/WhatsApp/);
    expect(cekProfil({ no_whatsapp: '0812-3456-7890', email: '' })).toBe('');
  });
});
