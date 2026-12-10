import { useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { KeyRound, Pencil, Plus, UserX } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { Button, Field, Input, StatusBadge } from '@/components/ui';
import { ConfirmationDialog, FormModal } from '@/components/shared/Dialogs';
import { DataTable, Pagination, SearchBar, type Column } from '@/components/tables/ListTools';
import { EmptyState, ErrorState, LoadingSkeleton } from '@/components/shared/States';
import { akunPengajar, PENGAJAR_FIELDS, teacherCrud, type AkunPengajarBaru, type PengajarInput, type PengajarLengkap } from '@/services/teacherService';
import { AkunBaruDialog } from '@/components/shared/AkunBaruDialog';
import { classService } from '@/services/dashboardServices';
import { errorMessage } from '@/services/apiClient';
import { bagianTanggal } from '@/utils/dates';
import { formatTanggal } from '@/utils/format';
import { cocokCari, halaman, perubahan } from '@/utils/list';

type Form = Record<(typeof PENGAJAR_FIELDS)[number], string>;
const KOSONG: Form = { nama_lengkap: '', jenis_kelamin: '', no_whatsapp: '', email: '', alamat: '', keahlian_utama: '', tanggal_bergabung: '', catatan: '' };
const JK: Record<string, string> = { L: 'Laki-laki', P: 'Perempuan' };

const keForm = (g: PengajarLengkap): Form => {
  const f = { ...KOSONG };
  PENGAJAR_FIELDS.forEach((k) => {
    const v = g[k];
    f[k] = k === 'tanggal_bergabung' ? bagianTanggal(v) : v === null || v === undefined ? '' : String(v);
  });
  return f;
};
const normWa = (v: unknown) => String(v ?? '').replace(/[^0-9+]/g, '');

/**
 * Validasi tampilan, sejalan dengan pengajar.gs (nama wajib; email atau WhatsApp wajib).
 * `lain` = pengajar aktif lain: backend hanya mengecek duplikat saat TAMBAH, jadi saat UBAH dicek di sini.
 */
export function validasiPengajar(f: Form, lain: PengajarLengkap[] = []): string {
  if (!f.nama_lengkap.trim()) return 'Nama pengajar wajib diisi.';
  const email = f.email.trim().toLowerCase();
  const wa = f.no_whatsapp.trim();
  if (!email && !wa) return 'Isi email atau nomor WhatsApp (salah satu wajib).';
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return 'Format email tidak valid.';
  if (wa && !/^[0-9+\s-]{8,20}$/.test(wa)) return 'Nomor WhatsApp hanya angka (8–20 digit).';
  if (f.tanggal_bergabung && !/^\d{4}-\d{2}-\d{2}$/.test(f.tanggal_bergabung)) return 'Tanggal bergabung tidak valid.';
  const dobel = lain.find((g) => (email && String(g.email ?? '').trim().toLowerCase() === email) || (wa && normWa(g.no_whatsapp) === normWa(wa)));
  if (dobel) return `Email atau nomor WhatsApp sudah dipakai ${dobel.nama_lengkap}.`;
  return '';
}

export function dataPengajar(f: Form, mode: 'tambah' | 'ubah', awal?: Form): PengajarInput {
  const b: PengajarInput = {};
  PENGAJAR_FIELDS.forEach((k) => {
    let v = f[k].trim();
    if (k === 'email') v = v.toLowerCase();
    if (mode === 'ubah' || v !== '') b[k] = v;
  });
  return mode === 'ubah' && awal ? perubahan<PengajarInput>(awal, b) : b;
}

export function TeachersPage() {
  const { user, can } = useAuth();
  const uid = user?.user_id ?? 'anon';
  const qc = useQueryClient();
  const q = useQuery({ queryKey: [uid, 'teachers.list'], queryFn: teacherCrud.list });
  const kls = useQuery({ queryKey: [uid, 'classes.list'], queryFn: classService.list, enabled: can('KELAS') });
  const kelola = user?.role === 'ADMIN' || user?.role === 'SUPERADMIN';
  const bolehTambah = kelola && can('PENGAJAR', 'tambah');
  const bolehUbah = kelola && can('PENGAJAR', 'ubah');
  const bolehNonaktif = kelola && can('PENGAJAR', 'hapus');
  const bolehAkun = kelola && can('PENGAJAR', 'tambah');

  const [cari, setCari] = useState('');
  const [page, setPage] = useState(1);
  const [form, setForm] = useState<Form>(KOSONG);
  const [tambah, setTambah] = useState(false);
  const [edit, setEdit] = useState<PengajarLengkap | null>(null);
  const [nonaktif, setNonaktif] = useState<PengajarLengkap | null>(null);
  const [notice, setNotice] = useState('');
  const [akunUntuk, setAkunUntuk] = useState<PengajarLengkap | null>(null);
  const [akunBaru, setAkunBaru] = useState<{ akun: AkunPengajarBaru; nama: string } | null>(null);

  const kelasPer = useMemo(() => {
    const m = new Map<string, string[]>();
    (kls.data ?? []).filter((k) => String(k.status_kelas ?? 'AKTIF').toUpperCase() === 'AKTIF').forEach((k) => {
      const id = String(k.pengajar_id ?? '');
      if (id) m.set(id, [...(m.get(id) ?? []), k.nama_kelas]);
    });
    return m;
  }, [kls.data]);

  const semua = q.data ?? [];
  const tersaring = useMemo(
    () => semua.filter((g) => cocokCari(g, cari, ['nama_lengkap', 'email', 'no_whatsapp', 'kode_pengajar', 'keahlian_utama'])).sort((a, b) => String(a.nama_lengkap).localeCompare(String(b.nama_lengkap), 'id', { numeric: true, sensitivity: 'base' })),
    [semua, cari],
  );
  const hal = halaman(tersaring, page, 20);

  const segarkan = async (pesan: string) => {
    setNotice(pesan);
    await Promise.all([qc.invalidateQueries({ queryKey: [uid, 'teachers.list'] }), qc.invalidateQueries({ queryKey: [uid, 'dashboard.summary'] }), qc.invalidateQueries({ queryKey: [uid, 'tq.dashboard'] })]);
  };
  const set = (k: keyof Form) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [k]: e.target.value }));

  async function simpanTambah() {
    const v = validasiPengajar(form, semua);
    if (v) throw new Error(v);
    try {
      const r = await teacherCrud.create(dataPengajar(form, 'tambah'));
      setTambah(false);
      await segarkan(`Pengajar ${form.nama_lengkap.trim()} ditambahkan${r.kode_pengajar ? ` (kode ${r.kode_pengajar})` : ''}.`);
    } catch (e) {
      throw new Error(errorMessage(e));
    }
  }
  async function simpanUbah() {
    if (!edit) return;
    const v = validasiPengajar(form, semua.filter((g) => g.pengajar_id !== edit.pengajar_id));
    if (v) throw new Error(v);
    const data = dataPengajar(form, 'ubah', keForm(edit));
    if (!Object.keys(data).length) return setEdit(null);
    try {
      await teacherCrud.update(edit.pengajar_id, data);
      setEdit(null);
      await segarkan(`Data ${form.nama_lengkap.trim()} diperbarui.`);
    } catch (e) {
      throw new Error(errorMessage(e));
    }
  }

  const KelasList = ({ id }: { id: string }) => {
    if (!can('KELAS')) return <span className="text-xs text-ink-muted">-</span>;
    if (kls.isLoading) return <span className="text-xs text-ink-muted">memuat...</span>;
    const n = kelasPer.get(id);
    return n?.length ? <span className="text-[13px]">{n.join(', ')}</span> : <span className="text-xs font-semibold text-warning">Belum mengampu kelas</span>;
  };
  const akun = (g: PengajarLengkap) => <StatusBadge tone={g.login_user_id ? 'success' : 'neutral'}>{g.login_user_id ? 'Terhubung' : 'Belum'}</StatusBadge>;

  const kolom: Column<PengajarLengkap>[] = [
    { key: 'nama', header: 'Nama', cell: (g) => <div><div className="font-semibold">{g.nama_lengkap}</div><div className="text-xs text-ink-muted">{g.kode_pengajar || g.pengajar_id}</div></div> },
    { key: 'kontak', header: 'Kontak', cell: (g) => <div className="text-[13px]"><div>{g.no_whatsapp || '-'}</div><div className="text-ink-muted">{g.email || '-'}</div></div> },
    { key: 'keahlian', header: 'Keahlian', cell: (g) => <span className="text-[13px]">{g.keahlian_utama || '-'}</span> },
    { key: 'pendidikan', header: 'Pendidikan', cell: (g) => { const x = g as unknown as Record<string, string>; return <span className="text-[13px]">{x.pendidikan_terakhir ? `${x.pendidikan_terakhir}${x.jurusan_pendidikan ? ' ' + x.jurusan_pendidikan : ''}` : '-'}{x.institusi_pendidikan ? <span className="block text-xs text-ink-muted">{x.institusi_pendidikan}</span> : null}</span>; } },
    { key: 'kelas', header: 'Kelas diampu', cell: (g) => <KelasList id={g.pengajar_id} /> },
    { key: 'gabung', header: 'Bergabung', cell: (g) => <span className="text-[13px]">{g.tanggal_bergabung ? formatTanggal(g.tanggal_bergabung) : '-'}</span> },
    { key: 'akun', header: 'Akun login', cell: akun },
  ];

  const aksi = bolehUbah || bolehNonaktif || bolehAkun
    ? (g: PengajarLengkap) => (
        <div className="flex flex-wrap justify-end gap-2">
          {bolehUbah && (
            <Button variant="secondary" size="sm" onClick={() => { setForm(keForm(g)); setEdit(g); }} aria-label={`Ubah ${g.nama_lengkap}`}>
              <Pencil className="h-4 w-4" aria-hidden="true" /> Ubah
            </Button>
          )}
          {bolehAkun && !g.login_user_id && (
            <Button variant="secondary" size="sm" onClick={() => setAkunUntuk(g)} aria-label={`Buat akun login ${g.nama_lengkap}`}>
              <KeyRound className="h-4 w-4" aria-hidden="true" /> Buat akun
            </Button>
          )}
          {bolehNonaktif && (
            <Button variant="danger" size="sm" onClick={() => setNonaktif(g)} aria-label={`Nonaktifkan ${g.nama_lengkap}`}>
              <UserX className="h-4 w-4" aria-hidden="true" /> Nonaktifkan
            </Button>
          )}
        </div>
      )
    : undefined;

  const formulir = (
    <>
      <Field label="Nama lengkap *">{(id) => <Input id={id} value={form.nama_lengkap} onChange={set('nama_lengkap')} maxLength={100} autoComplete="off" />}</Field>
      <div className="grid gap-4 min-[480px]:grid-cols-2">
        <Field label="Nomor WhatsApp" hint="Isi WhatsApp atau email.">{(id, d) => <Input id={id} aria-describedby={d} type="tel" value={form.no_whatsapp} onChange={set('no_whatsapp')} />}</Field>
        <Field label="Email" hint="Tidak boleh sama dengan pengajar lain.">{(id, d) => <Input id={id} aria-describedby={d} type="email" value={form.email} onChange={set('email')} />}</Field>
        <Field label="Jenis kelamin">
          {(id) => (
            <select id={id} value={form.jenis_kelamin} onChange={set('jenis_kelamin')} className="h-12 rounded-input border border-line-strong bg-surface px-3 text-[15px]">
              <option value="">-</option>
              <option value="L">Laki-laki</option>
              <option value="P">Perempuan</option>
            </select>
          )}
        </Field>
        <Field label="Tanggal bergabung" hint="Kosongkan = hari ini (saat tambah).">{(id, d) => <Input id={id} aria-describedby={d} type="date" value={form.tanggal_bergabung} onChange={set('tanggal_bergabung')} />}</Field>
      </div>
      <Field label="Keahlian utama" hint="Mis. Matematika SD, Tahsin, Bahasa Inggris.">{(id, d) => <Input id={id} aria-describedby={d} value={form.keahlian_utama} onChange={set('keahlian_utama')} maxLength={100} />}</Field>
      <Field label="Alamat">{(id) => <Input id={id} value={form.alamat} onChange={set('alamat')} />}</Field>
      <Field label="Catatan">{(id) => <Input id={id} value={form.catatan} onChange={set('catatan')} />}</Field>
    </>
  );

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold">Data Pengajar</h1>
          <p className="text-sm text-ink-muted">{q.data ? `${semua.length} pengajar aktif` : 'Memuat data...'}</p>
        </div>
        {bolehTambah && <Button onClick={() => { setForm(KOSONG); setTambah(true); }}><Plus className="h-4 w-4" aria-hidden="true" /> Tambah pengajar</Button>}
      </div>
      {notice && (
        <div role="status" className="flex items-start justify-between gap-3 rounded-input bg-success-bg px-3.5 py-3 text-[13px] text-success">
          <span>{notice}</span>
          <button className="font-semibold" onClick={() => setNotice('')}>Tutup</button>
        </div>
      )}
      <SearchBar value={cari} onChange={(v) => { setCari(v); setPage(1); }} placeholder="Cari nama, kontak, keahlian, kode..." label="Cari pengajar" />
      {q.isLoading ? (
        <LoadingSkeleton rows={5} />
      ) : q.isError ? (
        <ErrorState message={errorMessage(q.error)} onRetry={() => void q.refetch()} />
      ) : semua.length === 0 ? (
        <EmptyState title="Belum ada data pengajar" description="Tambahkan pengajar, lalu tetapkan kelas yang diampunya di menu Kelas." />
      ) : tersaring.length === 0 ? (
        <EmptyState title="Tidak ada yang cocok" description="Ubah kata kunci pencarian." />
      ) : (
        <>
          <DataTable
            rows={hal.items}
            columns={kolom}
            rowKey={(g) => g.pengajar_id}
            actions={aksi}
            card={(g) => (
              <div className="flex flex-col gap-1.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="font-bold">{g.nama_lengkap}</div>
                  {akun(g)}
                </div>
                <div className="text-xs text-ink-muted">{[g.keahlian_utama, JK[String(g.jenis_kelamin)] , g.no_whatsapp, g.email].filter(Boolean).join(' · ') || '-'}</div>
                <KelasList id={g.pengajar_id} />
              </div>
            )}
          />
          <Pagination page={hal.page} pageCount={hal.pageCount} total={tersaring.length} onPage={setPage} />
        </>
      )}
      <p className="text-xs text-ink-muted">Daftar ini hanya menampilkan pengajar AKTIF (aturan backend). Akun login pengajar bisa dibuat lewat tombol "Buat akun"; pengajar hanya melihat kelas yang diampunya.</p>

      <AkunBaruDialog akun={akunBaru?.akun ?? null} nama={akunBaru?.nama ?? ''} jenis="PENGAJAR" onClose={() => setAkunBaru(null)} />
      <ConfirmationDialog
        open={!!akunUntuk}
        title="Buat akun login?"
        message={<>Akun untuk <b>{akunUntuk?.nama_lengkap}</b> akan dibuat dengan username <b>{String(akunUntuk?.kode_pengajar || '').toLowerCase() || 'dari kode pengajar'}</b>{akunUntuk?.email ? <> (email <b>{akunUntuk.email}</b> juga bisa dipakai login)</> : ''}. Password awal tampil sekali setelah ini dan wajib diganti saat login pertama.{akunUntuk && !kelasPer.get(akunUntuk.pengajar_id)?.length ? <><br /><br />Pengajar ini belum mengampu kelas, jadi belum ada data siswa yang tampil sampai ia ditetapkan sebagai pengajar kelas.</> : null}</>}
        confirmLabel="Buat akun"
        onClose={() => setAkunUntuk(null)}
        onConfirm={async () => {
          if (!akunUntuk) return;
          let akun: AkunPengajarBaru;
          try {
            akun = await akunPengajar.create(akunUntuk.pengajar_id);
          } catch (e) {
            throw new Error(errorMessage(e));
          }
          const nama = akunUntuk.nama_lengkap;
          setAkunUntuk(null);
          setAkunBaru({ akun, nama });
          await segarkan(`Akun login ${nama} dibuat (username ${akun.username}).`);
        }}
      />
      <FormModal open={tambah} title="Tambah pengajar" onClose={() => setTambah(false)} onSubmit={simpanTambah}>{formulir}</FormModal>
      <FormModal open={!!edit} title="Ubah data pengajar" description={edit?.kode_pengajar ? `Kode ${edit.kode_pengajar}` : undefined} onClose={() => setEdit(null)} onSubmit={simpanUbah}>{formulir}</FormModal>
      <ConfirmationDialog
        open={!!nonaktif}
        title="Nonaktifkan pengajar?"
        message={
          <>
            <b>{nonaktif?.nama_lengkap}</b> akan NONAKTIF dan hilang dari daftar. Alasan dicatat di kolom catatan. Saat ini belum ada cara mengaktifkan kembali dari aplikasi.
            {nonaktif && kelasPer.get(nonaktif.pengajar_id)?.length ? <><br /><br />Ia masih tercatat mengampu: <b>{kelasPer.get(nonaktif.pengajar_id)!.join(', ')}</b>. Ganti pengajar kelas tersebut di menu Kelas.</> : null}
          </>
        }
        confirmLabel="Nonaktifkan"
        tone="danger"
        reasonLabel="Alasan"
        reasonRequired
        onClose={() => setNonaktif(null)}
        onConfirm={async (alasan) => {
          if (!nonaktif) return;
          try {
            await teacherCrud.deactivate(nonaktif.pengajar_id, alasan);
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
