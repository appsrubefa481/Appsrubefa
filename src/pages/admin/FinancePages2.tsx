import { useMemo, useState, type ReactNode } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeftRight, BadgeCheck, ChevronDown, ChevronRight, Eye, Paperclip, Pencil, Plus, Printer, XCircle } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { Button, Card, Field, Input, StatusBadge } from '@/components/ui';
import { ConfirmationDialog, ErrorBox, FormModal } from '@/components/shared/Dialogs';
import { DataTable, FilterSelect, Pagination, SearchBar, type Column } from '@/components/tables/ListTools';
import { EmptyState, ErrorState, LoadingSkeleton } from '@/components/shared/States';
import { errorMessage } from '@/services/apiClient';
import {
  AKUN_KAS, KATEGORI_PENGELUARAN, METODE_PENGELUARAN, SUMBER_DANA, normalSumberDana, expenseCrud, kasCrud, ledgerService, rekeningCrud, rupiahBulat,
  type Akun, type MutasiKas, type Pengeluaran, type Rekening,
} from '@/services/financeCrud';
import { BuktiDialog, benar } from '@/pages/admin/FinancePages';
import { bagianTanggal, tanggalJakarta } from '@/utils/dates';
import { formatRupiah, formatTanggal } from '@/utils/format';
import { cekBerkas, fileKeBase64 } from '@/utils/download';
import { cocokCari, halaman } from '@/utils/list';

const label = (s: unknown) => String(s ?? '-').replace(/_/g, ' ');
const sel = 'h-12 w-full rounded-input border border-line-strong bg-surface px-3 text-[15px]';
const TONE_PGL: Record<string, 'success' | 'warning' | 'neutral'> = { DISETUJUI: 'success', DRAFT: 'warning', DIBATALKAN: 'neutral' };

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
      {action && <div className="flex flex-wrap gap-2 print:hidden">{action}</div>}
    </div>
  );
}
/** Rekening aktif yang cocok untuk metode (sejalan pglValidateRekening_: TRANSFER→BANK, QRIS→QRIS, TUNAI→tanpa rekening). */
export const rekeningUntuk = (rek: Rekening[], metode: string) => (metode === 'TUNAI' ? [] : rek.filter((r) => benar(r.status_aktif) && String(r.jenis_pembayaran || 'BANK').toUpperCase() === (metode === 'TRANSFER' ? 'BANK' : 'QRIS')));
/** Akun kas bank harus memakai rekening bank yang namanya cocok (sejalan kasValidateAccount_). */
export const rekeningAkunKas = (rek: Rekening[], akun: string) => (akun === 'KAS-RUBEFA' ? [] : rek.filter((r) => benar(r.status_aktif) && String(r.jenis_pembayaran || 'BANK').toUpperCase() === 'BANK' && String(r.nama_bank).toUpperCase().includes(akun.replace('BANK-', ''))));

/* ================= Pengeluaran ================= */
type FormPgl = { tanggal_pengeluaran: string; kategori_pengeluaran: string; deskripsi: string; nominal_pengeluaran: string; metode_pembayaran: string; sumber_dana: string; rekening_id: string; catatan: string };
export function validasiPengeluaran(f: FormPgl): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(f.tanggal_pengeluaran)) return 'Tanggal pengeluaran wajib diisi.';
  if (!(KATEGORI_PENGELUARAN as readonly string[]).includes(f.kategori_pengeluaran)) return 'Kategori pengeluaran tidak valid.';
  if (!f.deskripsi.trim()) return 'Deskripsi pengeluaran wajib diisi.';
  const n = rupiahBulat(f.nominal_pengeluaran);
  if (!Number.isSafeInteger(n) || n <= 0) return 'Nominal harus Rupiah bulat lebih dari 0.';
  if (!(METODE_PENGELUARAN as readonly string[]).includes(f.metode_pembayaran)) return 'Metode pembayaran tidak valid.';
  if (!(SUMBER_DANA as readonly string[]).includes(f.sumber_dana)) return 'Sumber dana tidak valid.';
  if (f.metode_pembayaran !== 'TUNAI' && !f.rekening_id) return `Pilih rekening untuk pembayaran ${f.metode_pembayaran}.`;
  return '';
}

