import { useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Pencil, Plus, RotateCcw, UserX } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { Button, Field, Input, StatusBadge } from '@/components/ui';
import { ConfirmationDialog, FormModal } from '@/components/shared/Dialogs';
import { DataTable, FilterSelect, Pagination, SearchBar, type Column } from '@/components/tables/ListTools';
import { EmptyState, ErrorState, LoadingSkeleton } from '@/components/shared/States';
import { studentCrud, SISWA_FIELDS, type SiswaInput, artiNomorInduk } from '@/services/studentService';
import { errorMessage } from '@/services/apiClient';
import { cocokCari, halaman, perubahan } from '@/utils/list';
import { bagianTanggal } from '@/utils/dates';
import { formatTanggal } from '@/utils/format';
import type { Siswa } from '@/types/entities';

const JENJANG = ['TK', 'SD', 'SMP', 'SMA', 'SMK', 'Umum'];
const UKURAN_HALAMAN = 20;

type Form = Record<(typeof SISWA_FIELDS)[number], string>;
const FORM_KOSONG: Form = { nomor_induk: '', nama_lengkap: '', jenis_kelamin: '', tempat_lahir: '', tanggal_lahir: '', jenjang: '', kelas: '', sekolah_asal: '', alamat: '', catatan: '' };

function keForm(s: Siswa): Form {
  const f = { ...FORM_KOSONG };
  SISWA_FIELDS.forEach((k) => {
    const v = s[k];
    f[k] = k === 'tanggal_lahir' ? bagianTanggal(v) : v === null || v === undefined ? '' : String(v);
  });
  return f;
}

/** Validasi tampilan saja; aturan resmi tetap di students.gs. */
export function validasiSiswa(f: Form): string {
  if (f.nama_lengkap.trim().length < 2) return 'Nama lengkap wajib diisi.';
  if (f.nama_lengkap.trim().length > 100) return 'Nama lengkap maksimal 100 karakter.';
  if (f.tanggal_lahir && !/^\d{4}-\d{2}-\d{2}$/.test(f.tanggal_lahir)) return 'Tanggal lahir tidak valid.';
  return '';
}

/** Data yang dikirim: string dirapikan; field kosong tidak dikirim saat menambah. */
export function dataKirim(f: Form, mode: 'tambah' | 'ubah', awal?: Form): SiswaInput {
  const bersih: SiswaInput = {};
  SISWA_FIELDS.forEach((k) => {
    const v = f[k].trim();
    if (mode === 'ubah' || v !== '') bersih[k] = v;
  });
  return mode === 'ubah' && awal ? perubahan<SiswaInput>(awal, bersih) : bersih;
}

const aktif = (s: Siswa) => String(s.status_siswa ?? '').toUpperCase() === 'AKTIF';

