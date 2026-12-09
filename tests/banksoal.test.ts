import { describe, it, expect } from 'vitest';
import readXlsxFile from 'read-excel-file/node';
import { idDrive, jenisKeKode, KOLOM, muatanKirim, rencanaImpor, sidikSoal, soalKeBaris, uraiLembar } from '@/services/bankSoalExcel';
import type { Mapel, SoalDetail } from '@/services/assessmentService';
import { kolomExcel, tulisXlsx } from '@/utils/excel';
import { cekGambar, ukuranBaru } from '@/utils/gambar';
import { muatanGambar } from '@/components/shared/PemilihGambar';

const mapel: Mapel[] = [{ mapel_id: 'MP-MTK', kode_mapel: 'MTK', nama_mapel: 'Matematika', jenjang: 'SD', status_aktif: true }];
const lama: SoalDetail = {
  soal_id: 'SOAL-1', versi: 1, jenjang: 'SD', kelas: '4', mapel_id: 'MP-MTK', materi: 'Pecahan', submateri: '', jenis_soal: 'PG', tingkat_kesulitan: 'SEDANG',
  pertanyaan: 'Berapa 1/2 + 1/2?', status_soal: 'PUBLISHED', sumber_soal: 'MANUAL', pembuat_soal: 'U1', jumlah_opsi: 3, ada_gambar: true, ada_versi_terbit_lama: false, tanggal_dibuat: '',
  materi_id: '', cp: '', tp: '', opsi: [{ opsi_id: 'o1', kode_opsi: 'A', teks_opsi: '1', benar: true }, { opsi_id: 'o2', kode_opsi: 'B', teks_opsi: '2', benar: false }, { opsi_id: 'o3', kode_opsi: 'C', teks_opsi: '1/4', benar: false }],
  pembahasan: 'Dua setengah = 1.', gambar_soal: 'FILEAAAAAAAAAAA', kunci_terlihat: true, daftar_versi: [],
};
const nama = (id: string) => (id === 'MP-MTK' ? 'Matematika' : id);

describe('ekspor/impor bank soal (Batch 21a)', () => {
  it('idDrive & jenis', () => {
    expect(idDrive('https://drive.google.com/file/d/1AbCdEfGhIjK/view?usp=sharing')).toBe('1AbCdEfGhIjK');
    expect(idDrive('https://drive.google.com/open?id=1AbCdEfGhIjK')).toBe('1AbCdEfGhIjK');
    expect(idDrive('bukan tautan')).toBe('');
    expect(jenisKeKode('pg kompleks')).toBe('MCMA');
    expect(jenisKeKode('')).toBe('PG');
  });
  it('ekspor → urai → tidak berubah', () => {
    const rows = [[...KOLOM], soalKeBaris(lama, nama)];
    const u = uraiLembar(rows, mapel);
    expect(u.galatUmum).toBe('');
    expect(u.hasil[0]!.data).toBeTruthy();
    expect(sidikSoal(u.hasil[0]!.data!)).toBe(sidikSoal(lama));
    const r = rencanaImpor(u.hasil, [lama]);
    expect([r.baru.length, r.revisi.length, r.sama.length, r.galat.length]).toEqual([0, 0, 1, 0]);
  });
  it('revisi, baru, dan galat', () => {
    const ubah = soalKeBaris(lama, nama); ubah[8] = 'Berapa 1/2 + 1/2 ?? (revisi)'; ubah[14] = 'a';
    const baru = soalKeBaris(lama, nama); baru[0] = ''; baru[8] = 'Soal baru'; baru[3] = 'mtk'; baru[16] = '';
    const salah = soalKeBaris(lama, nama); salah[0] = ''; salah[14] = 'E';
    const asing = soalKeBaris(lama, nama); asing[0] = 'SOAL-X';
    const kosongMapel = soalKeBaris(lama, nama); kosongMapel[0] = ''; kosongMapel[3] = 'Biologi';
    const u = uraiLembar([['Judul bebas'], [...KOLOM], ubah, [], baru, salah, asing, kosongMapel], mapel);
    const r = rencanaImpor(u.hasil, [lama]);
    expect(r.revisi.map((x) => x.b.baris)).toEqual([3]);
    expect(r.baru.map((x) => x.baris)).toEqual([5]);
    expect(r.galat.map((x) => x.baris)).toEqual([6, 7, 8]);
    expect(r.galat[0]!.galat).toMatch(/Jawaban Benar "E"/);
    expect(r.galat[2]!.galat).toMatch(/Biologi/);
    expect(muatanKirim(r.baru[0]!.data!)).not.toHaveProperty('gambar_drive');
    expect(muatanKirim(r.revisi[0]!.b.data!, lama)).not.toHaveProperty('gambar_drive');
  });
  it('gambar: ganti, hapus, tetap', () => {
    const b = soalKeBaris(lama, nama); b[16] = 'https://drive.google.com/file/d/FILEBBBBBBBBBBB/view';
    const h = soalKeBaris(lama, nama); h[16] = 'hapus';
    const [x, y] = uraiLembar([[...KOLOM], b, h], mapel).hasil;
    expect(muatanKirim(x!.data!, lama).gambar_drive).toBe('FILEBBBBBBBBBBB');
    expect(muatanKirim(y!.data!, lama).gambar_hapus).toBe(true);
  });
  it('kolom wajib hilang', () => {
    expect(uraiLembar([['Pertanyaan', 'Jenjang']], mapel).galatUmum).toMatch(/Mapel/);
    expect(uraiLembar([['a', 'b']], mapel).galatUmum).toMatch(/Pertanyaan/);
  });
  it('tulis xlsx lalu baca ulang', async () => {
    expect(kolomExcel(0)).toBe('A'); expect(kolomExcel(26)).toBe('AA');
    const blob = tulisXlsx([{ nama: 'Soal', baris: [[...KOLOM], soalKeBaris(lama, nama)] }, { nama: 'Petunjuk', baris: [['Isi <tanda> & "kutip"']] }]);
    const sheets = await readXlsxFile(new Uint8Array(await blob.arrayBuffer()) as unknown as Parameters<typeof readXlsxFile>[0]);
    expect(sheets.map((s) => s.sheet)).toEqual(['Soal', 'Petunjuk']);
    expect(sheets[0]!.data[1]![8]).toBe('Berapa 1/2 + 1/2?');
    expect(sheets[1]!.data[0]![0]).toBe('Isi <tanda> & "kutip"');
  });
});

describe('gambar soal', () => {
  it('ukuran & jenis', () => {
    expect(ukuranBaru(3200, 1600)).toEqual({ w: 1600, h: 800 });
    expect(ukuranBaru(800, 600)).toEqual({ w: 800, h: 600 });
    expect(cekGambar({ type: 'image/svg+xml', size: 10 })).toMatch(/PNG/);
    expect(cekGambar({ type: 'image/png', size: 10 })).toBe('');
  });
  it('muatan gambar ke API', () => {
    expect(muatanGambar({ jenis: 'tetap' }, true)).toEqual({});
    expect(muatanGambar({ jenis: 'hapus' }, true)).toEqual({ gambar_hapus: true });
    expect(muatanGambar({ jenis: 'hapus' }, false)).toEqual({});
    expect(muatanGambar({ jenis: 'drive', tautan: 'https://drive.google.com/file/d/1AbCdEfGhIjK/view' }, false)).toEqual({ gambar_drive: '1AbCdEfGhIjK' });
  });
});
