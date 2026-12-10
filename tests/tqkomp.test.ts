import { describe, it, expect } from 'vitest';
import { bandingKomposisi, dariInputWaktu, keInputWaktu, soalKeApi, validasiPaketKomp, validasiSoalKomp, type SoalKompInput, type PaketKompInput } from '@/services/tqKompService';
import { kompHasil, tkaMuatan } from '@/services/examService';

const soal: SoalKompInput = { kompetensi: 'PEDAGOGIK', bidang: '', materi: 'Asesmen formatif', bentuk: 'PG', tingkat_kesulitan: 'SEDANG', bobot_nilai: 1, pertanyaan: 'Tujuan utama asesmen formatif adalah?', pembahasan: '',
  opsi: [{ teks_opsi: 'Memberi nilai rapor', status_benar: false }, { teks_opsi: 'Memperbaiki proses belajar', status_benar: true }, { teks_opsi: 'Menyeleksi siswa', status_benar: false }] };
const paket: PaketKompInput = { nama_paket: 'Tes Ganjil', periode: '2026/2027 Ganjil', bidang: '', deskripsi: '', durasi_menit: 60, tanggal_mulai: '', tanggal_selesai: '', acak_soal: true, acak_opsi: true, tampilkan_pembahasan: false, jenis_akses: 'SEMUA', catatan: '' };

describe('tes kompetensi guru (Batch 22b)', () => {
  it('validasi soal', () => {
    expect(validasiSoalKomp(soal)).toBe('');
    expect(validasiSoalKomp({ ...soal, kompetensi: 'PROFESIONAL' })).toMatch(/bidang/);
    expect(validasiSoalKomp({ ...soal, opsi: soal.opsi.slice(0, 2) })).toMatch(/3-5/);
    expect(validasiSoalKomp({ ...soal, opsi: soal.opsi.map((o) => ({ ...o, status_benar: true })) })).toMatch(/tepat satu/);
    expect(validasiSoalKomp({ ...soal, bentuk: 'PGK-KATEGORI', opsi: soal.opsi.slice(0, 2) })).toMatch(/kategori/);
    expect(validasiSoalKomp({ ...soal, pertanyaan: 'pendek' })).toMatch(/15-1500/);
  });
  it('soalKeApi memberi kode opsi', () => {
    expect(soalKeApi(soal).opsi.map((o) => o.kode_opsi)).toEqual(['A', 'B', 'C']);
    const k = soalKeApi({ ...soal, bentuk: 'PGK-KATEGORI', opsi: [{ teks_opsi: 'x', status_benar: true, kategori_opsi: 'BENAR' }, { teks_opsi: 'y', status_benar: false, kategori_opsi: 'SALAH' }] });
    expect(k.opsi.map((o) => [o.kode_opsi, o.status_benar, o.kategori_opsi])).toEqual([['1', false, 'BENAR'], ['2', false, 'SALAH']]);
  });
  it('validasi paket & komposisi', () => {
    expect(validasiPaketKomp(paket, 5, [])).toBe('');
    expect(validasiPaketKomp({ ...paket, periode: '' }, 5, [])).toMatch(/Periode/);
    expect(validasiPaketKomp(paket, 0, [])).toMatch(/minimal satu soal/);
    expect(validasiPaketKomp({ ...paket, jenis_akses: 'TERBATAS' }, 5, [])).toMatch(/guru/);
    expect(validasiPaketKomp({ ...paket, tanggal_mulai: '2026-12-10T10:00', tanggal_selesai: '2026-12-10T09:00' }, 5, [])).toMatch(/sebelum/);
    expect(bandingKomposisi([{ kompetensi: 'PEDAGOGIK' }, { kompetensi: 'sosial' }], { PEDAGOGIK: 10, SOSIAL: 5 })).toEqual([
      { kompetensi: 'PEDAGOGIK', terpilih: 1, target: 10 }, { kompetensi: 'PROFESIONAL', terpilih: 0, target: 0 }, { kompetensi: 'KEPRIBADIAN', terpilih: 0, target: 0 }, { kompetensi: 'SOSIAL', terpilih: 1, target: 5 }]);
  });
  it('waktu WIB bolak-balik', () => {
    expect(dariInputWaktu('2026-12-10T08:00')).toBe('2026-12-10T01:00:00.000Z');
    expect(keInputWaktu('2026-12-10T01:00:00.000Z')).toBe('2026-12-10T08:00');
    expect(dariInputWaktu('')).toBe('');
  });
  it('adaptor ujian kompetensi', () => {
    const m = tkaMuatan({ sesi: { sesi_id: 'KSS-1', nama_paket: 'Tes' }, sisa_detik: 600, soal: [{ nomor: 1, soal_id: 'S1', bentuk: 'PGK-KATEGORI', pertanyaan: 'P', opsi: [{ opsi_id: 'o1', kode_opsi: '1', teks_opsi: 'x' }], kategori: ['BENAR', 'SALAH'] }], jawaban: {} });
    expect(m.soal[0]!.bentuk).toBe('KATEGORI');
    const h = kompHasil({ sesi: { nama_paket: 'Tes', skor: 80, jumlah_benar: 4 }, hasil_dibuka: true, hasil: [{ nomor: 1, pertanyaan: 'P', status: 'BENAR', bentuk: 'PG', opsi: [{ opsi_id: 'a', teks_opsi: 'A', status_benar: true }] }] });
    expect([h.terbuka, h.nilai, h.soal[0]!.opsi[0]!.kunci]).toEqual([true, 80, true]);
    const t = kompHasil({ sesi: { nama_paket: 'Tes' }, hasil_dibuka: false, pesan: 'Hasil akan dibuka pengelola.' });
    expect([t.terbuka, t.nilai, t.pesan]).toEqual([false, null, 'Hasil akan dibuka pengelola.']);
  });
});
