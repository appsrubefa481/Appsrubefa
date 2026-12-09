import { useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { Pencil, Plus } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { Button, Card, Field, Input, StatusBadge } from '@/components/ui';
import { ConfirmationDialog, FormModal } from '@/components/shared/Dialogs';
import { EmptyState, ErrorState, LoadingSkeleton } from '@/components/shared/States';
import { errorMessage } from '@/services/apiClient';
import { classCrud, programService } from '@/services/classService';
import { programCrud, validasiProgram, type ProgramLengkap } from '@/services/settingsService';

/**
 * Program (Batch 20a) – programs.list/create/update, hak menu KELAS.
 * Bila backend Batch 20a belum dipasang, halaman kembali ke mode baca dari abs.config.get.
 */
type Form = { kode_program: string; nama_program: string; kategori_program: string; jenjang_target: string; deskripsi: string; urutan: string; catatan: string };
const kosong: Form = { kode_program: '', nama_program: '', kategori_program: '', jenjang_target: '', deskripsi: '', urutan: '', catatan: '' };
const keForm = (p: ProgramLengkap): Form => ({
  kode_program: p.kode_program, nama_program: p.nama_program, kategori_program: p.kategori_program, jenjang_target: p.jenjang_target,
  deskripsi: p.deskripsi, urutan: p.urutan === null || p.urutan === undefined ? '' : String(p.urutan), catatan: p.catatan,
});

export function ProgramPage() {
  const { user, can } = useAuth();
  const uid = user?.user_id ?? 'anon';
  const qc = useQueryClient();
  const q = useQuery({ queryKey: [uid, 'programs.list', 'semua'], queryFn: () => programCrud.list(true), retry: false });
  const lama = q.data === null;
  const fq = useQuery({ queryKey: [uid, 'abs.config.get', 'program'], queryFn: programService.list, enabled: lama });
  const kq = useQuery({ queryKey: [uid, 'classes.list'], queryFn: classCrud.list, enabled: lama && can('KELAS'), retry: false });
  const bolehTambah = can('KELAS', 'tambah');
  const bolehUbah = can('KELAS', 'ubah');
  const [notice, setNotice] = useState('');
  const [tampilNonaktif, setTampilNonaktif] = useState(false);
  const [edit, setEdit] = useState<ProgramLengkap | null>(null);
  const [baru, setBaru] = useState(false);
  const [form, setForm] = useState<Form>(kosong);
  const [ubahStatus, setUbahStatus] = useState<ProgramLengkap | null>(null);

  const hitungLama = useMemo(() => {
    const m = new Map<string, number>();
    (kq.data ?? []).forEach((k) => { if (String(k.status_kelas ?? 'AKTIF').toUpperCase() === 'AKTIF') m.set(String(k.program_id ?? ''), (m.get(String(k.program_id ?? '')) ?? 0) + 1); });
    return m;
  }, [kq.data]);

  const data: ProgramLengkap[] = useMemo(() => {
    if (q.data) return q.data.filter((p) => tampilNonaktif || p.status_aktif);
    return (fq.data ?? []).map((p) => ({ program_id: p.program_id, kode_program: p.kode_program ?? '', nama_program: p.nama_program ?? '', kategori_program: '', deskripsi: '', jenjang_target: '', status_aktif: true, urutan: null, catatan: '', jumlah_kelas_aktif: hitungLama.get(String(p.program_id)) ?? 0 }));
  }, [q.data, fq.data, hitungLama, tampilNonaktif]);

  async function segarkan(p: string) {
    setNotice(p);
    await Promise.all([qc.invalidateQueries({ queryKey: [uid, 'programs.list'] }), qc.invalidateQueries({ queryKey: [uid, 'abs.config.get', 'program'] })]);
  }
  const ubah = (k: keyof Form) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [k]: e.target.value }));

  async function simpan() {
    const kodeLain = (q.data ?? []).filter((p) => p.program_id !== edit?.program_id).map((p) => p.kode_program.toUpperCase());
    const v = validasiProgram(form, kodeLain);
    if (v) throw new Error(v);
    const isi = {
      kode_program: form.kode_program.trim().toUpperCase(), nama_program: form.nama_program.trim(), kategori_program: form.kategori_program.trim(),
      jenjang_target: form.jenjang_target.trim(), deskripsi: form.deskripsi.trim(), catatan: form.catatan.trim(),
      ...(form.urutan.trim() !== '' ? { urutan: Number(form.urutan) } : {}),
    };
    try {
      if (baru) {
        await programCrud.create(isi);
        setBaru(false);
        await segarkan(`Program ${isi.nama_program} ditambahkan.`);
      } else if (edit) {
        const awal: Record<string, string> = { ...keForm(edit), kode_program: edit.kode_program.toUpperCase() };
        const patch: Record<string, unknown> = {};
        (Object.keys(isi) as (keyof typeof isi)[]).forEach((k) => { if (String(isi[k]) !== String(awal[k] ?? '').trim()) patch[k] = isi[k]; });
        if (!Object.keys(patch).length) { setEdit(null); return; }
        await programCrud.update(edit.program_id, patch);
        setEdit(null);
        await segarkan(`Program ${isi.nama_program} disimpan.`);
      }
    } catch (e) { throw new Error(errorMessage(e)); }
  }

  async function gantiStatus() {
    if (!ubahStatus) return;
    try {
      await programCrud.update(ubahStatus.program_id, { status_aktif: !ubahStatus.status_aktif });
    } catch (e) { throw new Error(errorMessage(e)); }
    const n = ubahStatus.nama_program; const aktif = !ubahStatus.status_aktif;
    setUbahStatus(null);
    await segarkan(`Program ${n} ${aktif ? 'diaktifkan kembali' : 'dinonaktifkan'}.`);
  }

  const muat = q.isLoading || (lama && fq.isLoading);
  const galat = q.isError ? q.error : lama && fq.isError ? fq.error : null;
  const area = 'rounded-input border border-line-strong px-3.5 py-2.5 text-[15px] focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20';

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div><h1 className="text-2xl font-extrabold">Program</h1><p className="text-sm text-ink-muted">{muat ? 'Memuat data...' : `${data.length} program`}</p></div>
        <div className="flex flex-wrap items-center gap-3">
          {!lama && <label className="flex min-h-[44px] items-center gap-2 text-sm"><input type="checkbox" className="h-5 w-5" checked={tampilNonaktif} onChange={(e) => setTampilNonaktif(e.target.checked)} /> Tampilkan nonaktif</label>}
          {!lama && bolehTambah && <Button onClick={() => { setEdit(null); setForm(kosong); setBaru(true); }}><Plus className="h-4 w-4" aria-hidden="true" /> Tambah program</Button>}
        </div>
      </div>
      {notice && <div role="status" className="rounded-card bg-success-bg px-4 py-3 text-sm font-semibold text-success">{notice}</div>}
      {muat ? <LoadingSkeleton rows={4} /> : galat ? <ErrorState message={errorMessage(galat)} onRetry={() => void q.refetch()} /> : !data.length ? <EmptyState title="Belum ada program" description={lama ? 'Program muncul setelah konfigurasi absensi dipasang.' : 'Klik Tambah program untuk membuat program pertama.'} /> : (
        <div className="grid gap-3 min-[700px]:grid-cols-2 xl:grid-cols-3">
          {data.map((p) => (
            <Card key={p.program_id} className="flex flex-col gap-1.5 p-4">
              <div className="flex items-start justify-between gap-2">
                <div className="font-bold">{p.nama_program || p.kode_program || p.program_id}</div>
                <div className="flex gap-1">{p.kode_program && <StatusBadge tone="info">{p.kode_program}</StatusBadge>}{!p.status_aktif && <StatusBadge tone="neutral">Nonaktif</StatusBadge>}</div>
              </div>
              {(p.kategori_program || p.jenjang_target) && <div className="text-[13px] text-ink-muted">{[p.kategori_program, p.jenjang_target && `Jenjang ${p.jenjang_target.replace(/;/g, ', ')}`].filter(Boolean).join(' · ')}</div>}
              {p.deskripsi && <p className="text-[13px]">{p.deskripsi}</p>}
              <div className="text-[13px] text-ink-muted">{p.jumlah_kelas_aktif ? `${p.jumlah_kelas_aktif} kelas aktif` : 'Belum ada kelas aktif'}</div>
              <div className="mt-1 flex flex-wrap items-center justify-between gap-2">
                <Link to="/akademik/kelas" className="text-[13px] font-semibold text-primary">Lihat kelas →</Link>
                {!lama && bolehUbah && (
                  <div className="flex gap-2">
                    <Button variant="ghost" size="sm" onClick={() => setUbahStatus(p)} aria-label={`${p.status_aktif ? 'Nonaktifkan' : 'Aktifkan'} program ${p.nama_program}`}>{p.status_aktif ? 'Nonaktifkan' : 'Aktifkan'}</Button>
                    <Button variant="secondary" size="sm" onClick={() => { setBaru(false); setForm(keForm(p)); setEdit(p); }} aria-label={`Ubah program ${p.nama_program}`}><Pencil className="h-4 w-4" aria-hidden="true" /> Ubah</Button>
                  </div>
                )}
              </div>
            </Card>
          ))}
        </div>
      )}
      {lama && <p className="text-xs text-ink-muted">Mode baca saja: backend Batch 20a (rute programs.*) belum dipasang. Setelah dipasang, program bisa ditambah dan diubah dari halaman ini.</p>}

      <FormModal open={baru || !!edit} title={baru ? 'Tambah program' : 'Ubah program'} onClose={() => { setBaru(false); setEdit(null); }} onSubmit={simpan}>
        <div className="grid gap-4 min-[480px]:grid-cols-2">
          <Field label="Kode program *" hint="Singkat, tanpa spasi. Contoh: CALIS">{(id) => <Input id={id} value={form.kode_program} onChange={ubah('kode_program')} maxLength={20} />}</Field>
          <Field label="Nama program *">{(id) => <Input id={id} value={form.nama_program} onChange={ubah('nama_program')} maxLength={80} />}</Field>
          <Field label="Kategori" hint="Contoh: LITERASI, MATEMATIKA">{(id) => <Input id={id} value={form.kategori_program} onChange={ubah('kategori_program')} maxLength={80} />}</Field>
          <Field label="Jenjang sasaran" hint="Pisahkan dengan koma. Contoh: PAUD, SD">{(id) => <Input id={id} value={form.jenjang_target} onChange={ubah('jenjang_target')} maxLength={80} />}</Field>
          <Field label="Urutan tampil" hint="Angka kecil tampil lebih dulu">{(id) => <Input id={id} inputMode="numeric" value={form.urutan} onChange={ubah('urutan')} />}</Field>
        </div>
        <Field label="Deskripsi">{(id) => <textarea id={id} rows={2} maxLength={500} value={form.deskripsi} onChange={ubah('deskripsi')} className={area} />}</Field>
        <Field label="Catatan">{(id) => <textarea id={id} rows={2} maxLength={500} value={form.catatan} onChange={ubah('catatan')} className={area} />}</Field>
      </FormModal>

      <ConfirmationDialog open={!!ubahStatus} title={ubahStatus?.status_aktif ? 'Nonaktifkan program?' : 'Aktifkan program?'}
        message={ubahStatus?.status_aktif ? `Program ${ubahStatus?.nama_program} tidak akan muncul lagi saat membuat kelas baru. Program yang masih dipakai kelas aktif tidak bisa dinonaktifkan.` : `Program ${ubahStatus?.nama_program} akan muncul lagi saat membuat kelas.`}
        confirmLabel={ubahStatus?.status_aktif ? 'Nonaktifkan' : 'Aktifkan'} tone={ubahStatus?.status_aktif ? 'danger' : 'primary'}
        onClose={() => setUbahStatus(null)} onConfirm={gantiStatus} />
    </div>
  );
}
