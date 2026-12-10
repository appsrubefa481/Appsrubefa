import { useMemo, useState, type ReactNode } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { BadgeCheck, Ban, Download, Eye, FileText, Pencil, Plus, Power, Trash2, Wallet, XCircle } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { Button, Field, Input, StatusBadge } from '@/components/ui';
import { ConfirmationDialog, ErrorBox, FormModal, dialogClass, useNativeDialog } from '@/components/shared/Dialogs';
import { DataTable, FilterSelect, Pagination, SearchBar, type Column } from '@/components/tables/ListTools';
import { EmptyState, ErrorState, LoadingSkeleton } from '@/components/shared/States';
import { ApiError, errorMessage } from '@/services/apiClient';
import { financeService } from '@/services/dashboardServices';
import { studentCrud } from '@/services/studentService';
import { classCrud } from '@/services/classService';
import {
  JENIS_REKENING, KATEGORI_PENDAPATAN, invoiceCrud, paymentCrud, rekeningCrud, rupiahBulat, totalRincian, validasiRincian,
  type PembayaranLengkap, type Rekening, type TagihanLengkap,
} from '@/services/financeCrud';
import { bagianTanggal, tanggalJakarta } from '@/utils/dates';
import { formatRupiah, formatTanggal } from '@/utils/format';
import { unduhBase64, base64KeBlob } from '@/utils/download';
import { cocokCari, halaman } from '@/utils/list';

/* ================= bantu bersama ================= */
export const TONE_TAGIHAN: Record<string, 'success' | 'warning' | 'danger' | 'neutral' | 'info'> = { LUNAS: 'success', TERLAMBAT: 'danger', DIBAYAR_SEBAGIAN: 'info', BELUM_BAYAR: 'warning', DIBATALKAN: 'neutral' };
export const TONE_BAYAR: Record<string, 'success' | 'warning' | 'danger' | 'neutral'> = { DITERIMA: 'success', MENUNGGU: 'warning', DITOLAK: 'danger' };
const label = (s: unknown) => String(s ?? '-').replace(/_/g, ' ');
const sel = 'h-12 w-full rounded-input border border-line-strong bg-surface px-3 text-[15px]';
export const benar = (v: unknown) => v === true || String(v).toUpperCase() === 'TRUE';
/** Tagihan yang masih bisa dibayar (sejalan createPembayaran: sisa > 0, bukan LUNAS/DIBATALKAN). */
export const bisaDibayar = (t: TagihanLengkap) => Number(t.sisa_tagihan) > 0 && !['LUNAS', 'DIBATALKAN'].includes(String(t.status_tagihan).toUpperCase());

function Notice({ text, onClose }: { text: string; onClose: () => void }) {
  if (!text) return null;
  return (
    <div role="status" className="flex items-start justify-between gap-3 rounded-input bg-success-bg px-3.5 py-3 text-[13px] text-success">
      <span>{text}</span>
      <button className="font-semibold" onClick={onClose}>Tutup</button>
    </div>
  );
}
function Judul({ title, sub, action }: { title: string; sub: string; action?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div><h1 className="text-2xl font-extrabold">{title}</h1><p className="text-sm text-ink-muted">{sub}</p></div>
      {action}
    </div>
  );
}

/** Nama siswa bila role boleh membaca MASTER_SISWA; ADMIN_KEUANGAN bawaan tidak punya izin SISWA, jadi tampil ID. */
function useNamaSiswa() {
  const { user, can } = useAuth();
  const uid = user?.user_id ?? 'anon';
  const q = useQuery({ queryKey: [uid, 'students.list'], queryFn: studentCrud.list, enabled: can('SISWA'), retry: false });
  const peta = useMemo(() => new Map((q.data ?? []).map((s) => [s.siswa_id, s.nama_lengkap])), [q.data]);
  return { siswa: q.data ?? [], nama: (id: string) => peta.get(id) ?? id, adaDaftar: !!q.data?.length };
}

/** Lihat bukti (payments.proof.get / expenses.proof.get): gambar ditampilkan, PDF diunduh, tautan dibuka. */
export function BuktiDialog({ judul, ambil, onClose }: { judul: string; ambil: (() => Promise<{ jenis: string; url?: string; nama?: string; mime?: string; base64?: string }>) | null; onClose: () => void }) {
  const ref = useNativeDialog(!!ambil, onClose);
  const q = useQuery({ queryKey: ['bukti', judul], queryFn: () => (ambil as NonNullable<typeof ambil>)(), enabled: !!ambil, retry: false, gcTime: 0 });
  const src = useMemo(() => (q.data?.base64 && q.data.mime?.startsWith('image/') ? URL.createObjectURL(base64KeBlob(q.data.base64, q.data.mime)) : ''), [q.data]);
  return (
    <dialog ref={ref} aria-label={judul} className={dialogClass}>
      {ambil && (
        <div className="flex max-h-[calc(100vh-24px)] flex-col">
          <header className="flex items-center justify-between gap-3 border-b border-line px-6 py-4">
            <h2 className="text-lg font-bold">{judul}</h2>
            <Button variant="ghost" size="sm" onClick={onClose}>Tutup</Button>
          </header>
          <div className="overflow-y-auto px-6 py-5">
            {q.isLoading ? <LoadingSkeleton rows={2} /> : q.isError ? <ErrorBox message={errorMessage(q.error)} /> : q.data?.jenis === 'TAUTAN' ? (
              <p className="text-sm">Bukti berupa tautan luar: <a className="font-semibold text-primary underline" href={q.data.url} target="_blank" rel="noopener noreferrer">buka tautan</a></p>
            ) : src ? (
              <img src={src} alt={judul} className="mx-auto max-h-[70vh] rounded-input border border-line" />
            ) : q.data?.base64 ? (
              <Button onClick={() => unduhBase64(q.data!.base64!, q.data!.mime || 'application/pdf', q.data!.nama || 'bukti.pdf')}><Download className="h-4 w-4" aria-hidden="true" /> Unduh {q.data.nama || 'berkas'}</Button>
            ) : <p className="text-sm text-ink-muted">Bukti tidak tersedia.</p>}
          </div>
        </div>
      )}
    </dialog>
  );
}

async function unduhKwitansi(p: PembayaranLengkap) {
  const k = await financeService.receipt(p.pembayaran_id);
  unduhBase64(k.base64, k.mime, k.nama);
}

/* ================= Catat pembayaran ================= */
type FormBayar = { tagihan_id: string; nominal: string; metode: 'TUNAI' | 'TRANSFER'; rekening: string; tanggal: string; referensi: string; catatan: string };
export function validasiBayar(f: FormBayar, t: TagihanLengkap | undefined): string {
  if (!t) return 'Pilih tagihan.';
  if (!bisaDibayar(t)) return 'Tagihan ini sudah lunas atau dibatalkan.';
  const n = rupiahBulat(f.nominal);
  if (!Number.isSafeInteger(n) || n <= 0) return 'Nominal harus Rupiah bulat lebih dari 0.';
  if (n > Number(t.sisa_tagihan)) return `Nominal melebihi sisa tagihan (${formatRupiah(t.sisa_tagihan)}).`;
  if (f.metode === 'TRANSFER' && !f.rekening) return 'Pilih rekening tujuan untuk transfer.';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(f.tanggal)) return 'Tanggal pembayaran tidak valid.';
  return '';
}

