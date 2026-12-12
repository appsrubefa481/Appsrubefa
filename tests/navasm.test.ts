import { describe, it, expect } from 'vitest';
import { STAFF_NAV, RUTE_LAMA, ALL_NAV_ITEMS, canSee, visibleStaffNav } from '@/config/navigation';
import { tabTerlihat, tabAktif } from '@/components/shared/TabbedPage';
import { TAB_BANK_SOAL, TAB_PAKET, TAB_HASIL, TAB_REFERENSI } from '@/pages/admin/AssessmentHub';
import { akhirJendelaTka, statusJadwalTka } from '@/pages/admin/TkaAdminPages';
import type { MenuPermission } from '@/types/api';

const m = (kode: string, lihat = true): MenuPermission => ({ kode_menu: kode, nama_menu: kode, lihat, tambah: false, ubah: false, hapus: false, verifikasi: false, batasan_data: '' });
const grup = (k: string) => STAFF_NAV.find((g) => g.key === k)!;

describe('struktur menu Assessment (Batch 26a)', () => {
  it('Assessment Reguler berisi 6 menu sesuai urutan', () => {
    expect(grup('assessment').items.map((i) => i.label)).toEqual(['Ringkasan', 'Bank Soal', 'Paket & Penugasan', 'Hasil & Analisis', 'Generator Soal AI', 'Referensi & Pengaturan']);
  });
  it('Modul TKA berisi 3 menu sesuai urutan', () => {
    expect(grup('tka').items.map((i) => i.label)).toEqual(['Paket Simulasi TKA', 'Penjadwalan & Sesi Ujian', 'Hasil & Analisis TKA']);
  });
  it('tidak ada path ganda dan rute lama tidak lagi jadi menu', () => {
    const staf = STAFF_NAV.flatMap((g) => g.items.map((i) => i.path));
    expect(new Set(staf).size).toBe(staf.length);
    Object.keys(RUTE_LAMA).forEach((p) => expect(ALL_NAV_ITEMS.some((i) => i.path === p)).toBe(false));
  });
  it('rute lama diarahkan ke tab yang ada', () => {
    expect(RUTE_LAMA['/assessment/penugasan']).toBe('/assessment/paket?tab=penugasan');
    expect(TAB_PAKET.some((t) => t.key === 'penugasan')).toBe(true);
    expect(TAB_HASIL.some((t) => t.key === 'laporan')).toBe(true);
    expect(TAB_REFERENSI.some((t) => t.key === 'pengaturan')).toBe(true);
    expect(TAB_BANK_SOAL.some((t) => t.key === 'tka')).toBe(true);
  });
});

describe('hak akses menu gabungan tidak berubah', () => {
  const bank = grup('assessment').items.find((i) => i.key === 'asm-bank')!;
  it('Bank Soal tampil bila boleh melihat salah satu bank', () => {
    expect(canSee(bank, 'PENGAJAR', [m('TKA_BANK_SOAL')])).toBe(true);
    expect(canSee(bank, 'PENGAJAR', [m('ASM_BANK_SOAL')])).toBe(true);
    expect(canSee(bank, 'PENGAJAR', [m('ASM_BANK_SOAL', false), m('TKA_BANK_SOAL', false)])).toBe(false);
    expect(canSee(bank, 'PENGAJAR', [])).toBe(false);
  });
  it('tab hanya tampil sesuai kode menu masing-masing', () => {
    const boleh = new Set(['TKA_BANK_SOAL']);
    expect(tabTerlihat(TAB_BANK_SOAL, (k) => boleh.has(k)).map((t) => t.key)).toEqual(['tka']);
    const semua = new Set(['ASM_PAKET', 'ASM_PENUGASAN']);
    expect(tabTerlihat(TAB_PAKET, (k) => semua.has(k)).map((t) => t.key)).toEqual(['paket', 'penugasan']);
  });
  it('tab aktif jatuh ke tab pertama bila ?tab tidak valid atau tidak diizinkan', () => {
    const t = [{ key: 'paket' }, { key: 'penugasan' }];
    expect(tabAktif('penugasan', t)).toBe('penugasan');
    expect(tabAktif('laporan', t)).toBe('paket');
    expect(tabAktif(null, t)).toBe('paket');
    expect(tabAktif('x', [])).toBe('');
  });
  it('pengajar dengan izin TKA saja melihat grup Modul TKA tanpa menu admin lain', () => {
    const nav = visibleStaffNav('PENGAJAR', [m('TKA_PAKET'), m('TKA_BANK_SOAL')]);
    expect(nav.find((g) => g.key === 'tka')?.items.map((i) => i.key)).toEqual(['tka-paket']);
    expect(nav.find((g) => g.key === 'assessment')?.items.map((i) => i.key)).toEqual(['asm-bank']);
  });
});

describe('status jadwal paket TKA', () => {
  const t = (s: string) => Date.parse(s);
  it('tanggal tanpa jam berarti sampai akhir hari WIB', () => {
    expect(akhirJendelaTka('2026-12-20')).toBe(t('2026-12-20T23:59:59.999+07:00'));
    expect(akhirJendelaTka('2026-12-19T17:00:00.000Z')).toBe(t('2026-12-20T23:59:59.999+07:00'));
    expect(akhirJendelaTka('2026-12-20T15:30:00+07:00')).toBe(t('2026-12-20T15:30:00+07:00'));
    expect(akhirJendelaTka('')).toBeNull();
  });
  it('status mengikuti status paket dan rentang waktu', () => {
    const p = { status_paket: 'DITERBITKAN', tanggal_mulai: '2026-12-15T08:00:00+07:00', tanggal_selesai: '2026-12-20' };
    expect(statusJadwalTka(p, t('2026-12-14T10:00:00+07:00'))).toBe('TERJADWAL');
    expect(statusJadwalTka(p, t('2026-12-20T22:00:00+07:00'))).toBe('AKTIF');
    expect(statusJadwalTka(p, t('2026-12-21T00:00:01+07:00'))).toBe('LEWAT');
    expect(statusJadwalTka({ ...p, status_paket: 'DRAFT' }, 0)).toBe('DRAFT');
    expect(statusJadwalTka({ ...p, status_paket: 'DITUTUP' }, 0)).toBe('DITUTUP');
    expect(statusJadwalTka({ status_paket: 'DITERBITKAN' }, 0)).toBe('AKTIF');
  });
});