export function StudentsPage() {
  const { user, can } = useAuth();
  const uid = user?.user_id ?? 'anon';
  const qc = useQueryClient();
  const q = useQuery({ queryKey: [uid, 'students.list'], queryFn: studentCrud.list });
  const kelola = (user?.role === 'ADMIN' || user?.role === 'SUPERADMIN');
  const bolehTambah = kelola && can('SISWA', 'tambah');
  const bolehUbah = kelola && can('SISWA', 'ubah');

  const [cari, setCari] = useState('');
  const [status, setStatus] = useState('AKTIF');
  const [jenjang, setJenjang] = useState('');
  const [page, setPage] = useState(1);
  const [form, setForm] = useState<Form>(FORM_KOSONG);
  const [edit, setEdit] = useState<Siswa | null>(null);
  const [tambahBuka, setTambahBuka] = useState(false);
  const [nonaktif, setNonaktif] = useState<Siswa | null>(null);
  const [aktifkan, setAktifkan] = useState<Siswa | null>(null);
  const [notice, setNotice] = useState('');

  const semua = q.data ?? [];
  const jenjangAda = useMemo(() => Array.from(new Set(semua.map((s) => String(s.jenjang ?? '').trim()).filter(Boolean))).sort(), [semua]);
  const tersaring = useMemo(
    () =>
      semua
        .filter((s) => (status ? String(s.status_siswa ?? '').toUpperCase() === status : true))
        .filter((s) => (jenjang ? String(s.jenjang ?? '') === jenjang : true))
        .filter((s) => cocokCari(s, cari, ['nama_lengkap', 'nomor_induk', 'sekolah_asal', 'kelas']))
        .sort((a, b) => String(a.nama_lengkap).localeCompare(String(b.nama_lengkap), 'id', { numeric: true, sensitivity: 'base' })),
    [semua, status, jenjang, cari],
  );
  const hal = halaman(tersaring, page, UKURAN_HALAMAN);

  const segarkan = async (pesan: string) => {
    setNotice(pesan);
    await Promise.all([qc.invalidateQueries({ queryKey: [uid, 'students.list'] }), qc.invalidateQueries({ queryKey: [uid, 'dashboard.summary'] })]);
  };

  const bukaTambah = () => {
    setForm(FORM_KOSONG);
    setTambahBuka(true);
  };
  const bukaUbah = (s: Siswa) => {
    setForm(keForm(s));
    setEdit(s);
  };
  const set = (k: keyof Form) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [k]: e.target.value }));

  async function simpanTambah() {
    const v = validasiSiswa(form);
    if (v) throw new Error(v);
    try {
      const r = await studentCrud.create(dataKirim(form, 'tambah'));
      setTambahBuka(false);
      await segarkan(`Siswa ${r.nama_lengkap} berhasil ditambahkan${r.nomor_induk ? ` dengan nomor induk ${r.nomor_induk}` : ''}.`);
    } catch (e) {
      throw new Error(errorMessage(e));
    }
  }

  async function simpanUbah() {
    if (!edit) return;
    const v = validasiSiswa(form);
    if (v) throw new Error(v);
    const data = dataKirim(form, 'ubah', keForm(edit));
    if (!Object.keys(data).length) {
      setEdit(null);
      return;
    }
    try {
      await studentCrud.update(edit.siswa_id, data);
      setEdit(null);
      await segarkan(`Data ${form.nama_lengkap.trim()} berhasil diperbarui.`);
    } catch (e) {
      throw new Error(errorMessage(e));
    }
  }

  const kolom: Column<Siswa>[] = [
    { key: 'nama', header: 'Nama', cell: (s) => <div><div className="font-semibold">{s.nama_lengkap}</div><div className="text-xs text-ink-muted">{s.nomor_induk || 'Tanpa nomor induk'}</div></div> },
    { key: 'jk', header: 'L/P', cell: (s) => String(s.jenis_kelamin || '-'), className: 'w-14' },
    { key: 'jenjang', header: 'Jenjang / Kelas', cell: (s) => [s.jenjang, s.kelas].filter((x) => x !== '' && x !== null && x !== undefined).join(' · ') || '-' },
    { key: 'sekolah', header: 'Sekolah asal', cell: (s) => String(s.sekolah_asal || '-') },
    { key: 'daftar', header: 'Terdaftar', cell: (s) => formatTanggal(s.tanggal_daftar) },
    { key: 'status', header: 'Status', cell: (s) => <StatusBadge tone={aktif(s) ? 'success' : 'neutral'}>{String(s.status_siswa || '-')}</StatusBadge> },
  ];

  const aksi = bolehUbah
    ? (s: Siswa) => (
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="secondary" size="sm" onClick={() => bukaUbah(s)} aria-label={`Ubah ${s.nama_lengkap}`}>
            <Pencil className="h-4 w-4" aria-hidden="true" /> Ubah
          </Button>
          {aktif(s) ? (
            <Button variant="danger" size="sm" onClick={() => setNonaktif(s)} aria-label={`Nonaktifkan ${s.nama_lengkap}`}>
              <UserX className="h-4 w-4" aria-hidden="true" /> Nonaktifkan
            </Button>
          ) : (
            <Button variant="secondary" size="sm" onClick={() => setAktifkan(s)} aria-label={`Aktifkan kembali ${s.nama_lengkap}`}>
              <RotateCcw className="h-4 w-4" aria-hidden="true" /> Aktifkan
            </Button>
          )}
        </div>
      )
    : undefined;

  const formulir = (
    <>
      <Field label="Nama lengkap *">{(id) => <Input id={id} value={form.nama_lengkap} onChange={set('nama_lengkap')} maxLength={100} autoComplete="off" />}</Field>
      <div className="grid gap-4 min-[480px]:grid-cols-2">
        {edit ? (
          <Field label="Nomor induk" hint={form.nomor_induk ? `Dibuat otomatis (${artiNomorInduk(form.nomor_induk) || 'nomor lama'}); tidak dapat diubah.` : 'Belum ada. Admin sistem dapat mengisinya otomatis.'}>
            {(id, d) => <Input id={id} aria-describedby={d} value={form.nomor_induk || '-'} readOnly className="bg-background text-ink-muted" />}
          </Field>
        ) : (
          <div className="flex flex-col gap-1 rounded-input bg-primary/5 px-3.5 py-2.5 text-[13px]">
            <span className="font-semibold">Nomor induk dibuat otomatis</span>
            <span className="text-ink-muted">Tahun masuk + bulan masuk + nomor urut, mis. 202612001.</span>
          </div>
        )}
        <Field label="Jenis kelamin">
          {(id) => (
            <select id={id} value={form.jenis_kelamin} onChange={set('jenis_kelamin')} className="h-12 rounded-input border border-line-strong bg-surface px-3 text-[15px]">
              <option value="">-</option>
              <option value="L">Laki-laki (L)</option>
              <option value="P">Perempuan (P)</option>
            </select>
          )}
        </Field>
        <Field label="Tempat lahir">{(id) => <Input id={id} value={form.tempat_lahir} onChange={set('tempat_lahir')} />}</Field>
        <Field label="Tanggal lahir">{(id) => <Input id={id} type="date" value={form.tanggal_lahir} onChange={set('tanggal_lahir')} />}</Field>
        <Field label="Jenjang">
          {(id) => (
            <>
              <Input id={id} list="jenjang-opsi" value={form.jenjang} onChange={set('jenjang')} />
              <datalist id="jenjang-opsi">{JENJANG.map((j) => <option key={j} value={j} />)}</datalist>
            </>
          )}
        </Field>
        <Field label="Kelas (sekolah)">{(id) => <Input id={id} value={form.kelas} onChange={set('kelas')} inputMode="numeric" />}</Field>
      </div>
      <Field label="Sekolah asal">{(id) => <Input id={id} value={form.sekolah_asal} onChange={set('sekolah_asal')} />}</Field>
      <Field label="Alamat">{(id) => <Input id={id} value={form.alamat} onChange={set('alamat')} />}</Field>
      <Field label="Catatan">{(id) => <Input id={id} value={form.catatan} onChange={set('catatan')} />}</Field>
    </>
  );

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold">Data Siswa</h1>
          <p className="text-sm text-ink-muted">{q.data ? `${semua.filter(aktif).length} aktif dari ${semua.length} siswa terdaftar` : 'Memuat data siswa...'}</p>
        </div>
        {bolehTambah && (
          <Button onClick={bukaTambah}>
            <Plus className="h-4 w-4" aria-hidden="true" /> Tambah siswa
          </Button>
        )}
      </div>

      {notice && (
        <div role="status" className="flex items-start justify-between gap-3 rounded-input bg-success-bg px-3.5 py-3 text-[13px] text-success">
          <span>{notice}</span>
          <button className="font-semibold" onClick={() => setNotice('')}>Tutup</button>
        </div>
      )}

      <div className="flex flex-wrap gap-2.5">
        <SearchBar value={cari} onChange={(v) => { setCari(v); setPage(1); }} placeholder="Cari nama, nomor induk, sekolah..." label="Cari siswa" />
        <FilterSelect label="Status" value={status} onChange={(v) => { setStatus(v); setPage(1); }} options={[{ value: 'AKTIF', label: 'Aktif' }, { value: 'NONAKTIF', label: 'Nonaktif' }, { value: '', label: 'Semua' }]} />
        {jenjangAda.length > 0 && (
          <FilterSelect label="Jenjang" value={jenjang} onChange={(v) => { setJenjang(v); setPage(1); }} options={[{ value: '', label: 'Semua' }, ...jenjangAda.map((j) => ({ value: j, label: j }))]} />
        )}
      </div>

      {q.isLoading ? (
        <LoadingSkeleton rows={5} />
      ) : q.isError ? (
        <ErrorState message={errorMessage(q.error)} onRetry={() => void q.refetch()} />
      ) : semua.length === 0 ? (
        <EmptyState title="Belum ada data siswa" description="Tambahkan siswa pertama untuk mulai mengelola kelas, absensi, dan tagihan." action={bolehTambah ? <Button onClick={bukaTambah}><Plus className="h-4 w-4" aria-hidden="true" /> Tambah siswa</Button> : undefined} />
      ) : tersaring.length === 0 ? (
        <EmptyState title="Tidak ada siswa yang cocok" description="Ubah kata kunci atau saringan." />
      ) : (
        <>
          <DataTable
            rows={hal.items}
            columns={kolom}
            rowKey={(s) => s.siswa_id}
            actions={aksi}
            card={(s) => (
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="font-bold">{s.nama_lengkap}</div>
                  <div className="text-xs text-ink-muted">
                    {[s.nomor_induk, s.jenis_kelamin, [s.jenjang, s.kelas].filter(Boolean).join(' '), s.sekolah_asal].filter(Boolean).join(' · ') || '-'}
                  </div>
                </div>
                <StatusBadge tone={aktif(s) ? 'success' : 'neutral'}>{String(s.status_siswa || '-')}</StatusBadge>
              </div>
            )}
          />
          <Pagination page={hal.page} pageCount={hal.pageCount} total={tersaring.length} onPage={setPage} />
        </>
      )}

      <FormModal open={tambahBuka} title="Tambah siswa" description="Siswa baru otomatis berstatus AKTIF." onClose={() => setTambahBuka(false)} onSubmit={simpanTambah}>
        {formulir}
      </FormModal>
      <FormModal open={!!edit} title="Ubah data siswa" description={edit?.nomor_induk ? `Nomor induk ${edit.nomor_induk}` : undefined} onClose={() => setEdit(null)} onSubmit={simpanUbah}>
        {formulir}
      </FormModal>
      <ConfirmationDialog
        open={!!nonaktif}
        title="Nonaktifkan siswa?"
        message={<>Siswa <b>{nonaktif?.nama_lengkap}</b> akan berstatus NONAKTIF. Data tidak dihapus dan dapat diaktifkan kembali.</>}
        confirmLabel="Nonaktifkan"
        tone="danger"
        reasonLabel="Alasan (dicatat di catatan siswa)"
        reasonRequired
        onClose={() => setNonaktif(null)}
        onConfirm={async (alasan) => {
          if (!nonaktif) return;
          try {
            await studentCrud.deactivate(nonaktif.siswa_id, alasan);
          } catch (e) {
            throw new Error(errorMessage(e));
          }
          const nama = nonaktif.nama_lengkap;
          setNonaktif(null);
          await segarkan(`${nama} dinonaktifkan.`);
        }}
      />
      <ConfirmationDialog
        open={!!aktifkan}
        title="Aktifkan kembali siswa?"
        message={<>Status <b>{aktifkan?.nama_lengkap}</b> akan kembali AKTIF.</>}
        confirmLabel="Aktifkan"
        onClose={() => setAktifkan(null)}
        onConfirm={async () => {
          if (!aktifkan) return;
          try {
            await studentCrud.reactivate(aktifkan.siswa_id);
          } catch (e) {
            throw new Error(errorMessage(e));
          }
          const nama = aktifkan.nama_lengkap;
          setAktifkan(null);
          await segarkan(`${nama} aktif kembali.`);
        }}
      />
    </div>
  );
}