function CatatBayarModal({ open, tagihan, awal, onClose, onDone }: { open: boolean; tagihan: TagihanLengkap[]; awal?: TagihanLengkap | null; onClose: () => void; onDone: (pesan: string) => void }) {
  const { user, can } = useAuth();
  const uid = user?.user_id ?? 'anon';
  const { nama } = useNamaSiswa();
  const rek = useQuery({ queryKey: [uid, 'bank_accounts.list'], queryFn: rekeningCrud.list, enabled: open && can('REKENING'), retry: false });
  const bankAktif = (rek.data ?? []).filter((r) => benar(r.status_aktif) && String(r.jenis_pembayaran || 'BANK').toUpperCase() === 'BANK');
  const terbuka = tagihan.filter(bisaDibayar);
  const kosong: FormBayar = { tagihan_id: awal?.tagihan_id ?? '', nominal: awal ? String(Number(awal.sisa_tagihan) || '') : '', metode: 'TUNAI', rekening: '', tanggal: tanggalJakarta(), referensi: '', catatan: '' };
  const [f, setF] = useState<FormBayar>(kosong);
  const [kunci, setKunci] = useState('');
  const k = `${open}-${awal?.tagihan_id ?? ''}`;
  if (k !== kunci) { setKunci(k); setF(kosong); }
  const t = tagihan.find((x) => x.tagihan_id === f.tagihan_id);
  const set = (key: keyof FormBayar) => (e: { target: { value: string } }) => setF((x) => ({ ...x, [key]: e.target.value }));

  async function simpan() {
    const v = validasiBayar(f, t);
    if (v || !t) throw new Error(v);
    try {
      await paymentCrud.create({
        tagihan_id: t.tagihan_id, siswa_id: t.siswa_id, nominal_pembayaran: rupiahBulat(f.nominal), metode_pembayaran: f.metode,
        rekening_tujuan: f.metode === 'TRANSFER' ? f.rekening : '', tanggal_pembayaran: f.tanggal,
        referensi_transfer: f.metode === 'TRANSFER' ? f.referensi.trim() : '', catatan: f.catatan.trim(), petugas_penerima: user?.nama_lengkap ?? '',
      });
    } catch (e) { throw new Error(errorMessage(e)); }
    onDone(`Pembayaran ${formatRupiah(rupiahBulat(f.nominal))} untuk ${t.nomor_tagihan} dicatat dengan status MENUNGGU. Lanjutkan verifikasi di halaman Pembayaran.`);
  }

  return (
    <FormModal open={open} title="Catat pembayaran" description="Pembayaran masuk berstatus MENUNGGU sampai diverifikasi." submitLabel="Simpan pembayaran" onClose={onClose} onSubmit={simpan}>
      <Field label="Tagihan *">
        {(id) => (
          <select id={id} className={sel} value={f.tagihan_id} onChange={(e) => { const x = tagihan.find((y) => y.tagihan_id === e.target.value); setF((o) => ({ ...o, tagihan_id: e.target.value, nominal: x ? String(Number(x.sisa_tagihan) || '') : '' })); }}>
            <option value="">{terbuka.length ? 'Pilih tagihan…' : 'Tidak ada tagihan terbuka'}</option>
            {terbuka.map((x) => <option key={x.tagihan_id} value={x.tagihan_id}>{x.nomor_tagihan} · {nama(x.siswa_id)} · sisa {formatRupiah(x.sisa_tagihan)}</option>)}
          </select>
        )}
      </Field>
      {t && <p className="-mt-2 text-xs text-ink-muted">Total {formatRupiah(t.total_tagihan)} · sudah dibayar {formatRupiah(t.total_terbayar ?? 0)} · sisa <b>{formatRupiah(t.sisa_tagihan)}</b></p>}
      <div className="grid gap-4 min-[480px]:grid-cols-2">
        <Field label="Nominal (Rp) *">{(id) => <Input id={id} inputMode="numeric" value={f.nominal} onChange={set('nominal')} />}</Field>
        <Field label="Tanggal bayar *">{(id) => <Input id={id} type="date" value={f.tanggal} onChange={set('tanggal')} />}</Field>
        <Field label="Metode *">
          {(id) => (
            <select id={id} className={sel} value={f.metode} onChange={set('metode')}>
              <option value="TUNAI">Tunai</option><option value="TRANSFER">Transfer bank</option>
            </select>
          )}
        </Field>
        {f.metode === 'TRANSFER' && (
          <Field label="Rekening tujuan *" hint={rek.isError ? errorMessage(rek.error) : undefined}>
            {(id, d) => (
              <select id={id} aria-describedby={d} className={sel} value={f.rekening} onChange={set('rekening')}>
                <option value="">{rek.isLoading ? 'Memuat…' : 'Pilih rekening…'}</option>
                {bankAktif.map((r) => <option key={r.rekening_id} value={r.rekening_id}>{r.nama_bank} · {r.nomor_rekening} · {r.atas_nama}</option>)}
              </select>
            )}
          </Field>
        )}
      </div>
      {f.metode === 'TRANSFER' && <Field label="Referensi transfer">{(id) => <Input id={id} value={f.referensi} onChange={set('referensi')} maxLength={80} />}</Field>}
      <Field label="Catatan">{(id) => <Input id={id} value={f.catatan} onChange={set('catatan')} />}</Field>
    </FormModal>
  );
}

/* ================= Tagihan ================= */
type Rincian = { kategori_pendapatan: string; deskripsi: string; jumlah: string; harga_satuan: string; diskon: string };
const RINCIAN_KOSONG: Rincian = { kategori_pendapatan: 'SPP', deskripsi: '', jumlah: '1', harga_satuan: '', diskon: '0' };
type FormTagihan = { siswa_id: string; kelas_id: string; periode_tagihan: string; tanggal_jatuh_tempo: string; catatan: string; rincian: Rincian[] };

export function validasiTagihan(f: FormTagihan): string {
  if (!f.siswa_id.trim()) return 'Pilih siswa.';
  if (!f.kelas_id.trim()) return 'Pilih kelas.';
  if (!f.periode_tagihan.trim()) return 'Periode tagihan wajib diisi.';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(f.tanggal_jatuh_tempo)) return 'Tanggal jatuh tempo wajib diisi.';
  return validasiRincian(f.rincian);
}

function RincianFieldset({ rincian, setRincian }: { rincian: Rincian[]; setRincian: (r: Rincian[]) => void }) {
  const ubahR = (i: number, key: keyof Rincian) => (e: { target: { value: string } }) => setRincian(rincian.map((r, j) => (j === i ? { ...r, [key]: e.target.value } : r)));
  return (
    <fieldset className="flex flex-col gap-3 rounded-input border border-line p-3">
      <legend className="px-1 text-sm font-bold">Rincian tagihan</legend>
      {rincian.map((r, i) => (
        <div key={i} className="flex flex-col gap-2 border-b border-line pb-3 last:border-0 last:pb-0">
          <div className="grid gap-2 min-[480px]:grid-cols-[160px_1fr]">
            <select aria-label={`Kategori rincian ${i + 1}`} className={sel} value={r.kategori_pendapatan} onChange={ubahR(i, 'kategori_pendapatan')}>
              {KATEGORI_PENDAPATAN.map((k) => <option key={k} value={k}>{label(k)}</option>)}
            </select>
            <Input aria-label={`Deskripsi rincian ${i + 1}`} placeholder="Deskripsi, mis. SPP Desember" value={r.deskripsi} onChange={ubahR(i, 'deskripsi')} maxLength={120} />
          </div>
          <div className="grid grid-cols-[70px_1fr_1fr_auto] items-center gap-2">
            <Input aria-label={`Jumlah rincian ${i + 1}`} inputMode="numeric" value={r.jumlah} onChange={ubahR(i, 'jumlah')} />
            <Input aria-label={`Harga rincian ${i + 1}`} inputMode="numeric" placeholder="Harga" value={r.harga_satuan} onChange={ubahR(i, 'harga_satuan')} />
            <Input aria-label={`Diskon rincian ${i + 1}`} inputMode="numeric" placeholder="Diskon" value={r.diskon} onChange={ubahR(i, 'diskon')} />
            <button type="button" className="flex h-11 w-11 items-center justify-center rounded-button text-danger hover:bg-danger-bg disabled:opacity-40" disabled={rincian.length === 1} onClick={() => setRincian(rincian.filter((_, j) => j !== i))} aria-label={`Hapus rincian ${i + 1}`}><Trash2 className="h-4 w-4" aria-hidden="true" /></button>
          </div>
        </div>
      ))}
      <div className="flex items-center justify-between gap-2">
        <Button type="button" variant="secondary" size="sm" onClick={() => setRincian([...rincian, { ...RINCIAN_KOSONG }])} disabled={rincian.length >= 20}><Plus className="h-4 w-4" aria-hidden="true" /> Tambah rincian</Button>
        <span className="text-sm">Total: <b>{formatRupiah(totalRincian(rincian))}</b></span>
      </div>
    </fieldset>
  );
}

