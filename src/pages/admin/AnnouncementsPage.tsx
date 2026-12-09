import { useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Paperclip, Pencil, Plus, XCircle } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { Button, Field, Input, StatusBadge } from '@/components/ui';
import { ConfirmationDialog, FormModal } from '@/components/shared/Dialogs';
import { FilterSelect, SearchBar } from '@/components/tables/ListTools';
import { EmptyState, ErrorState, LoadingSkeleton } from '@/components/shared/States';
import { call, errorMessage } from '@/services/apiClient';
import { classCrud } from '@/services/classService';
import { bagianTanggal, tanggalJakarta } from '@/utils/dates';
import { formatTanggal } from '@/utils/format';
import { cekBerkas, fileKeBase64, unduhBase64 } from '@/utils/download';
import { cocokCari } from '@/utils/list';
import type { Pengumuman } from '@/types/entities';

/**
 * Pengumuman – sesuai pengumuman.gs:
 *  - announcements.list   : admin semua; role lain hanya TERBIT sesuai target (DataScope)
 *  - announcements.create : { data } judul & isi wajib, target_penerima SEMUA/PENGAJAR/ORANG_TUA/SISWA/KELAS_TERTENTU
 *                           (KELAS_TERTENTU wajib target_kelas), tanggal_mulai/selesai opsional. Langsung TERBIT.
 *  - announcements.update : { id, data } judul, isi, target, target_kelas, tanggal, lampiran_url (status tidak berubah)
 *  - announcements.deactivate : { id } – izin HAPUS menu PENGUMUMAN → NONAKTIF
 *  - announcements.file.upload { pengumuman_id, file_base64, file_nama } JPG/PNG/PDF · announcements.file.get { pengumuman_id }
 */
export const TARGET = ['SEMUA', 'PENGAJAR', 'ORANG_TUA', 'SISWA', 'KELAS_TERTENTU'] as const;
export const LABEL_TARGET: Record<string, string> = { SEMUA: 'Semua', PENGAJAR: 'Pengajar', ORANG_TUA: 'Orang tua', SISWA: 'Siswa', KELAS_TERTENTU: 'Kelas tertentu' };

export interface PengumumanLengkap extends Pengumuman { target_kelas?: string; lampiran_url?: string; dibuat_oleh?: string; tanggal_dibuat?: unknown }

export const pengumumanService = {
  list: async () => { const d = await call<unknown>('announcements.list'); return (Array.isArray(d) ? d : []) as PengumumanLengkap[]; },
  create: (data: Record<string, string>) => call<{ pengumuman_id: string }>('announcements.create', { data }),
  update: (id: string, data: Record<string, string>) => call<unknown>('announcements.update', { id, data }),
  deactivate: (id: string) => call<unknown>('announcements.deactivate', { id }),
  upload: (pengumuman_id: string, file_base64: string, file_nama: string) => call<unknown>('announcements.file.upload', { pengumuman_id, file_base64, file_nama }),
  file: (pengumuman_id: string) => call<{ jenis: string; url?: string; nama?: string; mime?: string; base64?: string }>('announcements.file.get', { pengumuman_id }),
};

/** Pengumuman sedang berlaku (TERBIT dan dalam rentang tanggal). */
export function sedangBerlaku(p: PengumumanLengkap, hariIni: string): boolean {
  if (String(p.status_pengumuman || '').toUpperCase() !== 'TERBIT') return false;
  const m = bagianTanggal(p.tanggal_mulai), s = bagianTanggal(p.tanggal_selesai);
  return (!m || m <= hariIni) && (!s || s >= hariIni);
}

export function validasiPengumuman(f: { judul_pengumuman: string; isi_pengumuman: string; target_penerima: string; target_kelas: string; tanggal_mulai: string; tanggal_selesai: string }): string {
  if (!f.judul_pengumuman.trim()) return 'Judul wajib diisi.';
  if (!f.isi_pengumuman.trim()) return 'Isi pengumuman wajib diisi.';
  if (!(TARGET as readonly string[]).includes(f.target_penerima)) return 'Pilih penerima.';
  if (f.target_penerima === 'KELAS_TERTENTU' && !f.target_kelas) return 'Pilih kelas tujuan.';
  if (f.tanggal_mulai && f.tanggal_selesai && f.tanggal_selesai < f.tanggal_mulai) return 'Tanggal selesai tidak boleh sebelum tanggal mulai.';
  return '';
}

