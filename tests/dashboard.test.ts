import { describe, it, expect } from 'vitest';
import { hitungAktif, persenKehadiran, ringkasTagihan, sesiBelumSelesai, jadwalPadaHari, pengumumanAktif, rupiahRingkas } from '@/utils/dashboard';
import { tambahHari, hariBackend, bagianTanggal, jamTeks, tanggalJakarta, selisihHari } from '@/utils/dates';
import type { SesiBelajar, Tagihan, Jadwal } from '@/types/entities';

const rk = (o: Partial<SesiBelajar['ringkasan']>) => ({ total: 0, HADIR: 0, TERLAMBAT: 0, IZIN: 0, SAKIT: 0, ALPA: 0, 'BELUM DIABSEN': 0, ...o });
const sesi = (o: Partial<SesiBelajar>): SesiBelajar => ({ sesi_id: Math.random().toString(), kelas_id: 'K', nama_kelas: 'K', tanggal: '2026-12-09', jam_mulai: '08:00', jam_selesai: '09:00', status_sesi: 'SELESAI', ringkasan: rk({}), ...o });
const tg = (o: Partial<Tagihan>): Tagihan => ({ tagihan_id: Math.random().toString(), nomor_tagihan: 'INV', siswa_id: 'S1', total_tagihan: 100, sisa_tagihan: 100, status_tagihan: 'BELUM_BAYAR', ...o });

describe('tanggal Asia/Jakarta', () => {
  it('tanggal hari ini memakai zona Jakarta', () => {
    expect(tanggalJakarta(new Date('2026-12-09T18:00:00Z'))).toBe('2026-12-10'); // 01:00 WIB
  });
  it('tambah hari melewati bulan/tahun', () => {
    expect(tambahHari('2026-12-30', 3)).toBe('2027-01-02');
    expect(selisihHari('2026-12-09', '2026-12-16')).toBe(7);
  });
  it('nama hari backend', () => {
    expect(hariBackend('2026-12-09')).toBe('RABU');
  });
  it('jam dari string atau waktu Apps Script', () => {
    expect(jamTeks('8.30')).toBe('08:30');
    expect(jamTeks('15:00')).toBe('15:00');
    expect(jamTeks('2026-12-09T08:00:00.000Z')).toBe('15:00');
    expect(bagianTanggal('2026-12-09T20:00:00Z')).toBe('2026-12-10');
  });
});

describe('ringkasan dashboard', () => {
  it('menghitung AKTIF saja', () => {
    expect(hitungAktif([{ s: 'AKTIF' }, { s: 'NONAKTIF' }, { s: 'aktif ' }], 's')).toBe(2);
  });
  it('persen kehadiran mengabaikan sesi BATAL dan BELUM DIABSEN', () => {
    const r = persenKehadiran([
      sesi({ ringkasan: rk({ total: 4, HADIR: 2, TERLAMBAT: 1, ALPA: 1 }) }),
      sesi({ status_sesi: 'BATAL', ringkasan: rk({ total: 3, ALPA: 3 }) }),
      sesi({ ringkasan: rk({ total: 2, 'BELUM DIABSEN': 2 }) }),
    ]);
    expect(r).toEqual({ persen: 75, diabsen: 4 });
    expect(persenKehadiran([]).persen).toBeNull();
  });
  it('tagihan terbuka dan jatuh tempo 7 hari memakai status backend', () => {
    const r = ringkasTagihan([
      tg({ status_tagihan: 'LUNAS', sisa_tagihan: 0 }),
      tg({ status_tagihan: 'TERLAMBAT', sisa_tagihan: 50, tanggal_jatuh_tempo: '2026-12-01' }),
      tg({ status_tagihan: 'BELUM_BAYAR', sisa_tagihan: 200, tanggal_jatuh_tempo: '2026-12-15' }),
      tg({ status_tagihan: 'DIBATALKAN', sisa_tagihan: 999 }),
      tg({ status_tagihan: 'DIBAYAR_SEBAGIAN', sisa_tagihan: 30, tanggal_jatuh_tempo: '2027-01-30' }),
    ], '2026-12-09');
    expect(r.jumlahTerbuka).toBe(3);
    expect(r.totalSisa).toBe(280);
    expect(r.jumlahTerlambat).toBe(1);
    expect(r.jatuhTempo7Hari.map((t) => t.sisa_tagihan)).toEqual([200]);
  });
  it('sesi belum selesai: sudah lewat, tidak batal, masih ada yang belum diabsen', () => {
    const list = [
      sesi({ tanggal: '2026-12-08', status_sesi: 'TERJADWAL', ringkasan: rk({ total: 3, 'BELUM DIABSEN': 1 }) }),
      sesi({ tanggal: '2026-12-10', status_sesi: 'TERJADWAL', ringkasan: rk({ total: 3, 'BELUM DIABSEN': 3 }) }),
      sesi({ tanggal: '2026-12-09', status_sesi: 'TERJADWAL', ringkasan: rk({ total: 3, 'BELUM DIABSEN': 3 }) }),
      sesi({ tanggal: '2026-12-08', status_sesi: 'BATAL', ringkasan: rk({ total: 3, 'BELUM DIABSEN': 3 }) }),
    ];
    expect(sesiBelumSelesai(list, '2026-12-09')).toHaveLength(1);
  });
  it('jadwal pada hari sesuai nama hari backend', () => {
    const j: Jadwal[] = [
      { jadwal_id: '1', kelas_id: 'A', hari: 'RABU', jam_mulai: '15:00', jam_selesai: '16:00', status_jadwal: 'AKTIF' },
      { jadwal_id: '2', kelas_id: 'B', hari: 'RABU', jam_mulai: '08:00', jam_selesai: '09:00', status_jadwal: 'AKTIF' },
      { jadwal_id: '3', kelas_id: 'C', hari: 'KAMIS', jam_mulai: '08:00', jam_selesai: '09:00', status_jadwal: 'AKTIF' },
    ];
    expect(jadwalPadaHari(j, '2026-12-09').map((x) => x.jadwal_id)).toEqual(['2', '1']);
  });
  it('pengumuman aktif terbaru dulu', () => {
    const p = pengumumanAktif([
      { status_pengumuman: 'TERBIT', tanggal_mulai: '2026-12-01', id: 1 },
      { status_pengumuman: 'NONAKTIF', tanggal_mulai: '2026-12-08', id: 2 },
      { status_pengumuman: 'TERBIT', tanggal_mulai: '2026-12-05', id: 3 },
    ]);
    expect(p.map((x) => x.id)).toEqual([3, 1]);
  });
  it('angka ringkas', () => {
    expect(rupiahRingkas(1_250_000)).toBe('1,25 jt');
    expect(rupiahRingkas(500_000)).toBe('500 rb');
  });
});
