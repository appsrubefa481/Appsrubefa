import { describe, it, expect } from 'vitest';
import { sedangBerlaku, validasiPengumuman } from '@/pages/admin/AnnouncementsPage';
import { cekBerkas } from '@/utils/download';

describe('pengumuman (sejalan pengumuman.gs)', () => {
  const f = { judul_pengumuman: 'Libur', isi_pengumuman: 'Isi', target_penerima: 'SEMUA', target_kelas: '', tanggal_mulai: '', tanggal_selesai: '' };
  it('validasi', () => {
    expect(validasiPengumuman({ ...f, judul_pengumuman: ' ' })).toMatch(/Judul/);
    expect(validasiPengumuman({ ...f, target_penerima: 'KELAS_TERTENTU' })).toMatch(/kelas/);
    expect(validasiPengumuman({ ...f, tanggal_mulai: '2026-12-10', tanggal_selesai: '2026-12-01' })).toMatch(/sebelum/);
    expect(validasiPengumuman(f)).toBe('');
  });
  it('sedang berlaku: TERBIT dan dalam rentang', () => {
    const p = { pengumuman_id: 'P', judul_pengumuman: 'x', isi_pengumuman: 'y', status_pengumuman: 'TERBIT', tanggal_mulai: '2026-12-01', tanggal_selesai: '2026-12-31' };
    expect(sedangBerlaku(p, '2026-12-09')).toBe(true);
    expect(sedangBerlaku(p, '2027-01-01')).toBe(false);
    expect(sedangBerlaku({ ...p, status_pengumuman: 'NONAKTIF' }, '2026-12-09')).toBe(false);
    expect(sedangBerlaku({ ...p, tanggal_mulai: '', tanggal_selesai: '' }, '2026-12-09')).toBe(true);
  });
  it('berkas: jenis dan ukuran', () => {
    expect(cekBerkas(new File(['x'], 'a.pdf'))).toBe('');
    expect(cekBerkas(new File(['x'], 'a.docx'))).toMatch(/JPG\/PNG\/PDF/);
    expect(cekBerkas(new File([new Uint8Array(3 * 1024 * 1024 + 1)], 'a.png'))).toMatch(/3 MB/);
  });
});