export function ExpensesPage() {
  const { user, can } = useAuth();
  const uid = user?.user_id ?? 'anon';
  const qc = useQueryClient();
  const q = useQuery({ queryKey: [uid, 'expenses.list'], queryFn: expenseCrud.list });
  const rek = useQuery({ queryKey: [uid, 'bank_accounts.list'], queryFn: rekeningCrud.list, enabled: can('REKENING'), retry: false });
  const kosong: FormPgl = { tanggal_pengeluaran: tanggalJakarta(), kategori_pengeluaran: 'OPERASIONAL', deskripsi: '', nominal_pengeluaran: '', metode_pembayaran: 'TUNAI', sumber_dana: 'KAS-RUBEFA', rekening_id: '', catatan: '' };
  const [f, setF] = useState<FormPgl>(kosong);
  const [berkas, setBerkas] = useState<File | null>(null);
  const [tambah, setTambah] = useState(false);
  const [edit, setEdit] = useState<Pengeluaran | null>(null);
  const [setuju, setSetuju] = useState<Pengeluaran | null>(null);
  const [batal, setBatal] = useState<Pengeluaran | null>(null);
  const [bukti, setBukti] = useState<Pengeluaran | null>(null);
  const [cari, setCari] = useState('');
  const [status, setStatus] = useState('');
  const [kat, setKat] = useState('');
  const [bulan, setBulan] = useState('');
  const [page, setPage] = useState(1);
  const [notice, setNotice] = useState('');

  const semua = q.data ?? [];
  const tersaring = useMemo(
    () => semua.filter((p) => (!status || String(p.status_pengeluaran).toUpperCase() === status) && (!kat || p.kategori_pengeluaran === kat) && (!bulan || bagianTanggal(p.tanggal_pengeluaran).startsWith(bulan)))
      .filter((p) => cocokCari(p, cari, ['nomor_transaksi', 'deskripsi', 'catatan', 'kategori_pengeluaran']))
      .sort((a, b) => bagianTanggal(b.tanggal_pengeluaran).localeCompare(bagianTanggal(a.tanggal_pengeluaran))),
    [semua, status, kat, bulan, cari],
  );
  const hal = halaman(tersaring, page, 20);
  const totalSetuju = tersaring.filter((p) => String(p.status_pengeluaran).toUpperCase() === 'DISETUJUI').reduce((s, p) => s + (Number(p.nominal_pengeluaran) || 0), 0);
  const draf = semua.filter((p) => String(p.status_pengeluaran).toUpperCase() === 'DRAFT').length;
  const segarkan = async (p: string) => { setNotice(p); await Promise.all(['expenses.list', 'cash.balance', 'cash.history', 'finance.overview', 'dashboard.summary'].map((k) => qc.invalidateQueries({ queryKey: [uid, k] }))); };
  const set = (k: keyof FormPgl) => (e: { target: { value: string } }) => setF((x) => ({ ...x, [k]: e.target.value, ...(k === 'metode_pembayaran' ? { rekening_id: '' } : {}) }));
  const keForm = (p: Pengeluaran): FormPgl => ({ tanggal_pengeluaran: bagianTanggal(p.tanggal_pengeluaran), kategori_pengeluaran: p.kategori_pengeluaran ?? 'LAINNYA', deskripsi: p.deskripsi ?? '', nominal_pengeluaran: String(Number(p.nominal_pengeluaran) || ''), metode_pembayaran: p.metode_pembayaran ?? 'TUNAI', sumber_dana: normalSumberDana(p.sumber_dana) || 'KAS-RUBEFA', rekening_id: p.rekening_id ?? '', catatan: p.catatan ?? '' });
  const pilihanRek = rekeningUntuk(rek.data ?? [], f.metode_pembayaran);
  const data = () => ({ ...f, deskripsi: f.deskripsi.trim(), catatan: f.catatan.trim(), nominal_pengeluaran: rupiahBulat(f.nominal_pengeluaran), rekening_id: f.metode_pembayaran === 'TUNAI' ? '' : f.rekening_id });

  async function unggah(id: string): Promise<string> {
    if (!berkas) return '';
    try { await expenseCrud.upload(id, await fileKeBase64(berkas), berkas.name); return ' Bukti terunggah.'; } catch (e) { return ` Namun bukti gagal diunggah: ${errorMessage(e)}`; }
  }
  async function simpan() {
    const v = validasiPengeluaran(f) || cekBerkas(berkas);
    if (v) throw new Error(v);
    let id = edit?.pengeluaran_id ?? '';
    try {
      if (edit) await expenseCrud.update(edit.pengeluaran_id, data());
      else id = (await expenseCrud.create(data()))?.pengeluaran_id ?? '';
    } catch (e) { throw new Error(errorMessage(e)); }
    const extra = id ? await unggah(id) : '';
    const baru = !edit;
    setTambah(false); setEdit(null);
    await segarkan(`${baru ? 'Pengeluaran dicatat sebagai DRAFT' : 'Pengeluaran diperbarui'} (${formatRupiah(rupiahBulat(f.nominal_pengeluaran))}).${extra}${baru ? ' Setujui agar statusnya final.' : ''}`);
  }

  const kolom: Column<Pengeluaran>[] = [
    { key: 'trx', header: 'Transaksi', cell: (p) => <div><div className="font-semibold">{p.deskripsi}</div><div className="text-xs text-ink-muted">{p.nomor_transaksi} · {formatTanggal(p.tanggal_pengeluaran)}</div></div> },
    { key: 'kat', header: 'Kategori', cell: (p) => <span className="text-[13px]">{label(p.kategori_pengeluaran)}</span> },
    { key: 'nom', header: 'Nominal', cell: (p) => <span className="text-[13px] font-bold">{formatRupiah(p.nominal_pengeluaran)}</span> },
    { key: 'dana', header: 'Metode / sumber', cell: (p) => <span className="text-[13px]">{label(p.metode_pembayaran)} · {p.sumber_dana}</span> },
    { key: 'st', header: 'Status', cell: (p) => <StatusBadge tone={TONE_PGL[String(p.status_pengeluaran)] ?? 'neutral'}>{label(p.status_pengeluaran)}</StatusBadge> },
  ];
  const aksi = (p: Pengeluaran) => {
    const d = String(p.status_pengeluaran).toUpperCase() === 'DRAFT';
    return (
      <div className="flex flex-wrap justify-end gap-2">
        {p.bukti_pengeluaran_url && <Button variant="secondary" size="sm" onClick={() => setBukti(p)} aria-label={`Bukti ${p.nomor_transaksi}`}><Eye className="h-4 w-4" aria-hidden="true" /> Bukti</Button>}
        {d && can('PENGELUARAN', 'ubah') && <Button variant="secondary" size="sm" onClick={() => { setF(keForm(p)); setBerkas(null); setEdit(p); }} aria-label={`Ubah ${p.nomor_transaksi}`}><Pencil className="h-4 w-4" aria-hidden="true" /> Ubah</Button>}
        {d && can('PENGELUARAN', 'verifikasi') && <Button size="sm" onClick={() => setSetuju(p)} aria-label={`Setujui ${p.nomor_transaksi}`}><BadgeCheck className="h-4 w-4" aria-hidden="true" /> Setujui</Button>}
        {d && can('PENGELUARAN', 'hapus') && <Button variant="danger" size="sm" onClick={() => setBatal(p)} aria-label={`Batalkan ${p.nomor_transaksi}`}><XCircle className="h-4 w-4" aria-hidden="true" /> Batalkan</Button>}
      </div>
    );
  };

  return (
    <div className="flex flex-col gap-5">
      <Judul title="Pengeluaran" sub={q.data ? `${semua.length} transaksi · ${draf} draf · disetujui (terfilter) ${formatRupiah(totalSetuju)}` : 'Memuat data...'}
        action={can('PENGELUARAN', 'tambah') && <Button onClick={() => { setF(kosong); setBerkas(null); setTambah(true); }}><Plus className="h-4 w-4" aria-hidden="true" /> Catat pengeluaran</Button>} />
      <Notice text={notice} onClose={() => setNotice('')} />
      <div className="flex flex-wrap gap-2.5">
        <SearchBar value={cari} onChange={(v) => { setCari(v); setPage(1); }} placeholder="Cari deskripsi, nomor..." label="Cari pengeluaran" />
        <FilterSelect label="Status" value={status} onChange={(v) => { setStatus(v); setPage(1); }} options={[{ value: '', label: 'Semua' }, ...Object.keys(TONE_PGL).map((s) => ({ value: s, label: label(s) }))]} />
        <FilterSelect label="Kategori" value={kat} onChange={(v) => { setKat(v); setPage(1); }} options={[{ value: '', label: 'Semua' }, ...KATEGORI_PENGELUARAN.map((s) => ({ value: s, label: label(s) }))]} />
        <label className="flex h-12 items-center gap-2 rounded-input border border-line-strong bg-surface px-3 text-[13px]"><span className="text-ink-muted">Bulan</span><input type="month" aria-label="Bulan" className="bg-transparent text-[15px]" value={bulan} onChange={(e) => { setBulan(e.target.value); setPage(1); }} /></label>
      </div>
      {q.isLoading ? <LoadingSkeleton rows={5} /> : q.isError ? <ErrorState message={errorMessage(q.error)} onRetry={() => void q.refetch()} /> : !semua.length ? (
        <EmptyState title="Belum ada pengeluaran" description="Catat pengeluaran, lalu setujui agar masuk kas dan jurnal." />
      ) : !tersaring.length ? <EmptyState title="Tidak ada yang cocok" description="Ubah kata kunci atau saringan." /> : (
        <>
          <DataTable rows={hal.items} columns={kolom} rowKey={(p) => p.pengeluaran_id} actions={aksi}
            card={(p) => (
              <div className="flex flex-col gap-1.5">
                <div className="flex items-start justify-between gap-2"><div className="font-bold">{p.deskripsi}</div><StatusBadge tone={TONE_PGL[String(p.status_pengeluaran)] ?? 'neutral'}>{label(p.status_pengeluaran)}</StatusBadge></div>
                <div className="text-xs text-ink-muted">{formatTanggal(p.tanggal_pengeluaran)} · {label(p.kategori_pengeluaran)} · {label(p.metode_pembayaran)} · {p.sumber_dana}</div>
                <div className="text-[13px] font-bold">{formatRupiah(p.nominal_pengeluaran)}</div>
              </div>
            )} />
          <Pagination page={hal.page} pageCount={hal.pageCount} total={tersaring.length} onPage={setPage} />
        </>
      )}
      <p className="text-xs text-ink-muted">Alur: DRAFT → Setujui. Hanya DRAFT yang bisa diubah atau dibatalkan. Catatan: persetujuan saat ini hanya mengubah status; saldo kas dan jurnal belum ikut tercatat otomatis (catat mutasi kas manual di menu Kas bila perlu).</p>

      <FormModal open={tambah || !!edit} title={edit ? 'Ubah pengeluaran' : 'Catat pengeluaran'} description={edit?.nomor_transaksi} onClose={() => { setTambah(false); setEdit(null); }} onSubmit={simpan}>
        <div className="grid gap-4 min-[480px]:grid-cols-2">
          <Field label="Tanggal *">{(id) => <Input id={id} type="date" value={f.tanggal_pengeluaran} onChange={set('tanggal_pengeluaran')} />}</Field>
          <Field label="Kategori *">{(id) => <select id={id} className={sel} value={f.kategori_pengeluaran} onChange={set('kategori_pengeluaran')}>{KATEGORI_PENGELUARAN.map((k) => <option key={k} value={k}>{label(k)}</option>)}</select>}</Field>
        </div>
        <Field label="Deskripsi *">{(id) => <Input id={id} value={f.deskripsi} onChange={set('deskripsi')} maxLength={150} />}</Field>
        <div className="grid gap-4 min-[480px]:grid-cols-2">
          <Field label="Nominal (Rp) *">{(id) => <Input id={id} inputMode="numeric" value={f.nominal_pengeluaran} onChange={set('nominal_pengeluaran')} />}</Field>
          <Field label="Sumber dana *">{(id) => <select id={id} className={sel} value={f.sumber_dana} onChange={set('sumber_dana')}>{SUMBER_DANA.map((k) => <option key={k} value={k}>{k}</option>)}</select>}</Field>
          <Field label="Metode *">{(id) => <select id={id} className={sel} value={f.metode_pembayaran} onChange={set('metode_pembayaran')}>{METODE_PENGELUARAN.map((k) => <option key={k} value={k}>{label(k)}</option>)}</select>}</Field>
          {f.metode_pembayaran !== 'TUNAI' && (
            <Field label="Rekening *" hint={rek.isError ? errorMessage(rek.error) : !rek.isLoading && !pilihanRek.length ? `Belum ada rekening ${f.metode_pembayaran === 'TRANSFER' ? 'BANK' : 'QRIS'} aktif.` : undefined}>
              {(id, d) => (
                <select id={id} aria-describedby={d} className={sel} value={f.rekening_id} onChange={set('rekening_id')}>
                  <option value="">{rek.isLoading ? 'Memuat…' : 'Pilih rekening…'}</option>
                  {pilihanRek.map((r) => <option key={r.rekening_id} value={r.rekening_id}>{r.nama_bank} · {String(r.nomor_rekening)}</option>)}
                </select>
              )}
            </Field>
          )}
        </div>
        <Field label="Catatan">{(id) => <Input id={id} value={f.catatan} onChange={set('catatan')} />}</Field>
        <Field label={edit?.bukti_pengeluaran_url ? 'Ganti bukti (opsional)' : 'Bukti (opsional)'} hint="JPG/PNG/PDF, maks 3 MB.">
          {(id, d) => <input id={id} aria-describedby={d} type="file" accept=".jpg,.jpeg,.png,.pdf" className="text-sm" onChange={(e) => setBerkas(e.target.files?.[0] ?? null)} />}
        </Field>
      </FormModal>
      <BuktiDialog judul={`Bukti ${bukti?.nomor_transaksi ?? ''}`} ambil={bukti ? () => expenseCrud.proof(bukti.pengeluaran_id) : null} onClose={() => setBukti(null)} />
      <ConfirmationDialog open={!!setuju} title="Setujui pengeluaran?" message={<>Pengeluaran <b>{setuju?.deskripsi}</b> sebesar <b>{formatRupiah(setuju?.nominal_pengeluaran)}</b> dari {setuju?.sumber_dana} akan disetujui. Setelah disetujui tidak bisa diubah dari aplikasi. Saldo kas dan jurnal belum tercatat otomatis.</>}
        confirmLabel="Setujui" onClose={() => setSetuju(null)}
        onConfirm={async () => { if (!setuju) return; try { await expenseCrud.approve(setuju.pengeluaran_id); } catch (e) { throw new Error(errorMessage(e)); } setSetuju(null); await segarkan('Pengeluaran disetujui.'); }} />
      <ConfirmationDialog open={!!batal} title="Batalkan pengeluaran?" message={<>Draf <b>{batal?.deskripsi}</b> akan DIBATALKAN.</>} confirmLabel="Batalkan" tone="danger" onClose={() => setBatal(null)}
        onConfirm={async () => { if (!batal) return; try { await expenseCrud.cancel(batal.pengeluaran_id); } catch (e) { throw new Error(errorMessage(e)); } setBatal(null); await segarkan('Pengeluaran dibatalkan.'); }} />
    </div>
  );
}

