import { describe, it, expect } from 'vitest';
import { cekCatatGuru, totalRekap, type RekapGuru } from '@/services/absGuruService';

const r = (o: Partial<RekapGuru>): RekapGuru => ({ pengajar_id: 'P', nama_pengajar: 'P', jumlah_sesi: 0, HADIR: 0, TERLAMBAT: 0, IZIN: 0, SAKIT: 0, ALPA: 0, DIGANTI: 0, BELUM_DICATAT: 0, TERJADWAL: 0, menggantikan: 0, persen_hadir: null, ...o });

describe('Absensi guru (24a)', () => {
  it('total rekap & persen', () => {
    const t = totalRekap([r({ jumlah_sesi: 4, HADIR: 2, TERLAMBAT: 1, ALPA: 1 }), r({ jumlah_sesi: 3, IZIN: 1, BELUM_DICATAT: 2 })]);
    expect(t).toMatchObject({ jumlah_sesi: 7, hadir: 2, terlambat: 1, alpa: 1, izinSakit: 1, belum: 2, persen: 60 });
    expect(totalRekap([]).persen).toBeNull();
  });
  it('cek catat', () => {
    expect(cekCatatGuru({ status: 'HADIR', pengganti_id: '', keterangan: '' }, 'P1')).toBe('');
    expect(cekCatatGuru({ status: 'CUTI', pengganti_id: '', keterangan: '' }, 'P1')).toMatch(/status/);
    expect(cekCatatGuru({ status: 'IZIN', pengganti_id: '', keterangan: '' }, 'P1')).toMatch(/keterangan/);
    expect(cekCatatGuru({ status: 'DIGANTI', pengganti_id: '', keterangan: 'sakit' }, 'P1')).toMatch(/pengganti/);
    expect(cekCatatGuru({ status: 'DIGANTI', pengganti_id: 'P1', keterangan: 'sakit' }, 'P1')).toMatch(/sama/);
    expect(cekCatatGuru({ status: 'DIGANTI', pengganti_id: 'P2', keterangan: 'sakit' }, 'P1')).toBe('');
  });
});
