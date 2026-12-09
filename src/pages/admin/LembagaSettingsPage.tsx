import { useEffect, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ImagePlus, Save, Trash2 } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { Button, Card, Field, Input } from '@/components/ui';
import { ConfirmationDialog, ErrorBox } from '@/components/shared/Dialogs';
import { EmptyState, ErrorState, LoadingSkeleton } from '@/components/shared/States';
import { BrandLembaga, LogoLembaga, useLembaga } from '@/components/shared/BrandLembaga';
import { ApiError, errorMessage } from '@/services/apiClient';
import { FIELD_LEMBAGA, lembaga, validasiLembaga, type KunciLembaga } from '@/services/lembagaService';
import { siapkanLogo, type GambarSiap } from '@/utils/gambar';

/**
 * Pengaturan Lembaga (Batch 23a): identitas, kontak, pimpinan, teks dokumen, dan logo.
 * SUPERADMIN mengubah; ADMIN hanya melihat. Nama & logo tampil di semua dasbor beserta "RUBEFA SMART SYSTEM".
 */
const PANJANG = new Set<KunciLembaga>(['alamat_lembaga', 'footer_invoice', 'footer_kwitansi']);
const KELOMPOK: { judul: string; kunci: KunciLembaga[] }[] = [
  { judul: 'Identitas', kunci: ['nama_lembaga', 'nama_brand', 'tagline', 'nomor_izin'] },
  { judul: 'Alamat & kontak', kunci: ['alamat_lembaga', 'kota', 'nomor_whatsapp', 'telepon', 'email_lembaga', 'website'] },
  { judul: 'Pimpinan', kunci: ['nama_pimpinan', 'jabatan_pimpinan'] },
  { judul: 'Teks dokumen (invoice & kwitansi)', kunci: ['judul_kwitansi', 'footer_invoice', 'footer_kwitansi'] },
];
const LABEL = Object.fromEntries(FIELD_LEMBAGA.map(([k, l, w]) => [k, `${l}${w ? ' *' : ''}`])) as Record<KunciLembaga, string>;