/* ================= Kas & Saldo ================= */
type FormMutasi = { jenis_mutasi: string; akun_kas: string; rekening_id: string; nominal: string; kategori_mutasi: string; keterangan: string; tanggal_transaksi: string };
type FormTransfer = { akun_asal: string; rekening_asal: string; akun_tujuan: string; rekening_tujuan: string; nominal: string; keterangan: string; tanggal_transaksi: string };
export function validasiMutasi(f: FormMutasi): string {
  if (!['PEMASUKAN', 'PENGELUARAN'].includes(f.jenis_mutasi)) return 'Pilih jenis mutasi.';
  if (!(AKUN_KAS as readonly string[]).includes(f.akun_kas)) return 'Pilih akun kas.';
  if (f.akun_kas !== 'KAS-RUBEFA' && !f.rekening_id) return 'Rekening wajib dipilih untuk transaksi bank.';
  const n = rupiahBulat(f.nominal);
  if (!Number.isSafeInteger(n) || n <= 0) return 'Nominal harus Rupiah bulat lebih dari 0.';
  if (!f.keterangan.trim()) return 'Keterangan wajib diisi.';
  return '';
}
export function validasiTransfer(f: FormTransfer): string {
  if (!f.akun_asal || !f.akun_tujuan) return 'Pilih akun asal dan tujuan.';
  if (f.akun_asal === f.akun_tujuan) return 'Akun asal dan tujuan tidak boleh sama.';
  if (f.akun_asal !== 'KAS-RUBEFA' && !f.rekening_asal) return 'Pilih rekening asal.';
  if (f.akun_tujuan !== 'KAS-RUBEFA' && !f.rekening_tujuan) return 'Pilih rekening tujuan.';
  const n = rupiahBulat(f.nominal);
  if (!Number.isSafeInteger(n) || n <= 0) return 'Nominal harus Rupiah bulat lebih dari 0.';
  return '';
}

