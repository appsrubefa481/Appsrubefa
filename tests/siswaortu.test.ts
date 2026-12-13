import { describe, it, expect } from 'vitest';
import { KOLOM_SO, normWa, rencanaSiswaOrtu, uraiSiswaOrtu } from '@/services/siswaOrtuExcel';
import { URUTAN_IMPOR } from '@/services/masterExcel';

const H = [...KOLOM_SO];
const B = (o: Partial<Record<string, string>>) => H.map((h) => o[h.split(' (')[0]!] ?? '');

describe('impor Siswa & Orang Tua sekaligus', () => {
  it('normalisasi WhatsApp', () => {
    expect(normWa('0812-3456-7890')).toBe('6281234567890');
    expect(normWa('+62 812 3456 7890')).toBe('6281234567890');
    expect(normWa('81234567890')).toBe('6281234567890');
    expect(normWa('')).toBe('');
  });

  it('parsial: siswa tanpa orang tua tetap diimpor; orang tua tanpa kontak dilewati', () => {
    const u = uraiSiswaOrtu([H,
      B({ 'Nama Siswa': 'Budi', 'Jenis Kelamin': 'l' }),
      B({ 'Nama Siswa': 'Cici', 'Nama Orang Tua': 'Pak Cahyo' }),
      B({ 'Nama Siswa': 'Dodi', 'Jenis Kelamin': 'X' }),
    ]);
    expect(u.baris[0]!.siswa).toEqual({ nama_lengkap: 'Budi', jenis_kelamin: 'L' });
    expect(u.baris[0]!.ortu).toBeUndefined();
    expect(u.baris[1]!.ortu).toBeUndefined();
    expect(u.baris[1]!.catatan[0]).toContain('WhatsApp atau Email');
    expect(u.baris[2]!.galat).toContain('Jenis Kelamin');
    const r = rencanaSiswaOrtu(u.baris, [], [], []);
    expect(r.ringkas).toMatchObject({ siswaBaru: 2, tanpaOrtu: 2, ortuBaru: 0, relasiBaru: 0 });
    expect(r.galat).toHaveLength(1);
  });

  it('kakak-beradik memakai satu orang tua; wali utama per siswa', () => {
    const u = uraiSiswaOrtu([H,
      B({ 'Nama Siswa': 'Ahmad', 'Tanggal Lahir': '12/04/2016', 'Nama Orang Tua': 'Siti', Hubungan: 'ibu', 'No WhatsApp Orang Tua': '081234567890' }),
      B({ 'Nama Siswa': 'Aisyah', 'Nama Orang Tua': 'Siti', 'No WhatsApp Orang Tua': '+62 812-3456-7890' }),
    ]);
    expect(u.baris[0]!.siswa.tanggal_lahir).toBe('2016-04-12');
    const r = rencanaSiswaOrtu(u.baris, [], [], []);
    expect(r.ortuBaru).toHaveLength(1);
    expect(r.ringkas).toMatchObject({ siswaBaru: 2, ortuBaru: 1, relasiBaru: 2 });
    expect(r.langkah.every((l) => l.waliUtama && l.ortuKunci === 'wa:6281234567890' && l.hubungan !== undefined)).toBe(true);
    expect(r.langkah[0]!.hubungan).toBe('IBU');
  });

  it('impor ulang tidak menggandakan: siswa, orang tua, dan sambungan yang sudah ada dikenali', () => {
    const u = uraiSiswaOrtu([H,
      B({ 'Nama Siswa': 'Ahmad', 'Tanggal Lahir': '2016-04-12', 'Nama Orang Tua': 'Siti', 'No WhatsApp Orang Tua': '081234567890' }),
      B({ 'Nomor Induk': '202612002', 'Nama Orang Tua': 'Pak Budi', 'Email Orang Tua': 'Budi@Mail.com' }),
      B({ 'Nomor Induk': '209901001' }),
    ]);
    const siswa = [{ siswa_id: 'S1', nama_lengkap: 'Ahmad', tanggal_lahir: '2016-04-12', nomor_induk: '202612001' }, { siswa_id: 'S2', nama_lengkap: 'Budi', nomor_induk: '202612002' }];
    const ortu = [{ orang_tua_id: 'O1', no_whatsapp: '0812 3456 7890', email: '' }];
    const relasi = [{ siswa_id: 'S1', orang_tua_id: 'O1', status_relasi: 'AKTIF' }];
    const r = rencanaSiswaOrtu(u.baris, siswa, ortu, relasi);
    expect(r.ringkas).toMatchObject({ siswaBaru: 0, siswaAda: 2, ortuBaru: 1, ortuAda: 1, relasiBaru: 1 });
    expect(r.langkah[0]!.ortuKunci).toBeUndefined();
    expect(r.langkah[1]).toMatchObject({ siswaId: 'S2', ortuKunci: 'em:budi@mail.com', waliUtama: true });
    expect(r.galat[0]!.galat).toContain('tidak ditemukan');
  });

  it('tanpa tanggal lahir: nama unik dianggap siswa yang sama; nama ganda diminta melengkapi', () => {
    const u = uraiSiswaOrtu([H, B({ 'Nama Siswa': 'Budi  Santoso' }), B({ 'Nama Siswa': 'Rina' })]);
    const r = rencanaSiswaOrtu(u.baris, [{ siswa_id: 'S9', nama_lengkap: 'budi santoso' }, { siswa_id: 'R1', nama_lengkap: 'Rina' }, { siswa_id: 'R2', nama_lengkap: 'Rina' }], [], []);
    expect(r.langkah[0]).toMatchObject({ siswaId: 'S9' });
    expect(r.ringkas.siswaBaru).toBe(0);
    expect(r.galat[0]!.galat).toContain('Ada 2 siswa');
  });

  it('siswa sama dua kali di file ditolak', () => {
    const u = uraiSiswaOrtu([H, B({ 'Nama Siswa': 'Rina', 'Tanggal Lahir': '2015-01-01' }), B({ 'Nama Siswa': 'rina', 'Tanggal Lahir': '2015-01-01' })]);
    expect(rencanaSiswaOrtu(u.baris, [], [], []).galat[0]!.galat).toContain('baris 2');
  });

  it('pesan urutan: siswa & orang tua bebas diimpor lebih dulu', () => {
    expect(URUTAN_IMPOR).toContain('Siswa, Orang Tua');
    expect(URUTAN_IMPOR).toContain('kapan saja');
  });
});
