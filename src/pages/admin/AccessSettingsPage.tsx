import { useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Pencil, Plus } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { Button, Card, Field, Input, StatusBadge } from '@/components/ui';
import { FormModal } from '@/components/shared/Dialogs';
import { EmptyState, ErrorState, LoadingSkeleton } from '@/components/shared/States';
import { ApiError, errorMessage } from '@/services/apiClient';
import {
  accessService, BATASAN_WAJIB, IZIN, LABEL_BATASAN, LABEL_IZIN, LABEL_ROLE, ROLE_DIATUR, validasiAturan,
  type AturanAkses, type IzinKey,
} from '@/services/settingsService';

/**
 * Pengaturan Hak Akses (Batch 20a) – khusus SUPERADMIN.
 * Mengatur MASTER_HAK_AKSES untuk Admin, Admin Keuangan, Pengajar, Siswa, dan Orang Tua.
 * Rute: access.list · access.update { akses_id, data } · access.create { data }.
 */
const sel = 'h-12 w-full rounded-input border border-line-strong bg-surface px-3 text-[15px]';
type Form = Record<IzinKey, boolean> & { batasan_data: string; status_aktif: boolean };
const kosong = (role: string): Form => ({
  izin_lihat: true, izin_tambah: false, izin_ubah: false, izin_hapus: false, izin_verifikasi: false,
  batasan_data: BATASAN_WAJIB[role]?.[0] ?? (role === 'PENGAJAR' ? 'KELAS_SENDIRI' : 'SEMUA_DATA'), status_aktif: true,
});

