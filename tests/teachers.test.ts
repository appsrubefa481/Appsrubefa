import { describe, it, expect } from 'vitest';
import { dataPengajar, validasiPengajar } from '@/pages/admin/TeachersPage';
import { PENGAJAR_FIELDS } from '@/services/teacherService';

const kosong = Object.fromEntries(PENGAJAR_FIELDS.map((k) => [k, ''])) as Record<(typeof PENGAJAR_FIELDS)[number], string>;

describe('formulir pengajar (sejalan pengajar.gs)', () => {
  it('nama wajib; email atau WhatsApp wajib; format', () => {
    expect(validasiPengajar({ ...kosong, email: 'a@b.co' })).toMatch(/Nama/);
    expect(validasiPengajar({ ...kosong, nama_lengkap: 'Ust. Rahma' })).toMatch(/email atau nomor WhatsApp/);
    expect(validasiPengajar({ ...kosong, nama_lengkap: 'Ust. Rahma', email: 'rahma@' })).toMatch(/email/);
    expect(validasiPengajar({ ...kosong, nama_lengkap: 'Ust. Rahma', no_whatsapp: '0812-3456-7890' })).toBe('');
  });
  it('duplikat email/WhatsApp dengan pengajar lain ditolak (backend tidak mengecek saat ubah)', () => {
    const lain = [{ pengajar_id: 'G2', nama_lengkap: 'Ust. Ali', email: 'ali@x.id', no_whatsapp: '0812 1111 2222' }];
    expect(validasiPengajar({ ...kosong, nama_lengkap: 'A', email: 'ALI@x.id' }, lain)).toMatch(/Ust. Ali/);
    expect(validasiPengajar({ ...kosong, nama_lengkap: 'A', no_whatsapp: '081211112222' }, lain)).toMatch(/Ust. Ali/);
    expect(validasiPengajar({ ...kosong, nama_lengkap: 'A', no_whatsapp: '081299998888' }, lain)).toBe('');
  });
  it('tambah: hanya field terisi; email huruf kecil. Ubah: hanya yang berubah', () => {
    expect(dataPengajar({ ...kosong, nama_lengkap: ' Ust. Rahma ', email: 'R@X.ID' }, 'tambah')).toEqual({ nama_lengkap: 'Ust. Rahma', email: 'r@x.id' });
    const awal = { ...kosong, nama_lengkap: 'Ust. Rahma', email: 'r@x.id', keahlian_utama: 'Tahsin' };
    expect(dataPengajar({ ...awal, keahlian_utama: 'Tahfidz' }, 'ubah', awal)).toEqual({ keahlian_utama: 'Tahfidz' });
    expect(dataPengajar({ ...awal, keahlian_utama: '' }, 'ubah', awal)).toEqual({ keahlian_utama: '' });
  });
});

import { pesanAkun } from '@/services/parentService';
describe('pesan akun pengajar', () => {
  it('menyebut akun pengajar', () => {
    expect(pesanAkun('Ust. Rahma', { username: 'pgr-1', password_awal: 'Ab3xYz9kLm' }, 'https://x', 'PENGAJAR')).toMatch(/akun pengajar/);
  });
});
