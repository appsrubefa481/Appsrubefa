import { describe, it, expect } from 'vitest';
import { htmlRapor, labelBulan, pilihanBulan, predikat, selisih, sorotan, teksWa, type RaporSiswa } from '@/services/raporService';

const r: RaporSiswa = {
  siswa_id: 'S1', nama_lengkap: 'Ani <b>', nomor_induk: '001', jenjang: 'SD', kelas_sekolah: '5', sekolah_asal: '', kelas: ['Bimbel A'],
  hadir: { HADIR: 6, TERLAMBAT: 1, IZIN: 1, SAKIT: 0, ALPA: 0, BELUM: 0, total: 8, persen: 87.5 }, pertemuan: [],
  latihan: [{ sumber: 'APLIKASI', jenis: 'LATIHAN', nama: 'Pecahan 1', materi: 'Pecahan', mapel: 'Matematika', tanggal: '2026-12-03', persen: 80, percobaan: 1 }],
  rata: 80, terlewat: [{ nama: 'Bilangan 2', batas: '2026-12-10' }], materi: [{ materi: 'Pecahan', persen: 80, jumlah: 1 }, { materi: 'Waktu', persen: 50, jumlah: 1 }],
  bulan_lalu: { persen_hadir: 80, rata: null }, catatan: [{ nama: 'Bu Guru', teks: 'Bagus', milik_saya: false }],
};

describe('rapor bulanan', () => {
  it('bulan', () => {
    expect(labelBulan('2026-12')).toBe('Desember 2026');
    expect(pilihanBulan('2026-02-10', 3).map((x) => x.value)).toEqual(['2026-02', '2026-01', '2025-12']);
  });
  it('predikat dan perbandingan', () => {
    expect([90, 89.9, 75, 60, 59, null].map(predikat)).toEqual(['Sangat Baik', 'Baik', 'Baik', 'Cukup', 'Perlu Bimbingan', 'Belum ada data']);
    expect(selisih(87.5, 80)).toBe('naik 7,5 dari bulan lalu');
    expect(selisih(80, null)).toBe('');
    expect(sorotan(r)).toEqual({ kuat: ['Pecahan'], latih: ['Waktu'] });
  });
  it('teks WhatsApp', () => {
    const t = teksWa(r, '2026-12', 'RUBEFA');
    expect(t).toContain('Kehadiran: 7 dari 8 pertemuan (87,5%)');
    expect(t).toContain('Tugas belum dikerjakan: Bilangan 2');
    expect(teksWa({ ...r, hadir: { ...r.hadir, HADIR: 0, TERLAMBAT: 0, IZIN: 0, total: 0, persen: null }, rata: null }, '2026-12', 'R')).not.toContain('0%');
  });
  it('cetak: satu halaman per siswa dan teks aman', () => {
    const h = htmlRapor([r, r], { bulan: '2026-12', sementara: true }, { nama: 'RUBEFA', logo: '' }, '31 Desember 2026');
    expect(h.match(/<section class="r">/g)).toHaveLength(2);
    expect(h).toContain('Ani &lt;b&gt;');
    expect(h).toContain('sementara');
  });
});
