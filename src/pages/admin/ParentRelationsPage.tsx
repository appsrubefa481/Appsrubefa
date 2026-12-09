import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Pencil, Plus, Unlink } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { Button, Field, StatusBadge } from '@/components/ui';
import { ConfirmationDialog, FormModal } from '@/components/shared/Dialogs';
import { DataTable, FilterSelect, Pagination, SearchBar, type Column } from '@/components/tables/ListTools';
import { EmptyState, ErrorState, LoadingSkeleton } from '@/components/shared/States';
import { bolehNilai, parentCrud, relasiOrtuCrud, type RelasiInput, type RelasiOrtu } from '@/services/parentService';
import { studentCrud } from '@/services/studentService';
import { errorMessage } from '@/services/apiClient';
import { cocokCari, halaman } from '@/utils/list';
import { HUBUNGAN } from './ParentsPage';

interface FormRelasi {
  siswa_id: string;
  orang_tua_id: string;
  hubungan: string;
  wali_utama: boolean;
  izin_akses_nilai: boolean;
  izin_akses_laporan: boolean;
  izin_notifikasi: boolean;
}
/** Bawaan sama dengan backend: izin nilai/laporan/notifikasi aktif, wali utama tidak. */
const BAWAAN: FormRelasi = { siswa_id: '', orang_tua_id: '', hubungan: '', wali_utama: false, izin_akses_nilai: true, izin_akses_laporan: true, izin_notifikasi: true };
const IZIN: [keyof FormRelasi, string, string][] = [
  ['wali_utama', 'Wali utama', 'Kontak utama untuk anak ini.'],
  ['izin_akses_nilai', 'Boleh melihat nilai', 'Nilai yang sudah dipublikasikan tampil di portal.'],
  ['izin_akses_laporan', 'Boleh melihat laporan', 'Laporan perkembangan tampil di portal.'],
  ['izin_notifikasi', 'Terima notifikasi', 'Pengingat tagihan dan informasi lain.'],
];

const keForm = (r: RelasiOrtu): FormRelasi => ({
  siswa_id: r.siswa_id,
  orang_tua_id: r.orang_tua_id,
  hubungan: String(r.hubungan ?? ''),
  wali_utama: bolehNilai(r.wali_utama),
  izin_akses_nilai: bolehNilai(r.izin_akses_nilai),
  izin_akses_laporan: bolehNilai(r.izin_akses_laporan),
  izin_notifikasi: bolehNilai(r.izin_notifikasi),
});

/** Data perubahan relasi: kolom izin dikirim sebagai boolean sungguhan (aturan backend). */
export function perubahanRelasi(awal: FormRelasi, baru: FormRelasi): RelasiInput {
  const out: RelasiInput = {};
  if (awal.hubungan !== baru.hubungan) out.hubungan = baru.hubungan;
  (['wali_utama', 'izin_akses_nilai', 'izin_akses_laporan', 'izin_notifikasi'] as const).forEach((k) => {
    if (awal[k] !== baru[k]) out[k] = baru[k];
  });
  return out;
}