export function KasPage() {
  const { user, can } = useAuth();
  const uid = user?.user_id ?? 'anon';
  const qc = useQueryClient();
  const saldo = useQuery({ queryKey: [uid, 'cash.balance'], queryFn: kasCrud.balance });
  const [akun, setAkun] = useState('');
  const [jenis, setJenis] = useState('');
  const [stat, setStat] = useState('TERCATAT');
  const [cari, setCari] = useState('');
  const [page, setPage] = useState(1);
  const filters = useMemo(() => Object.fromEntries(Object.entries({ akun_kas: akun, jenis_mutasi: jenis, status_mutasi: stat }).filter(([, v]) => v)), [akun, jenis, stat]);
  const hist = useQuery({ queryKey: [uid, 'cash.history', filters], queryFn: () => kasCrud.history(filters) });
  const rek = useQuery({ queryKey: [uid, 'bank_accounts.list'], queryFn: rekeningCrud.list, enabled: can('REKENING'), retry: false });
  const kosongM: FormMutasi = { jenis_mutasi: 'PEMASUKAN', akun_kas: 'KAS-RUBEFA', rekening_id: '', nominal: '', kategori_mutasi: 'LAINNYA', keterangan: '', tanggal_transaksi: tanggalJakarta() };
  const kosongT: FormTransfer = { akun_asal: 'KAS-RUBEFA', rekening_asal: '', akun_tujuan: 'BANK-BCA', rekening_tujuan: '', nominal: '', keterangan: 'Setor tunai ke bank', tanggal_transaksi: tanggalJakarta() };
  const [m, setM] = useState<FormMutasi | null>(null);
  const [t, setT] = useState<FormTransfer | null>(null);
  const [batal, setBatal] = useState<MutasiKas | null>(null);
  const [notice, setNotice] = useState('');
  const rekList = rek.data ?? [];

  const rows = useMemo(() => (hist.data ?? []).filter((x) => cocokCari(x, cari, ['nomor_mutasi', 'keterangan', 'kategori_mutasi', 'sumber_transaksi'])), [hist.data, cari]);
  const hal = halaman(rows, page, 25);
  const segarkan = async (p: string) => { setNotice(p); await Promise.all(['cash.balance', 'cash.history', 'finance.overview', 'dashboard.summary'].map((k) => qc.invalidateQueries({ queryKey: [uid, k] }))); };
  const setMf = (k: keyof FormMutasi) => (e: { target: { value: string } }) => setM((x) => x && ({ ...x, [k]: e.target.value, ...(k === 'akun_kas' ? { rekening_id: '' } : {}) }));
  const setTf = (k: keyof FormTransfer) => (e: { target: { value: string } }) => setT((x) => x && ({ ...x, [k]: e.target.value, ...(k === 'akun_asal' ? { rekening_asal: '' } : k === 'akun_tujuan' ? { rekening_tujuan: '' } : {}) }));
  const pilihRek = (akunKas: string, value: string, onChange: (e: { target: { value: string } }) => void, lbl: string) => akunKas === 'KAS-RUBEFA' ? null : (
    <Field label={lbl} hint={!rek.isLoading && !rekeningAkunKas(rekList, akunKas).length ? `Belum ada rekening ${akunKas.replace('BANK-', '')} aktif.` : undefined}>
      {(id, d) => (
        <select id={id} aria-describedby={d} className={sel} value={value} onChange={onChange}>
          <option value="">{rek.isLoading ? 'Memuat…' : 'Pilih rekening…'}</option>
          {rekeningAkunKas(rekList, akunKas).map((r) => <option key={r.rekening_id} value={r.rekening_id}>{r.nama_bank} · {String(r.nomor_rekening)}</option>)}
        </select>
      )}
    </Field>
  );
  const akunSelect = (value: string, onChange: (e: { target: { value: string } }) => void) => (id: string) => <select id={id} className={sel} value={value} onChange={onChange}>{AKUN_KAS.map((a) => <option key={a} value={a}>{a}</option>)}</select>;

  const kolom: Column<MutasiKas>[] = [
    { key: 'tgl', header: 'Tanggal', cell: (x) => <div><div className="text-[13px] font-semibold">{formatTanggal(x.tanggal_transaksi)}</div><div className="text-xs text-ink-muted">{x.nomor_mutasi}</div></div> },
    { key: 'ket', header: 'Keterangan', cell: (x) => <div className="text-[13px]"><div>{x.keterangan || '-'}</div><div className="text-xs text-ink-muted">{label(x.kategori_mutasi)} · sumber {label(x.sumber_transaksi)}</div></div> },
    { key: 'akun', header: 'Akun', cell: (x) => <span className="text-[13px]">{x.akun_kas}</span> },
    { key: 'nom', header: 'Nominal', cell: (x) => <span className={`text-[13px] font-bold ${x.jenis_mutasi === 'PENGELUARAN' ? 'text-danger' : x.jenis_mutasi === 'PEMASUKAN' ? 'text-success' : ''}`}>{x.jenis_mutasi === 'PENGELUARAN' ? '−' : x.jenis_mutasi === 'PEMASUKAN' ? '+' : ''}{formatRupiah(x.nominal)}</span> },
    { key: 'st', header: 'Status', cell: (x) => <StatusBadge tone={x.status_mutasi === 'TERCATAT' ? 'success' : 'neutral'}>{label(x.status_mutasi)}</StatusBadge> },
  ];
  const aksi = (x: MutasiKas) => can('KAS', 'hapus') && x.status_mutasi === 'TERCATAT' && String(x.sumber_transaksi).toUpperCase() === 'MANUAL'
    ? <Button variant="danger" size="sm" onClick={() => setBatal(x)} aria-label={`Batalkan ${x.nomor_mutasi}`}><XCircle className="h-4 w-4" aria-hidden="true" /> Batalkan</Button> : null;

  return (
    <div className="flex flex-col gap-5">
      <Judul title="Kas & Saldo" sub={saldo.data ? `Total saldo ${formatRupiah(saldo.data.total)}` : 'Memuat saldo...'}
        action={can('KAS', 'tambah') && <>
          <Button variant="secondary" onClick={() => setT(kosongT)}><ArrowLeftRight className="h-4 w-4" aria-hidden="true" /> Transfer antar akun</Button>
          <Button onClick={() => setM(kosongM)}><Plus className="h-4 w-4" aria-hidden="true" /> Catat mutasi</Button>
        </>} />
      <Notice text={notice} onClose={() => setNotice('')} />
      {saldo.isLoading ? <LoadingSkeleton rows={2} /> : saldo.isError ? <ErrorState message={errorMessage(saldo.error)} onRetry={() => void saldo.refetch()} /> : (
        <div className="grid gap-3 min-[600px]:grid-cols-2 xl:grid-cols-4">
          {saldo.data!.akun.map((a, i) => (
            <Card key={a.akun_kas + i} className="flex flex-col gap-1 p-4">
              <div className="text-xs font-semibold text-ink-muted">{a.nama_akun || a.akun_kas}</div>
              <div className="text-xl font-extrabold">{formatRupiah(a.saldo_akhir)}</div>
              <div className="text-xs text-ink-muted">Masuk {formatRupiah(a.pemasukan)} · keluar {formatRupiah(a.pengeluaran)}</div>
            </Card>
          ))}
        </div>
      )}
      <h2 className="text-lg font-bold">Riwayat mutasi</h2>
      <div className="flex flex-wrap gap-2.5">
        <SearchBar value={cari} onChange={(v) => { setCari(v); setPage(1); }} placeholder="Cari keterangan, nomor..." label="Cari mutasi" />
        <FilterSelect label="Akun" value={akun} onChange={(v) => { setAkun(v); setPage(1); }} options={[{ value: '', label: 'Semua' }, ...AKUN_KAS.map((a) => ({ value: a, label: a }))]} />
        <FilterSelect label="Jenis" value={jenis} onChange={(v) => { setJenis(v); setPage(1); }} options={[{ value: '', label: 'Semua' }, ...['PEMASUKAN', 'PENGELUARAN', 'TRANSFER_INTERNAL'].map((a) => ({ value: a, label: label(a) }))]} />
        <FilterSelect label="Status" value={stat} onChange={(v) => { setStat(v); setPage(1); }} options={[{ value: '', label: 'Semua' }, { value: 'TERCATAT', label: 'Tercatat' }, { value: 'DIBATALKAN', label: 'Dibatalkan' }]} />
      </div>
      {hist.isLoading ? <LoadingSkeleton rows={5} /> : hist.isError ? <ErrorState message={errorMessage(hist.error)} onRetry={() => void hist.refetch()} /> : !rows.length ? <EmptyState title="Tidak ada mutasi" description="Ubah saringan atau catat mutasi baru." /> : (
        <>
          <DataTable rows={hal.items} columns={kolom} rowKey={(x) => x.mutasi_id} actions={aksi}
            card={(x) => (
              <div className="flex flex-col gap-1">
                <div className="flex items-start justify-between gap-2"><div className="font-bold">{x.keterangan || label(x.kategori_mutasi)}</div><span className={`text-[13px] font-bold ${x.jenis_mutasi === 'PENGELUARAN' ? 'text-danger' : 'text-success'}`}>{x.jenis_mutasi === 'PENGELUARAN' ? '−' : '+'}{formatRupiah(x.nominal)}</span></div>
                <div className="text-xs text-ink-muted">{formatTanggal(x.tanggal_transaksi)} · {x.akun_kas} · {label(x.sumber_transaksi)} · {label(x.status_mutasi)}</div>
              </div>
            )} />
          <Pagination page={hal.page} pageCount={hal.pageCount} total={rows.length} onPage={setPage} />
        </>
      )}
      <p className="text-xs text-ink-muted">Mutasi dari pembayaran, pengeluaran, dan transfer dibatalkan lewat transaksi sumbernya; hanya mutasi MANUAL yang bisa dibatalkan di sini.</p>

      <FormModal open={!!m} title="Catat mutasi kas manual" description="Untuk pemasukan/pengeluaran di luar pembayaran siswa dan pengeluaran resmi." onClose={() => setM(null)}
        onSubmit={async () => {
          if (!m) return; const v = validasiMutasi(m); if (v) throw new Error(v);
          try { await kasCrud.create({ ...m, nominal: rupiahBulat(m.nominal), keterangan: m.keterangan.trim(), rekening_id: m.akun_kas === 'KAS-RUBEFA' ? '' : m.rekening_id }); } catch (e) { throw new Error(errorMessage(e)); }
          const n = rupiahBulat(m.nominal), j = m.jenis_mutasi; setM(null); await segarkan(`${label(j)} ${formatRupiah(n)} tercatat.`);
        }}>
        {m && <>
          <div className="grid gap-4 min-[480px]:grid-cols-2">
            <Field label="Jenis *">{(id) => <select id={id} className={sel} value={m.jenis_mutasi} onChange={setMf('jenis_mutasi')}><option value="PEMASUKAN">Pemasukan</option><option value="PENGELUARAN">Pengeluaran</option></select>}</Field>
            <Field label="Tanggal *">{(id) => <Input id={id} type="date" value={m.tanggal_transaksi} onChange={setMf('tanggal_transaksi')} />}</Field>
            <Field label="Akun kas *">{akunSelect(m.akun_kas, setMf('akun_kas'))}</Field>
            {pilihRek(m.akun_kas, m.rekening_id, setMf('rekening_id'), 'Rekening *')}
            <Field label="Nominal (Rp) *">{(id) => <Input id={id} inputMode="numeric" value={m.nominal} onChange={setMf('nominal')} />}</Field>
            <Field label="Kategori">{(id) => <Input id={id} value={m.kategori_mutasi} onChange={setMf('kategori_mutasi')} maxLength={40} />}</Field>
          </div>
          <Field label="Keterangan *">{(id) => <Input id={id} value={m.keterangan} onChange={setMf('keterangan')} maxLength={150} />}</Field>
        </>}
      </FormModal>
      <FormModal open={!!t} title="Transfer antar akun" description="Mis. setor kas tunai ke bank atau tarik tunai." onClose={() => setT(null)}
        onSubmit={async () => {
          if (!t) return; const v = validasiTransfer(t); if (v) throw new Error(v);
          try { await kasCrud.transfer({ ...t, nominal: rupiahBulat(t.nominal), keterangan: t.keterangan.trim() }); } catch (e) { throw new Error(errorMessage(e)); }
          const s = `${t.akun_asal} → ${t.akun_tujuan} ${formatRupiah(rupiahBulat(t.nominal))}`; setT(null); await segarkan(`Transfer ${s} tercatat.`);
        }}>
        {t && <>
          <div className="grid gap-4 min-[480px]:grid-cols-2">
            <Field label="Dari akun *">{akunSelect(t.akun_asal, setTf('akun_asal'))}</Field>
            {pilihRek(t.akun_asal, t.rekening_asal, setTf('rekening_asal'), 'Rekening asal *') ?? <div className="hidden min-[480px]:block" />}
            <Field label="Ke akun *">{akunSelect(t.akun_tujuan, setTf('akun_tujuan'))}</Field>
            {pilihRek(t.akun_tujuan, t.rekening_tujuan, setTf('rekening_tujuan'), 'Rekening tujuan *') ?? <div className="hidden min-[480px]:block" />}
            <Field label="Nominal (Rp) *">{(id) => <Input id={id} inputMode="numeric" value={t.nominal} onChange={setTf('nominal')} />}</Field>
            <Field label="Tanggal *">{(id) => <Input id={id} type="date" value={t.tanggal_transaksi} onChange={setTf('tanggal_transaksi')} />}</Field>
          </div>
          <Field label="Keterangan">{(id) => <Input id={id} value={t.keterangan} onChange={setTf('keterangan')} maxLength={150} />}</Field>
        </>}
      </FormModal>
      <ConfirmationDialog open={!!batal} title="Batalkan mutasi?" message={<>Mutasi <b>{batal?.nomor_mutasi}</b> ({formatRupiah(batal?.nominal)}) akan DIBATALKAN dan tidak dihitung di saldo.</>}
        confirmLabel="Batalkan mutasi" tone="danger" reasonLabel="Alasan" reasonRequired onClose={() => setBatal(null)}
        onConfirm={async (alasan) => { if (!batal) return; try { await kasCrud.cancel(batal.mutasi_id, alasan); } catch (e) { throw new Error(errorMessage(e)); } setBatal(null); await segarkan('Mutasi dibatalkan.'); }} />
    </div>
  );
}