export function AccessSettingsPage() {
  const { user } = useAuth();
  const uid = user?.user_id ?? 'anon';
  const qc = useQueryClient();
  const q = useQuery({ queryKey: [uid, 'access.list'], queryFn: accessService.list, enabled: user?.role === 'SUPERADMIN', retry: false });
  const [role, setRole] = useState<string>('PENGAJAR');
  const [cari, setCari] = useState('');
  const [tampilNonaktif, setTampilNonaktif] = useState(false);
  const [notice, setNotice] = useState('');
  const [edit, setEdit] = useState<AturanAkses | null>(null);
  const [baru, setBaru] = useState(false);
  const [kodeMenu, setKodeMenu] = useState('');
  const [form, setForm] = useState<Form>(kosong('PENGAJAR'));

  const d = q.data;
  const daftar = useMemo(() => {
    const k = cari.trim().toLowerCase();
    return (d?.aturan ?? []).filter((a) => a.role === role && (tampilNonaktif || a.status_aktif) && (!k || `${a.kode_menu} ${a.nama_menu}`.toLowerCase().includes(k)));
  }, [d, role, cari, tampilNonaktif]);
  const menuBelumAda = useMemo(() => {
    const ada = new Set((d?.aturan ?? []).filter((a) => a.role === role).map((a) => a.kode_menu));
    return (d?.menu ?? []).filter((m) => !ada.has(m.kode_menu));
  }, [d, role]);

  if (user?.role !== 'SUPERADMIN') return <EmptyState title="Khusus Superadmin" description="Pengaturan hak akses hanya untuk SUPERADMIN." />;
  const belumAda = q.error instanceof ApiError && q.error.code === 'ACTION_NOT_FOUND';
  const batasanPilihan = BATASAN_WAJIB[role] ?? d?.batasan ?? Object.keys(LABEL_BATASAN);
  const dibatasi = !!BATASAN_WAJIB[role];

  async function segarkan(p: string) { setNotice(p); await qc.invalidateQueries({ queryKey: [uid, 'access.list'] }); }

  function bukaUbah(a: AturanAkses) {
    setBaru(false); setEdit(a);
    setForm({ izin_lihat: a.izin_lihat, izin_tambah: a.izin_tambah, izin_ubah: a.izin_ubah, izin_hapus: a.izin_hapus, izin_verifikasi: a.izin_verifikasi, batasan_data: a.batasan_data, status_aktif: a.status_aktif });
  }
  function bukaBaru() { setEdit(null); setBaru(true); setKodeMenu(menuBelumAda[0]?.kode_menu ?? ''); setForm(kosong(role)); }

  async function simpan() {
    const v = validasiAturan(role, form);
    if (v) throw new Error(v);
    try {
      if (baru) {
        if (!kodeMenu) throw new Error('Pilih menu.');
        const nama = d?.menu.find((m) => m.kode_menu === kodeMenu)?.nama_menu ?? kodeMenu;
        await accessService.create({ role, kode_menu: kodeMenu, nama_menu: nama, ...form });
        setBaru(false);
        await segarkan(`Akses ${LABEL_ROLE[role]} ke menu ${nama} ditambahkan.`);
      } else if (edit) {
        const data: Partial<Form> = {};
        (Object.keys(form) as (keyof Form)[]).forEach((k) => { if (form[k] !== edit[k]) (data as Record<string, unknown>)[k] = form[k]; });
        if (!Object.keys(data).length) { setEdit(null); return; }
        await accessService.update(edit.akses_id, data);
        setEdit(null);
        await segarkan(`Hak akses ${LABEL_ROLE[role]} – ${edit.nama_menu || edit.kode_menu} disimpan.`);
      }
    } catch (e) { throw new Error(errorMessage(e)); }
  }

  const centang = (k: IzinKey) => (
    <label key={k} className="flex min-h-[44px] items-center gap-2 rounded-input border border-line px-3 text-[15px]">
      <input type="checkbox" className="h-5 w-5" checked={form[k]} disabled={dibatasi && (k === 'izin_hapus' || k === 'izin_verifikasi')} onChange={(e) => setForm((f) => ({ ...f, [k]: e.target.checked }))} />
      {LABEL_IZIN[k]}
    </label>
  );

  return (
    <div className="flex flex-col gap-5">
      <div>
        <h1 className="text-2xl font-extrabold">Pengaturan Hak Akses</h1>
        <p className="text-sm text-ink-muted">Atur menu apa saja yang boleh dibuka dan diubah tiap peran. Superadmin selalu punya akses penuh.</p>
      </div>
      {notice && <div role="status" className="rounded-card bg-success-bg px-4 py-3 text-sm font-semibold text-success">{notice}</div>}
      {q.isLoading ? <LoadingSkeleton rows={6} /> : belumAda ? (
        <EmptyState title="Backend Batch 20a belum dipasang" description="Pasang paket backend Batch 20a (HakAksesProgram.gs dan api.gs baru), lalu deploy versi baru." />
      ) : q.isError ? <ErrorState message={errorMessage(q.error)} onRetry={() => void q.refetch()} /> : (
        <>
          <div role="tablist" aria-label="Peran" className="flex flex-wrap gap-2">
            {ROLE_DIATUR.map((r) => (
              <button key={r} role="tab" aria-selected={role === r} onClick={() => { setRole(r); setNotice(''); }}
                className={`min-h-[44px] rounded-full px-4 text-sm font-semibold ${role === r ? 'bg-primary text-white' : 'border border-line-strong bg-surface'}`}>
                {LABEL_ROLE[r]} <span className="opacity-75">({(d?.aturan ?? []).filter((a) => a.role === r && a.status_aktif).length})</span>
              </button>
            ))}
          </div>
          <div className="flex flex-wrap items-end gap-3">
            <div className="min-w-[220px] flex-1"><Field label="Cari menu">{(id) => <Input id={id} value={cari} onChange={(e) => setCari(e.target.value)} placeholder="Contoh: nilai, tagihan" />}</Field></div>
            <label className="flex min-h-[48px] items-center gap-2 text-sm"><input type="checkbox" className="h-5 w-5" checked={tampilNonaktif} onChange={(e) => setTampilNonaktif(e.target.checked)} /> Tampilkan yang nonaktif</label>
            <Button onClick={bukaBaru} disabled={!menuBelumAda.length}><Plus className="h-4 w-4" aria-hidden="true" /> Tambah akses menu</Button>
          </div>
          {dibatasi && <p className="rounded-card bg-info-bg px-4 py-3 text-sm text-info">{LABEL_ROLE[role]} hanya melihat data miliknya sendiri. Izin hapus dan verifikasi tidak dapat diberikan.</p>}
          {!daftar.length ? <EmptyState title="Belum ada aturan" description="Peran ini belum punya akses menu yang cocok dengan pencarian." /> : (
            <div className="grid gap-3 min-[800px]:grid-cols-2">
              {daftar.map((a) => (
                <Card key={a.akses_id} className="flex flex-col gap-2 p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div><div className="font-bold">{a.nama_menu || a.kode_menu}</div><div className="text-xs text-ink-muted">{a.kode_menu}</div></div>
                    <StatusBadge tone={a.status_aktif ? 'success' : 'neutral'}>{a.status_aktif ? 'Aktif' : 'Nonaktif'}</StatusBadge>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {IZIN.map((k) => <StatusBadge key={k} tone={a[k] ? 'info' : 'neutral'} className={a[k] ? '' : 'line-through opacity-60'}>{LABEL_IZIN[k]}</StatusBadge>)}
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[13px] text-ink-muted">Data: {LABEL_BATASAN[a.batasan_data] ?? (a.batasan_data || '-')}</span>
                    <Button variant="secondary" size="sm" onClick={() => bukaUbah(a)} aria-label={`Ubah akses ${LABEL_ROLE[role]} menu ${a.nama_menu || a.kode_menu}`}><Pencil className="h-4 w-4" aria-hidden="true" /> Ubah</Button>
                  </div>
                </Card>
              ))}
            </div>
          )}
        </>
      )}

      <FormModal open={!!edit || baru} title={baru ? `Tambah akses ${LABEL_ROLE[role]}` : `Ubah akses ${LABEL_ROLE[role]}`} description={edit ? `${edit.nama_menu || edit.kode_menu} (${edit.kode_menu})` : 'Pilih menu yang belum dimiliki peran ini.'} onClose={() => { setEdit(null); setBaru(false); }} onSubmit={simpan}>
        {baru && (
          <Field label="Menu *">
            {(id) => (
              <select id={id} className={sel} value={kodeMenu} onChange={(e) => setKodeMenu(e.target.value)}>
                {menuBelumAda.map((m) => <option key={m.kode_menu} value={m.kode_menu}>{m.nama_menu} ({m.kode_menu})</option>)}
              </select>
            )}
          </Field>
        )}
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-1 text-sm font-semibold">Izin</legend>
          <div className="grid grid-cols-2 gap-2 min-[520px]:grid-cols-3">{IZIN.map(centang)}</div>
        </fieldset>
        <Field label="Batasan data" hint="Semua data = seluruh siswa/kelas. Kelas sendiri = hanya kelas yang diajar.">
          {(id) => (
            <select id={id} className={sel} value={form.batasan_data} onChange={(e) => setForm((f) => ({ ...f, batasan_data: e.target.value }))}>
              {!batasanPilihan.includes(form.batasan_data) && form.batasan_data && <option value={form.batasan_data}>{LABEL_BATASAN[form.batasan_data] ?? form.batasan_data}</option>}
              {batasanPilihan.map((b) => <option key={b} value={b}>{LABEL_BATASAN[b] ?? b}</option>)}
            </select>
          )}
        </Field>
        <label className="flex min-h-[44px] items-center gap-2 text-[15px]"><input type="checkbox" className="h-5 w-5" checked={form.status_aktif} onChange={(e) => setForm((f) => ({ ...f, status_aktif: e.target.checked }))} /> Aturan aktif</label>
        <p className="text-xs text-ink-muted">Perubahan berlaku pada permintaan berikutnya pengguna. Bila menu baru belum terlihat, minta pengguna memuat ulang halaman.</p>
      </FormModal>
    </div>
  );
}
