import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { LogOut, Pencil, RotateCcw, UserPlus } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { Button, Field, Input, StatusBadge } from '@/components/ui';
import { ConfirmationDialog, ErrorBox, FormModal } from '@/components/shared/Dialogs';
import { DataTable, FilterSelect, Pagination, SearchBar, type Column } from '@/components/tables/ListTools';
import { EmptyState, ErrorState, LoadingSkeleton } from '@/components/shared/States';
import { classCrud, relasiKelasCrud, STATUS_TERISI, type RelasiKelas, type RelasiKelasInput } from '@/services/classService';
import { studentCrud } from '@/services/studentService';
import { errorMessage } from '@/services/apiClient';
import { bagianTanggal, tanggalJakarta } from '@/utils/dates';
import { formatRupiah, formatTanggal } from '@/utils/format';
import { cocokCari, halaman } from '@/utils/list';

export const JENIS_DAFTAR = ['BARU', 'LANJUTAN', 'PINDAHAN'];
const STATUS_TONE: Record<string, 'success' | 'warning' | 'neutral' | 'danger'> = { AKTIF: 'success', CUTI: 'warning', SELESAI: 'neutral', BERHENTI: 'danger' };

interface FormUbah {
  status_keikutsertaan: string;
  tanggal_mulai: string;
  jenis_pendaftaran: string;
  nominal_biaya: string;
  catatan: string;
}

/** Validasi biaya (sejalan RelasiSiswaKelas.gs: angka ≥ 0). */
export function validasiBiaya(v: string): string {
  const t = v.trim().replace(/\./g, '');
  if (!t) return '';
  return /^\d{1,10}$/.test(t) ? '' : 'Biaya harus angka bulat tanpa titik/koma (contoh 350000).';
}
export const angkaBiaya = (v: string) => Number(v.trim().replace(/\./g, '') || 0);

/** Perubahan relasi: hanya field yang berubah (status huruf besar, biaya angka). */
export function perubahanRelasiKelas(awal: FormUbah, baru: FormUbah): RelasiKelasInput {
  const out: RelasiKelasInput = {};
  if (awal.status_keikutsertaan !== baru.status_keikutsertaan) out.status_keikutsertaan = baru.status_keikutsertaan;
  if (awal.tanggal_mulai !== baru.tanggal_mulai && baru.tanggal_mulai) out.tanggal_mulai = baru.tanggal_mulai;
  if (awal.jenis_pendaftaran !== baru.jenis_pendaftaran) out.jenis_pendaftaran = baru.jenis_pendaftaran;
  if (angkaBiaya(awal.nominal_biaya) !== angkaBiaya(baru.nominal_biaya)) out.nominal_biaya = angkaBiaya(baru.nominal_biaya);
  if (awal.catatan.trim() !== baru.catatan.trim()) out.catatan = baru.catatan.trim();
  return out;
}

const keFormUbah = (r: RelasiKelas): FormUbah => ({
  status_keikutsertaan: String(r.status_keikutsertaan || 'AKTIF').toUpperCase(),
  tanggal_mulai: bagianTanggal(r.tanggal_mulai),
  jenis_pendaftaran: String(r.jenis_pendaftaran || ''),
  nominal_biaya: r.nominal_biaya === '' || r.nominal_biaya === null || r.nominal_biaya === undefined ? '' : String(Number(r.nominal_biaya) || 0),
  catatan: String(r.catatan || ''),
});

