import { describe, it, expect } from 'vitest';
import { cekIzinGuru, jadwalHariIni, type JadwalGuru } from '@/services/absGuruService';

const j = (o: Partial<JadwalGuru>): JadwalGuru => ({ sesi_id: 'S', jadwal_id: '', tanggal: '2026-12-10', jam_mulai: '14:00', jam_selesai: '15:00', kelas_id: 'K', nama_kelas: 'K', jenis_sesi: 'REGULER', status_sesi: 'TERJADWAL', dari_jadwal: false, kehadiran: 'HARI INI', sumber_kehadiran: '', jam_masuk: '', keterangan: '', bisa_checkin: false, bisa_izin: false, ...o });

describe('Absensi guru mandiri (24c)', () => {
  it('cek izin', () => {
    expect(cekIzinGuru({ status: 'IZIN', keterangan: 'acara keluarga' })).toBe('');
    expect(cekIzinGuru({ status: 'ALPA', keterangan: 'xxx' })).toMatch(/izin atau sakit/);
    expect(cekIzinGuru({ status: 'SAKIT', keterangan: ' a ' })).toMatch(/keterangan/);
  });
  it('jadwal hari ini urut jam, tanpa batal', () => {
    const r = jadwalHariIni([j({ sesi_id: 'B', jam_mulai: '16:00' }), j({ sesi_id: 'A', jam_mulai: '08:00' }), j({ sesi_id: 'C', kehadiran: 'BATAL' }), j({ sesi_id: 'D', tanggal: '2026-12-11' })], '2026-12-10');
    expect(r.map((x) => x.sesi_id)).toEqual(['A', 'B']);
  });
});