/* ================= Laporan Keuangan ================= */
type BarisLap = { kode: string; nama: string; jumlah?: number; debit?: number; kredit?: number; kelompok?: string };
type NeracaSaldo = { baris: BarisLap[]; total_debit: number; total_kredit: number; seimbang: boolean; periode?: { sampai: string }; catatan?: string };
type LabaRugi = { pendapatan: BarisLap[]; beban: BarisLap[]; total_pendapatan: number; total_beban: number; laba_bersih: number; periode?: { dari: string; sampai: string }; catatan?: string };
type Neraca = { aset: BarisLap[]; kewajiban: BarisLap[]; ekuitas: BarisLap[]; total_aset: number; total_kewajiban: number; total_ekuitas: number; seimbang: boolean; selisih: number; catatan?: string };
type BukuBesar = { akun: { kode: string; nama: string; saldo_normal: string }; saldo_awal: number; baris: { tanggal: string; nomor_jurnal: string; deskripsi: string; debit: number; kredit: number; saldo: number }[]; saldo_akhir: number };
const JENIS_LAP = [{ value: 'income', label: 'Laba rugi' }, { value: 'balance', label: 'Neraca' }, { value: 'trial_balance', label: 'Neraca saldo' }, { value: 'ledger', label: 'Buku besar' }] as const;
type JenisLap = (typeof JENIS_LAP)[number]['value'];