function DetailTagihanDialog({ t, nama, bayar, onClose }: { t: TagihanLengkap | null; nama: (id: string) => string; bayar: PembayaranLengkap[]; onClose: () => void }) {
  const { user } = useAuth();
  const ref = useNativeDialog(!!t, onClose);
  const q = useQuery({ queryKey: [user?.user_id, 'invoices.details.get', t?.tagihan_id], queryFn: () => invoiceCrud.details(t!.tagihan_id), enabled: !!t, retry: false });
  const milik = t ? bayar.filter((p) => p.tagihan_id === t.tagihan_id) : [];
  return (
    <dialog ref={ref} aria-label="Detail tagihan" className={dialogClass.replace('560px', '720px')}>
      {t && (
        <div className="flex max-h-[calc(100vh-24px)] flex-col">
          <header className="flex items-start justify-between gap-3 border-b border-line px-6 py-4">
            <div>
              <h2 className="text-lg font-bold">{t.nomor_tagihan}</h2>
              <p className="text-sm text-ink-muted">{nama(t.siswa_id)} · periode {t.periode_tagihan || '-'} · jatuh tempo {formatTanggal(t.tanggal_jatuh_tempo)}</p>
            </div>
            <Button variant="ghost" size="sm" onClick={onClose}>Tutup</Button>
          </header>
          <div className="flex flex-col gap-4 overflow-y-auto px-6 py-5">
            <div className="flex flex-wrap gap-2"><StatusBadge tone={TONE_TAGIHAN[String(t.status_tagihan)] ?? 'neutral'}>{label(t.status_tagihan)}</StatusBadge></div>
            <section>
              <h3 className="mb-2 text-sm font-bold">Rincian</h3>
              {q.isLoading ? <LoadingSkeleton rows={2} /> : q.isError ? <ErrorBox message={errorMessage(q.error)} /> : !q.data?.length ? <p className="text-sm text-ink-muted">Tidak ada rincian.</p> : (
                <table className="w-full text-[13px]">
                  <thead><tr className="text-left text-ink-muted"><th className="py-1.5">Uraian</th><th className="py-1.5 text-right">Jml</th><th className="py-1.5 text-right">Harga</th><th className="py-1.5 text-right">Diskon</th><th className="py-1.5 text-right">Subtotal</th></tr></thead>
                  <tbody>
                    {q.data.map((r, i) => (
                      <tr key={i} className="border-t border-line">
                        <td className="py-1.5"><div className="font-semibold">{r.deskripsi}</div><div className="text-xs text-ink-muted">{label(r.kategori_pendapatan)}</div></td>
                        <td className="py-1.5 text-right">{r.jumlah}</td>
                        <td className="py-1.5 text-right">{formatRupiah(r.harga_satuan)}</td>
                        <td className="py-1.5 text-right">{formatRupiah(r.diskon ?? 0)}</td>
                        <td className="py-1.5 text-right">{formatRupiah(r.subtotal ?? Number(r.jumlah) * Number(r.harga_satuan) - Number(r.diskon || 0))}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
              <dl className="mt-3 grid grid-cols-2 gap-1 text-[13px]">
                <dt className="text-ink-muted">Total tagihan</dt><dd className="text-right font-bold">{formatRupiah(t.total_tagihan)}</dd>
                <dt className="text-ink-muted">Sudah dibayar</dt><dd className="text-right">{formatRupiah(t.total_terbayar ?? 0)}</dd>
                <dt className="text-ink-muted">Sisa</dt><dd className="text-right font-bold">{formatRupiah(t.sisa_tagihan)}</dd>
              </dl>
            </section>
            <section>
              <h3 className="mb-2 text-sm font-bold">Pembayaran</h3>
              {!milik.length ? <p className="text-sm text-ink-muted">Belum ada pembayaran tercatat.</p> : (
                <ul className="flex flex-col divide-y divide-line text-[13px]">
                  {milik.map((p) => (
                    <li key={p.pembayaran_id} className="flex items-center justify-between gap-2 py-2">
                      <span>{formatTanggal(p.tanggal_pembayaran)} · {label(p.metode_pembayaran)}{p.nomor_kwitansi ? ` · ${p.nomor_kwitansi}` : ''}</span>
                      <span className="flex items-center gap-2"><b>{formatRupiah(p.nominal_pembayaran)}</b><StatusBadge tone={TONE_BAYAR[String(p.status_verifikasi)] ?? 'neutral'}>{label(p.status_verifikasi)}</StatusBadge></span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
            {t.catatan && <p className="text-[13px]"><b>Catatan:</b> {t.catatan}</p>}
          </div>
        </div>
      )}
    </dialog>
  );
}

export function InvoicesPage() {
  const { user, can } = useAuth();
  const uid = user?.user_id ?? 'anon';
  const qc = useQueryClient();
  const q = useQuery({ queryKey: [uid, 'invoices.list'], queryFn: invoiceCrud.list });
  const bayar = useQuery({ queryKey: [uid, 'payments.list'], queryFn: paymentCrud.list, enabled: can('PEMBAYARAN'), retry: false });
  const { siswa, nama, adaDaftar } = useNamaSiswa();
  const kelasQ = useQuery({ queryKey: [uid, 'classes.list'], queryFn: classCrud.list, enabled: can('KELAS'), retry: false });
  const bolehBuat = user?.role === 'ADMIN_KEUANGAN' && can('TAGIHAN', 'tambah');
  const bolehBayar = can('PEMBAYARAN', 'tambah');

  const [cari, setCari] = useState('');
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const [notice, setNotice] = useState('');
  const [detail, setDetail] = useState<TagihanLengkap | null>(null);
  const [bayarUntuk, setBayarUntuk] = useState<TagihanLengkap | null>(null);
  const [buat, setBuat] = useState(false);
  const [ubah, setUbah] = useState<TagihanLengkap | null>(null);
  const [fU, setFU] = useState<{ periode_tagihan: string; tanggal_jatuh_tempo: string; catatan: string; rincian: Rincian[]; alasan: string } | null>(null);
  const [batal, setBatal] = useState<TagihanLengkap | null>(null);
  const [unduh, setUnduh] = useState('');
  const bolehUbah = can('TAGIHAN', 'ubah');
  const bolehBatal = can('TAGIHAN', 'hapus') || can('TAGIHAN', 'verifikasi');
  const kosong: FormTagihan = { siswa_id: '', kelas_id: '', periode_tagihan: tanggalJakarta().slice(0, 7), tanggal_jatuh_tempo: '', catatan: '', rincian: [{ ...RINCIAN_KOSONG }] };
  const [f, setF] = useState<FormTagihan>(kosong);

  type Baris = TagihanLengkap & { nama_siswa: string };
  const semua: Baris[] = useMemo(() => (q.data ?? []).map((t) => ({ ...t, nama_siswa: nama(t.siswa_id) })), [q.data, nama]);
  const tersaring = useMemo(
    () => semua.filter((t) => !status || String(t.status_tagihan).toUpperCase() === status)
      .filter((t) => cocokCari(t, cari, ['nomor_tagihan', 'nama_siswa', 'siswa_id', 'periode_tagihan']))
      .sort((a, b) => String(b.tanggal_terbit ?? '').localeCompare(String(a.tanggal_terbit ?? '')) || String(b.nomor_tagihan).localeCompare(String(a.nomor_tagihan))),
    [semua, status, cari],
  );
  const hal = halaman(tersaring, page, 20);
  const totalSisa = tersaring.filter((t) => String(t.status_tagihan).toUpperCase() !== 'DIBATALKAN').reduce((s, t) => s + (Number(t.sisa_tagihan) || 0), 0);

  const segarkan = async (pesan: string) => {
    setNotice(pesan);
    await Promise.all(['invoices.list', 'payments.list', 'dashboard.summary', 'finance.overview'].map((k) => qc.invalidateQueries({ queryKey: [uid, k] })));
  };
  const setT = (key: keyof Omit<FormTagihan, 'rincian'>) => (e: { target: { value: string } }) => setF((x) => ({ ...x, [key]: e.target.value }));

  async function simpanTagihan() {
    const v = validasiTagihan(f);
    if (v) throw new Error(v);
    let r;
    try {
      r = await invoiceCrud.create({
        siswa_id: f.siswa_id.trim(), kelas_id: f.kelas_id.trim(), periode_tagihan: f.periode_tagihan.trim(), tanggal_jatuh_tempo: f.tanggal_jatuh_tempo, catatan: f.catatan.trim(),
        detail_tagihan: f.rincian.map((x) => ({ kategori_pendapatan: x.kategori_pendapatan, deskripsi: x.deskripsi.trim(), jumlah: rupiahBulat(x.jumlah), harga_satuan: rupiahBulat(x.harga_satuan), diskon: rupiahBulat(x.diskon || '0') })),
      });
    } catch (e) { throw new Error(errorMessage(e)); }
    setBuat(false);
    await segarkan(`Tagihan ${r?.nomor_tagihan ?? ''} sebesar ${formatRupiah(totalRincian(f.rincian))} diterbitkan untuk ${nama(f.siswa_id)}.`);
  }

  async function pdf(t: TagihanLengkap) {
    setUnduh(t.tagihan_id);
    try { const d = await invoiceCrud.pdf(t.tagihan_id); unduhBase64(d.base64, d.mime, d.nama); }
    catch (e) { setNotice(e instanceof ApiError && e.code === 'ACTION_NOT_FOUND' ? 'Unduh PDF invoice butuh backend Batch 20b.' : errorMessage(e)); }
    finally { setUnduh(''); }
  }
  async function bukaUbah(t: TagihanLengkap) {
    try {
      const det = await invoiceCrud.details(t.tagihan_id);
      setFU({ periode_tagihan: String(t.periode_tagihan ?? ''), tanggal_jatuh_tempo: String(t.tanggal_jatuh_tempo ?? '').slice(0, 10), catatan: String(t.catatan ?? '').replace(/\s*\[(Diubah|Dibatalkan)[^\]]*\]/g, ''), alasan: '',
        rincian: det.length ? det.map((d) => ({ kategori_pendapatan: String(d.kategori_pendapatan ?? 'SPP'), deskripsi: String(d.deskripsi ?? ''), jumlah: String(d.jumlah ?? 1), harga_satuan: String(d.harga_satuan ?? ''), diskon: String(d.diskon ?? 0) })) : [{ ...RINCIAN_KOSONG }] });
      setUbah(t);
    } catch (e) { setNotice(errorMessage(e)); }
  }
  async function simpanUbah() {
    if (!ubah || !fU) return;
    if (!fU.periode_tagihan.trim()) throw new Error('Periode tagihan wajib diisi.');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(fU.tanggal_jatuh_tempo)) throw new Error('Tanggal jatuh tempo wajib diisi.');
    const v = validasiRincian(fU.rincian); if (v) throw new Error(v);
    if (fU.alasan.trim().length < 5) throw new Error('Tulis alasan perubahan (minimal 5 karakter).');
    const totalBaru = totalRincian(fU.rincian);
    if (totalBaru < (Number(ubah.total_terbayar) || 0)) throw new Error(`Total baru ${formatRupiah(totalBaru)} lebih kecil dari yang sudah dibayar ${formatRupiah(ubah.total_terbayar)}.`);
    let r;
    try {
      r = await invoiceCrud.revise(ubah.tagihan_id, { periode_tagihan: fU.periode_tagihan.trim(), tanggal_jatuh_tempo: fU.tanggal_jatuh_tempo, catatan: fU.catatan.trim(),
        detail_tagihan: fU.rincian.map((x) => ({ kategori_pendapatan: x.kategori_pendapatan, deskripsi: x.deskripsi.trim(), jumlah: rupiahBulat(x.jumlah), harga_satuan: rupiahBulat(x.harga_satuan), diskon: rupiahBulat(x.diskon || '0') })) }, fU.alasan.trim());
    } catch (e) { throw new Error(e instanceof ApiError && e.code === 'ACTION_NOT_FOUND' ? 'Ubah tagihan butuh backend Batch 20b.' : errorMessage(e)); }
    const no = ubah.nomor_tagihan; setUbah(null); setFU(null);
    await segarkan(`Tagihan ${no} diubah${r?.jurnal_koreksi ? ' dan jurnal koreksi dicatat' : ''}. Total sekarang ${formatRupiah(totalBaru)}.`);
  }

  const kolom: Column<Baris>[] = [
    { key: 'no', header: 'Tagihan', cell: (t) => <div><div className="font-semibold">{t.nomor_tagihan}</div><div className="text-xs text-ink-muted">Periode {t.periode_tagihan || '-'}</div></div> },
    { key: 'siswa', header: 'Siswa', cell: (t) => <span className="text-[13px]">{t.nama_siswa}</span> },
    { key: 'tempo', header: 'Jatuh tempo', cell: (t) => <span className="text-[13px]">{formatTanggal(t.tanggal_jatuh_tempo)}</span> },
    { key: 'total', header: 'Total', cell: (t) => <span className="text-[13px]">{formatRupiah(t.total_tagihan)}</span> },
    { key: 'sisa', header: 'Sisa', cell: (t) => <span className="text-[13px] font-bold">{formatRupiah(t.sisa_tagihan)}</span> },
    { key: 'status', header: 'Status', cell: (t) => <StatusBadge tone={TONE_TAGIHAN[String(t.status_tagihan)] ?? 'neutral'}>{label(t.status_tagihan)}</StatusBadge> },
  ];
  const aksi = (t: Baris) => (
    <div className="flex flex-wrap justify-end gap-2">
      <Button variant="secondary" size="sm" onClick={() => setDetail(t)} aria-label={`Detail ${t.nomor_tagihan}`}><Eye className="h-4 w-4" aria-hidden="true" /> Detail</Button>
      {String(t.status_tagihan).toUpperCase() !== 'DIBATALKAN' && <Button variant="secondary" size="sm" onClick={() => void pdf(t)} disabled={unduh === t.tagihan_id} aria-label={`Unduh PDF ${t.nomor_tagihan}`}><Download className="h-4 w-4" aria-hidden="true" /> {unduh === t.tagihan_id ? '…' : 'PDF'}</Button>}
      {bolehBayar && bisaDibayar(t) && <Button size="sm" onClick={() => setBayarUntuk(t)} aria-label={`Catat bayar ${t.nomor_tagihan}`}><Wallet className="h-4 w-4" aria-hidden="true" /> Catat bayar</Button>}
      {bolehUbah && String(t.status_tagihan).toUpperCase() !== 'DIBATALKAN' && <Button variant="secondary" size="sm" onClick={() => void bukaUbah(t)} aria-label={`Ubah ${t.nomor_tagihan}`}><Pencil className="h-4 w-4" aria-hidden="true" /> Ubah</Button>}
      {bolehBatal && String(t.status_tagihan).toUpperCase() !== 'DIBATALKAN' && !(Number(t.total_terbayar) > 0) && <Button variant="ghost" size="sm" onClick={() => setBatal(t)} aria-label={`Batalkan ${t.nomor_tagihan}`}><Ban className="h-4 w-4" aria-hidden="true" /> Batalkan</Button>}
    </div>
  );

  return (
    <div className="flex flex-col gap-5">
      <Judul title="Tagihan" sub={q.data ? `${semua.length} tagihan · sisa terfilter ${formatRupiah(totalSisa)}` : 'Memuat data...'} action={bolehBuat && <Button onClick={() => { setF(kosong); setBuat(true); }}><Plus className="h-4 w-4" aria-hidden="true" /> Buat tagihan</Button>} />
      <Notice text={notice} onClose={() => setNotice('')} />
      <div className="flex flex-wrap gap-2.5">
        <SearchBar value={cari} onChange={(v) => { setCari(v); setPage(1); }} placeholder="Cari nomor, siswa, periode..." label="Cari tagihan" />
        <FilterSelect label="Status" value={status} onChange={(v) => { setStatus(v); setPage(1); }} options={[{ value: '', label: 'Semua' }, ...Object.keys(TONE_TAGIHAN).map((s) => ({ value: s, label: label(s) }))]} />
      </div>
      {q.isLoading ? <LoadingSkeleton rows={5} /> : q.isError ? <ErrorState message={errorMessage(q.error)} onRetry={() => void q.refetch()} /> : semua.length === 0 ? (
        <EmptyState title="Belum ada tagihan" description={bolehBuat ? 'Buat tagihan pertama lewat tombol Buat tagihan.' : 'Tagihan diterbitkan oleh Admin Keuangan.'} />
      ) : tersaring.length === 0 ? <EmptyState title="Tidak ada yang cocok" description="Ubah kata kunci atau saringan." /> : (
        <>
          <DataTable rows={hal.items} columns={kolom} rowKey={(t) => t.tagihan_id} actions={aksi}
            card={(t) => (
              <div className="flex flex-col gap-1.5">
                <div className="flex items-start justify-between gap-2"><div className="font-bold">{t.nomor_tagihan}</div><StatusBadge tone={TONE_TAGIHAN[String(t.status_tagihan)] ?? 'neutral'}>{label(t.status_tagihan)}</StatusBadge></div>
                <div className="text-xs text-ink-muted">{t.nama_siswa} · periode {t.periode_tagihan || '-'} · tempo {formatTanggal(t.tanggal_jatuh_tempo)}</div>
                <div className="text-[13px]">Total {formatRupiah(t.total_tagihan)} · sisa <b>{formatRupiah(t.sisa_tagihan)}</b></div>
              </div>
            )} />
          <Pagination page={hal.page} pageCount={hal.pageCount} total={tersaring.length} onPage={setPage} />
        </>
      )}
      <p className="text-xs text-ink-muted">Tagihan tercatat di jurnal saat terbit. Mengubah nilai tagihan otomatis membuat jurnal koreksi selisih; membatalkan membuat jurnal pembalik. Tagihan yang sudah ada pembayaran diterima tidak bisa dibatalkan, dan total barunya tidak boleh di bawah yang sudah dibayar.</p>

      <DetailTagihanDialog t={detail} nama={nama} bayar={bayar.data ?? []} onClose={() => setDetail(null)} />
      <CatatBayarModal open={!!bayarUntuk} tagihan={q.data ?? []} awal={bayarUntuk} onClose={() => setBayarUntuk(null)} onDone={(p) => { setBayarUntuk(null); void segarkan(p); }} />
      <FormModal open={!!ubah && !!fU} title={`Ubah tagihan ${ubah?.nomor_tagihan ?? ''}`} description="Perubahan nilai dicatat sebagai jurnal koreksi. Pembayaran yang menunggu verifikasi harus diselesaikan dulu." submitLabel="Simpan perubahan" onClose={() => { setUbah(null); setFU(null); }} onSubmit={simpanUbah}>
        {fU && (
          <>
            <div className="grid gap-4 min-[480px]:grid-cols-2">
              <Field label="Periode *">{(id) => <Input id={id} value={fU.periode_tagihan} onChange={(e) => setFU({ ...fU, periode_tagihan: e.target.value })} maxLength={30} />}</Field>
              <Field label="Jatuh tempo *">{(id) => <Input id={id} type="date" value={fU.tanggal_jatuh_tempo} onChange={(e) => setFU({ ...fU, tanggal_jatuh_tempo: e.target.value })} />}</Field>
            </div>
            <RincianFieldset rincian={fU.rincian} setRincian={(r) => setFU({ ...fU, rincian: r })} />
            {ubah && Number(ubah.total_terbayar) > 0 && <p className="text-[13px] text-ink-muted">Sudah dibayar {formatRupiah(ubah.total_terbayar)}; total baru tidak boleh lebih kecil.</p>}
            <Field label="Catatan">{(id) => <Input id={id} value={fU.catatan} onChange={(e) => setFU({ ...fU, catatan: e.target.value })} />}</Field>
            <Field label="Alasan perubahan *" hint="Tercatat di catatan tagihan, jurnal, dan audit log.">{(id) => <Input id={id} value={fU.alasan} onChange={(e) => setFU({ ...fU, alasan: e.target.value })} maxLength={150} />}</Field>
          </>
        )}
      </FormModal>
      <ConfirmationDialog open={!!batal} title="Batalkan tagihan?" tone="danger" confirmLabel="Batalkan tagihan" reasonLabel="Alasan pembatalan" reasonRequired
        message={<>Tagihan <b>{batal?.nomor_tagihan}</b> ({formatRupiah(batal?.total_tagihan)}) dibatalkan. Bila sudah tercatat di jurnal, sistem membuat jurnal pembalik otomatis. Tindakan ini tidak bisa dibatalkan.</>}
        onClose={() => setBatal(null)} onConfirm={async (alasan) => {
          if (!batal) return;
          if (!alasan || alasan.trim().length < 5) throw new Error('Tulis alasan pembatalan (minimal 5 karakter).');
          let r;
          try { r = await invoiceCrud.batal(batal.tagihan_id, alasan.trim()); } catch (e) { throw new Error(e instanceof ApiError && e.code === 'ACTION_NOT_FOUND' ? 'Pembatalan tagihan butuh backend Batch 20b.' : errorMessage(e)); }
          const no = batal.nomor_tagihan; setBatal(null);
          await segarkan(`Tagihan ${no} dibatalkan${r?.jurnal_pembalik ? ' dan jurnal pembalik dicatat' : ''}.`);
        }} />
      <FormModal open={buat} title="Buat tagihan" description="Tagihan langsung terbit dan tercatat di jurnal; periksa sebelum menyimpan." submitLabel="Terbitkan tagihan" onClose={() => setBuat(false)} onSubmit={simpanTagihan}>
        <div className="grid gap-4 min-[480px]:grid-cols-2">
          <Field label="Siswa *" hint={adaDaftar ? undefined : 'Daftar siswa tidak tersedia untuk role ini; ketik ID siswa (mis. SIS-...).'}>
            {(id, d) => adaDaftar ? (
              <select id={id} className={sel} value={f.siswa_id} onChange={setT('siswa_id')}>
                <option value="">Pilih siswa…</option>
                {[...siswa].sort((a, b) => a.nama_lengkap.localeCompare(b.nama_lengkap, 'id')).map((s) => <option key={s.siswa_id} value={s.siswa_id}>{s.nama_lengkap}{s.nomor_induk ? ` · ${s.nomor_induk}` : ''}</option>)}
              </select>
            ) : <Input id={id} aria-describedby={d} value={f.siswa_id} onChange={setT('siswa_id')} autoComplete="off" />}
          </Field>
          <Field label="Kelas *" hint={kelasQ.data?.length ? undefined : 'Daftar kelas tidak tersedia untuk role ini; ketik ID kelas.'}>
            {(id, d) => kelasQ.data?.length ? (
              <select id={id} className={sel} value={f.kelas_id} onChange={setT('kelas_id')}>
                <option value="">Pilih kelas…</option>
                {kelasQ.data.map((k) => <option key={k.kelas_id} value={k.kelas_id}>{k.nama_kelas}</option>)}
              </select>
            ) : <Input id={id} aria-describedby={d} value={f.kelas_id} onChange={setT('kelas_id')} autoComplete="off" />}
          </Field>
          <Field label="Periode *" hint="Mis. 2026-12 atau Desember 2026.">{(id, d) => <Input id={id} aria-describedby={d} value={f.periode_tagihan} onChange={setT('periode_tagihan')} maxLength={30} />}</Field>
          <Field label="Jatuh tempo *">{(id) => <Input id={id} type="date" value={f.tanggal_jatuh_tempo} onChange={setT('tanggal_jatuh_tempo')} />}</Field>
        </div>
        <RincianFieldset rincian={f.rincian} setRincian={(r) => setF((x) => ({ ...x, rincian: r }))} />
        <Field label="Catatan">{(id) => <Input id={id} value={f.catatan} onChange={setT('catatan')} />}</Field>
      </FormModal>
    </div>
  );
}

/* ================= Pembayaran ================= */
export function FinancePaymentsPage({ mode = 'pembayaran' }: { mode?: 'pembayaran' | 'kwitansi' }) {
  const { user, can } = useAuth();
  const uid = user?.user_id ?? 'anon';
  const qc = useQueryClient();
  const q = useQuery({ queryKey: [uid, 'payments.list'], queryFn: paymentCrud.list });
  const tq = useQuery({ queryKey: [uid, 'invoices.list'], queryFn: invoiceCrud.list, enabled: can('TAGIHAN'), retry: false });
  const { nama } = useNamaSiswa();
  const kwitansi = mode === 'kwitansi';
  const bolehVerif = !kwitansi && can('PEMBAYARAN', 'verifikasi');
  const bolehCatat = !kwitansi && can('PEMBAYARAN', 'tambah') && can('TAGIHAN');
  const bolehKwitansi = can('KWITANSI') || can('PEMBAYARAN');

  const [cari, setCari] = useState('');
  const [status, setStatus] = useState(kwitansi ? '' : '');
  const [page, setPage] = useState(1);
  const [notice, setNotice] = useState('');
  const [galat, setGalat] = useState('');
  const [catat, setCatat] = useState(false);
  const [verif, setVerif] = useState<PembayaranLengkap | null>(null);
  const [tolak, setTolak] = useState<PembayaranLengkap | null>(null);
  const [bukti, setBukti] = useState<PembayaranLengkap | null>(null);
  const [busy, setBusy] = useState('');

  const noTagihan = useMemo(() => new Map((tq.data ?? []).map((t) => [t.tagihan_id, t.nomor_tagihan])), [tq.data]);
  type Baris = PembayaranLengkap & { nama_siswa: string; nomor_tagihan: string };
  const semua: Baris[] = useMemo(
    () => (q.data ?? []).filter((p) => !kwitansi || (p.nomor_kwitansi && String(p.status_verifikasi).toUpperCase() === 'DITERIMA'))
      .map((p) => ({ ...p, nama_siswa: nama(p.siswa_id), nomor_tagihan: noTagihan.get(p.tagihan_id) ?? p.tagihan_id })),
    [q.data, nama, noTagihan, kwitansi],
  );
  const tersaring = useMemo(
    () => semua.filter((p) => !status || String(p.status_verifikasi).toUpperCase() === status)
      .filter((p) => cocokCari(p, cari, ['nomor_transaksi', 'nama_siswa', 'siswa_id', 'nomor_tagihan', 'nomor_kwitansi']))
      .sort((a, b) => bagianTanggal(b.tanggal_kwitansi || b.tanggal_pembayaran).localeCompare(bagianTanggal(a.tanggal_kwitansi || a.tanggal_pembayaran))),
    [semua, status, cari],
  );
  const hal = halaman(tersaring, page, 20);
  const menunggu = semua.filter((p) => String(p.status_verifikasi).toUpperCase() === 'MENUNGGU').length;

  const segarkan = async (pesan: string) => {
    setNotice(pesan);
    await Promise.all(['payments.list', 'invoices.list', 'dashboard.summary', 'finance.overview', 'cash.balance'].map((k) => qc.invalidateQueries({ queryKey: [uid, k] })));
  };
  async function kwt(p: PembayaranLengkap) {
    setGalat(''); setBusy(p.pembayaran_id);
    try { await unduhKwitansi(p); } catch (e) { setGalat(errorMessage(e)); } finally { setBusy(''); }
  }

  const kolom: Column<Baris>[] = [
    { key: 'trx', header: kwitansi ? 'Kwitansi' : 'Transaksi', cell: (p) => <div><div className="font-semibold">{kwitansi ? p.nomor_kwitansi : p.nomor_transaksi || p.pembayaran_id}</div><div className="text-xs text-ink-muted">{formatTanggal(kwitansi ? p.tanggal_kwitansi || p.tanggal_pembayaran : p.tanggal_pembayaran)}</div></div> },
    { key: 'siswa', header: 'Siswa / tagihan', cell: (p) => <div className="text-[13px]"><div>{p.nama_siswa}</div><div className="text-xs text-ink-muted">{p.nomor_tagihan}</div></div> },
    { key: 'nominal', header: 'Nominal', cell: (p) => <span className="text-[13px] font-bold">{formatRupiah(p.nominal_pembayaran)}</span> },
    { key: 'metode', header: 'Metode', cell: (p) => <span className="text-[13px]">{label(p.metode_pembayaran)}</span> },
    { key: 'status', header: 'Status', cell: (p) => <div className="flex flex-col items-start gap-1"><StatusBadge tone={TONE_BAYAR[String(p.status_verifikasi)] ?? 'neutral'}>{label(p.status_verifikasi)}</StatusBadge>{!kwitansi && p.nomor_kwitansi && <span className="text-xs text-ink-muted">{p.nomor_kwitansi}</span>}</div> },
  ];
  const aksi = (p: Baris) => {
    const st = String(p.status_verifikasi).toUpperCase();
    return (
      <div className="flex flex-wrap justify-end gap-2">
        {p.bukti_pembayaran_url && <Button variant="secondary" size="sm" onClick={() => setBukti(p)} aria-label={`Bukti ${p.nomor_transaksi || p.pembayaran_id}`}><Eye className="h-4 w-4" aria-hidden="true" /> Bukti</Button>}
        {bolehVerif && st === 'MENUNGGU' && <Button size="sm" onClick={() => setVerif(p)} aria-label={`Verifikasi ${p.nomor_transaksi || p.pembayaran_id}`}><BadgeCheck className="h-4 w-4" aria-hidden="true" /> Verifikasi</Button>}
        {bolehVerif && st === 'MENUNGGU' && <Button variant="danger" size="sm" onClick={() => setTolak(p)} aria-label={`Tolak ${p.nomor_transaksi || p.pembayaran_id}`}><Ban className="h-4 w-4" aria-hidden="true" /> Tolak</Button>}
        {bolehKwitansi && st === 'DITERIMA' && String(p.status_kwitansi).toUpperCase() === 'TERBIT' && (
          <Button variant="secondary" size="sm" loading={busy === p.pembayaran_id} onClick={() => void kwt(p)} aria-label={`Unduh kwitansi ${p.nomor_kwitansi}`}><Download className="h-4 w-4" aria-hidden="true" /> Kwitansi</Button>
        )}
      </div>
    );
  };

  return (
    <div className="flex flex-col gap-5">
      <Judul title={kwitansi ? 'E-Kwitansi' : 'Pembayaran'} sub={q.data ? (kwitansi ? `${semua.length} kwitansi terbit` : `${semua.length} pembayaran · ${menunggu} menunggu verifikasi`) : 'Memuat data...'}
        action={bolehCatat && <Button onClick={() => setCatat(true)}><Plus className="h-4 w-4" aria-hidden="true" /> Catat pembayaran</Button>} />
      <Notice text={notice} onClose={() => setNotice('')} />
      {galat && <ErrorBox message={galat} />}
      <div className="flex flex-wrap gap-2.5">
        <SearchBar value={cari} onChange={(v) => { setCari(v); setPage(1); }} placeholder={kwitansi ? 'Cari nomor kwitansi, siswa...' : 'Cari transaksi, siswa, tagihan...'} label={kwitansi ? 'Cari kwitansi' : 'Cari pembayaran'} />
        {!kwitansi && <FilterSelect label="Status" value={status} onChange={(v) => { setStatus(v); setPage(1); }} options={[{ value: '', label: 'Semua' }, { value: 'MENUNGGU', label: 'Menunggu' }, { value: 'DITERIMA', label: 'Diterima' }, { value: 'DITOLAK', label: 'Ditolak' }]} />}
      </div>
      {q.isLoading ? <LoadingSkeleton rows={5} /> : q.isError ? <ErrorState message={errorMessage(q.error)} onRetry={() => void q.refetch()} /> : semua.length === 0 ? (
        <EmptyState title={kwitansi ? 'Belum ada kwitansi' : 'Belum ada pembayaran'} description={kwitansi ? 'Kwitansi terbit otomatis setelah pembayaran diverifikasi.' : 'Catat pembayaran dari halaman ini atau dari halaman Tagihan.'} />
      ) : tersaring.length === 0 ? <EmptyState title="Tidak ada yang cocok" description="Ubah kata kunci atau saringan." /> : (
        <>
          <DataTable rows={hal.items} columns={kolom} rowKey={(p) => p.pembayaran_id} actions={aksi}
            card={(p) => (
              <div className="flex flex-col gap-1.5">
                <div className="flex items-start justify-between gap-2"><div className="font-bold">{kwitansi ? p.nomor_kwitansi : p.nomor_transaksi || p.pembayaran_id}</div><StatusBadge tone={TONE_BAYAR[String(p.status_verifikasi)] ?? 'neutral'}>{label(p.status_verifikasi)}</StatusBadge></div>
                <div className="text-xs text-ink-muted">{p.nama_siswa} · {p.nomor_tagihan} · {formatTanggal(p.tanggal_pembayaran)}</div>
                <div className="text-[13px]"><b>{formatRupiah(p.nominal_pembayaran)}</b> · {label(p.metode_pembayaran)}</div>
              </div>
            )} />
          <Pagination page={hal.page} pageCount={hal.pageCount} total={tersaring.length} onPage={setPage} />
        </>
      )}
      {!kwitansi && <p className="text-xs text-ink-muted">Verifikasi mencatat kas, jurnal, dan menerbitkan e-kwitansi otomatis. Pembayaran yang sudah diverifikasi tidak bisa dibatalkan dari aplikasi.</p>}

      {bolehCatat && <CatatBayarModal open={catat} tagihan={tq.data ?? []} onClose={() => setCatat(false)} onDone={(p) => { setCatat(false); void segarkan(p); }} />}
      <BuktiDialog judul={`Bukti ${bukti?.nomor_transaksi || bukti?.pembayaran_id || ''}`} ambil={bukti ? () => paymentCrud.proof(bukti.pembayaran_id) : null} onClose={() => setBukti(null)} />
      <ConfirmationDialog
        open={!!verif}
        title="Verifikasi pembayaran?"
        message={<>Pembayaran <b>{formatRupiah(verif?.nominal_pembayaran)}</b> dari <b>{verif ? nama(verif.siswa_id) : ''}</b> ({label(verif?.metode_pembayaran)}) akan DITERIMA. Kas, jurnal, dan e-kwitansi dibuat otomatis dan tidak bisa dibatalkan dari aplikasi. Pastikan uang benar-benar sudah diterima.</>}
        confirmLabel="Verifikasi"
        onClose={() => setVerif(null)}
        onConfirm={async () => {
          if (!verif) return;
          let r;
          try { r = await paymentCrud.verify(verif.pembayaran_id); } catch (e) { throw new Error(errorMessage(e)); }
          setVerif(null);
          await segarkan(`Pembayaran diverifikasi${r?.nomor_kwitansi ? `, kwitansi ${r.nomor_kwitansi} terbit` : ''}.`);
        }}
      />
      <ConfirmationDialog
        open={!!tolak}
        title="Tolak pembayaran?"
        message={<>Pembayaran <b>{formatRupiah(tolak?.nominal_pembayaran)}</b> dari <b>{tolak ? nama(tolak.siswa_id) : ''}</b> akan DITOLAK dan tidak mengurangi tagihan.</>}
        confirmLabel="Tolak"
        tone="danger"
        reasonLabel="Alasan penolakan"
        reasonRequired
        onClose={() => setTolak(null)}
        onConfirm={async (alasan) => {
          if (!tolak) return;
          try { await paymentCrud.reject(tolak.pembayaran_id, alasan); } catch (e) { throw new Error(errorMessage(e)); }
          setTolak(null);
          await segarkan('Pembayaran ditolak.');
        }}
      />
    </div>
  );
}
export const ReceiptsPage = () => <FinancePaymentsPage mode="kwitansi" />;

/* ================= Rekening ================= */
type FormRek = { nama_bank: string; nomor_rekening: string; atas_nama: string; cabang: string; jenis_pembayaran: string; tampilkan_di_invoice: string; urutan: string; catatan: string };
const REK_KOSONG: FormRek = { nama_bank: '', nomor_rekening: '', atas_nama: '', cabang: '', jenis_pembayaran: 'BANK', tampilkan_di_invoice: 'TRUE', urutan: '1', catatan: '' };
export function validasiRekening(f: FormRek): string {
  if (!f.nama_bank.trim()) return 'Nama bank atau penyedia wajib diisi.';
  if (!f.nomor_rekening.trim()) return 'Nomor rekening wajib diisi.';
  if (!f.atas_nama.trim()) return 'Nama pemilik rekening wajib diisi.';
  if (!(JENIS_REKENING as readonly string[]).includes(f.jenis_pembayaran)) return 'Jenis pembayaran tidak valid.';
  if (!/^\d+$/.test(f.urutan.trim() || '1') || Number(f.urutan || 1) < 1) return 'Urutan harus angka bulat minimal 1.';
  return '';
}
const dataRek = (f: FormRek) => ({ nama_bank: f.nama_bank.trim(), nomor_rekening: f.nomor_rekening.trim(), atas_nama: f.atas_nama.trim(), cabang: f.cabang.trim(), jenis_pembayaran: f.jenis_pembayaran, tampilkan_di_invoice: f.tampilkan_di_invoice === 'TRUE', urutan: Number(f.urutan || 1), catatan: f.catatan.trim() });

export function RekeningPage() {
  const { user, can } = useAuth();
  const uid = user?.user_id ?? 'anon';
  const qc = useQueryClient();
  const q = useQuery({ queryKey: [uid, 'bank_accounts.list'], queryFn: rekeningCrud.list });
  const [form, setForm] = useState<FormRek>(REK_KOSONG);
  const [tambah, setTambah] = useState(false);
  const [edit, setEdit] = useState<Rekening | null>(null);
  const [nonaktif, setNonaktif] = useState<Rekening | null>(null);
  const [notice, setNotice] = useState('');
  const [galat, setGalat] = useState('');
  const segarkan = async (p: string) => { setNotice(p); await qc.invalidateQueries({ queryKey: [uid, 'bank_accounts.list'] }); };
  const set = (k: keyof FormRek) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const keForm = (r: Rekening): FormRek => ({ nama_bank: r.nama_bank ?? '', nomor_rekening: String(r.nomor_rekening ?? ''), atas_nama: r.atas_nama ?? '', cabang: r.cabang ?? '', jenis_pembayaran: String(r.jenis_pembayaran || 'BANK').toUpperCase(), tampilkan_di_invoice: benar(r.tampilkan_di_invoice) ? 'TRUE' : 'FALSE', urutan: String(r.urutan ?? '1'), catatan: r.catatan ?? '' });
  const data = q.data ?? [];

  async function simpan() {
    const v = validasiRekening(form);
    if (v) throw new Error(v);
    try {
      if (edit) await rekeningCrud.update(edit.rekening_id, dataRek(form)); else await rekeningCrud.create(dataRek(form));
    } catch (e) { throw new Error(errorMessage(e)); }
    const n = form.nama_bank.trim();
    setTambah(false); setEdit(null);
    await segarkan(edit ? `Rekening ${n} diperbarui.` : `Rekening ${n} ditambahkan.`);
  }
  async function aktifkan(r: Rekening) {
    setGalat('');
    try { await rekeningCrud.update(r.rekening_id, { status_aktif: true }); await segarkan(`Rekening ${r.nama_bank} diaktifkan kembali.`); } catch (e) { setGalat(errorMessage(e)); }
  }

  const kolom: Column<Rekening>[] = [
    { key: 'bank', header: 'Bank / penyedia', cell: (r) => <div><div className="font-semibold">{r.nama_bank}</div><div className="text-xs text-ink-muted">{label(r.jenis_pembayaran)}{r.cabang ? ` · ${r.cabang}` : ''}</div></div> },
    { key: 'no', header: 'Nomor', cell: (r) => <span className="font-mono text-[13px]">{String(r.nomor_rekening)}</span> },
    { key: 'nama', header: 'Atas nama', cell: (r) => <span className="text-[13px]">{r.atas_nama}</span> },
    { key: 'inv', header: 'Di invoice', cell: (r) => <span className="text-[13px]">{benar(r.tampilkan_di_invoice) ? 'Ya' : 'Tidak'}</span> },
    { key: 'status', header: 'Status', cell: (r) => <StatusBadge tone={benar(r.status_aktif) ? 'success' : 'neutral'}>{benar(r.status_aktif) ? 'Aktif' : 'Nonaktif'}</StatusBadge> },
  ];
  const aksi = (r: Rekening) => (
    <div className="flex flex-wrap justify-end gap-2">
      {can('REKENING', 'ubah') && <Button variant="secondary" size="sm" onClick={() => { setForm(keForm(r)); setEdit(r); }} aria-label={`Ubah ${r.nama_bank} ${r.nomor_rekening}`}><Pencil className="h-4 w-4" aria-hidden="true" /> Ubah</Button>}
      {can('REKENING', 'ubah') && !benar(r.status_aktif) && <Button variant="secondary" size="sm" onClick={() => void aktifkan(r)} aria-label={`Aktifkan ${r.nama_bank} ${r.nomor_rekening}`}><Power className="h-4 w-4" aria-hidden="true" /> Aktifkan</Button>}
      {can('REKENING', 'hapus') && benar(r.status_aktif) && <Button variant="danger" size="sm" onClick={() => setNonaktif(r)} aria-label={`Nonaktifkan ${r.nama_bank} ${r.nomor_rekening}`}><XCircle className="h-4 w-4" aria-hidden="true" /> Nonaktifkan</Button>}
    </div>
  );
  const formulir = (
    <>
      <div className="grid gap-4 min-[480px]:grid-cols-2">
        <Field label="Bank / penyedia *" hint="Mis. BCA, Mandiri, QRIS.">{(id, d) => <Input id={id} aria-describedby={d} value={form.nama_bank} onChange={set('nama_bank')} maxLength={60} />}</Field>
        <Field label="Jenis *">{(id) => <select id={id} className={sel} value={form.jenis_pembayaran} onChange={set('jenis_pembayaran')}>{JENIS_REKENING.map((j) => <option key={j} value={j}>{label(j)}</option>)}</select>}</Field>
        <Field label="Nomor rekening / ID *">{(id) => <Input id={id} value={form.nomor_rekening} onChange={set('nomor_rekening')} maxLength={40} autoComplete="off" />}</Field>
        <Field label="Atas nama *">{(id) => <Input id={id} value={form.atas_nama} onChange={set('atas_nama')} maxLength={80} />}</Field>
        <Field label="Cabang">{(id) => <Input id={id} value={form.cabang} onChange={set('cabang')} maxLength={60} />}</Field>
        <Field label="Urutan tampil">{(id) => <Input id={id} inputMode="numeric" value={form.urutan} onChange={set('urutan')} />}</Field>
        <Field label="Tampilkan di invoice">{(id) => <select id={id} className={sel} value={form.tampilkan_di_invoice} onChange={set('tampilkan_di_invoice')}><option value="TRUE">Ya</option><option value="FALSE">Tidak</option></select>}</Field>
      </div>
      <Field label="Catatan">{(id) => <Input id={id} value={form.catatan} onChange={set('catatan')} />}</Field>
    </>
  );
  return (
    <div className="flex flex-col gap-5">
      <Judul title="Rekening" sub={q.data ? `${data.filter((r) => benar(r.status_aktif)).length} aktif dari ${data.length} rekening` : 'Memuat data...'} action={can('REKENING', 'tambah') && <Button onClick={() => { setForm(REK_KOSONG); setTambah(true); }}><Plus className="h-4 w-4" aria-hidden="true" /> Tambah rekening</Button>} />
      <Notice text={notice} onClose={() => setNotice('')} />
      {galat && <ErrorBox message={galat} />}
      {q.isLoading ? <LoadingSkeleton rows={3} /> : q.isError ? <ErrorState message={errorMessage(q.error)} onRetry={() => void q.refetch()} /> : !data.length ? <EmptyState title="Belum ada rekening" description="Tambahkan rekening tujuan pembayaran." /> : (
        <DataTable rows={data} columns={kolom} rowKey={(r) => r.rekening_id} actions={aksi}
          card={(r) => (
            <div className="flex flex-col gap-1">
              <div className="flex items-start justify-between gap-2"><div className="font-bold">{r.nama_bank}</div><StatusBadge tone={benar(r.status_aktif) ? 'success' : 'neutral'}>{benar(r.status_aktif) ? 'Aktif' : 'Nonaktif'}</StatusBadge></div>
              <div className="font-mono text-[13px]">{String(r.nomor_rekening)}</div>
              <div className="text-xs text-ink-muted">{r.atas_nama} · {label(r.jenis_pembayaran)}</div>
            </div>
          )} />
      )}
      <p className="flex items-start gap-1.5 text-xs text-ink-muted"><FileText className="mt-px h-3.5 w-3.5 shrink-0" aria-hidden="true" />Pembayaran transfer hanya bisa ke rekening jenis BANK yang aktif (BCA/Mandiri). Rekening aktif terakhir tidak bisa dinonaktifkan.</p>
      <FormModal open={tambah || !!edit} title={edit ? 'Ubah rekening' : 'Tambah rekening'} onClose={() => { setTambah(false); setEdit(null); }} onSubmit={simpan}>{formulir}</FormModal>
      <ConfirmationDialog
        open={!!nonaktif}
        title="Nonaktifkan rekening?"
        message={<>Rekening <b>{nonaktif?.nama_bank} {String(nonaktif?.nomor_rekening ?? '')}</b> tidak bisa lagi dipilih untuk pembayaran baru.</>}
        confirmLabel="Nonaktifkan"
        tone="danger"
        onClose={() => setNonaktif(null)}
        onConfirm={async () => {
          if (!nonaktif) return;
          try { await rekeningCrud.deactivate(nonaktif.rekening_id); } catch (e) { throw new Error(errorMessage(e)); }
          const n = nonaktif.nama_bank; setNonaktif(null);
          await segarkan(`Rekening ${n} dinonaktifkan.`);
        }}
      />
    </div>
  );
}