export async function bukaLampiran(id: string) {
  const r = await pengumumanService.file(id);
  if (r.jenis === 'TAUTAN' && r.url) window.open(r.url, '_blank', 'noopener');
  else if (r.base64) unduhBase64(r.base64, r.mime || 'application/octet-stream', r.nama || 'lampiran');
}

/** Kartu baca pengumuman (dipakai juga portal). */
export function KartuPengumuman({ p, aksi, namaKelas }: { p: PengumumanLengkap; aksi?: React.ReactNode; namaKelas?: (id: string) => string }) {
  const [galat, setGalat] = useState('');
  const [muat, setMuat] = useState(false);
  const st = String(p.status_pengumuman || '').toUpperCase();
  return (
    <article className="flex flex-col gap-2 rounded-card border border-line bg-surface p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <h3 className="text-base font-bold">{p.judul_pengumuman}</h3>
        <div className="flex flex-wrap gap-1.5">
          <StatusBadge tone="info">{p.target_penerima === 'KELAS_TERTENTU' ? `Kelas ${namaKelas ? namaKelas(String(p.target_kelas)) : p.target_kelas}` : LABEL_TARGET[String(p.target_penerima)] ?? p.target_penerima}</StatusBadge>
          {st && st !== 'TERBIT' && <StatusBadge tone="neutral">{st}</StatusBadge>}
        </div>
      </div>
      <p className="whitespace-pre-wrap text-sm leading-relaxed text-[#4A4D63]">{p.isi_pengumuman}</p>
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-ink-muted">
        <span>{p.tanggal_mulai ? `Mulai ${formatTanggal(p.tanggal_mulai)}` : p.tanggal_dibuat ? formatTanggal(p.tanggal_dibuat) : ''}{p.tanggal_selesai ? ` · sampai ${formatTanggal(p.tanggal_selesai)}` : ''}</span>
        <div className="flex flex-wrap gap-2">
          {p.lampiran_url && (
            <Button size="sm" variant="ghost" loading={muat} onClick={async () => { setGalat(''); setMuat(true); try { await bukaLampiran(p.pengumuman_id); } catch (e) { setGalat(errorMessage(e)); } finally { setMuat(false); } }}>
              <Paperclip className="h-4 w-4" aria-hidden="true" /> Lampiran
            </Button>
          )}
          {aksi}
        </div>
      </div>
      {galat && <p className="text-xs text-danger">{galat}</p>}
    </article>
  );
}

