import { describe, it, expect } from 'vitest';
import { KOLOM_TKA, kunciDariOpsi, muatanTka, rencanaImporTka, soalTkaKeBaris, uraiLembarTka, type SoalTkaEkspor } from '@/services/tkaExcel';
import { cekAgenda, perluAgenda, type JadwalGuru } from '@/services/absGuruService';
import type { RefTka } from '@/pages/admin/TkaFormulir';

const rb = (o: Record<string, string>) => ({ aktif: true, label: o.id ?? '', ...o }) as RefTka['kisi'][number];
const ref: RefTka = {
  jenjang: [rb({ id: 'SD' })], mapel: [rb({ id: 'MTK' })], indikator: [], level: [], stimulus: [rb({ id: 'STM1', mapel_id: 'MTK' })],
  bentuk: [rb({ id: 'B1', kode_bentuk: 'PG' }), rb({ id: 'B2', kode_bentuk: 'PGK-MCMA' }), rb({ id: 'B3', kode_bentuk: 'PGK-KATEGORI' })],
  kisi: [rb({ id: 'K1', kode_kisi: 'KK-01', jenjang_id: 'SD', mapel_id: 'MTK', bentuk_soal_id: 'B1' }), rb({ id: 'K2', jenjang_id: 'SD', mapel_id: 'MTK', bentuk_soal_id: 'B2' }),
    rb({ id: 'K3', jenjang_id: 'SD', mapel_id: 'MTK', bentuk_soal_id: 'B3' })],
};
const H = [...KOLOM_TKA];
const baris = (o: Partial<Record<(typeof KOLOM_TKA)[number], string>>) => H.map((h) => o[h] ?? '');
const P = 'Berapa hasil dari tiga kali empat?', PB = 'Tiga kali empat sama dengan dua belas.';

