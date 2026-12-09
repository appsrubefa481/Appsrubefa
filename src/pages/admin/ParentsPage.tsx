import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { KeyRound, Link2, Pencil, Plus, UserX } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { Button, Field, Input, StatusBadge } from '@/components/ui';
import { ConfirmationDialog, FormModal } from '@/components/shared/Dialogs';
import { DataTable, Pagination, SearchBar, type Column } from '@/components/tables/ListTools';
import { EmptyState, ErrorState, LoadingSkeleton } from '@/components/shared/States';
import { akunOrtu, ORTU_FIELDS, parentCrud, relasiOrtuCrud, type AkunBaru, type OrangTua, type OrtuInput } from '@/services/parentService';
import { AkunBaruDialog } from '@/components/shared/AkunBaruDialog';
import { studentCrud } from '@/services/studentService';
import { errorMessage } from '@/services/apiClient';
import { cocokCari, halaman, perubahan } from '@/utils/list';

export const HUBUNGAN = ['AYAH', 'IBU', 'WALI', 'KAKEK', 'NENEK', 'LAINNYA'];
type Form = Record<(typeof ORTU_FIELDS)[number], string>;
const KOSONG: Form = { nama_lengkap: '', hubungan: '', no_whatsapp: '', email: '', alamat: '', catatan: '' };

const keForm = (o: OrangTua): Form => {
  const f = { ...KOSONG };
  ORTU_FIELDS.forEach((k) => (f[k] = o[k] === null || o[k] === undefined ? '' : String(o[k])));
  return f;
};

/** Validasi tampilan, sejalan dengan orangtua.gs (nama wajib; email atau WhatsApp wajib). */
export function validasiOrtu(f: Form): string {
  if (!f.nama_lengkap.trim()) return 'Nama orang tua wajib diisi.';
  if (!f.email.trim() && !f.no_whatsapp.trim()) return 'Isi email atau nomor WhatsApp (salah satu wajib).';
  if (f.email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.email.trim())) return 'Format email tidak valid.';
  if (f.no_whatsapp.trim() && !/^[0-9+\s-]{8,20}$/.test(f.no_whatsapp.trim())) return 'Nomor WhatsApp hanya angka (8–20 digit).';
  return '';
}

export function dataOrtu(f: Form, mode: 'tambah' | 'ubah', awal?: Form): OrtuInput {
  const b: OrtuInput = {};
  ORTU_FIELDS.forEach((k) => {
    let v = f[k].trim();
    if (k === 'email') v = v.toLowerCase();
    if (mode === 'ubah' || v !== '') b[k] = v;
  });
  return mode === 'ubah' && awal ? perubahan<OrtuInput>(awal, b) : b;
}

