import { useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { BadgeCheck, Ban, KeyRound, LogOut } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { Button, Field, Input, StatusBadge } from '@/components/ui';
import { ConfirmationDialog, FormModal } from '@/components/shared/Dialogs';
import { DataTable, FilterSelect, Pagination, SearchBar, type Column } from '@/components/tables/ListTools';
import { EmptyState, ErrorState, LoadingSkeleton } from '@/components/shared/States';
import { AkunBaruDialog } from '@/components/shared/AkunBaruDialog';
import { ApiError, call, errorMessage } from '@/services/apiClient';
import { studentCrud } from '@/services/studentService';
import { parentCrud, type DataAkun } from '@/services/parentService';
import { teacherCrud } from '@/services/teacherService';
import { formatTanggal } from '@/utils/format';
import { cocokCari, halaman } from '@/utils/list';
import { cn } from '@/lib/cn';

/**
 * Pendaftaran & Akun – khusus SUPERADMIN (PasswordAuth.gs authAdmin_ + Batch 19 auth.users.list).
 *  auth.registrations.list { status: MENUNGGU|DISETUJUI|DITOLAK|SEMUA } → { items }
 *  auth.registrations.approve { id, role, terkait_id? } → { user_id, username, email, password_awal } (password tampil sekali)
 *  auth.registrations.reject { id, alasan (≥5) }
 *  auth.users.list { filters } (Batch 19) · auth.users.reset_password { user_id } · auth.users.force_logout { user_id }
 */
const label = (s: unknown) => String(s ?? '-').replace(/_/g, ' ');
export const ROLE_SETUJU = ['ADMIN', 'ADMIN_KEUANGAN', 'PENGAJAR', 'ORANG_TUA', 'SISWA'] as const;
const ROLE_SEMUA = ['SUPERADMIN', ...ROLE_SETUJU];
const sel = 'h-12 w-full rounded-input border border-line-strong bg-surface px-3 text-[15px]';
type Daftar = { pendaftaran_id: string; tanggal_daftar?: unknown; nama_lengkap: string; email?: string; username?: string; no_whatsapp?: string; role_diminta?: string; keterangan?: string; status_pendaftaran?: string; alasan_tolak?: string; user_id_dibuat?: string; tanggal_putus?: unknown };
type Pengguna = { user_id: string; nama_lengkap: string; email: string; username: string; no_whatsapp?: string; role: string; terkait_id: string; status_akun: string; wajib_ganti_password: boolean; terkunci: boolean; login_terakhir: string };
const ST_TONE: Record<string, 'warning' | 'success' | 'danger' | 'neutral'> = { MENUNGGU: 'warning', DISETUJUI: 'success', DITOLAK: 'danger' };

/** Aturan terkait_id (sejalan pwValidasiTerkait_): SISWA wajib; ORANG_TUA/PENGAJAR opsional; role lain harus kosong. */
export function validasiSetuju(role: string, terkait: string): string {
  if (!(ROLE_SETUJU as readonly string[]).includes(role)) return 'Pilih role yang disetujui.';
  if (role === 'SISWA' && !terkait) return 'Akun siswa wajib dihubungkan ke data siswa.';
  if (!['SISWA', 'ORANG_TUA', 'PENGAJAR'].includes(role) && terkait) return `Role ${label(role)} tidak dihubungkan ke data induk.`;
  return '';
}

export function AccountAdminPage() {
  const { user } = useAuth();
  const [tab, setTab] = useState<'daftar' | 'akun'>('daftar');
  if (user?.role !== 'SUPERADMIN') return <EmptyState title="Khusus Superadmin" description="Pengelolaan pendaftaran dan akun hanya untuk SUPERADMIN." />;
  return (
    <div className="flex flex-col gap-5">
      <div><h1 className="text-2xl font-extrabold">Pendaftaran & Akun</h1><p className="text-sm text-ink-muted">Setujui pendaftaran akun baru, reset password, dan keluarkan sesi</p></div>
      <div role="tablist" aria-label="Bagian" className="flex gap-2">
        {([['daftar', 'Pendaftaran'], ['akun', 'Akun pengguna']] as const).map(([k, l]) => (
          <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)} className={cn('h-10 rounded-full px-4 text-[13px] font-bold', tab === k ? 'bg-primary text-white' : 'border border-line-strong bg-surface')}>{l}</button>
        ))}
      </div>
      {tab === 'daftar' ? <Pendaftaran /> : <AkunPengguna />}
    </div>
  );
}