function TabelRp({ judul, rows, total, totalLabel }: { judul: string; rows: BarisLap[]; total: number; totalLabel: string }) {
  return (
    <section className="flex flex-col gap-1">
      <h3 className="text-sm font-bold">{judul}</h3>
      <table className="w-full text-[13px]">
        <tbody>
          {rows.length ? rows.map((r) => <tr key={r.kode} className="border-t border-line"><td className="py-1.5 pr-2 text-ink-muted">{r.kode}</td><td className="py-1.5">{r.nama}</td><td className="py-1.5 text-right">{formatRupiah(r.jumlah)}</td></tr>)
            : <tr><td className="py-1.5 text-ink-muted" colSpan={3}>Tidak ada saldo.</td></tr>}
          <tr className="border-t-2 border-ink/30 font-bold"><td colSpan={2} className="py-1.5">{totalLabel}</td><td className="py-1.5 text-right">{formatRupiah(total)}</td></tr>
        </tbody>
      </table>
    </section>
  );
}

export function ReportsPage() {
  const { user } = useAuth();
  const uid = user?.user_id ?? 'anon';
  const boleh = user?.role === 'SUPERADMIN' || user?.role === 'ADMIN_KEUANGAN';
  const hari = tanggalJakarta();
  const [jenis, setJenis] = useState<JenisLap>('income');
  const [dari, setDari] = useState(hari.slice(0, 8) + '01');
  const [sampai, setSampai] = useState(hari);
  const [akun, setAkun] = useState('');
  const akunQ = useQuery({ queryKey: [uid, 'accounts.list'], queryFn: ledgerService.accounts, enabled: boleh && jenis === 'ledger', retry: false });
  const pakaiDari = jenis === 'income' || jenis === 'ledger';
  const p: Record<string, string> = { sampai, ...(pakaiDari && dari ? { dari } : {}), ...(jenis === 'ledger' ? { kode_akun: akun } : {}) };
  const tanggalSah = /^\d{4}-\d{2}-\d{2}$/.test(sampai) && (!pakaiDari || !dari || dari <= sampai);
  const q = useQuery({ queryKey: [uid, 'reports.jurnal', jenis, p], queryFn: () => ledgerService.report<unknown>(jenis, p), enabled: boleh && tanggalSah && (jenis !== 'ledger' || !!akun), retry: false });

  if (!boleh) return <EmptyState title="Khusus Superadmin dan Admin Keuangan" description="Laporan jurnal hanya dapat dibuka oleh SUPERADMIN dan ADMIN_KEUANGAN (aturan backend)." />;
  const judul = JENIS_LAP.find((j) => j.value === jenis)!.label;
  const d = q.data as (NeracaSaldo & LabaRugi & Neraca & Omit<BukuBesar, "baris">) | undefined;

  return (
    <div className="flex flex-col gap-5">
      <Judul title="Laporan Keuangan" sub={`${judul} · ${pakaiDari ? `${formatTanggal(dari)} – ` : 'per '}${formatTanggal(sampai)}`} action={<Button variant="secondary" onClick={() => window.print()} disabled={!d}><Printer className="h-4 w-4" aria-hidden="true" /> Cetak</Button>} />
      <div className="flex flex-wrap gap-2.5 print:hidden" role="tablist" aria-label="Jenis laporan">
        {JENIS_LAP.map((j) => <Button key={j.value} role="tab" aria-selected={jenis === j.value} variant={jenis === j.value ? 'primary' : 'secondary'} size="sm" onClick={() => setJenis(j.value)}>{j.label}</Button>)}
      </div>
      <div className="flex flex-wrap items-end gap-3 print:hidden">
        {pakaiDari && <Field label="Dari">{(id) => <Input id={id} type="date" value={dari} onChange={(e) => setDari(e.target.value)} />}</Field>}
        <Field label={pakaiDari ? 'Sampai' : 'Per tanggal'}>{(id) => <Input id={id} type="date" value={sampai} onChange={(e) => setSampai(e.target.value)} />}</Field>
        {jenis === 'ledger' && (
          <Field label="Akun" hint={akunQ.isError ? errorMessage(akunQ.error) : undefined}>
            {(id, h) => (
              <select id={id} aria-describedby={h} className={`${sel} min-w-[260px]`} value={akun} onChange={(e) => setAkun(e.target.value)}>
                <option value="">{akunQ.isLoading ? 'Memuat…' : 'Pilih akun…'}</option>
                {(akunQ.data ?? []).filter((a) => benar(a.dapat_diposting ?? true)).map((a) => <option key={a.akun_id} value={a.kode_akun}>{a.kode_akun} · {a.nama_akun}</option>)}
              </select>
            )}
          </Field>
        )}
      </div>
      {!tanggalSah ? <ErrorBox message="Rentang tanggal tidak valid." /> : jenis === 'ledger' && !akun ? <EmptyState title="Pilih akun" description="Buku besar menampilkan mutasi satu akun beserta saldo berjalan." /> : q.isLoading ? <LoadingSkeleton rows={6} /> : q.isError ? <ErrorState message={errorMessage(q.error)} onRetry={() => void q.refetch()} /> : d ? (
        <Card className="flex flex-col gap-4 p-5">
          <div className="hidden print:block"><h2 className="text-lg font-bold">RUBEFA – {judul}</h2></div>
          {jenis === 'income' && <>
            <TabelRp judul="Pendapatan" rows={d.pendapatan} total={d.total_pendapatan} totalLabel="Total pendapatan" />
            <TabelRp judul="Beban" rows={d.beban} total={d.total_beban} totalLabel="Total beban" />
            <div className={`flex justify-between rounded-input px-3 py-2.5 text-[15px] font-extrabold ${d.laba_bersih >= 0 ? 'bg-success-bg text-success' : 'bg-danger-bg text-danger'}`}><span>{d.laba_bersih >= 0 ? 'Laba bersih' : 'Rugi bersih'}</span><span>{formatRupiah(Math.abs(d.laba_bersih))}</span></div>
          </>}
          {jenis === 'balance' && <>
            <TabelRp judul="Aset" rows={d.aset} total={d.total_aset} totalLabel="Total aset" />
            <TabelRp judul="Kewajiban" rows={d.kewajiban} total={d.total_kewajiban} totalLabel="Total kewajiban" />
            <TabelRp judul="Ekuitas" rows={d.ekuitas} total={d.total_ekuitas} totalLabel="Total ekuitas" />
            <StatusBadge tone={d.seimbang ? 'success' : 'danger'} className="self-start">{d.seimbang ? 'Seimbang: aset = kewajiban + ekuitas' : `Tidak seimbang, selisih ${formatRupiah(d.selisih)}`}</StatusBadge>
          </>}
          {jenis === 'trial_balance' && <>
            <table className="w-full text-[13px]">
              <thead><tr className="text-left text-ink-muted"><th className="py-1.5">Kode</th><th className="py-1.5">Akun</th><th className="py-1.5 text-right">Debit</th><th className="py-1.5 text-right">Kredit</th></tr></thead>
              <tbody>
                {d.baris.map((r) => <tr key={r.kode} className="border-t border-line"><td className="py-1.5 text-ink-muted">{r.kode}</td><td className="py-1.5">{r.nama}</td><td className="py-1.5 text-right">{r.debit ? formatRupiah(r.debit) : ''}</td><td className="py-1.5 text-right">{r.kredit ? formatRupiah(r.kredit) : ''}</td></tr>)}
                <tr className="border-t-2 border-ink/30 font-bold"><td colSpan={2} className="py-1.5">Total</td><td className="py-1.5 text-right">{formatRupiah(d.total_debit)}</td><td className="py-1.5 text-right">{formatRupiah(d.total_kredit)}</td></tr>
              </tbody>
            </table>
            <StatusBadge tone={d.seimbang ? 'success' : 'danger'} className="self-start">{d.seimbang ? 'Debit = kredit' : 'Debit ≠ kredit'}</StatusBadge>
          </>}
          {jenis === 'ledger' && <>
            <div className="text-sm"><b>{d.akun.kode} · {d.akun.nama}</b> <span className="text-ink-muted">(saldo normal {label(d.akun.saldo_normal)})</span></div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[560px] text-[13px]">
                <thead><tr className="text-left text-ink-muted"><th className="py-1.5">Tanggal</th><th className="py-1.5">Jurnal</th><th className="py-1.5 text-right">Debit</th><th className="py-1.5 text-right">Kredit</th><th className="py-1.5 text-right">Saldo</th></tr></thead>
                <tbody>
                  <tr className="border-t border-line text-ink-muted"><td colSpan={4} className="py-1.5">Saldo awal</td><td className="py-1.5 text-right">{formatRupiah(d.saldo_awal)}</td></tr>
                  {(d as unknown as BukuBesar).baris.map((r, i) => <tr key={i} className="border-t border-line"><td className="py-1.5">{formatTanggal(r.tanggal)}</td><td className="py-1.5"><div>{r.deskripsi}</div><div className="text-xs text-ink-muted">{r.nomor_jurnal}</div></td><td className="py-1.5 text-right">{r.debit ? formatRupiah(r.debit) : ''}</td><td className="py-1.5 text-right">{r.kredit ? formatRupiah(r.kredit) : ''}</td><td className="py-1.5 text-right">{formatRupiah(r.saldo)}</td></tr>)}
                  <tr className="border-t-2 border-ink/30 font-bold"><td colSpan={4} className="py-1.5">Saldo akhir</td><td className="py-1.5 text-right">{formatRupiah(d.saldo_akhir)}</td></tr>
                </tbody>
              </table>
            </div>
          </>}
          {d.catatan && <p className="text-xs text-ink-muted">{d.catatan}</p>}
        </Card>
      ) : null}
    </div>
  );
}