export function LembagaSettingsPage() {
  const { user } = useAuth();
  const uid = user?.user_id ?? 'anon';
  const qc = useQueryClient();
  const pub = useLembaga();
  const q = useQuery({ queryKey: [uid, 'lembaga.get'], queryFn: lembaga.get, retry: false, enabled: user?.role === 'SUPERADMIN' || user?.role === 'ADMIN' });
  const [f, setF] = useState<Partial<Record<KunciLembaga, string>> | null>(null);
  const [pesan, setPesan] = useState<{ ok?: boolean; teks: string }>({ teks: '' });
  const [sibuk, setSibuk] = useState('');
  const [logo, setLogo] = useState<GambarSiap | null>(null);
  const [hapus, setHapus] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => { if (q.data && f === null) setF(Object.fromEntries(FIELD_LEMBAGA.map(([k]) => [k, q.data![k] ?? '']))); }, [q.data, f]);

  if (user?.role !== 'SUPERADMIN' && user?.role !== 'ADMIN') return <EmptyState title="Khusus Superadmin dan Admin" />;
  if (q.error instanceof ApiError && q.error.code === 'ACTION_NOT_FOUND') return <EmptyState title="Backend Batch 23a belum dipasang" description="Pasang paket backend Batch 23a (Lembaga.gs dan api.gs baru), lalu deploy versi baru." />;
  const boleh = !!q.data?.bisa_ubah;
  const berubah = !!f && !!q.data && FIELD_LEMBAGA.some(([k]) => (f[k] ?? '') !== (q.data![k] ?? ''));
  const segarkan = async () => { await Promise.all([qc.invalidateQueries({ queryKey: [uid, 'lembaga.get'] }), qc.invalidateQueries({ queryKey: ['publik', 'lembaga.public'] })]); };

  async function simpan() {
    if (!f || !q.data) return;
    const v = validasiLembaga(f, q.data.batas); if (v) return setPesan({ teks: v });
    const patch: Partial<Record<KunciLembaga, string>> = {};
    FIELD_LEMBAGA.forEach(([k]) => { if ((f[k] ?? '') !== (q.data![k] ?? '')) patch[k] = (f[k] ?? '').trim(); });
    setSibuk('simpan');
    try { await lembaga.update(patch); await segarkan(); setF(null); setPesan({ ok: true, teks: 'Pengaturan lembaga disimpan. Nama baru tampil di semua dasbor.' }); }
    catch (e) { setPesan({ teks: errorMessage(e) }); } finally { setSibuk(''); }
  }
  async function pilihLogo(file?: File) {
    if (!file) return;
    setPesan({ teks: '' });
    try { setLogo(await siapkanLogo(file)); } catch (e) { setPesan({ teks: e instanceof Error ? e.message : 'Logo gagal diproses.' }); }
  }
  async function unggahLogo() {
    if (!logo) return;
    setSibuk('logo');
    try { await lembaga.setLogo(logo.base64, logo.mime, logo.nama); setLogo(null); await segarkan(); setPesan({ ok: true, teks: 'Logo disimpan dan tampil di semua dasbor.' }); }
    catch (e) { setPesan({ teks: errorMessage(e) }); } finally { setSibuk(''); }
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div><h1 className="text-2xl font-extrabold">Pengaturan Lembaga</h1><p className="text-sm text-ink-muted">Identitas yang tampil di semua dasbor, halaman login, invoice, dan kwitansi.</p></div>
        {boleh && <Button onClick={() => void simpan()} disabled={!berubah || !!sibuk}><Save className="h-4 w-4" aria-hidden="true" /> {sibuk === 'simpan' ? 'Menyimpan…' : 'Simpan perubahan'}</Button>}
      </div>
      {pesan.teks && (pesan.ok ? <div role="status" className="rounded-card bg-success-bg px-4 py-3 text-sm font-semibold text-success">{pesan.teks}</div> : <ErrorBox message={pesan.teks} />)}
      {!boleh && q.data && <p className="rounded-card bg-info-bg px-4 py-3 text-sm text-info">Hanya Superadmin yang dapat mengubah pengaturan lembaga.</p>}
      {q.isLoading || !f ? (q.isError ? <ErrorState message={errorMessage(q.error)} onRetry={() => void q.refetch()} /> : <LoadingSkeleton rows={8} />) : (
        <>
          <Card className="flex flex-col gap-4 p-4">
            <h2 className="font-bold">Logo & tampilan</h2>
            <div className="flex flex-wrap items-center gap-5">
              {logo ? <img src={logo.pratinjau} alt="Pratinjau logo baru" className="h-24 w-24 rounded-xl border border-line bg-white object-contain" /> : <LogoLembaga l={pub} ukuran={96} />}
              <div className="flex flex-col gap-2">
                <div className="rounded-card border border-line bg-surface px-4 py-3"><p className="mb-1.5 text-xs text-ink-muted">Contoh tampilan di dasbor:</p><BrandLembaga /></div>
                {boleh && (
                  <div className="flex flex-wrap gap-2">
                    <Button variant="secondary" size="sm" onClick={() => input.current?.click()}><ImagePlus className="h-4 w-4" aria-hidden="true" /> {q.data?.ada_logo ? 'Ganti logo' : 'Unggah logo'}</Button>
                    {logo && <Button size="sm" onClick={() => void unggahLogo()} disabled={!!sibuk}>{sibuk === 'logo' ? 'Mengunggah…' : 'Simpan logo'}</Button>}
                    {logo && <Button variant="ghost" size="sm" onClick={() => setLogo(null)}>Batal</Button>}
                    {!logo && q.data?.ada_logo && <Button variant="ghost" size="sm" onClick={() => setHapus(true)}><Trash2 className="h-4 w-4" aria-hidden="true" /> Hapus logo</Button>}
                  </div>
                )}
                <input ref={input} type="file" accept="image/png,image/jpeg,image/webp" className="hidden" aria-label="Berkas logo" onChange={(e) => { void pilihLogo(e.target.files?.[0]); e.target.value = ''; }} />
                <p className="text-xs text-ink-muted">PNG/JPG/WEBP. Logo diperkecil otomatis (maks 512 px). PNG dengan latar transparan paling rapi.</p>
              </div>
            </div>
          </Card>
          {KELOMPOK.map((g) => (
            <Card key={g.judul} className="flex flex-col gap-4 p-4">
              <h2 className="font-bold">{g.judul}</h2>
              <div className="grid gap-4 min-[700px]:grid-cols-2">
                {g.kunci.map((k) => (
                  <div key={k} className={PANJANG.has(k) ? 'min-[700px]:col-span-2' : ''}>
                    <Field label={LABEL[k]}>
                      {(id) => PANJANG.has(k)
                        ? <textarea id={id} rows={2} maxLength={q.data?.batas[k] ?? 300} readOnly={!boleh} value={f[k] ?? ''} onChange={(e) => setF({ ...f, [k]: e.target.value })} className="w-full rounded-input border border-line-strong px-3 py-2 text-[15px] focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20 read-only:bg-[#F7F8FC]" />
                        : <Input id={id} maxLength={q.data?.batas[k] ?? 150} readOnly={!boleh} value={f[k] ?? ''} onChange={(e) => setF({ ...f, [k]: e.target.value })} />}
                    </Field>
                  </div>
                ))}
              </div>
            </Card>
          ))}
          <p className="text-xs text-ink-muted">Nama aplikasi "RUBEFA SMART SYSTEM" selalu tampil kecil di bawah nama lembaga dan tidak dapat diubah. Format nomor invoice/kwitansi tetap diatur di sheet PENGATURAN_INVOICE.</p>
        </>
      )}
      <ConfirmationDialog open={hapus} title="Hapus logo?" confirmLabel="Hapus" tone="danger" message="Logo tidak lagi tampil di dasbor (diganti huruf awal nama). Berkas lama tetap tersimpan di Drive."
        onClose={() => setHapus(false)} onConfirm={async () => { try { await lembaga.hapusLogo(); } catch (e) { throw new Error(errorMessage(e)); } setHapus(false); await segarkan(); setPesan({ ok: true, teks: 'Logo dihapus dari tampilan.' }); }} />
    </div>
  );
}