export function ParentRelationsPage() {
  const { user, can } = useAuth();
  const uid = user?.user_id ?? 'anon';
  const qc = useQueryClient();
  const [params, setParams] = useSearchParams();
  const rel = useQuery({ queryKey: [uid, 'student_parent.list'], queryFn: relasiOrtuCrud.list });
  const sis = useQuery({ queryKey: [uid, 'students.list'], queryFn: studentCrud.list, enabled: can('SISWA') });
  const ort = useQuery({ queryKey: [uid, 'parents.list'], queryFn: parentCrud.list, enabled: can('ORANG_TUA') });
  const kelola = (user?.role === 'ADMIN' || user?.role === 'SUPERADMIN');
  const bolehTambah = kelola && can('RELASI_SISWA_ORANG_TUA', 'tambah');
  const bolehUbah = kelola && can('RELASI_SISWA_ORANG_TUA', 'ubah');

  const filterOrtu = params.get('orang_tua') ?? '';
  const [cari, setCari] = useState('');
  const [page, setPage] = useState(1);
  const [form, setForm] = useState<FormRelasi>(BAWAAN);
  const [tambah, setTambah] = useState(false);
  const [edit, setEdit] = useState<RelasiOrtu | null>(null);
  const [lepas, setLepas] = useState<RelasiOrtu | null>(null);
  const [notice, setNotice] = useState('');

  const namaSiswa = useMemo(() => new Map((sis.data ?? []).map((s) => [s.siswa_id, s.nama_lengkap])), [sis.data]);
  const namaOrtu = useMemo(() => new Map((ort.data ?? []).map((o) => [o.orang_tua_id, o.nama_lengkap])), [ort.data]);
  const siswaAktif = useMemo(() => (sis.data ?? []).filter((s) => String(s.status_siswa).toUpperCase() === 'AKTIF').sort((a, b) => a.nama_lengkap.localeCompare(b.nama_lengkap, 'id', { numeric: true })), [sis.data]);
  const ortuList = useMemo(() => [...(ort.data ?? [])].sort((a, b) => a.nama_lengkap.localeCompare(b.nama_lengkap, 'id', { numeric: true })), [ort.data]);

  type Baris = RelasiOrtu & { nama_siswa: string; nama_ortu: string };
  const baris: Baris[] = useMemo(
    () => (rel.data ?? []).map((r) => ({ ...r, nama_siswa: namaSiswa.get(r.siswa_id) ?? r.siswa_id, nama_ortu: namaOrtu.get(r.orang_tua_id) ?? `${r.orang_tua_id} (nonaktif)` })),
    [rel.data, namaSiswa, namaOrtu],
  );
  const tersaring = useMemo(
    () => baris.filter((r) => (filterOrtu ? r.orang_tua_id === filterOrtu : true)).filter((r) => cocokCari(r, cari, ['nama_siswa', 'nama_ortu', 'hubungan'])).sort((a, b) => a.nama_siswa.localeCompare(b.nama_siswa, 'id', { numeric: true })),
    [baris, filterOrtu, cari],
  );
  const hal = halaman(tersaring, page, 20);

  const segarkan = async (pesan: string) => {
    setNotice(pesan);
    await Promise.all([qc.invalidateQueries({ queryKey: [uid, 'student_parent.list'] }), qc.invalidateQueries({ queryKey: [uid, 'dashboard.summary'] })]);
  };

  async function simpanTambah() {
    if (!form.siswa_id) throw new Error('Pilih siswa.');
    if (!form.orang_tua_id) throw new Error('Pilih orang tua.');
    if ((rel.data ?? []).some((r) => r.siswa_id === form.siswa_id && r.orang_tua_id === form.orang_tua_id)) throw new Error('Relasi ini sudah ada.');
    try {
      await relasiOrtuCrud.create({ ...form, hubungan: form.hubungan || undefined });
      setTambah(false);
      await segarkan(`${namaOrtu.get(form.orang_tua_id)} kini terhubung dengan ${namaSiswa.get(form.siswa_id)}.`);
    } catch (e) {
      throw new Error(errorMessage(e));
    }
  }
  async function simpanUbah() {
    if (!edit) return;
    const data = perubahanRelasi(keForm(edit), form);
    if (!Object.keys(data).length) return setEdit(null);
    try {
      await relasiOrtuCrud.update(edit.relasi_id, data);
      setEdit(null);
      await segarkan('Relasi diperbarui.');
    } catch (e) {
      throw new Error(errorMessage(e));
    }
  }

  const izinBadges = (r: RelasiOrtu) => (
    <div className="flex flex-wrap gap-1.5">
      {bolehNilai(r.wali_utama) && <StatusBadge tone="info">Wali utama</StatusBadge>}
      <StatusBadge tone={bolehNilai(r.izin_akses_nilai) ? 'success' : 'neutral'}>Nilai {bolehNilai(r.izin_akses_nilai) ? '✓' : '✗'}</StatusBadge>
      <StatusBadge tone={bolehNilai(r.izin_akses_laporan) ? 'success' : 'neutral'}>Laporan {bolehNilai(r.izin_akses_laporan) ? '✓' : '✗'}</StatusBadge>
      <StatusBadge tone={bolehNilai(r.izin_notifikasi) ? 'success' : 'neutral'}>Notifikasi {bolehNilai(r.izin_notifikasi) ? '✓' : '✗'}</StatusBadge>
    </div>
  );
  const kolom: Column<Baris>[] = [
    { key: 'siswa', header: 'Siswa', cell: (r) => <span className="font-semibold">{r.nama_siswa}</span> },
    { key: 'ortu', header: 'Orang tua', cell: (r) => r.nama_ortu },
    { key: 'hub', header: 'Hubungan', cell: (r) => String(r.hubungan || '-') },
    { key: 'izin', header: 'Akses di portal', cell: izinBadges },
  ];
  const aksi = bolehUbah
    ? (r: Baris) => (
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="secondary" size="sm" onClick={() => { setForm(keForm(r)); setEdit(r); }} aria-label={`Ubah relasi ${r.nama_siswa} – ${r.nama_ortu}`}>
            <Pencil className="h-4 w-4" aria-hidden="true" /> Ubah
          </Button>
          <Button variant="danger" size="sm" onClick={() => setLepas(r)} aria-label={`Lepas relasi ${r.nama_siswa} – ${r.nama_ortu}`}>
            <Unlink className="h-4 w-4" aria-hidden="true" /> Lepas
          </Button>
        </div>
      )
    : undefined;

  const pilihan = (mode: 'tambah' | 'ubah') => (
    <>
      {mode === 'tambah' ? (
        <>
          <Field label="Siswa *" hint="Hanya siswa AKTIF.">
            {(id, d) => (
              <select id={id} aria-describedby={d} value={form.siswa_id} onChange={(e) => setForm((f) => ({ ...f, siswa_id: e.target.value }))} className="h-12 rounded-input border border-line-strong bg-surface px-3 text-[15px]">
                <option value="">Pilih siswa…</option>
                {siswaAktif.map((s) => <option key={s.siswa_id} value={s.siswa_id}>{s.nama_lengkap}{s.nomor_induk ? ` (${s.nomor_induk})` : ''}</option>)}
              </select>
            )}
          </Field>
          <Field label="Orang tua *">
            {(id) => (
              <select id={id} value={form.orang_tua_id} onChange={(e) => setForm((f) => ({ ...f, orang_tua_id: e.target.value }))} className="h-12 rounded-input border border-line-strong bg-surface px-3 text-[15px]">
                <option value="">Pilih orang tua…</option>
                {ortuList.map((o) => <option key={o.orang_tua_id} value={o.orang_tua_id}>{o.nama_lengkap}{o.no_whatsapp ? ` · ${o.no_whatsapp}` : ''}</option>)}
              </select>
            )}
          </Field>
        </>
      ) : (
        <p className="rounded-input bg-background px-3.5 py-3 text-sm"><b>{namaSiswa.get(form.siswa_id) ?? form.siswa_id}</b> – {namaOrtu.get(form.orang_tua_id) ?? form.orang_tua_id}</p>
      )}
      <Field label="Hubungan">
        {(id) => (
          <select id={id} value={form.hubungan} onChange={(e) => setForm((f) => ({ ...f, hubungan: e.target.value }))} className="h-12 rounded-input border border-line-strong bg-surface px-3 text-[15px]">
            <option value="">-</option>
            {HUBUNGAN.map((h) => <option key={h} value={h}>{h}</option>)}
          </select>
        )}
      </Field>
      <fieldset className="flex flex-col gap-2.5">
        <legend className="mb-1 text-[13px] font-semibold">Akses di portal orang tua</legend>
        {IZIN.map(([k, label, ket]) => (
          <label key={k} className="flex cursor-pointer items-start gap-3 rounded-input border border-line px-3.5 py-3 hover:bg-background">
            <input type="checkbox" className="mt-0.5 h-5 w-5 accent-[#5B3CC4]" checked={form[k] as boolean} onChange={(e) => setForm((f) => ({ ...f, [k]: e.target.checked }))} />
            <span><span className="block text-sm font-semibold">{label}</span><span className="block text-xs text-ink-muted">{ket}</span></span>
          </label>
        ))}
      </fieldset>
    </>
  );

  const loading = rel.isLoading || sis.isLoading || ort.isLoading;
  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold">Relasi Siswa & Orang Tua</h1>
          <p className="text-sm text-ink-muted">Orang tua hanya melihat data anak yang terhubung di sini.</p>
        </div>
        {bolehTambah && <Button onClick={() => { setForm({ ...BAWAAN, orang_tua_id: filterOrtu }); setTambah(true); }}><Plus className="h-4 w-4" aria-hidden="true" /> Hubungkan</Button>}
      </div>
      {notice && (
        <div role="status" className="flex items-start justify-between gap-3 rounded-input bg-success-bg px-3.5 py-3 text-[13px] text-success">
          <span>{notice}</span>
          <button className="font-semibold" onClick={() => setNotice('')}>Tutup</button>
        </div>
      )}
      <div className="flex flex-wrap gap-2.5">
        <SearchBar value={cari} onChange={(v) => { setCari(v); setPage(1); }} placeholder="Cari nama siswa atau orang tua..." label="Cari relasi" />
        {ortuList.length > 0 && (
          <FilterSelect
            label="Orang tua"
            value={filterOrtu}
            onChange={(v) => { setParams(v ? { orang_tua: v } : {}); setPage(1); }}
            options={[{ value: '', label: 'Semua' }, ...ortuList.map((o) => ({ value: o.orang_tua_id, label: o.nama_lengkap }))]}
          />
        )}
      </div>
      {loading ? (
        <LoadingSkeleton rows={4} />
      ) : rel.isError ? (
        <ErrorState message={errorMessage(rel.error)} onRetry={() => void rel.refetch()} />
      ) : tersaring.length === 0 ? (
        <EmptyState
          title={filterOrtu ? 'Orang tua ini belum terhubung dengan anak' : (rel.data ?? []).length ? 'Tidak ada yang cocok' : 'Belum ada relasi'}
          description="Gunakan tombol Hubungkan untuk menautkan siswa dengan orang tuanya."
        />
      ) : (
        <>
          <DataTable
            rows={hal.items}
            columns={kolom}
            rowKey={(r) => r.relasi_id}
            actions={aksi}
            card={(r) => (
              <div className="flex flex-col gap-2">
                <div><span className="font-bold">{r.nama_siswa}</span><span className="text-ink-muted"> – {r.nama_ortu}{r.hubungan ? ` (${r.hubungan})` : ''}</span></div>
                {izinBadges(r)}
              </div>
            )}
          />
          <Pagination page={hal.page} pageCount={hal.pageCount} total={tersaring.length} onPage={setPage} />
        </>
      )}

      <FormModal open={tambah} title="Hubungkan siswa dengan orang tua" onClose={() => setTambah(false)} onSubmit={simpanTambah} submitLabel="Hubungkan">{pilihan('tambah')}</FormModal>
      <FormModal open={!!edit} title="Ubah relasi" onClose={() => setEdit(null)} onSubmit={simpanUbah}>{pilihan('ubah')}</FormModal>
      <ConfirmationDialog
        open={!!lepas}
        title="Lepas relasi?"
        message={<><b>{lepas && (namaOrtu.get(lepas.orang_tua_id) ?? lepas.orang_tua_id)}</b> tidak akan lagi melihat data <b>{lepas && (namaSiswa.get(lepas.siswa_id) ?? lepas.siswa_id)}</b> di portal. Riwayat relasi tetap tersimpan.</>}
        confirmLabel="Lepas relasi"
        tone="danger"
        reasonLabel="Alasan"
        reasonRequired
        onClose={() => setLepas(null)}
        onConfirm={async (alasan) => {
          if (!lepas) return;
          try {
            await relasiOrtuCrud.deactivate(lepas.relasi_id, alasan);
          } catch (e) {
            throw new Error(errorMessage(e));
          }
          setLepas(null);
          await segarkan('Relasi dilepas.');
        }}
      />
    </div>
  );
}