function Pendaftaran() {
  const { user } = useAuth();
  const uid = user?.user_id ?? 'anon';
  const qc = useQueryClient();
  const [status, setStatus] = useState('MENUNGGU');
  const q = useQuery({ queryKey: [uid, 'auth.registrations.list', status], queryFn: async () => { const d = await call<{ items: Daftar[] }>('auth.registrations.list', { status }); return [...(d?.items ?? [])].reverse(); } });
  const [setuju, setSetuju] = useState<Daftar | null>(null);
  const [tolak, setTolak] = useState<Daftar | null>(null);
  const [role, setRole] = useState('');
  const [terkait, setTerkait] = useState('');
  const [akun, setAkun] = useState<{ data: DataAkun; nama: string } | null>(null);
  const [notice, setNotice] = useState('');
  const butuhInduk = role === 'SISWA' || role === 'ORANG_TUA' || role === 'PENGAJAR';
  const induk = useQuery({
    queryKey: [uid, 'induk', role],
    queryFn: async () => role === 'SISWA' ? (await studentCrud.list()).map((s) => ({ id: s.siswa_id, nama: `${s.nama_lengkap}${s.nomor_induk ? ` · ${s.nomor_induk}` : ''}` }))
      : role === 'ORANG_TUA' ? (await parentCrud.list()).map((o) => ({ id: o.orang_tua_id, nama: `${o.nama_lengkap}${o.no_whatsapp ? ` · ${o.no_whatsapp}` : ''}` }))
      : ((await teacherCrud.list()) as { pengajar_id: string; nama_lengkap: string }[]).map((g) => ({ id: g.pengajar_id, nama: g.nama_lengkap })),
    enabled: !!setuju && butuhInduk, retry: false,
  });
  const segarkan = async (p: string) => { setNotice(p); await qc.invalidateQueries({ queryKey: [uid, 'auth.registrations.list'] }); await qc.invalidateQueries({ queryKey: [uid, 'auth.users.list'] }); };
  const rows = q.data ?? [];
  const kolom: Column<Daftar>[] = [
    { key: 'nama', header: 'Pendaftar', cell: (d) => <div><div className="font-semibold">{d.nama_lengkap}</div><div className="text-xs text-ink-muted">{[d.username, d.email, d.no_whatsapp].filter(Boolean).join(' · ')}</div></div> },
    { key: 'role', header: 'Role diminta', cell: (d) => <span className="text-[13px]">{label(d.role_diminta)}</span> },
    { key: 'tgl', header: 'Tanggal', cell: (d) => <span className="text-[13px]">{formatTanggal(d.tanggal_daftar)}</span> },
    { key: 'ket', header: 'Keterangan', cell: (d) => <span className="text-[13px]">{d.keterangan || (d.alasan_tolak ? `Ditolak: ${d.alasan_tolak}` : '-')}</span> },
    { key: 'st', header: 'Status', cell: (d) => <StatusBadge tone={ST_TONE[String(d.status_pendaftaran)] ?? 'neutral'}>{label(d.status_pendaftaran)}</StatusBadge> },
  ];
  return (
    <div className="flex flex-col gap-4">
      {notice && <div role="status" className="flex items-start justify-between gap-3 rounded-input bg-success-bg px-3.5 py-3 text-[13px] text-success"><span>{notice}</span><button className="font-semibold" onClick={() => setNotice('')}>Tutup</button></div>}
      <FilterSelect label="Status" value={status} onChange={setStatus} options={[{ value: 'MENUNGGU', label: 'Menunggu' }, { value: 'DISETUJUI', label: 'Disetujui' }, { value: 'DITOLAK', label: 'Ditolak' }, { value: 'SEMUA', label: 'Semua' }]} />
      {q.isLoading ? <LoadingSkeleton rows={4} /> : q.isError ? <ErrorState message={errorMessage(q.error)} onRetry={() => void q.refetch()} /> : !rows.length ? <EmptyState title="Tidak ada pendaftaran" description={status === 'MENUNGGU' ? 'Belum ada pendaftaran yang menunggu persetujuan.' : 'Ubah saringan status.'} /> : (
        <DataTable rows={rows} columns={kolom} rowKey={(d) => d.pendaftaran_id}
          actions={(d) => d.status_pendaftaran === 'MENUNGGU' ? (
            <div className="flex flex-wrap justify-end gap-2">
              <Button size="sm" onClick={() => { setRole(String(d.role_diminta || '').toUpperCase()); setTerkait(''); setSetuju(d); }} aria-label={`Setujui ${d.nama_lengkap}`}><BadgeCheck className="h-4 w-4" aria-hidden="true" /> Setujui</Button>
              <Button variant="danger" size="sm" onClick={() => setTolak(d)} aria-label={`Tolak ${d.nama_lengkap}`}><Ban className="h-4 w-4" aria-hidden="true" /> Tolak</Button>
            </div>
          ) : null}
          card={(d) => (
            <div className="flex flex-col gap-1">
              <div className="flex items-start justify-between gap-2"><div className="font-bold">{d.nama_lengkap}</div><StatusBadge tone={ST_TONE[String(d.status_pendaftaran)] ?? 'neutral'}>{label(d.status_pendaftaran)}</StatusBadge></div>
              <div className="text-xs text-ink-muted">{label(d.role_diminta)} · {[d.username, d.email, d.no_whatsapp].filter(Boolean).join(' · ')} · {formatTanggal(d.tanggal_daftar)}</div>
              {d.keterangan && <div className="text-[13px]">{d.keterangan}</div>}
            </div>
          )} />
      )}
      <FormModal open={!!setuju} title="Setujui pendaftaran" description={setuju ? `${setuju.nama_lengkap} · ${setuju.username || setuju.email}` : undefined} submitLabel="Buat akun" onClose={() => setSetuju(null)}
        onSubmit={async () => {
          if (!setuju) return; const v = validasiSetuju(role, terkait); if (v) throw new Error(v);
          let r;
          try { r = await call<{ username: string; email?: string; password_awal: string }>('auth.registrations.approve', { id: setuju.pendaftaran_id, role, terkait_id: terkait }); } catch (e) { throw new Error(errorMessage(e)); }
          const nama = setuju.nama_lengkap; setSetuju(null);
          if (r?.password_awal) setAkun({ data: { username: r.username, email: r.email, password_awal: r.password_awal }, nama });
          await segarkan(`Akun untuk ${nama} dibuat sebagai ${label(role)}.`);
        }}>
        <Field label="Role yang disetujui *" hint={setuju?.role_diminta && role !== String(setuju.role_diminta).toUpperCase() ? `Pendaftar meminta ${label(setuju.role_diminta)}.` : undefined}>
          {(id, d) => <select id={id} aria-describedby={d} className={sel} value={role} onChange={(e) => { setRole(e.target.value); setTerkait(''); }}><option value="">Pilih role…</option>{ROLE_SETUJU.map((r) => <option key={r} value={r}>{label(r)}</option>)}</select>}
        </Field>
        {butuhInduk && (
          <Field label={role === 'SISWA' ? 'Hubungkan ke data siswa *' : role === 'ORANG_TUA' ? 'Hubungkan ke data orang tua (opsional)' : 'Hubungkan ke data pengajar (opsional)'} hint={induk.isError ? errorMessage(induk.error) : 'Agar akun langsung melihat data yang sesuai.'}>
            {(id, d) => (
              <select id={id} aria-describedby={d} className={sel} value={terkait} onChange={(e) => setTerkait(e.target.value)}>
                <option value="">{induk.isLoading ? 'Memuat…' : role === 'SISWA' ? 'Pilih siswa…' : 'Tidak dihubungkan'}</option>
                {(induk.data ?? []).sort((a, b) => a.nama.localeCompare(b.nama, 'id')).map((x) => <option key={x.id} value={x.id}>{x.nama}</option>)}
              </select>
            )}
          </Field>
        )}
        <p className="text-xs text-ink-muted">Password awal dibuat otomatis dan tampil sekali setelah disimpan. Pemilik akun wajib menggantinya saat login pertama.</p>
      </FormModal>
      <ConfirmationDialog open={!!tolak} title="Tolak pendaftaran?" message={<>Pendaftaran <b>{tolak?.nama_lengkap}</b> akan ditolak.</>} confirmLabel="Tolak" tone="danger" reasonLabel="Alasan (minimal 5 karakter)" reasonRequired onClose={() => setTolak(null)}
        onConfirm={async (alasan) => {
          if (!tolak) return; if (alasan.trim().length < 5) throw new Error('Alasan minimal 5 karakter.');
          try { await call('auth.registrations.reject', { id: tolak.pendaftaran_id, alasan: alasan.trim() }); } catch (e) { throw new Error(errorMessage(e)); }
          setTolak(null); await segarkan('Pendaftaran ditolak.');
        }} />
      <AkunBaruDialog akun={akun?.data ?? null} nama={akun?.nama ?? ''} jenis="UMUM" onClose={() => setAkun(null)} />
    </div>
  );
}

