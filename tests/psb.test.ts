import { describe, it, expect } from 'vitest';
import { cekBagian, ISIAN_KOSONG, kelasPerProgram, rapikan, saranUsername, type IsianPsb } from '@/services/psbService';
import { pesanAkun } from '@/pages/admin/StudentRegistrationsPage';
import type { Pendaftaran } from '@/services/psbService';

const f: IsianPsb = { ...ISIAN_KOSONG, siswa_nama: 'Aisyah Putri', siswa_jenis_kelamin: 'P', siswa_tempat_lahir: 'Bogor', siswa_tanggal_lahir: '2016-05-01', siswa_jenjang: 'SD', siswa_alamat: 'Jl. Melati 5', siswa_username: 'aisyah.putri',
  ortu_nama: 'Ahmad', ortu_hubungan: 'AYAH', ortu_no_whatsapp: '081234567890', ortu_email: 'ahmad@x.id', program_ids: ['P1', 'P2'], setuju: true };

describe('Pendaftaran siswa (25a)', () => {
  it('saran username', () => {
    expect(saranUsername('Aisyah Putri Ramadhani')).toBe('aisyah.putri');
    expect(saranUsername("Nur'aini")).toBe('nuraini');
  });
  it('cek per bagian', () => {
    expect([0, 1, 2].flatMap((b) => cekBagian(b, f))).toEqual([]);
    expect(cekBagian(0, { ...f, siswa_username: 'ab' })[0]).toMatch(/Username siswa/);
    expect(cekBagian(1, { ...f, ortu_email: '', ortu_username: '' }).join()).toMatch(/email atau username/);
    expect(cekBagian(1, { ...f, ortu_username: 'aisyah.putri' }).join()).toMatch(/berbeda/);
    expect(cekBagian(2, { ...f, program_ids: [] }).join()).toMatch(/minimal satu program/);
    expect(cekBagian(2, { ...f, program_ids: ['a', 'b', 'c'] }, 2).join()).toMatch(/Maksimal 2/);
    expect(cekBagian(2, { ...f, setuju: false }).join()).toMatch(/Centang/);
  });
  it('rapikan & kelas per program', () => {
    expect(rapikan({ ...f, siswa_nama: ' A ', ortu_email: 'AHMAD@X.ID ' })).toMatchObject({ siswa_nama: 'A', ortu_email: 'ahmad@x.id' });
    const g = kelasPerProgram('P1,P2', [{ kelas_id: 'K1', nama_kelas: 'A', program_id: 'P1', jenjang: '', kapasitas_maksimal: '' }]);
    expect(g.map((x) => x.kelas.length)).toEqual([1, 0]);
  });
  it('pesan akun', () => {
    const m = pesanAkun({ ortu_nama: 'Ahmad', siswa_nama: 'Aisyah', kode_pendaftaran: 'PSB-2026-0001' } as Pendaftaran, [{ role: 'SISWA', nama: 'Aisyah', user_id: 'U', username: 'aisyah', email: '', password_awal: 'Abc123xyz9' }], 'https://x/login');
    expect(m).toContain('aisyah / password awal Abc123xyz9');
    expect(m).toContain('PSB-2026-0001');
  });
});