export function AnnouncementsPage() {
  const { user, can } = useAuth();
  const uid = user?.user_id ?? 'anon';
  const qc = useQueryClient();
  const q = useQuery({ queryKey: [uid, 'announcements.list'], queryFn: pengumumanService.list });
  const kls = useQuery({ queryKey: [uid, 'classes.list'], queryFn: classCrud.list, enabled: can('KELAS') });
  const bolehTambah = can('PENGUMUMAN', 'tambah');
  const bolehUbah = can('PENGUMUMAN', 'ubah');
  const bolehHapus = can('PENGUMUMAN', 'hapus');
  const hariIni = tanggalJakarta();
  const KOSONG = { judul_pengumuman: '', isi_pengumuman: '', target_penerima: 'SEMUA', target_kelas: '', tanggal_mulai: '', tanggal_selesai: '' };
  const [form, setForm] = useState(KOSONG);
  const [berkas, setBerkas] = useState<File | null>(null);
  const [buka, setBuka] = useState<'tambah' | PengumumanLengkap | null>(null);
  const [hapus, setHapus] = useState<PengumumanLengkap | null>(null);
  const [cari, setCari] = useState('');
  const [fStatus, setFStatus] = useState('BERLAKU');
  const [notice, setNotice] = useState('');
  const namaKelas = (id: string) => (kls.data ?? []).find((k) => k.kelas_id === id)?.nama_kelas ?? id;

  const daftar = useMemo(
    () => (q.data ?? [])
      .filter((p) => fStatus === '' || (fStatus === 'BERLAKU' ? sedangBerlaku(p, hariIni) : String(p.status_pengumuman).toUpperCase() === fStatus))
      .filter((p) => cocokCari(p, cari, ['judul_pengumuman', 'isi_pengumuman']))
      .sort((a, b) => String(b.tanggal_dibuat ?? b.tanggal_mulai ?? '').localeCompare(String(a.tanggal_dibuat ?? a.tanggal_mulai ?? ''))),
    [q.data, fStatus, cari, hariIni],
  );
  const set = (k: keyof typeof KOSONG) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const segarkan = async (t: string) => { setNotice(t); await Promise.all(['announcements.list', 'dashboard.summary'].map((k) => qc.invalidateQueries({ queryKey: [uid, k] }))); };

  async function simpan() {
    const v = validasiPengumuman(form) || cekBerkas(berkas);
    if (v) throw new Error(v);
    const data = { ...form, judul_pengumuman: form.judul_pengumuman.trim(), isi_pengumuman: form.isi_pengumuman.trim(), target_kelas: form.target_penerima === 'KELAS_TERTENTU' ? form.target_kelas : '' };
    let id = '';
    try {
      if (buka === 'tambah') id = (await pengumumanService.create(data)).pengumuman_id;
      else if (buka) { id = buka.pengumuman_id; await pengumumanService.update(id, data); }
    } catch (e) { throw new Error(errorMessage(e)); }
    let catatan = '';
    if (berkas && id) {
      try { await pengumumanService.upload(id, await fileKeBase64(berkas), berkas.name); } catch (e) { catatan = ` Lampiran gagal diunggah: ${errorMessage(e)}`; }
    }
    setBuka(null);
    await segarkan((buka === 'tambah' ? 'Pengumuman diterbitkan.' : 'Pengumuman diperbarui.') + catatan);
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div><h1 className="text-2xl font-extrabold">Pengumuman</h1><p className="text-sm text-ink-muted">Pengumuman langsung terbit ke penerima yang dipilih, sesuai rentang tanggal.</p></div>
        {bolehTambah && <Button onClick={() => { setForm({ ...KOSONG, tanggal_mulai: hariIni }); setBerkas(null); setBuka('tambah'); }}><Plus className="h-4 w-4" aria-hidden="true" /> Buat pengumuman</Button>}
      </div>
      {notice && <div role="status" className="flex items-start justify-between gap-3 rounded-input bg-success-bg px-3.5 py-3 text-[13px] text-success"><span>{notice}</span><button className="font-semibold" onClick={() => setNotice('')}>Tutup</button></div>}
      <div className="flex flex-wrap gap-2.5">
        <SearchBar value={cari} onChange={setCari} placeholder="Cari judul atau isi..." label="Cari pengumuman" />
        <FilterSelect label="Tampilkan" value={fStatus} onChange={setFStatus} options={[{ value: 'BERLAKU', label: 'Sedang berlaku' }, { value: 'TERBIT', label: 'Semua terbit' }, { value: 'NONAKTIF', label: 'Nonaktif' }, { value: '', label: 'Semua' }]} />
      </div>
      {q.isLoading ? <LoadingSkeleton rows={4} /> : q.isError ? <ErrorState message={errorMessage(q.error)} onRetry={() => void q.refetch()} /> : !daftar.length ? (
        <EmptyState title="Tidak ada pengumuman" description="Ubah saringan atau buat pengumuman baru." />
      ) : (
        <div className="grid gap-3 desktop:grid-cols-2">
          {daftar.map((p) => (
            <KartuPengumuman key={p.pengumuman_id} p={p} namaKelas={namaKelas} aksi={String(p.status_pengumuman).toUpperCase() !== 'NONAKTIF' && (
              <>
                {bolehUbah && <Button size="sm" variant="secondary" onClick={() => { setForm({ judul_pengumuman: String(p.judul_pengumuman ?? ''), isi_pengumuman: String(p.isi_pengumuman ?? ''), target_penerima: String(p.target_penerima || 'SEMUA').toUpperCase(), target_kelas: String(p.target_kelas ?? ''), tanggal_mulai: bagianTanggal(p.tanggal_mulai), tanggal_selesai: bagianTanggal(p.tanggal_selesai) }); setBerkas(null); setBuka(p); }} aria-label={`Ubah ${p.judul_pengumuman}`}><Pencil className="h-4 w-4" aria-hidden="true" /> Ubah</Button>}
                {bolehHapus && <Button size="sm" variant="danger" onClick={() => setHapus(p)} aria-label={`Nonaktifkan ${p.judul_pengumuman}`}><XCircle className="h-4 w-4" aria-hidden="true" /> Nonaktifkan</Button>}
              </>
            )} />
          ))}
        </div>
      )}

      <FormModal open={!!buka} title={buka === 'tambah' ? 'Buat pengumuman' : 'Ubah pengumuman'} submitLabel={buka === 'tambah' ? 'Terbitkan' : 'Simpan'} onClose={() => setBuka(null)} onSubmit={simpan}>
        <Field label="Judul *">{(id) => <Input id={id} value={form.judul_pengumuman} maxLength={150} onChange={set('judul_pengumuman')} />}</Field>
        <Field label="Isi *">{(id) => <textarea id={id} rows={6} maxLength={5000} value={form.isi_pengumuman} onChange={set('isi_pengumuman')} className="rounded-input border border-line-strong px-3.5 py-2.5 text-[15px] focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20" />}</Field>
        <div className="grid gap-4 min-[480px]:grid-cols-2">
          <Field label="Penerima *">{(id) => <select id={id} className="h-12 rounded-input border border-line-strong bg-surface px-3 text-[15px]" value={form.target_penerima} onChange={set('target_penerima')}>{TARGET.map((t) => <option key={t} value={t}>{LABEL_TARGET[t]}</option>)}</select>}</Field>
          {form.target_penerima === 'KELAS_TERTENTU' && (
            <Field label="Kelas *">{(id) => <select id={id} className="h-12 rounded-input border border-line-strong bg-surface px-3 text-[15px]" value={form.target_kelas} onChange={set('target_kelas')}><option value="">Pilih kelas…</option>{(kls.data ?? []).map((k) => <option key={k.kelas_id} value={k.kelas_id}>{k.nama_kelas}</option>)}</select>}</Field>
          )}
          <Field label="Mulai tampil">{(id) => <Input id={id} type="date" value={form.tanggal_mulai} onChange={set('tanggal_mulai')} />}</Field>
          <Field label="Sampai" hint="Kosongkan bila tanpa batas.">{(id, d) => <Input id={id} aria-describedby={d} type="date" value={form.tanggal_selesai} onChange={set('tanggal_selesai')} />}</Field>
        </div>
        <Field label="Lampiran" hint="JPG, PNG, atau PDF, maks 3 MB. Opsional.">
          {(id, d) => <input id={id} aria-describedby={d} type="file" accept=".jpg,.jpeg,.png,.pdf" onChange={(e) => setBerkas(e.target.files?.[0] ?? null)} className="text-sm file:mr-3 file:rounded-button file:border-0 file:bg-lavender file:px-3 file:py-2 file:font-semibold file:text-primary" />}
        </Field>
      </FormModal>
      <ConfirmationDialog open={!!hapus} title="Nonaktifkan pengumuman?" tone="danger" confirmLabel="Nonaktifkan" onClose={() => setHapus(null)}
        message={<><b>{hapus?.judul_pengumuman}</b> tidak lagi tampil untuk penerima.</>}
        onConfirm={async () => {
          if (!hapus) return;
          try { await pengumumanService.deactivate(hapus.pengumuman_id); } catch (e) { throw new Error(errorMessage(e)); }
          setHapus(null);
          await segarkan('Pengumuman dinonaktifkan.');
        }} />
    </div>
  );
}

/** Portal orang tua/siswa: pengumuman yang sedang berlaku (backend sudah menyaring sesuai penerima). */
export function PortalAnnouncementsPage() {
  const { user } = useAuth();
  const uid = user?.user_id ?? 'anon';
  const q = useQuery({ queryKey: [uid, 'announcements.list'], queryFn: pengumumanService.list });
  const hariIni = tanggalJakarta();
  const daftar = (q.data ?? []).filter((p) => sedangBerlaku(p, hariIni)).sort((a, b) => String(b.tanggal_mulai ?? b.tanggal_dibuat ?? '').localeCompare(String(a.tanggal_mulai ?? a.tanggal_dibuat ?? '')));
  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-xl font-extrabold">Pengumuman</h1>
      {q.isLoading ? <LoadingSkeleton rows={3} /> : q.isError ? <ErrorState message={errorMessage(q.error)} onRetry={() => void q.refetch()} /> : !daftar.length ? <EmptyState title="Belum ada pengumuman" description="Pengumuman dari Rumah Belajar Fatihah akan tampil di sini." /> : daftar.map((p) => <KartuPengumuman key={p.pengumuman_id} p={p} />)}
    </div>
  );
}