function AkunPengguna() {
  const { user } = useAuth();
  const uid = user?.user_id ?? 'anon';
  const q = useQuery({ queryKey: [uid, 'auth.users.list'], queryFn: async () => (await call<{ items: Pengguna[] }>('auth.users.list', { filters: {} }))?.items ?? [], retry: false });
  const belumAda = q.error instanceof ApiError && q.error.code === 'ACTION_NOT_FOUND';
  const [cari, setCari] = useState('');
  const [role, setRole] = useState('');
  const [st, setSt] = useState('');
  const [page, setPage] = useState(1);
  const [reset, setReset] = useState<{ user_id: string; nama: string } | null>(null);
  const [keluar, setKeluar] = useState<{ user_id: string; nama: string } | null>(null);
  const [akun, setAkun] = useState<{ data: DataAkun; nama: string } | null>(null);
  const [manual, setManual] = useState('');
  const [notice, setNotice] = useState('');
  const rows = useMemo(() => (q.data ?? []).filter((u) => (!role || u.role === role) && (!st || u.status_akun === st)).filter((u) => cocokCari(u, cari, ['nama_lengkap', 'email', 'username', 'user_id'])), [q.data, role, st, cari]);
  const hal = halaman(rows, page, 25);
  const kolom: Column<Pengguna>[] = [
    { key: 'nama', header: 'Pengguna', cell: (u) => <div><div className="font-semibold">{u.nama_lengkap || u.username}</div><div className="text-xs text-ink-muted">{[u.username, u.email].filter(Boolean).join(' · ')}</div></div> },
    { key: 'role', header: 'Role', cell: (u) => <span className="text-[13px]">{label(u.role)}</span> },
    { key: 'login', header: 'Login terakhir', cell: (u) => <span className="text-[13px]">{u.login_terakhir ? formatTanggal(u.login_terakhir) : 'Belum pernah'}</span> },
    { key: 'st', header: 'Status', cell: (u) => <div className="flex flex-wrap gap-1"><StatusBadge tone={u.status_akun === 'AKTIF' ? 'success' : 'neutral'}>{label(u.status_akun)}</StatusBadge>{u.terkunci && <StatusBadge tone="danger">Terkunci</StatusBadge>}{u.wajib_ganti_password && <StatusBadge tone="warning">Wajib ganti password</StatusBadge>}</div> },
  ];
  const aksi = (u: Pengguna) => (
    <div className="flex flex-wrap justify-end gap-2">
      <Button variant="secondary" size="sm" onClick={() => setReset({ user_id: u.user_id, nama: u.nama_lengkap || u.username })} aria-label={`Reset password ${u.username || u.user_id}`}><KeyRound className="h-4 w-4" aria-hidden="true" /> Reset password</Button>
      {u.user_id !== user?.user_id && <Button variant="secondary" size="sm" onClick={() => setKeluar({ user_id: u.user_id, nama: u.nama_lengkap || u.username })} aria-label={`Keluarkan sesi ${u.username || u.user_id}`}><LogOut className="h-4 w-4" aria-hidden="true" /> Keluarkan sesi</Button>}
    </div>
  );
  return (
    <div className="flex flex-col gap-4">
      {notice && <div role="status" className="flex items-start justify-between gap-3 rounded-input bg-success-bg px-3.5 py-3 text-[13px] text-success"><span>{notice}</span><button className="font-semibold" onClick={() => setNotice('')}>Tutup</button></div>}
      {belumAda ? (
        <div className="flex flex-col gap-3 rounded-card border border-line bg-surface p-4">
          <p className="text-sm">Daftar akun memerlukan <b>Batch 19</b> di backend (rute <code>auth.users.list</code>). Sementara itu, reset password atau keluarkan sesi dengan mengetik User ID (lihat kolom <code>user_id</code> di sheet MASTER_USER).</p>
          <div className="flex flex-wrap items-end gap-2">
            <Field label="User ID">{(id) => <Input id={id} value={manual} onChange={(e) => setManual(e.target.value.trim())} placeholder="USER-XXXXXXXX" />}</Field>
            <Button variant="secondary" disabled={!manual} onClick={() => setReset({ user_id: manual, nama: manual })}><KeyRound className="h-4 w-4" aria-hidden="true" /> Reset password</Button>
            <Button variant="secondary" disabled={!manual} onClick={() => setKeluar({ user_id: manual, nama: manual })}><LogOut className="h-4 w-4" aria-hidden="true" /> Keluarkan sesi</Button>
          </div>
        </div>
      ) : (
        <>
          <div className="flex flex-wrap gap-2.5">
            <SearchBar value={cari} onChange={(v) => { setCari(v); setPage(1); }} placeholder="Cari nama, username, email..." label="Cari akun" />
            <FilterSelect label="Role" value={role} onChange={(v) => { setRole(v); setPage(1); }} options={[{ value: '', label: 'Semua' }, ...ROLE_SEMUA.map((r) => ({ value: r, label: label(r) }))]} />
            <FilterSelect label="Status" value={st} onChange={(v) => { setSt(v); setPage(1); }} options={[{ value: '', label: 'Semua' }, { value: 'AKTIF', label: 'Aktif' }, { value: 'NONAKTIF', label: 'Nonaktif' }]} />
          </div>
          {q.isLoading ? <LoadingSkeleton rows={5} /> : q.isError ? <ErrorState message={errorMessage(q.error)} onRetry={() => void q.refetch()} /> : !rows.length ? <EmptyState title="Tidak ada akun" description="Ubah saringan." /> : (
            <>
              <DataTable rows={hal.items} columns={kolom} rowKey={(u) => u.user_id} actions={aksi}
                card={(u) => (
                  <div className="flex flex-col gap-1">
                    <div className="flex items-start justify-between gap-2"><div className="font-bold">{u.nama_lengkap || u.username}</div><StatusBadge tone={u.status_akun === 'AKTIF' ? 'success' : 'neutral'}>{label(u.status_akun)}</StatusBadge></div>
                    <div className="text-xs text-ink-muted">{label(u.role)} · {[u.username, u.email].filter(Boolean).join(' · ')}</div>
                    {(u.terkunci || u.wajib_ganti_password) && <div className="flex gap-1">{u.terkunci && <StatusBadge tone="danger">Terkunci</StatusBadge>}{u.wajib_ganti_password && <StatusBadge tone="warning">Wajib ganti password</StatusBadge>}</div>}
                  </div>
                )} />
              <Pagination page={hal.page} pageCount={hal.pageCount} total={rows.length} onPage={setPage} />
            </>
          )}
        </>
      )}
      <ConfirmationDialog open={!!reset} title="Reset password?" message={<>Password <b>{reset?.nama}</b> diganti password sementara baru, semua perangkatnya dikeluarkan, dan kunci login dibuka. Password sementara tampil sekali.</>} confirmLabel="Reset password" onClose={() => setReset(null)}
        onConfirm={async () => {
          if (!reset) return; let r;
          try { r = await call<{ username: string; email?: string; password_awal: string }>('auth.users.reset_password', { user_id: reset.user_id }); } catch (e) { throw new Error(errorMessage(e)); }
          const nama = reset.nama; setReset(null);
          if (r?.password_awal) setAkun({ data: { username: r.username, email: r.email, password_awal: r.password_awal }, nama });
        }} />
      <ConfirmationDialog open={!!keluar} title="Keluarkan semua sesi?" message={<>Semua perangkat yang sedang login dengan akun <b>{keluar?.nama}</b> akan dikeluarkan. Password tidak berubah.</>} confirmLabel="Keluarkan" tone="danger" onClose={() => setKeluar(null)}
        onConfirm={async () => {
          if (!keluar) return;
          try { await call('auth.users.force_logout', { user_id: keluar.user_id }); } catch (e) { throw new Error(errorMessage(e)); }
          const n = keluar.nama; setKeluar(null); setNotice(`Semua sesi ${n} dikeluarkan.`);
        }} />
      <AkunBaruDialog akun={akun?.data ?? null} nama={akun?.nama ?? ''} jenis="RESET" onClose={() => setAkun(null)} />
    </div>
  );
}
