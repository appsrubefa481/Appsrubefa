import { describe, it, expect } from 'vitest';
import { cariBentrok, jamHHMM, tumpang, validasiJadwal } from '@/utils/schedule';
import { perubahanJadwal } from '@/pages/admin/SchedulesPage';

describe('jam dari sheet', () => {
  it('teks HH:MM, H:MM, HH.MM, dan HH:MM:SS dibaca', () => {
    expect(jamHHMM('08:00')).toBe('08:00');
    expect(jamHHMM('8:05')).toBe('08:05');
    expect(jamHHMM('15.30')).toBe('15:30');
    expect(jamHHMM('16:00:00')).toBe('16:00');
    expect(jamHHMM('')).toBe('');
    expect(jamHHMM('25:00')).toBe('');
  });
  it('nilai waktu Sheets (ISO) dibaca dalam zona Jakarta', () => {
    expect(jamHHMM('2026-01-01T01:00:00.000Z')).toBe('08:00');
  });
});

describe('bentrok jadwal', () => {
  const a = { kelas_id: 'K1', pengajar_id: 'G1', hari: 'SENIN', mulai: '08:00', selesai: '09:00', ruang: 'R1' };
  it('tumpang tindih hanya di hari sama; bersentuhan di batas tidak dihitung', () => {
    expect(tumpang(a, { ...a, kelas_id: 'K2', mulai: '08:30', selesai: '09:30' })).toBe(true);
    expect(tumpang(a, { ...a, mulai: '09:00', selesai: '10:00' })).toBe(false);
    expect(tumpang(a, { ...a, hari: 'selasa' })).toBe(false);
  });
  it('pesan untuk pengajar, kelas, dan ruang yang sama', () => {
    const nama = { kelas: (id: string) => `Kelas ${id}`, guru: (id: string) => `Guru ${id}` };
    const lain = [
      { jadwal_id: 'J1', kelas_id: 'K9', pengajar_id: 'G1', hari: 'SENIN', mulai: '08:30', selesai: '10:00', ruang: 'R9' },
      { jadwal_id: 'J2', kelas_id: 'K1', pengajar_id: 'G2', hari: 'SENIN', mulai: '07:30', selesai: '08:15' },
      { jadwal_id: 'J3', kelas_id: 'K3', pengajar_id: 'G3', hari: 'SENIN', mulai: '08:45', selesai: '09:15', ruang: 'r1' },
      { jadwal_id: 'J4', kelas_id: 'K4', pengajar_id: 'G4', hari: 'SENIN', mulai: '08:00', selesai: '09:00', ruang: 'R4' },
    ];
    const b = cariBentrok(a, lain, nama);
    expect(b).toHaveLength(3);
    expect(b[0]).toMatch(/Guru G1 sudah mengajar Kelas K9/);
    expect(b[1]).toMatch(/Kelas K1 sudah punya jadwal/);
    expect(b[2]).toMatch(/Ruang r1/);
    expect(cariBentrok({ ...a, jadwal_id: 'J1' }, [lain[0]], nama)).toHaveLength(0);
  });
});

describe('validasi & perubahan jadwal (sejalan Jadwal.gs)', () => {
  const f = { kelas_id: 'K1', pengajar_id: 'G1', hari: ['SENIN'], jam_mulai: '08:00', jam_selesai: '09:00' };
  it('aturan wajib dan jam', () => {
    expect(validasiJadwal({ ...f, kelas_id: '' })).toMatch(/kelas/);
    expect(validasiJadwal({ ...f, hari: [] })).toMatch(/hari/);
    expect(validasiJadwal({ ...f, jam_selesai: '08:00' })).toMatch(/lebih besar/);
    expect(validasiJadwal({ ...f, jam_mulai: '8:00' })).toMatch(/JJ:MM/);
    expect(validasiJadwal(f)).toBe('');
  });
  it('ubah satu jam → kedua jam dikirim; hari tunggal', () => {
    const awal = { ...f, ruang: 'R1', jenis_pertemuan: 'REGULER', tanggal_mulai: '', catatan: '' };
    expect(perubahanJadwal(awal, { ...awal, jam_selesai: '09:30' })).toEqual({ jam_mulai: '08:00', jam_selesai: '09:30' });
    expect(perubahanJadwal(awal, { ...awal, hari: ['RABU'], ruang: 'R2' })).toEqual({ hari: 'RABU', ruang: 'R2' });
    expect(perubahanJadwal(awal, { ...awal })).toEqual({});
  });
});
