import { describe, it, expect } from 'vitest';
import { cekPaket, cekSoal, dariLokal, keLokal, kisiUntuk, kodeBentuk, mapelUntuk, opsiKirim, opsiKosong, teksPesan, type RefTka } from '@/pages/admin/TkaFormulir';

const b = (o: Record<string, string>, aktif = true) => ({ ...o, label: o.id, aktif }) as RefTka['jenjang'][number];
const ref: RefTka = {
  jenjang: [b({ id: 'J1' })], level: [], indikator: [], stimulus: [],
  mapel: [b({ id: 'M1', jenjang_id: 'J1' }), b({ id: 'M2', jenjang_id: 'J2' }), b({ id: 'M3' }), b({ id: 'M4' }, false)],
  kisi: [b({ id: 'K1', jenjang_id: 'J1', mapel_id: 'M1', bentuk_soal_id: 'B2' }), b({ id: 'K2', jenjang_id: 'J1', mapel_id: 'M1' }, false)],
  bentuk: [b({ id: 'B2', kode_bentuk: 'pgk-mcma' })],
};
const f = { jenjang_id: 'J1', mapel_id: 'M1', kisi_kisi_id: 'K1', pertanyaan: 'Berapakah hasil 2 + 3?', pembahasan: 'Dua ditambah tiga sama dengan lima.' };
const o = (t: string, benar = false, kat = '') => ({ teks_opsi: t, status_benar: benar, kategori_opsi: kat, pembahasan_opsi: '' });

describe('Formulir TKA (20c)', () => {
  it('filter mapel & kisi', () => {
    expect(mapelUntuk(ref, 'J1').map((m) => m.id)).toEqual(['M1', 'M3']);
    expect(kisiUntuk(ref, 'J1', 'M1').map((k) => k.id)).toEqual(['K1']);
    expect(kodeBentuk(ref, 'K1')).toBe('PGK-MCMA');
    expect(kodeBentuk(ref, 'X')).toBe('');
  });
  it('cek soal PG / MCMA / kategori', () => {
    expect(cekSoal(f, [o('4'), o('5', true)], 'PG')).toBe('');
    expect(cekSoal(f, [o('4', true), o('5', true)], 'PG')).toMatch(/tepat satu/);
    expect(cekSoal(f, [o('4'), o('')], 'PG')).toMatch(/harus diisi/);
    expect(cekSoal(f, [o('4'), o('5')], 'PGK-MCMA')).toMatch(/minimal satu/);
    expect(cekSoal(f, [o('a', false, 'BENAR'), o('b', false, '')], 'PGK-KATEGORI')).toMatch(/kategori/);
    expect(cekSoal({ ...f, pembahasan: 'pendek' }, [o('4'), o('5', true)], 'PG')).toMatch(/Pembahasan/);
    expect(cekSoal({ ...f, kisi_kisi_id: '' }, [o('4'), o('5', true)], 'PG')).toMatch(/kisi/);
  });
  it('opsi dikirim sesuai bentuk', () => {
    const k = opsiKirim([o(' a ', true, 'SALAH')], 'PGK-KATEGORI')[0]!;
    expect(k).toMatchObject({ teks_opsi: 'a', status_benar: false, kategori_opsi: 'SALAH', urutan_opsi: 1 });
    expect(opsiKirim([o('a', true, 'X')], 'PG')[0]).toMatchObject({ status_benar: true, kategori_opsi: '' });
    expect(opsiKosong('PGK-KATEGORI')).toHaveLength(3);
    expect(opsiKosong('PG')).toHaveLength(4);
  });
  it('pesan backend & waktu WIB', () => {
    expect(teksPesan(['a', { pesan: 'b' }, { kode: 'C' }])).toEqual(['a', 'b', 'C']);
    expect(dariLokal('2026-12-10T08:00')).toBe('2026-12-10T08:00:00+07:00');
    expect(keLokal('2026-12-10T01:00:00.000Z')).toBe('2026-12-10T08:00');
    expect(keLokal('')).toBe('');
  });
  it('cek paket', () => {
    const p = { nama_paket: 'Tryout 1', jenjang_id: 'J1', mapel_id: 'M1', jenis_paket: 'TRYOUT', durasi_menit: '60', tanggal_mulai: '', tanggal_selesai: '', deskripsi: '', jenis_akses: 'SEMUA', acak_soal: false, acak_opsi: false, tampilkan_pembahasan: true };
    const s = [{ soal_id: 'S1', bobot_nilai: 1 }];
    expect(cekPaket(p, s, [])).toBe('');
    expect(cekPaket({ ...p, durasi_menit: '2' }, s, [])).toMatch(/Durasi/);
    expect(cekPaket(p, [], [])).toMatch(/minimal satu soal/);
    expect(cekPaket({ ...p, jenis_akses: 'TERBATAS' }, s, [])).toMatch(/kelas atau siswa/);
    expect(cekPaket({ ...p, tanggal_mulai: '2026-12-10T08:00', tanggal_selesai: '2026-12-09T08:00' }, s, [])).toMatch(/sebelum/);
    expect(cekPaket(p, [{ soal_id: 'S1', bobot_nilai: 0 }], [])).toMatch(/Bobot/);
  });
});