export function ParentsPage() {
  const { user, can } = useAuth();
  const uid = user?.user_id ?? 'anon';
  const qc = useQueryClient();
  const q = useQuery({ queryKey: [uid, 'parents.list'], queryFn: parentCrud.list });
  const rel = useQuery({ queryKey: [uid, 'student_parent.list'], queryFn: relasiOrtuCrud.list, enabled: can('RELASI_SISWA_ORANG_TUA') });
  const sis = useQuery({ queryKey: [uid, 'students.list'], queryFn: studentCrud.list, enabled: can('SISWA') });
  const kelola = user?.role === 'ADMIN' || user?.role === 'SUPERADMIN';
  const bolehTambah = kelola && can('ORANG_TUA', 'tambah');
  const bolehUbah = kelola && can('ORANG_TUA', 'ubah');
  const bolehNonaktif = kelola && can('ORANG_TUA', 'hapus');
  const bolehAkun = kelola && can('ORANG_TUA', 'tambah');

  const [cari, setCari] = useState('');
  const [page, setPage] = useState(1);
  const [form, setForm] = useState<Form>(KOSONG);
  const [tambah, setTambah] = useState(false);
  const [edit, setEdit] = useState<OrangTua | null>(null);
  const [nonaktif, setNonaktif] = useState<OrangTua | null>(null);
  const [notice, setNotice] = useState('');
  const [akunUntuk, setAkunUntuk] = useState<OrangTua | null>(null);
  const [akunBaru, setAkunBaru] = useState<{ akun: AkunBaru; nama: string } | null>(null);

  const namaSiswa = useMemo(() => new Map((sis.data ?? []).map((s) => [s.siswa_id, s.nama_lengkap])), [sis.data]);
  const anakPer = useMemo(() => {
    const m = new Map<string, string[]>();
    (rel.data ?? []).forEach((r) => m.set(r.orang_tua_id, [...(m.get(r.orang_tua_id) ?? []), namaSiswa.get(r.siswa_id) ?? r.siswa_id]));
    return m;
  }, [rel.data, namaSiswa]);

  const semua = q.data ?? [];
  const tersaring = useMemo(
    () => semua.filter((o) => cocokCari(o, cari, ['nama_lengkap', 'email', 'no_whatsapp', 'kode_orang_tua'])).sort((a, b) => String(a.nama_lengkap).localeCompare(String(b.nama_lengkap), 'id', { numeric: true, sensitivity: 'base' })),
    [semua, cari],
  );
  const hal = halaman(tersaring, page, 20);

  const segarkan = async (pesan: string) => {
    setNotice(pesan);
    await Promise.all([qc.invalidateQueries({ queryKey: [uid, 'parents.list'] }), qc.invalidateQueries({ queryKey: [uid, 'student_parent.list'] })]);
  };
  const set = (k: keyof Form) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [k]: e.target.value }));

  async function simpanTambah() {
    const v = validasiOrtu(form);
    if (v) throw new Error(v);
    try {
      const r = await parentCrud.create(dataOrtu(form, 'tambah'));
      setTambah(false);
      await segarkan(`Orang tua ${form.nama_lengkap.trim()} ditambahkan${r.kode_orang_tua ? ` (kode ${r.kode_orang_tua})` : ''}. Hubungkan dengan anaknya lewat tombol "Anak".`);
    } catch (e) {
      throw new Error(errorMessage(e));
    }
  }
  async function simpanUbah() {
    if (!edit) return;
    const v = validasiOrtu(form);
    if (v) throw new Error(v);
    const data = dataOrtu(form, 'ubah', keForm(edit));
    if (!Object.keys(data).length) return setEdit(null);
    try {
      await parentCrud.update(edit.orang_tua_id, data);
      setEdit(null);
      await segarkan(`Data ${form.nama_lengkap.trim()} diperbarui.`);
    } catch (e) {
      throw new Error(errorMessage(e));
    }
  }

  const kolom: Column<OrangTua>[] = [
    { key: 'nama', header: 'Nama', cell: (o) => <div><div className="font-semibold">{o.nama_lengkap}</div><div className="text-xs text-ink-muted">{o.kode_orang_tua || o.orang_tua_id}</div></div> },
    { key: 'kontak', header: 'Kontak', cell: (o) => <div className="text-[13px]"><div>{o.no_whatsapp || '-'}</div><div className="text-ink-muted">{o.email || '-'}</div></div> },
    { key: 'hubungan', header: 'Hubungan', cell: (o) => String(o.hubungan || '-') },
    { key: 'anak', header: 'Anak terhubung', cell: (o) => <AnakList nama={anakPer.get(o.orang_tua_id)} loading={rel.isLoading} /> },
    { key: 'akun', header: 'Akun login', cell: (o) => <StatusBadge tone={o.login_user_id ? 'success' : 'neutral'}>{o.login_user_id ? 'Terhubung' : 'Belum'}</StatusBadge> },
  ];

  const aksi = (o: OrangTua) => (
    <div className="flex flex-wrap justify-end gap-2">
      {can('RELASI_SISWA_ORANG_TUA') && (
        <Link to={`/data/relasi-orang-tua?orang_tua=${encodeURIComponent(o.orang_tua_id)}`} className="inline-flex h-9 items-center gap-2 rounded-button border border-[#D9D4F5] bg-surface px-3 text-[13px] font-semibold text-primary hover:bg-lavender">
          <Link2 className="h-4 w-4" aria-hidden="true" /> Anak
        </Link>
      )}
      {bolehUbah && (
        <Button variant="secondary" size="sm" onClick={() => { setForm(keForm(o)); setEdit(o); }} aria-label={`Ubah ${o.nama_lengkap}`}>
          <Pencil className="h-4 w-4" aria-hidden="true" /> Ubah
        </Button>
      )}
      {bolehAkun && !o.login_user_id && (
        <Button variant="secondary" size="sm" onClick={() => setAkunUntuk(o)} aria-label={`Buat akun login ${o.nama_lengkap}`}>
          <KeyRound className="h-4 w-4" aria-hidden="true" /> Buat akun
        </Button>
      )}
      {bolehNonaktif && (
        <Button variant="danger" size="sm" onClick={() => setNonaktif(o)} aria-label={`Nonaktifkan ${o.nama_lengkap}`}>
          <UserX className="h-4 w-4" aria-hidden="true" /> Nonaktifkan
        </Button>
      )}
    </div>
  );

  const formulir = (
    <>
      <Field label="Nama lengkap *">{(id) => <Input id={id} value={form.nama_lengkap} onChange={set('nama_lengkap')} maxLength={100} autoComplete="off" />}</Field>
      <div className="grid gap-4 min-[480px]:grid-cols-2">
        <Field label="Nomor WhatsApp" hint="Isi WhatsApp atau email.">{(id, d) => <Input id={id} aria-describedby={d} type="tel" value={form.no_whatsapp} onChange={set('no_whatsapp')} />}</Field>
        <Field label="Email" hint="Harus unik bila diisi.">{(id, d) => <Input id={id} aria-describedby={d} type="email" value={form.email} onChange={set('email')} />}</Field>
        <Field label="Hubungan">
          {(id) => (
            <select id={id} value={form.hubungan} onChange={set('hubungan')} className="h-12 rounded-input border border-line-strong bg-surface px-3 text-[15px]">
              <option value="">-</option>
              {HUBUNGAN.map((h) => <option key={h} value={h}>{h}</option>)}
            </select>
          )}
        </Field>
      </div>
      <Field label="Alamat">{(id) => <Input id={id} value={form.alamat} onChange={set('alamat')} />}</Field>
      <Field label="Catatan">{(id) => <Input id={id} value={form.catatan} onChange={set('catatan')} />}</Field>
    </>
  );

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold">Data Orang Tua</h1>
          <p className="text-sm text-ink-muted">{q.data ? `${semua.length} orang tua aktif` : 'Memuat data...'}</p>
        </div>
        {bolehTambah && <Button onClick={() => { setForm(KOSONG); setTambah(true); }}><Plus className="h-4 w-4" aria-hidden="true" /> Tambah orang tua</Button>}
      </div>
      {notice && (
        <div role="status" className="flex items-start justify-between gap-3 rounded-input bg-success-bg px-3.5 py-3 text-[13px] text-success">
          <span>{notice}</span>
          <button className="font-semibold" onClick={() => setNotice('')}>Tutup</button>
        </div>
      )}
      <SearchBar value={cari} onChange={(v) => { setCari(v); setPage(1); }} placeholder="Cari nama, email, WhatsApp, kode..." label="Cari orang tua" />
      {q.isLoading ? (
        <LoadingSkeleton rows={5} />
      ) : q.isError ? (
        <ErrorState message={errorMessage(q.error)} onRetry={() => void q.refetch()} />
      ) : semua.length === 0 ? (
        <EmptyState title="Belum ada data orang tua" description="Tambahkan orang tua, lalu hubungkan dengan anaknya agar portal orang tua menampilkan data anak." />
      ) : tersaring.length === 0 ? (
        <EmptyState title="Tidak ada yang cocok" description="Ubah kata kunci pencarian." />
      ) : (
        <>
          <DataTable
            rows={hal.items}
            columns={kolom}
            rowKey={(o) => o.orang_tua_id}
            actions={aksi}
            card={(o) => (
              <div className="flex flex-col gap-1.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="font-bold">{o.nama_lengkap}</div>
                  <StatusBadge tone={o.login_user_id ? 'success' : 'neutral'}>{o.login_user_id ? 'Akun terhubung' : 'Belum ada akun'}</StatusBadge>
                </div>
                <div className="text-xs text-ink-muted">{[o.hubungan, o.no_whatsapp, o.email].filter(Boolean).join(' · ') || '-'}</div>
                <AnakList nama={anakPer.get(o.orang_tua_id)} loading={rel.isLoading} />
              </div>
            )}
          />
          <Pagination page={hal.page} pageCount={hal.pageCount} total={tersaring.length} onPage={setPage} />
        </>
      )}
      <p className="text-xs text-ink-muted">Daftar ini hanya menampilkan orang tua AKTIF (aturan backend). Akun login orang tua bisa dibuat langsung saat menghubungkan anak, atau lewat tombol "Buat akun".</p>

      <AkunBaruDialog akun={akunBaru?.akun ?? null} nama={akunBaru?.nama ?? ''} onClose={() => setAkunBaru(null)} />
      <ConfirmationDialog
        open={!!akunUntuk}
        title="Buat akun login?"
        message={<>Akun portal untuk <b>{akunUntuk?.nama_lengkap}</b> akan dibuat dengan username <b>{String(akunUntuk?.kode_orang_tua || '').toLowerCase() || 'dari kode orang tua'}</b>{akunUntuk?.email ? <> (email <b>{akunUntuk.email}</b> juga bisa dipakai login)</> : ''}. Password awal tampil sekali setelah ini dan wajib diganti saat login pertama.{anakPer.get(akunUntuk?.orang_tua_id ?? '')?.length ? '' : <><br /><br />Orang tua ini belum terhubung dengan anak, jadi portalnya masih kosong sampai Anda menghubungkannya.</>}</>}
        confirmLabel="Buat akun"
        onClose={() => setAkunUntuk(null)}
        onConfirm={async () => {
          if (!akunUntuk) return;
          let akun: AkunBaru;
          try {
            akun = await akunOrtu.create(akunUntuk.orang_tua_id);
          } catch (e) {
            throw new Error(errorMessage(e));
          }
          const nama = akunUntuk.nama_lengkap;
          setAkunUntuk(null);
          setAkunBaru({ akun, nama });
          await segarkan(`Akun login ${nama} dibuat (username ${akun.username}).`);
        }}
      />
      <FormModal open={tambah} title="Tambah orang tua" onClose={() => setTambah(false)} onSubmit={simpanTambah}>{formulir}</FormModal>
      <FormModal open={!!edit} title="Ubah data orang tua" description={edit?.kode_orang_tua ? `Kode ${edit.kode_orang_tua}` : undefined} onClose={() => setEdit(null)} onSubmit={simpanUbah}>{formulir}</FormModal>
      <ConfirmationDialog
        open={!!nonaktif}
        title="Nonaktifkan orang tua?"
        message={<>Akun <b>{nonaktif?.nama_lengkap}</b> akan NONAKTIF dan hilang dari daftar. Saat ini belum ada cara mengaktifkan kembali dari aplikasi.</>}
        confirmLabel="Nonaktifkan"
        tone="danger"
        reasonLabel="Alasan"
        reasonRequired
        onClose={() => setNonaktif(null)}
        onConfirm={async (alasan) => {
          if (!nonaktif) return;
          try {
            await parentCrud.deactivate(nonaktif.orang_tua_id, alasan);
          } catch (e) {
            throw new Error(errorMessage(e));
          }
          const n = nonaktif.nama_lengkap;
          setNonaktif(null);
          await segarkan(`${n} dinonaktifkan.`);
        }}
      />
    </div>
  );
}

function AnakList({ nama, loading }: { nama?: string[]; loading: boolean }) {
  if (loading) return <span className="text-xs text-ink-muted">memuat...</span>;
  if (!nama?.length) return <span className="text-xs font-semibold text-warning">Belum terhubung</span>;
  return <span className="text-[13px]">{nama.join(', ')}</span>;
}
