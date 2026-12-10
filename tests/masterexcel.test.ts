import { describe, it, expect } from 'vitest';
import { cariRef, entitas, kepala, keBaris, normBool, normJam, normTanggal, uraiMaster, type PetaRef } from '@/services/masterExcel';

const peta: PetaRef = {
  program: [{ id: 'PROG-001', kode: 'AHE', nama: 'Anak Hebat' }],
  pengajar: [{ id: 'PGJ-1', kode: 'G001', nama: 'Rahma' }, { id: 'PGJ-2', kode: 'G002', nama: 'Rahma' }],
  kelas: [{ id: 'KLS-1', kode: 'K-AHE-1', nama: 'AHE 1' }],
  siswa: [{ id: 'SIS-1', kode: 'NIS001', nama: 'Aisyah' }],
};

describe('ekspor/impor data master (Batch 23b)', () => {
  it('normalisasi', () => {
    expect(normTanggal('05/01/2026')).toBe('2026-01-05');
    expect(normTanggal('2026-01-04T17:00:00.000Z')).toBe('2026-01-05');
    expect(normJam('8.30')).toBe('08:30');
    expect(normJam('1899-12-30T00:52:48.000Z')).toBe('08:00'); // nilai waktu Sheets (zona LMT Jakarta 1899)
    expect(normJam(0.5)).toBe('12:00');
    expect(normBool(true)).toBe('YA'); expect(normBool('tidak')).toBe('TIDAK');
  });
  it('referensi', () => {
    expect(cariRef(peta, 'program', 'ahe').id).toBe('PROG-001');
    expect(cariRef(peta, 'program', 'Anak Hebat').id).toBe('PROG-001');
    expect(cariRef(peta, 'pengajar', 'Rahma').galat).toMatch(/2 data/);
    expect(cariRef(peta, 'kelas', 'X').galat).toMatch(/tidak ditemukan/);
  });
  it('kelas: ekspor → urai tidak berubah, lalu ubah & baru', () => {
    const e = entitas('kelas');
    const ada = [{ kelas_id: 'KLS-1', kode_kelas: 'K-AHE-1', nama_kelas: 'AHE 1', program_id: 'PROG-001', jenjang: 'SD', pengajar_id: 'PGJ-1', kapasitas_maksimal: 10, status_kelas: 'AKTIF' }];
    const h = kepala(e); const b = keBaris(e, ada[0]!, peta);
    expect(b[h.indexOf('Program (kode/ID)')]).toBe('AHE');
    expect(uraiMaster(e, [h, b], ada, peta).rencana!.sama.length).toBe(1);
    const ubah = [...b]; ubah[h.indexOf('Kapasitas')] = '12'; ubah[h.indexOf('Status')] = 'NONAKTIF';
    const baru = h.map(() => ''); baru[h.indexOf('Nama Kelas')] = 'AHE 2'; baru[h.indexOf('Program (kode/ID)')] = 'PROG-001'; baru[h.indexOf('Jenjang')] = 'sd';
    const tanpaProgram = h.map(() => ''); tanpaProgram[h.indexOf('Nama Kelas')] = 'AHE 3';
    const asing = [...b]; asing[0] = 'KLS-99';
    const r = uraiMaster(e, [['Judul'], h, ubah, baru, tanpaProgram, asing], ada, peta).rencana!;
    expect(r.ubah[0]!.data).toEqual({ kapasitas_maksimal: 12 });
    expect(r.baru[0]!.data).toEqual({ nama_kelas: 'AHE 2', program_id: 'PROG-001', jenjang: 'SD' });
    expect(r.galat.map((g) => g.no)).toEqual([5, 6]);
  });
  it('relasi: kolom tetap & ya/tidak', () => {
    const e = entitas('relasi_kelas');
    const ada = [{ relasi_kelas_id: 'RK-1', siswa_id: 'SIS-1', kelas_id: 'KLS-1', nominal_biaya: 150000 }];
    const h = kepala(e); const b = keBaris(e, ada[0]!, peta);
    const pindah = [...b]; pindah[h.indexOf('Kelas (kode/ID)')] = 'KLS-1'; pindah[h.indexOf('Nominal Biaya')] = '175.000';
    expect(uraiMaster(e, [h, pindah], ada, peta).rencana!.ubah[0]!.data).toEqual({ nominal_biaya: 175000 });
    const ro = entitas('relasi_orang_tua'); const hr = kepala(ro);
    const row = hr.map(() => ''); row[hr.indexOf('Siswa (nomor induk/ID)')] = 'NIS001'; row[hr.indexOf('Orang Tua (kode/ID)')] = 'OT-9'; row[hr.indexOf('Wali Utama (YA/TIDAK)')] = 'ya';
    expect(uraiMaster(ro, [hr, row], [], { ...peta, orang_tua: [{ id: 'OT-9', kode: '', nama: 'Ibu' }] }).rencana!.baru[0]!.data).toEqual({ siswa_id: 'SIS-1', orang_tua_id: 'OT-9', wali_utama: true });
  });
  it('jadwal: jam dikirim berpasangan dan divalidasi', () => {
    const e = entitas('jadwal'); const h = kepala(e);
    const ada = [{ jadwal_id: 'J-1', kelas_id: 'KLS-1', pengajar_id: 'PGJ-1', hari: 'SENIN', jam_mulai: '08:00', jam_selesai: '09:00' }];
    const b = keBaris(e, ada[0]!, peta); b[h.indexOf('Jam Selesai (HH:MM)')] = '09:30';
    expect(uraiMaster(e, [h, b], ada, peta).rencana!.ubah[0]!.data).toEqual({ jam_selesai: '09:30', jam_mulai: '08:00' });
    const s = [...b]; s[h.indexOf('Jam Selesai (HH:MM)')] = '07:00';
    expect(uraiMaster(e, [h, s], ada, peta).rencana!.galat[0]!.galat).toMatch(/Jam selesai/);
  });
});
