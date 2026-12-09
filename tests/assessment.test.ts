import { describe, it, expect } from 'vitest';
import { aksiSoal, keIsoWib, keLokalWib, validasiSoal } from '@/services/assessmentService';
import { validasiPaket, validasiTugas } from '@/pages/admin/AssessmentPages2';

const soal = { jenjang: 'SD', mapel_id: 'M', materi: 'Pecahan', jenis_soal: 'PG', pertanyaan: 'x?', opsi: [{ teks: 'a', benar: true }, { teks: 'b', benar: false }], pembahasan: '' };
describe('bank soal (sejalan asmSoalValidasi_ & asmTransisi_)', () => {
  it('validasi', () => {
    expect(validasiSoal(soal)).toBe('');
    expect(validasiSoal({ ...soal, mapel_id: '' })).toMatch(/mata pelajaran/);
    expect(validasiSoal({ ...soal, opsi: [{ teks: 'a', benar: true }] })).toMatch(/2 sampai 5/);
    expect(validasiSoal({ ...soal, opsi: [{ teks: '1/2', benar: true }, { teks: '1 / 2', benar: false }] })).toMatch(/sama dengan opsi A/);
    expect(validasiSoal({ ...soal, opsi: [{ teks: 'a', benar: true }, { teks: 'b', benar: true }] })).toMatch(/tepat 1/);
    expect(validasiSoal({ ...soal, jenis_soal: 'MCMA', opsi: [{ teks: 'a', benar: true }, { teks: 'b', benar: true }] })).toMatch(/minimal 1 jawaban salah/);
    expect(validasiSoal({ ...soal, jenis_soal: 'MCMA', opsi: [{ teks: 'a', benar: true }, { teks: 'b', benar: true }, { teks: 'c', benar: false }] })).toBe('');
  });
  it('aksi status', () => {
    expect(aksiSoal('DRAFT', false, true)).toEqual(['submit_review', 'archive']);
    expect(aksiSoal('REVIEW', true, false)).toEqual(['approve', 'reject', 'publish', 'archive']);
    expect(aksiSoal('APPROVED', false, true)).toEqual(['publish', 'archive']);
    expect(aksiSoal('PUBLISHED', false, false)).toEqual([]);
    expect(aksiSoal('ARCHIVED', true, false)).toEqual([]);
  });
  it('waktu WIB', () => {
    expect(keIsoWib('2026-12-11T08:00')).toBe('2026-12-11T08:00:00+07:00');
    expect(keLokalWib('2026-12-11T01:00:00.000Z')).toBe('2026-12-11T08:00');
    expect(keLokalWib('')).toBe('');
  });
});
describe('paket & penugasan (sejalan asmPkValidasi_ & asmPgBuat_)', () => {
  const p = { nama_paket: 'K', jenis_paket: 'LATIHAN', jenjang: 'SD', kelas: '', mapel_id: 'M', materi: '', deskripsi: '', durasi_menit: '30', nilai_maksimal: '100', nilai_minimal: '70', batas_percobaan: '1', acak_soal: true, acak_jawaban: true, metode_bobot: 'SAMA' };
  it('paket', () => {
    expect(validasiPaket(p)).toBe('');
    expect(validasiPaket({ ...p, durasi_menit: '0' })).toMatch(/Durasi/);
    expect(validasiPaket({ ...p, nilai_minimal: '120' })).toMatch(/KKM/);
    expect(validasiPaket({ ...p, batas_percobaan: '11' })).toMatch(/percobaan/);
  });
  const t = { paket_id: 'P', target_tipe: 'KELAS', target_id: 'K', mulai: '2026-12-11T08:00', selesai: '2026-12-12T08:00', durasi_menit: '30', batas_percobaan: '1', instruksi: '', buka_hasil: 'LANGSUNG', buka_tanggal: '' };
  it('penugasan', () => {
    expect(validasiTugas(t)).toBe('');
    expect(validasiTugas({ ...t, target_id: '' })).toMatch(/kelas/);
    expect(validasiTugas({ ...t, selesai: '2026-12-11T07:00' })).toMatch(/setelah/);
    expect(validasiTugas({ ...t, buka_hasil: 'TANGGAL' })).toMatch(/tanggal/);
  });
});

import { aksiTka } from '@/pages/admin/TkaAdminPages';
describe('TKA (sejalan TBS.TRANSISI)', () => {
  it('aksi per status', () => {
    expect(aksiTka('DRAFT', false)).toEqual(['validate', 'archive']);
    expect(aksiTka('DIVALIDASI', false)).toEqual(['validate', 'review', 'archive']);
    expect(aksiTka('DITINJAU', true)).toEqual(['approve', 'reject']);
    expect(aksiTka('DITINJAU', false)).toEqual([]);
    expect(aksiTka('DISETUJUI', true)).toEqual(['publish', 'reject']);
    expect(aksiTka('DITERBITKAN', true)).toEqual(['archive']);
  });
});

import { validasiAturan } from '@/pages/admin/AssessmentPages3';
describe('pengaturan assessment (sejalan asmCfgValidasi_)', () => {
  it('validasi', () => {
    expect(validasiAturan('ambang_penguasaan', '75')).toBe('');
    expect(validasiAturan('ambang_penguasaan', '150')).toMatch(/1–100/);
    expect(validasiAturan('toleransi_timer_detik', '0')).toBe('');
    expect(validasiAturan('wajib_persetujuan_guru', 'YA')).toMatch(/ya atau tidak/);
    expect(validasiAturan('mcma_mode_default', 'PARTIAL_PENALTI')).toBe('');
    expect(validasiAturan('x', '1')).toMatch(/tidak dikenal/);
  });
});

import { validasiGenerator } from '@/pages/admin/GeneratorPage';
describe('generator soal AI (sejalan asmAAuto_/asmGenPrompt_)', () => {
  it('validasi', () => {
    const f = { mapel_id: 'M', materi: 'Pecahan', jumlah: '5' };
    expect(validasiGenerator(f, true)).toBe('');
    expect(validasiGenerator({ ...f, jumlah: '11' }, true)).toMatch(/10/);
    expect(validasiGenerator({ ...f, jumlah: '11' }, false)).toBe('');
    expect(validasiGenerator({ ...f, materi: ' ' }, false)).toMatch(/Materi/);
  });
});