describe('impor Excel TKA', () => {
  it('soal PG baru: kisi lewat kode, jenjang & mapel ikut kisi', () => {
    const u = uraiLembarTka([H, baris({ 'ID Kisi-kisi': 'kk-01', Pertanyaan: P, 'Pilihan A': '7', 'Pilihan B': '12', 'Pilihan C': '34', Kunci: 'b', Pembahasan: PB })], ref);
    expect(u.galatUmum).toBe('');
    const d = u.hasil[0]!.data!;
    expect(d).toMatchObject({ kisi_kisi_id: 'K1', jenjang_id: 'SD', mapel_id: 'MTK', kode: 'PG', tingkat_kesulitan: 'SEDANG' });
    expect(d.opsi.map((o) => o.status_benar)).toEqual([false, true, false]);
  });
  it('kategori: kunci per pernyataan; jumlah harus cocok', () => {
    const ok = uraiLembarTka([H, baris({ 'ID Kisi-kisi': 'K3', Pertanyaan: P, 'Pilihan A': 'p1', 'Pilihan B': 'p2', Kunci: 'BENAR, SALAH', Pembahasan: PB })], ref).hasil[0]!;
    expect(ok.data!.opsi.map((o) => o.kategori_opsi)).toEqual(['BENAR', 'SALAH']);
    const salah = uraiLembarTka([H, baris({ 'ID Kisi-kisi': 'K3', Pertanyaan: P, 'Pilihan A': 'p1', 'Pilihan B': 'p2', Kunci: 'BENAR', Pembahasan: PB })], ref).hasil[0]!;
    expect(salah.galat).toContain('harus sama');
  });
  it('galat baris: kisi tak dikenal, PG dua kunci, pilihan berceleah, kolom hilang', () => {
    const r = uraiLembarTka([H,
      baris({ 'ID Kisi-kisi': 'X', Pertanyaan: P, 'Pilihan A': 'a', 'Pilihan B': 'b', Kunci: 'A', Pembahasan: PB }),
      baris({ 'ID Kisi-kisi': 'K1', Pertanyaan: P, 'Pilihan A': 'a', 'Pilihan B': 'b', Kunci: 'A,B', Pembahasan: PB }),
      baris({ 'ID Kisi-kisi': 'K2', Pertanyaan: P, 'Pilihan A': 'a', 'Pilihan C': 'c', Kunci: 'A', Pembahasan: PB }),
    ], ref).hasil;
    expect(r[0]!.galat).toContain('tidak dikenal');
    expect(r[1]!.galat).toContain('satu kunci');
    expect(r[2]!.galat).toContain('kosong');
    expect(uraiLembarTka([['Pertanyaan']], ref).galatUmum).toContain('Kolom wajib');
  });
  const lama: SoalTkaEkspor = { soal_id: 'S1', kode_soal: 'TKA-1', status_soal: 'DRAFT', jenjang_id: 'SD', mapel_id: 'MTK', kisi_kisi_id: 'K1', bentuk_soal_id: 'B1', stimulus_id: '',
    judul_soal: '', pertanyaan: P, pembahasan: PB, tingkat_kesulitan: 'SEDANG',
    opsi: [{ kode_opsi: 'B', teks_opsi: '12', kategori_opsi: '', urutan_opsi: 2, status_benar: true, pembahasan_opsi: 'benar' }, { kode_opsi: 'A', teks_opsi: '7', kategori_opsi: '', urutan_opsi: 1, status_benar: false, pembahasan_opsi: '' }] };
  it('ekspor → impor ulang tanpa perubahan = dilewati; ubah = revisi; status terbit ditolak', () => {
    const row = soalTkaKeBaris(lama, ref);
    expect(row[H.indexOf('Kunci')]).toBe('B');
    expect(kunciDariOpsi(lama.opsi.slice().sort((a, b) => a.urutan_opsi - b.urutan_opsi), 'PG')).toBe('B');
    const sama = uraiLembarTka([H, row], ref).hasil;
    expect(rencanaImporTka(sama, [lama]).sama).toHaveLength(1);
    const ubah = [...row]; ubah[H.indexOf('Pertanyaan')] = 'Berapa hasil dari tiga kali empat? (revisi)';
    const r = rencanaImporTka(uraiLembarTka([H, ubah], ref).hasil, [lama]);
    expect(r.revisi).toHaveLength(1);
    expect(rencanaImporTka(uraiLembarTka([H, ubah], ref).hasil, [{ ...lama, status_soal: 'DITERBITKAN' }]).galat[0]!.galat).toContain('tidak bisa direvisi');
    expect(rencanaImporTka(uraiLembarTka([H, ubah], ref).hasil, []).galat[0]!.galat).toContain('tidak ditemukan');
    const m = muatanTka(r.revisi[0]!.b.data!, lama) as { opsi: { pembahasan_opsi: string; status_benar: boolean }[] };
    expect(m.opsi[1]).toMatchObject({ pembahasan_opsi: 'benar', status_benar: true });
  });
});

describe('agenda kelas guru', () => {
  it('materi wajib dan batas panjang', () => {
    expect(cekAgenda({ materi_ajar: 'ab', kegiatan_pembelajaran: '', catatan_kelas: '' })).toContain('minimal 3');
    expect(cekAgenda({ materi_ajar: 'Pecahan', kegiatan_pembelajaran: '', catatan_kelas: 'x'.repeat(1001) })).toContain('terlalu panjang');
    expect(cekAgenda({ materi_ajar: 'Pecahan', kegiatan_pembelajaran: '', catatan_kelas: '' })).toBe('');
  });
  it('penanda agenda belum diisi hanya untuk jadwal hadir', () => {
    const j = (k: string, a?: boolean) => ({ kehadiran: k, agenda_terisi: a }) as JadwalGuru;
    expect(perluAgenda(j('HADIR', false))).toBe(true);
    expect(perluAgenda(j('TERLAMBAT', true))).toBe(false);
    expect(perluAgenda(j('IZIN', false))).toBe(false);
    expect(perluAgenda(j('HADIR'))).toBe(false);
  });
});