export function StudentClassPage() {
  const { user, can } = useAuth();
  const uid = user?.user_id ?? 'anon';
  const qc = useQueryClient();
  const [params, setParams] = useSearchParams();
  const [riwayat, setRiwayat] = useState(false);
  const rel = useQuery({ queryKey: [uid, 'student_class.list', riwayat ? 'riwayat' : 'aktif'], queryFn: () => relasiKelasCrud.list(riwayat) });
  const kls = useQuery({ queryKey: [uid, 'classes.list'], queryFn: classCrud.list, enabled: can('KELAS') });
  const sis = useQuery({ queryKey: [uid, 'students.list'], queryFn: studentCrud.list, enabled: can('SISWA') });
  const kelola = user?.role === 'ADMIN' || user?.role === 'SUPERADMIN';
  const bolehTambah = kelola && can('RELASI_SISWA_KELAS', 'tambah');
  const bolehUbah = kelola && can('RELASI_SISWA_KELAS', 'ubah');

  const filterKelas = params.get('kelas') ?? '';
  const [fStatus, setFStatus] = useState('');
  const [cari, setCari] = useState('');
  const [page, setPage] = useState(1);
  const [notice, setNotice] = useState('');
  // Tambah peserta (bisa beberapa siswa sekaligus)
  const [tambah, setTambah] = useState(false);
  const [kelasTambah, setKelasTambah] = useState('');
  const [pilih, setPilih] = useState<string[]>([]);
  const [cariSiswa, setCariSiswa] = useState('');
  const [mulai, setMulai] = useState('');
  const [jenis, setJenis] = useState('BARU');
  const [biaya, setBiaya] = useState('');
  const [hasilTambah, setHasilTambah] = useState<string[]>([]);
  // Ubah / hentikan / aktifkan kembali
  const [edit, setEdit] = useState<RelasiKelas | null>(null);
  const [formUbah, setFormUbah] = useState<FormUbah>(keFormUbah({ relasi_kelas_id: '', siswa_id: '', kelas_id: '', status_keikutsertaan: 'AKTIF' }));
  const [henti, setHenti] = useState<RelasiKelas | null>(null);
  const [aktifkan, setAktifkan] = useState<RelasiKelas | null>(null);

  const kelasList = useMemo(() => [...(kls.data ?? [])].sort((a, b) => a.nama_kelas.localeCompare(b.nama_kelas, 'id', { numeric: true })), [kls.data]);
  const kelasMap = useMemo(() => new Map(kelasList.map((k) => [k.kelas_id, k])), [kelasList]);
  const namaSiswa = useMemo(() => new Map((sis.data ?? []).map((s) => [s.siswa_id, s])), [sis.data]);
  const terisi = (kelasId: string) => (rel.data ?? []).filter((r) => r.kelas_id === kelasId && STATUS_TERISI.includes(String(r.status_keikutsertaan).toUpperCase()));

  type Baris = RelasiKelas & { nama_siswa: string; nomor_induk: string; nama_kelas: string; status: string };
  const baris: Baris[] = useMemo(
    () => (rel.data ?? []).map((r) => {
      const s = namaSiswa.get(r.siswa_id);
      return { ...r, nama_siswa: s?.nama_lengkap ?? r.siswa_id, nomor_induk: String(s?.nomor_induk ?? ''), nama_kelas: kelasMap.get(r.kelas_id)?.nama_kelas ?? `${r.kelas_id} (nonaktif)`, status: String(r.status_keikutsertaan || '').toUpperCase() };
    }),
    [rel.data, namaSiswa, kelasMap],
  );
  const tersaring = useMemo(
    () => baris
      .filter((r) => (!filterKelas || r.kelas_id === filterKelas) && (!fStatus || r.status === fStatus))
      .filter((r) => cocokCari(r, cari, ['nama_siswa', 'nomor_induk', 'nama_kelas']))
      .sort((a, b) => a.nama_kelas.localeCompare(b.nama_kelas, 'id', { numeric: true }) || a.nama_siswa.localeCompare(b.nama_siswa, 'id', { numeric: true })),
    [baris, filterKelas, fStatus, cari],
  );
  const hal = halaman(tersaring, page, 25);
  const kelasAktif = filterKelas ? kelasMap.get(filterKelas) : undefined;

  const segarkan = async (pesan: string) => {
    setNotice(pesan);
    await Promise.all(['student_class.list', 'dashboard.summary', 'students.list'].map((k) => qc.invalidateQueries({ queryKey: [uid, k] })));
  };

  // ---------- tambah ----------
  const sudahDiKelas = new Set(kelasTambah ? terisi(kelasTambah).map((r) => r.siswa_id) : []);
  const kandidat = (sis.data ?? [])
    .filter((s) => String(s.status_siswa).toUpperCase() === 'AKTIF' && !sudahDiKelas.has(s.siswa_id))
    .filter((s) => cocokCari(s, cariSiswa, ['nama_lengkap', 'nomor_induk', 'jenjang']))
    .sort((a, b) => a.nama_lengkap.localeCompare(b.nama_lengkap, 'id', { numeric: true }));
  const kap = Number(kelasMap.get(kelasTambah)?.kapasitas_maksimal) || 0;
  const sisaKursi = kap > 0 ? kap - sudahDiKelas.size : null;

  function bukaTambah() {
    setKelasTambah(filterKelas);
    setPilih([]);
    setCariSiswa('');
    setMulai(tanggalJakarta());
    setJenis('BARU');
    setBiaya('');
    setHasilTambah([]);
    setTambah(true);
  }

  async function simpanTambah() {
    if (!kelasTambah) throw new Error('Pilih kelas.');
    if (!pilih.length) throw new Error('Pilih minimal satu siswa.');
    const vb = validasiBiaya(biaya);
    if (vb) throw new Error(vb);
    const gagal: string[] = [];
    const gagalId: string[] = [];
    let berhasil = 0;
    // Satu per satu: backend memeriksa siswa/kelas aktif dan mencegah pendaftaran ganda.
    for (const id of pilih) {
      try {
        await relasiKelasCrud.create({ siswa_id: id, kelas_id: kelasTambah, tanggal_mulai: mulai || undefined, jenis_pendaftaran: jenis, nominal_biaya: angkaBiaya(biaya), catatan: undefined });
        berhasil++;
      } catch (e) {
        gagal.push(`${namaSiswa.get(id)?.nama_lengkap ?? id}: ${errorMessage(e)}`);
        gagalId.push(id);
      }
    }
    const nk = kelasMap.get(kelasTambah)?.nama_kelas ?? '';
    await segarkan(`${berhasil} siswa dimasukkan ke ${nk}.${gagal.length ? ` ${gagal.length} gagal.` : ''}`);
    if (gagal.length) {
      setPilih(gagalId);
      setHasilTambah(gagal);
      throw new Error(`${gagal.length} siswa belum berhasil dimasukkan. Lihat rinciannya di atas.`);
    }
    setTambah(false);
    if (!filterKelas) setParams({ kelas: kelasTambah });
  }

  async function simpanUbah() {
    if (!edit) return;
    const vb = validasiBiaya(formUbah.nominal_biaya);
    if (vb) throw new Error(vb);
    const data = perubahanRelasiKelas(keFormUbah(edit), formUbah);
    if (!Object.keys(data).length) return setEdit(null);
    try {
      await relasiKelasCrud.update(edit.relasi_kelas_id, data);
    } catch (e) {
      throw new Error(errorMessage(e));
    }
    setEdit(null);
    await segarkan('Keikutsertaan diperbarui.');
  }

  const kolom: Column<Baris>[] = [
    { key: 'siswa', header: 'Siswa', cell: (r) => <div><div className="font-semibold">{r.nama_siswa}</div>{r.nomor_induk && <div className="text-xs text-ink-muted">{r.nomor_induk}</div>}</div> },
    { key: 'kelas', header: 'Kelas', cell: (r) => <span className="text-[13px]">{r.nama_kelas}</span> },
    { key: 'mulai', header: 'Mulai', cell: (r) => <span className="text-[13px]">{r.tanggal_mulai ? formatTanggal(r.tanggal_mulai) : '-'}{r.tanggal_selesai ? ` – ${formatTanggal(r.tanggal_selesai)}` : ''}</span> },
    { key: 'jenis', header: 'Pendaftaran', cell: (r) => <span className="text-[13px]">{r.jenis_pendaftaran || '-'}</span> },
    { key: 'biaya', header: 'Biaya', cell: (r) => <span className="text-[13px]">{Number(r.nominal_biaya) ? formatRupiah(r.nominal_biaya) : '-'}</span> },
    { key: 'status', header: 'Status', cell: (r) => <StatusBadge tone={STATUS_TONE[r.status] ?? 'neutral'}>{r.status}</StatusBadge> },
  ];
  const aksi = bolehUbah
    ? (r: Baris) => (
        <div className="flex flex-wrap justify-end gap-2">
          {STATUS_TERISI.includes(r.status) ? (
            <>
              <Button variant="secondary" size="sm" onClick={() => { setFormUbah(keFormUbah(r)); setEdit(r); }} aria-label={`Ubah ${r.nama_siswa} di ${r.nama_kelas}`}>
                <Pencil className="h-4 w-4" aria-hidden="true" /> Ubah
              </Button>
              <Button variant="danger" size="sm" onClick={() => setHenti(r)} aria-label={`Keluarkan ${r.nama_siswa} dari ${r.nama_kelas}`}>
                <LogOut className="h-4 w-4" aria-hidden="true" /> Keluarkan
              </Button>
            </>
          ) : (
            <Button variant="secondary" size="sm" onClick={() => setAktifkan(r)} aria-label={`Aktifkan kembali ${r.nama_siswa} di ${r.nama_kelas}`}>
              <RotateCcw className="h-4 w-4" aria-hidden="true" /> Aktifkan kembali
            </Button>
          )}
        </div>
      )
    : undefined;

  const sel = 'h-12 rounded-input border border-line-strong bg-surface px-3 text-[15px]';
  const loading = rel.isLoading || kls.isLoading || sis.isLoading;
  const kapAktif = Number(kelasAktif?.kapasitas_maksimal) || 0;

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold">{kelasAktif ? `Peserta ${kelasAktif.nama_kelas}` : 'Relasi Siswa & Kelas'}</h1>
          <p className="text-sm text-ink-muted">
            {kelasAktif ? `${terisi(kelasAktif.kelas_id).length} peserta aktif/cuti${kapAktif ? ` · kapasitas ${kapAktif}${terisi(kelasAktif.kelas_id).length >= kapAktif ? ' (penuh)' : ''}` : ''}. ` : ''}
            Pengajar hanya melihat siswa di kelas yang diampunya.
          </p>
        </div>
        {bolehTambah && <Button onClick={bukaTambah}><UserPlus className="h-4 w-4" aria-hidden="true" /> Tambah peserta</Button>}
      </div>
      {notice && (
        <div role="status" className="flex items-start justify-between gap-3 rounded-input bg-success-bg px-3.5 py-3 text-[13px] text-success">
          <span>{notice}</span>
          <button className="font-semibold" onClick={() => setNotice('')}>Tutup</button>
        </div>
      )}
      <div className="flex flex-wrap gap-2.5">
        <SearchBar value={cari} onChange={(v) => { setCari(v); setPage(1); }} placeholder="Cari nama siswa, nomor induk, kelas..." label="Cari peserta" />
        {kelasList.length > 0 && (
          <FilterSelect label="Kelas" value={filterKelas} onChange={(v) => { setParams(v ? { kelas: v } : {}); setPage(1); }} options={[{ value: '', label: 'Semua' }, ...kelasList.map((k) => ({ value: k.kelas_id, label: k.nama_kelas }))]} />
        )}
        <FilterSelect
          label="Status"
          value={fStatus}
          onChange={(v) => { setFStatus(v); setPage(1); if (['SELESAI', 'BERHENTI'].includes(v)) setRiwayat(true); }}
          options={[{ value: '', label: 'Semua' }, { value: 'AKTIF', label: 'Aktif' }, { value: 'CUTI', label: 'Cuti' }, { value: 'SELESAI', label: 'Selesai' }, { value: 'BERHENTI', label: 'Berhenti' }]}
        />
        <label className="flex h-11 cursor-pointer items-center gap-2 rounded-button border border-line bg-surface px-3.5 text-[13px] text-ink-muted">
          <input type="checkbox" className="h-4 w-4 accent-[#5B3CC4]" checked={riwayat} onChange={(e) => { setRiwayat(e.target.checked); setPage(1); }} />
          Tampilkan riwayat
        </label>
      </div>
      {loading ? (
        <LoadingSkeleton rows={5} />
      ) : rel.isError ? (
        <ErrorState message={errorMessage(rel.error)} onRetry={() => void rel.refetch()} />
      ) : tersaring.length === 0 ? (
        <EmptyState
          title={filterKelas ? 'Kelas ini belum punya peserta' : (rel.data ?? []).length ? 'Tidak ada yang cocok' : 'Belum ada siswa di kelas mana pun'}
          description="Gunakan tombol Tambah peserta untuk memasukkan siswa ke kelas."
        />
      ) : (
        <>
          <DataTable
            rows={hal.items}
            columns={kolom}
            rowKey={(r) => r.relasi_kelas_id}
            actions={aksi}
            card={(r) => (
              <div className="flex flex-col gap-1.5">
                <div className="flex items-start justify-between gap-2">
                  <span className="font-bold">{r.nama_siswa}</span>
                  <StatusBadge tone={STATUS_TONE[r.status] ?? 'neutral'}>{r.status}</StatusBadge>
                </div>
                <div className="text-xs text-ink-muted">{[r.nama_kelas, r.tanggal_mulai ? `mulai ${formatTanggal(r.tanggal_mulai)}` : '', r.jenis_pendaftaran, Number(r.nominal_biaya) ? formatRupiah(r.nominal_biaya) : ''].filter(Boolean).join(' · ')}</div>
              </div>
            )}
          />
          <Pagination page={hal.page} pageCount={hal.pageCount} total={tersaring.length} onPage={setPage} />
        </>
      )}

      <FormModal
        open={tambah}
        title="Tambah peserta kelas"
        description="Pilih satu kelas, lalu centang satu atau beberapa siswa."
        submitLabel={pilih.length ? `Masukkan ${pilih.length} siswa` : 'Masukkan'}
        onClose={() => setTambah(false)}
        onSubmit={simpanTambah}
      >
        {hasilTambah.length > 0 && <ErrorBox message={hasilTambah.join(' • ')} />}
        <Field label="Kelas *">
          {(id) => (
            <select id={id} className={sel} value={kelasTambah} onChange={(e) => { setKelasTambah(e.target.value); setPilih([]); }}>
              <option value="">Pilih kelas…</option>
              {kelasList.map((k) => <option key={k.kelas_id} value={k.kelas_id}>{k.nama_kelas}</option>)}
            </select>
          )}
        </Field>
        {kelasTambah && sisaKursi !== null && (
          <p className={sisaKursi - pilih.length < 0 ? 'rounded-input bg-warning-bg px-3.5 py-2.5 text-[13px] text-warning' : 'text-xs text-ink-muted'}>
            Sisa kursi {Math.max(sisaKursi, 0)} dari {kap}.{sisaKursi - pilih.length < 0 ? ` Pilihan Anda melebihi kapasitas ${pilih.length - sisaKursi} siswa (sistem tetap mengizinkan).` : ''}
          </p>
        )}
        {kelasTambah && (
          <fieldset className="flex flex-col gap-2">
            <legend className="mb-1 text-[13px] font-semibold">Siswa * <span className="font-normal text-ink-muted">({pilih.length} dipilih · hanya siswa AKTIF yang belum di kelas ini)</span></legend>
            <SearchBar value={cariSiswa} onChange={setCariSiswa} placeholder="Cari nama atau nomor induk..." label="Cari siswa" />
            <div className="max-h-64 overflow-y-auto rounded-input border border-line">
              {kandidat.length === 0 ? (
                <p className="p-3 text-[13px] text-ink-muted">Tidak ada siswa yang bisa ditambahkan.</p>
              ) : kandidat.map((s) => (
                <label key={s.siswa_id} className="flex cursor-pointer items-center gap-3 border-b border-line/70 px-3.5 py-2.5 last:border-0 hover:bg-background">
                  <input type="checkbox" className="h-5 w-5 accent-[#5B3CC4]" checked={pilih.includes(s.siswa_id)} onChange={(e) => setPilih((p) => (e.target.checked ? [...p, s.siswa_id] : p.filter((x) => x !== s.siswa_id)))} />
                  <span className="text-sm"><b>{s.nama_lengkap}</b> <span className="text-ink-muted">{[s.nomor_induk, s.jenjang, s.kelas ? `kelas ${s.kelas}` : ''].filter(Boolean).join(' · ')}</span></span>
                </label>
              ))}
            </div>
          </fieldset>
        )}
        <div className="grid gap-4 min-[480px]:grid-cols-3">
          <Field label="Tanggal mulai">{(id) => <Input id={id} type="date" value={mulai} onChange={(e) => setMulai(e.target.value)} />}</Field>
          <Field label="Pendaftaran">
            {(id) => (
              <select id={id} className={sel} value={jenis} onChange={(e) => setJenis(e.target.value)}>
                {JENIS_DAFTAR.map((j) => <option key={j} value={j}>{j}</option>)}
              </select>
            )}
          </Field>
          <Field label="Biaya (Rp)" hint="Opsional.">{(id, d) => <Input id={id} aria-describedby={d} inputMode="numeric" value={biaya} onChange={(e) => setBiaya(e.target.value)} />}</Field>
        </div>
      </FormModal>

      <FormModal open={!!edit} title="Ubah keikutsertaan" description={edit ? `${namaSiswa.get(edit.siswa_id)?.nama_lengkap ?? edit.siswa_id} – ${kelasMap.get(edit.kelas_id)?.nama_kelas ?? edit.kelas_id}` : undefined} onClose={() => setEdit(null)} onSubmit={simpanUbah}>
        <div className="grid gap-4 min-[480px]:grid-cols-2">
          <Field label="Status" hint="SELESAI = program tuntas. Untuk keluar, gunakan tombol Keluarkan.">
            {(id, d) => (
              <select id={id} aria-describedby={d} className={sel} value={formUbah.status_keikutsertaan} onChange={(e) => setFormUbah((f) => ({ ...f, status_keikutsertaan: e.target.value }))}>
                <option value="AKTIF">AKTIF</option>
                <option value="CUTI">CUTI</option>
                <option value="SELESAI">SELESAI</option>
              </select>
            )}
          </Field>
          <Field label="Tanggal mulai">{(id) => <Input id={id} type="date" value={formUbah.tanggal_mulai} onChange={(e) => setFormUbah((f) => ({ ...f, tanggal_mulai: e.target.value }))} />}</Field>
          <Field label="Pendaftaran">
            {(id) => (
              <select id={id} className={sel} value={formUbah.jenis_pendaftaran} onChange={(e) => setFormUbah((f) => ({ ...f, jenis_pendaftaran: e.target.value }))}>
                <option value="">-</option>
                {[...JENIS_DAFTAR, ...(formUbah.jenis_pendaftaran && !JENIS_DAFTAR.includes(formUbah.jenis_pendaftaran) ? [formUbah.jenis_pendaftaran] : [])].map((j) => <option key={j} value={j}>{j}</option>)}
              </select>
            )}
          </Field>
          <Field label="Biaya (Rp)">{(id) => <Input id={id} inputMode="numeric" value={formUbah.nominal_biaya} onChange={(e) => setFormUbah((f) => ({ ...f, nominal_biaya: e.target.value }))} />}</Field>
        </div>
        <Field label="Catatan">{(id) => <Input id={id} value={formUbah.catatan} onChange={(e) => setFormUbah((f) => ({ ...f, catatan: e.target.value }))} />}</Field>
      </FormModal>

      <ConfirmationDialog
        open={!!henti}
        title="Keluarkan dari kelas?"
        message={<><b>{henti && (namaSiswa.get(henti.siswa_id)?.nama_lengkap ?? henti.siswa_id)}</b> akan berstatus BERHENTI di <b>{henti && (kelasMap.get(henti.kelas_id)?.nama_kelas ?? henti.kelas_id)}</b>. Riwayat tetap tersimpan dan bisa diaktifkan kembali.</>}
        confirmLabel="Keluarkan"
        tone="danger"
        reasonLabel="Alasan"
        reasonRequired
        onClose={() => setHenti(null)}
        onConfirm={async (alasan) => {
          if (!henti) return;
          try {
            await relasiKelasCrud.deactivate(henti.relasi_kelas_id, alasan);
          } catch (e) {
            throw new Error(errorMessage(e));
          }
          setHenti(null);
          await segarkan('Siswa dikeluarkan dari kelas.');
        }}
      />
      <ConfirmationDialog
        open={!!aktifkan}
        title="Aktifkan kembali?"
        message={<><b>{aktifkan && (namaSiswa.get(aktifkan.siswa_id)?.nama_lengkap ?? aktifkan.siswa_id)}</b> kembali AKTIF di <b>{aktifkan && (kelasMap.get(aktifkan.kelas_id)?.nama_kelas ?? aktifkan.kelas_id)}</b>.</>}
        confirmLabel="Aktifkan"
        onClose={() => setAktifkan(null)}
        onConfirm={async () => {
          if (!aktifkan) return;
          // Backend tidak memeriksa duplikat saat ubah, jadi dicek di sini.
          if ((rel.data ?? []).some((r) => r.relasi_kelas_id !== aktifkan.relasi_kelas_id && r.siswa_id === aktifkan.siswa_id && r.kelas_id === aktifkan.kelas_id && STATUS_TERISI.includes(String(r.status_keikutsertaan).toUpperCase()))) {
            throw new Error('Siswa ini sudah aktif lagi di kelas yang sama.');
          }
          if (!kelasMap.has(aktifkan.kelas_id)) throw new Error('Kelas ini sudah tidak aktif.');
          try {
            await relasiKelasCrud.update(aktifkan.relasi_kelas_id, { status_keikutsertaan: 'AKTIF', tanggal_selesai: '' });
          } catch (e) {
            throw new Error(errorMessage(e));
          }
          setAktifkan(null);
          await segarkan('Siswa diaktifkan kembali di kelas.');
        }}
      />
    </div>
  );
}