/* ================= Jurnal Umum ================= */
type Jurnal = { jurnal_id: string; nomor_jurnal?: string; tanggal_jurnal?: unknown; periode?: unknown; jenis_jurnal?: string; source_type?: string; deskripsi?: string; total_debit?: unknown; total_kredit?: unknown; status_jurnal?: string; catatan?: string; baris?: { baris?: unknown; kode_akun?: string; nama_akun?: string; keterangan?: string; debit?: unknown; kredit?: unknown }[] };
export function JournalsPage() {
  const { user } = useAuth();
  const uid = user?.user_id ?? 'anon';
  const [status, setStatus] = useState('POSTED');
  const [bulan, setBulan] = useState('');
  const [jenis, setJenis] = useState('');
  const [cari, setCari] = useState('');
  const [page, setPage] = useState(1);
  const [buka, setBuka] = useState<Set<string>>(new Set());
  const filters = useMemo(() => (status ? { status_jurnal: status } : {}) as Record<string, string>, [status]);
  const q = useQuery({ queryKey: [uid, 'journals.list', filters], queryFn: async () => (await ledgerService.journals(filters)) as unknown as Jurnal[] });
  const semua = q.data ?? [];
  const jenisAda = useMemo(() => [...new Set(semua.map((j) => String(j.jenis_jurnal || '')).filter(Boolean))].sort(), [semua]);
  const rows = useMemo(() => semua.filter((j) => (!bulan || bagianTanggal(j.tanggal_jurnal).startsWith(bulan)) && (!jenis || j.jenis_jurnal === jenis))
    .filter((j) => cocokCari(j, cari, ['nomor_jurnal', 'deskripsi', 'jenis_jurnal', 'source_type'])), [semua, bulan, jenis, cari]);
  const hal = halaman(rows, page, 20);
  const total = rows.reduce((s, j) => s + (Number(j.total_debit) || 0), 0);
  const toggle = (id: string) => setBuka((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });

  return (
    <div className="flex flex-col gap-5">
      <Judul title="Jurnal Umum" sub={q.data ? `${rows.length} jurnal · total debit ${formatRupiah(total)}` : 'Memuat data...'} />
      <div className="flex flex-wrap gap-2.5">
        <SearchBar value={cari} onChange={(v) => { setCari(v); setPage(1); }} placeholder="Cari nomor, deskripsi..." label="Cari jurnal" />
        <FilterSelect label="Status" value={status} onChange={(v) => { setStatus(v); setPage(1); }} options={[{ value: '', label: 'Semua' }, { value: 'POSTED', label: 'Posted' }, { value: 'DIBATALKAN', label: 'Dibatalkan' }]} />
        {jenisAda.length > 0 && <FilterSelect label="Jenis" value={jenis} onChange={(v) => { setJenis(v); setPage(1); }} options={[{ value: '', label: 'Semua' }, ...jenisAda.map((j) => ({ value: j, label: label(j) }))]} />}
        <label className="flex h-12 items-center gap-2 rounded-input border border-line-strong bg-surface px-3 text-[13px]"><span className="text-ink-muted">Bulan</span><input type="month" aria-label="Bulan" className="bg-transparent text-[15px]" value={bulan} onChange={(e) => { setBulan(e.target.value); setPage(1); }} /></label>
      </div>
      {q.isLoading ? <LoadingSkeleton rows={5} /> : q.isError ? <ErrorState message={errorMessage(q.error)} onRetry={() => void q.refetch()} /> : !rows.length ? <EmptyState title="Tidak ada jurnal" description="Jurnal terbentuk otomatis dari tagihan, pembayaran, pengeluaran, dan kas." /> : (
        <>
          <ul className="flex flex-col gap-2.5">
            {hal.items.map((j) => {
              const o = buka.has(j.jurnal_id);
              return (
                <li key={j.jurnal_id} className="rounded-card border border-line bg-surface">
                  <button className="flex w-full items-start gap-3 px-4 py-3 text-left" onClick={() => toggle(j.jurnal_id)} aria-expanded={o}>
                    {o ? <ChevronDown className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" /> : <ChevronRight className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />}
                    <span className="min-w-0 flex-1">
                      <span className="block font-semibold">{j.deskripsi || j.nomor_jurnal}</span>
                      <span className="block text-xs text-ink-muted">{formatTanggal(j.tanggal_jurnal)} · {j.nomor_jurnal} · {label(j.jenis_jurnal)}</span>
                    </span>
                    <span className="flex flex-col items-end gap-1"><b className="text-[13px]">{formatRupiah(j.total_debit)}</b><StatusBadge tone={j.status_jurnal === 'POSTED' ? 'success' : 'neutral'}>{label(j.status_jurnal)}</StatusBadge></span>
                  </button>
                  {o && (
                    <div className="overflow-x-auto border-t border-line px-4 py-3">
                      <table className="w-full min-w-[480px] text-[13px]">
                        <thead><tr className="text-left text-ink-muted"><th className="py-1">Akun</th><th className="py-1 text-right">Debit</th><th className="py-1 text-right">Kredit</th></tr></thead>
                        <tbody>
                          {(j.baris ?? []).map((b, i) => <tr key={i} className="border-t border-line"><td className={`py-1 ${Number(b.kredit) > 0 ? 'pl-6' : ''}`}><div>{b.kode_akun} · {b.nama_akun}</div>{b.keterangan && <div className="text-xs text-ink-muted">{b.keterangan}</div>}</td><td className="py-1 text-right">{Number(b.debit) ? formatRupiah(b.debit) : ''}</td><td className="py-1 text-right">{Number(b.kredit) ? formatRupiah(b.kredit) : ''}</td></tr>)}
                        </tbody>
                      </table>
                      {j.catatan && <p className="mt-2 text-xs text-ink-muted">{j.catatan}</p>}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
          <Pagination page={hal.page} pageCount={hal.pageCount} total={rows.length} onPage={setPage} />
        </>
      )}
      <p className="text-xs text-ink-muted">Jurnal dibuat otomatis oleh sistem. Koreksi jurnal manual belum tersedia di aplikasi.</p>
    </div>
  );
}

/* ================= Daftar Akun ================= */
const URUT_KELOMPOK = ['ASET', 'KEWAJIBAN', 'EKUITAS', 'PENDAPATAN', 'BEBAN'];
export function AccountsPage() {
  const { user } = useAuth();
  const uid = user?.user_id ?? 'anon';
  const q = useQuery({ queryKey: [uid, 'accounts.list'], queryFn: ledgerService.accounts });
  const [cari, setCari] = useState('');
  const [kel, setKel] = useState('');
  const rows = useMemo(() => (q.data ?? []).filter((a) => (!kel || String(a.kelompok_akun).toUpperCase() === kel) && cocokCari(a, cari, ['kode_akun', 'nama_akun', 'subkelompok', 'keterangan']))
    .sort((a, b) => String(a.kode_akun).localeCompare(String(b.kode_akun), 'id', { numeric: true })), [q.data, cari, kel]);
  const grup = useMemo(() => {
    const m = new Map<string, Akun[]>();
    rows.forEach((a) => { const k = String(a.kelompok_akun || 'LAINNYA').toUpperCase(); m.set(k, [...(m.get(k) ?? []), a]); });
    return [...m.entries()].sort((x, y) => (URUT_KELOMPOK.indexOf(x[0]) + 99) % 99 - (URUT_KELOMPOK.indexOf(y[0]) + 99) % 99);
  }, [rows]);
  return (
    <div className="flex flex-col gap-5">
      <Judul title="Daftar Akun" sub={q.data ? `${q.data.length} akun (bagan akun)` : 'Memuat data...'} />
      <div className="flex flex-wrap gap-2.5">
        <SearchBar value={cari} onChange={setCari} placeholder="Cari kode atau nama akun..." label="Cari akun" />
        <FilterSelect label="Kelompok" value={kel} onChange={setKel} options={[{ value: '', label: 'Semua' }, ...URUT_KELOMPOK.map((k) => ({ value: k, label: label(k) }))]} />
      </div>
      {q.isLoading ? <LoadingSkeleton rows={6} /> : q.isError ? <ErrorState message={errorMessage(q.error)} onRetry={() => void q.refetch()} /> : !rows.length ? <EmptyState title="Tidak ada akun" description="Ubah kata kunci atau saringan." /> : (
        grup.map(([k, list]) => (
          <Card key={k} className="p-4">
            <h2 className="mb-2 text-sm font-bold">{label(k)} <span className="font-normal text-ink-muted">({list.length})</span></h2>
            <ul className="flex flex-col divide-y divide-line">
              {list.map((a) => (
                <li key={a.akun_id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-[13px]">
                  <span className="min-w-0"><b className="mr-2 font-mono">{a.kode_akun}</b>{a.nama_akun}{a.subkelompok && <span className="ml-2 text-xs text-ink-muted">{label(a.subkelompok)}</span>}</span>
                  <span className="flex gap-1.5">
                    <StatusBadge tone="info">normal {label(a.saldo_normal)}</StatusBadge>
                    {!benar(a.dapat_diposting ?? true) && <StatusBadge tone="neutral">induk</StatusBadge>}
                    {!benar(a.status_aktif ?? true) && <StatusBadge tone="warning">nonaktif</StatusBadge>}
                  </span>
                </li>
              ))}
            </ul>
          </Card>
        ))
      )}
      <p className="flex items-start gap-1.5 text-xs text-ink-muted"><Paperclip className="mt-px h-3.5 w-3.5 shrink-0" aria-hidden="true" />Bagan akun hanya dapat dilihat dari aplikasi. Perubahan akun dilakukan oleh Superadmin di database agar jurnal tetap konsisten.</p>
    </div>
  );
}
