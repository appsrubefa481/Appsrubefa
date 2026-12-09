import { useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Eye, Pencil, Plus, Send } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { Button, Field, Input, StatusBadge } from '@/components/ui';
import { ConfirmationDialog, dialogClass, ErrorBox, FormModal, useNativeDialog } from '@/components/shared/Dialogs';
import { DataTable, FilterSelect, Pagination, SearchBar, type Column } from '@/components/tables/ListTools';
import { EmptyState, ErrorState, LoadingSkeleton } from '@/components/shared/States';
import { gradeCrud, JENIS_NILAI, LABEL_JENIS, persenNilai, TEKS_NILAI, type Nilai, type NilaiInput } from '@/services/gradeService';
import { classCrud, relasiKelasCrud } from '@/services/classService';
import { studentCrud } from '@/services/studentService';
import { teacherCrud } from '@/services/teacherService';
import { useSessions } from '@/hooks/useDashboardData';
import { call, errorMessage } from '@/services/apiClient';
import { bagianTanggal, tanggalJakarta } from '@/utils/dates';
import { formatTanggal } from '@/utils/format';
import { cocokCari, halaman } from '@/utils/list';

/* ---------- logika murni (diuji) ---------- */

/** Validasi angka nilai (sejalan nilai.gs: 0 ≤ nilai ≤ maksimal, maksimal > 0). '' = dilewati. */
export function validasiAngka(nilai: string, maks: string): string {
  const m = Number(maks.replace(',', '.'));
  if (!maks.trim() || !Number.isFinite(m) || m <= 0) return 'Nilai maksimal harus angka lebih dari 0.';
  if (!nilai.trim()) return '';
  const n = Number(nilai.replace(',', '.'));
  if (!Number.isFinite(n) || n < 0 || n > m) return `Nilai harus angka 0–${m}.`;
  return '';
}
export const angka = (v: string) => Number(v.replace(',', '.'));

interface FormUbah {
  tanggal_penilaian: string;
  jenis_penilaian: string;
  nilai: string;
  nilai_maksimal: string;
  materi: string;
  indikator_penilaian: string;
  predikat: string;
  deskripsi_pencapaian: string;
  kelebihan_siswa: string;
  kendala_siswa: string;
  rekomendasi_tindak_lanjut: string;
  catatan_pengajar: string;
}
const keFormUbah = (n: Nilai): FormUbah => ({
  tanggal_penilaian: bagianTanggal(n.tanggal_penilaian),
  jenis_penilaian: String(n.jenis_penilaian || '').toUpperCase(),
  nilai: n.nilai === '' || n.nilai === null || n.nilai === undefined ? '' : String(n.nilai),
  nilai_maksimal: n.nilai_maksimal === '' || n.nilai_maksimal === undefined ? '100' : String(n.nilai_maksimal),
  ...(Object.fromEntries(TEKS_NILAI.map((k) => [k, String(n[k] ?? '')])) as Record<(typeof TEKS_NILAI)[number], string>),
});

/** Perubahan penilaian: hanya yang berubah; angka sebagai number. */
export function perubahanNilai(awal: FormUbah, baru: FormUbah): NilaiInput {
  const out: NilaiInput = {};
  if (awal.tanggal_penilaian !== baru.tanggal_penilaian) out.tanggal_penilaian = baru.tanggal_penilaian;
  if (awal.jenis_penilaian !== baru.jenis_penilaian) out.jenis_penilaian = baru.jenis_penilaian;
  if (angka(awal.nilai) !== angka(baru.nilai)) out.nilai = angka(baru.nilai);
  if (angka(awal.nilai_maksimal) !== angka(baru.nilai_maksimal)) out.nilai_maksimal = angka(baru.nilai_maksimal);
  TEKS_NILAI.forEach((k) => { if (awal[k].trim() !== baru[k].trim()) out[k] = baru[k].trim(); });
  return out;
}

/* ---------- halaman ---------- */

interface BarisInput { siswa_id: string; nama: string; nilai: string; predikat: string; deskripsi: string }

export function GradesPage() {
  const { user, can } = useAuth();
  const uid = user?.user_id ?? 'anon';
  const qc = useQueryClient();
  const isGuru = user?.role === 'PENGAJAR';
  const q = useQuery({ queryKey: [uid, 'grades.list'], queryFn: gradeCrud.list });
  const bolehKelas = can('KELAS');
  const kls = useQuery({ queryKey: [uid, 'classes.list'], queryFn: classCrud.list, enabled: bolehKelas });
  const sis = useQuery({ queryKey: [uid, 'students.list'], queryFn: studentCrud.list, enabled: can('SISWA') });
  const guru = useQuery({ queryKey: [uid, 'teachers.list'], queryFn: teacherCrud.list, enabled: can('PENGAJAR') && !isGuru });
  const rel = useQuery({ queryKey: [uid, 'student_class.list', 'aktif'], queryFn: () => relasiKelasCrud.list(), enabled: can('RELASI_SISWA_KELAS') });
  const sesi = useSessions(!bolehKelas || !can('RELASI_SISWA_KELAS'));
  const bolehTambah = can('NILAI', 'tambah');
  const bolehUbah = can('NILAI', 'ubah');
  const bolehTerbit = can('NILAI', 'verifikasi');
  // Revisi nilai terbit (Batch 20a, grades.revise): backend hanya mengizinkan ADMIN/SUPERADMIN dengan izin NILAI.ubah.
  const bolehRevisi = bolehUbah && (user?.role === 'SUPERADMIN' || user?.role === 'ADMIN');

  const [cari, setCari] = useState('');
  const [fKelas, setFKelas] = useState('');
  const [fJenis, setFJenis] = useState('');
  const [fStatus, setFStatus] = useState('');
  const [page, setPage] = useState(1);
  const [notice, setNotice] = useState('');
  const [lihat, setLihat] = useState<Nilai | null>(null);
  const [edit, setEdit] = useState<Nilai | null>(null);
  const [formUbah, setFormUbah] = useState<FormUbah | null>(null);
  const [revisi, setRevisi] = useState(false);
  const [alasanRevisi, setAlasanRevisi] = useState('');
  const [terbit, setTerbit] = useState<Nilai[] | null>(null);
  // input massal
  const [input, setInput] = useState(false);
  const [umum, setUmum] = useState({ kelas_id: '', pengajar_id: '', tanggal_penilaian: '', jenis_penilaian: 'EVALUASI', materi: '', indikator_penilaian: '', nilai_maksimal: '100' });
  const [barisInput, setBarisInput] = useState<BarisInput[]>([]);
  const [muatPeserta, setMuatPeserta] = useState(false);
  const [sumberPeserta, setSumberPeserta] = useState('');
  const [galatInput, setGalatInput] = useState<string[]>([]);

  const kelasList = useMemo(() => {
    const m = new Map<string, { kelas_id: string; nama_kelas: string; pengajar_id?: string }>();
    (sesi.data?.sesi ?? []).forEach((s) => m.set(s.kelas_id, { kelas_id: s.kelas_id, nama_kelas: s.nama_kelas, pengajar_id: s.pengajar_id }));
    (kls.data ?? []).forEach((k) => m.set(k.kelas_id, { kelas_id: k.kelas_id, nama_kelas: k.nama_kelas, pengajar_id: k.pengajar_id }));
    return [...m.values()].sort((a, b) => a.nama_kelas.localeCompare(b.nama_kelas, 'id', { numeric: true }));
  }, [kls.data, sesi.data]);
  const nk = (id: string) => kelasList.find((k) => k.kelas_id === id)?.nama_kelas ?? id;
  const namaSiswa = useMemo(() => new Map((sis.data ?? []).map((s) => [s.siswa_id, s.nama_lengkap])), [sis.data]);
  const guruList = useMemo(() => [...(guru.data ?? [])].sort((a, b) => a.nama_lengkap.localeCompare(b.nama_lengkap, 'id')), [guru.data]);

  type Baris = Nilai & { nama_siswa: string; nama_kelas: string; status: string; persen: number | null };
  const baris: Baris[] = useMemo(
    () => (q.data ?? []).map((n) => ({ ...n, nama_siswa: namaSiswa.get(n.siswa_id) ?? n.siswa_id, nama_kelas: nk(n.kelas_id), status: String(n.status_publikasi || 'DRAFT').toUpperCase(), persen: persenNilai(n.nilai, n.nilai_maksimal) })),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [q.data, namaSiswa, kelasList],
  );
  const tersaring = useMemo(
    () => baris
      .filter((n) => (!fKelas || n.kelas_id === fKelas) && (!fJenis || String(n.jenis_penilaian).toUpperCase() === fJenis) && (!fStatus || n.status === fStatus))
      .filter((n) => cocokCari(n, cari, ['nama_siswa', 'nama_kelas', 'materi', 'predikat']))
      .sort((a, b) => String(b.tanggal_penilaian ?? '').localeCompare(String(a.tanggal_penilaian ?? '')) || a.nama_siswa.localeCompare(b.nama_siswa, 'id')),
    [baris, fKelas, fJenis, fStatus, cari],
  );
  const hal = halaman(tersaring, page, 25);
  const drafTampil = tersaring.filter((n) => n.status === 'DRAFT');

  const segarkan = async (pesan: string) => {
    setNotice(pesan);
    await qc.invalidateQueries({ queryKey: [uid, 'grades.list'] });
  };

  /** Peserta kelas: relasi siswa–kelas bila boleh; selain itu peserta reguler sesi terakhir; terakhir semua siswa yang terlihat. */
  async function isiPeserta(kelasId: string) {
    setBarisInput([]);
    setSumberPeserta('');
    if (!kelasId) return;
    setMuatPeserta(true);
    try {
      let ids: string[] = [];
      let nama = new Map<string, string>();
      if (can('RELASI_SISWA_KELAS') && rel.data) {
        ids = rel.data.filter((r) => r.kelas_id === kelasId && String(r.status_keikutsertaan).toUpperCase() === 'AKTIF').map((r) => r.siswa_id);
        setSumberPeserta('Peserta AKTIF kelas ini.');
      } else {
        const hariIni = tanggalJakarta();
        const s = (sesi.data?.sesi ?? []).filter((x) => x.kelas_id === kelasId && x.status_sesi !== 'BATAL').sort((a, b) => (a.tanggal <= hariIni ? 0 : 1) - (b.tanggal <= hariIni ? 0 : 1) || b.tanggal.localeCompare(a.tanggal))[0];
        if (s) {
          const d = await call<{ peserta?: { siswa_id: string; nama_siswa?: string; jenis_keikutsertaan?: string }[] }>('abs.sessions.get', { sesi_id: s.sesi_id });
          const ps = (d.peserta ?? []).filter((p) => String(p.jenis_keikutsertaan || 'REGULER').toUpperCase() === 'REGULER');
          ids = ps.map((p) => p.siswa_id);
          nama = new Map(ps.map((p) => [p.siswa_id, p.nama_siswa || '']));
          setSumberPeserta(`Peserta reguler sesi ${formatTanggal(s.tanggal)}.`);
        } else {
          ids = (sis.data ?? []).map((x) => x.siswa_id);
          setSumberPeserta('Belum ada sesi untuk kelas ini; menampilkan semua siswa Anda. Siswa yang bukan peserta kelas akan ditolak sistem.');
        }
      }
      const unik = [...new Set(ids)];
      setBarisInput(unik.map((id) => ({ siswa_id: id, nama: namaSiswa.get(id) || nama.get(id) || id, nilai: '', predikat: '', deskripsi: '' })).sort((a, b) => a.nama.localeCompare(b.nama, 'id', { numeric: true })));
    } catch (e) {
      setSumberPeserta(`Peserta gagal dimuat: ${errorMessage(e)}`);
    } finally {
      setMuatPeserta(false);
    }
  }

  function bukaInput() {
    const k = fKelas || (kelasList.length === 1 ? kelasList[0].kelas_id : '');
    setUmum({ kelas_id: k, pengajar_id: isGuru ? String(user?.terkait_id ?? '') : String(kelasList.find((x) => x.kelas_id === k)?.pengajar_id ?? ''), tanggal_penilaian: tanggalJakarta(), jenis_penilaian: 'EVALUASI', materi: '', indikator_penilaian: '', nilai_maksimal: '100' });
    setGalatInput([]);
    setInput(true);
    void isiPeserta(k);
  }

  async function simpanInput() {
    if (!umum.kelas_id) throw new Error('Pilih kelas.');
    if (!umum.pengajar_id) throw new Error('Pilih pengajar.');
    if (!umum.tanggal_penilaian) throw new Error('Isi tanggal penilaian.');
    const terisi = barisInput.filter((b) => b.nilai.trim());
    if (!terisi.length) throw new Error('Isi nilai minimal satu siswa (baris kosong dilewati).');
    const vm = validasiAngka('', umum.nilai_maksimal);
    if (vm) throw new Error(vm);
    const salah = terisi.map((b) => [b.nama, validasiAngka(b.nilai, umum.nilai_maksimal)]).filter(([, v]) => v);
    if (salah.length) throw new Error(salah.map(([n, v]) => `${n}: ${v}`).join(' • '));
    const gagal: string[] = [];
    const berhasil: string[] = [];
    for (const b of terisi) {
      try {
        await gradeCrud.create({
          siswa_id: b.siswa_id, kelas_id: umum.kelas_id, pengajar_id: umum.pengajar_id, tanggal_penilaian: umum.tanggal_penilaian, jenis_penilaian: umum.jenis_penilaian,
          materi: umum.materi.trim() || undefined, indikator_penilaian: umum.indikator_penilaian.trim() || undefined,
          nilai: angka(b.nilai), nilai_maksimal: angka(umum.nilai_maksimal), predikat: b.predikat.trim() || undefined, deskripsi_pencapaian: b.deskripsi.trim() || undefined,
        });
        berhasil.push(b.siswa_id);
      } catch (e) {
        gagal.push(`${b.nama}: ${errorMessage(e)}`);
      }
    }
    // Yang berhasil dikosongkan agar tidak tersimpan dua kali bila admin menekan simpan lagi.
    setBarisInput((rows) => rows.map((r) => (berhasil.includes(r.siswa_id) ? { ...r, nilai: '', predikat: '', deskripsi: '' } : r)));
    if (berhasil.length) await segarkan(`${berhasil.length} nilai ${nk(umum.kelas_id)} disimpan sebagai DRAFT.${bolehTerbit ? ' Publikasikan agar tampil di portal.' : ' Admin/owner akan mempublikasikannya.'}`);
    if (gagal.length) {
      setGalatInput(gagal);
      throw new Error(`${gagal.length} nilai belum tersimpan. Lihat rinciannya di atas.`);
    }
    setInput(false);
  }

  async function simpanUbah() {
    if (!edit || !formUbah) return;
    if (!formUbah.nilai.trim()) throw new Error('Nilai wajib diisi.');
    const v = validasiAngka(formUbah.nilai, formUbah.nilai_maksimal);
    if (v) throw new Error(v);
    if (!formUbah.tanggal_penilaian) throw new Error('Isi tanggal penilaian.');
    const data = perubahanNilai(keFormUbah(edit), formUbah);
    if (!Object.keys(data).length) return setEdit(null);
    if (revisi && alasanRevisi.trim().length < 5) throw new Error('Tulis alasan revisi (minimal 5 karakter).');
    try {
      if (revisi) await gradeCrud.revise(edit.nilai_id, data, alasanRevisi.trim());
      else await gradeCrud.update(edit.nilai_id, data);
    } catch (e) {
      throw new Error(errorMessage(e));
    }
    setEdit(null);
    await segarkan(revisi ? 'Nilai terbit direvisi dan tercatat di audit log.' : 'Penilaian diperbarui.');
  }

  const angkaTampil = (n: Baris) => (n.nilai === '' || n.nilai === undefined ? '-' : `${n.nilai}/${n.nilai_maksimal ?? '?'}`);
  const kolom: Column<Baris>[] = [
    { key: 'siswa', header: 'Siswa', cell: (n) => <span className="font-semibold">{n.nama_siswa}</span> },
    { key: 'kelas', header: 'Kelas', cell: (n) => <span className="text-[13px]">{n.nama_kelas}</span> },
    { key: 'tgl', header: 'Tanggal', cell: (n) => <span className="text-[13px]">{n.tanggal_penilaian ? formatTanggal(n.tanggal_penilaian) : '-'}</span> },
    { key: 'jenis', header: 'Jenis / materi', cell: (n) => <div className="text-[13px]"><div>{LABEL_JENIS[String(n.jenis_penilaian).toUpperCase()] ?? n.jenis_penilaian}</div>{n.materi && <div className="text-ink-muted">{n.materi}</div>}</div> },
    { key: 'nilai', header: 'Nilai', cell: (n) => <div className="tabular-nums"><span className="font-bold">{angkaTampil(n)}</span>{n.persen !== null && <span className={n.persen < 60 ? 'ml-1.5 text-xs font-semibold text-danger' : 'ml-1.5 text-xs text-ink-muted'}>{n.persen}%</span>}</div> },
    { key: 'predikat', header: 'Predikat', cell: (n) => <span className="text-[13px]">{n.predikat || '-'}</span> },
    { key: 'status', header: 'Status', cell: (n) => <StatusBadge tone={n.status === 'DIPUBLIKASIKAN' ? 'success' : 'warning'}>{n.status === 'DIPUBLIKASIKAN' ? 'Terbit' : 'Draf'}</StatusBadge> },
  ];
  const aksi = (n: Baris) => (
    <div className="flex flex-wrap justify-end gap-2">
      <Button variant="ghost" size="sm" onClick={() => setLihat(n)} aria-label={`Lihat penilaian ${n.nama_siswa} ${n.materi ?? ''}`}><Eye className="h-4 w-4" aria-hidden="true" /> Lihat</Button>
      {n.status === 'DRAFT' && bolehUbah && (
        <Button variant="secondary" size="sm" onClick={() => { setRevisi(false); setFormUbah(keFormUbah(n)); setEdit(n); }} aria-label={`Ubah penilaian ${n.nama_siswa} ${n.materi ?? ''}`}><Pencil className="h-4 w-4" aria-hidden="true" /> Ubah</Button>
      )}
      {n.status === 'DIPUBLIKASIKAN' && bolehRevisi && (
        <Button variant="secondary" size="sm" onClick={() => { setRevisi(true); setAlasanRevisi(''); setFormUbah(keFormUbah(n)); setEdit(n); }} aria-label={`Revisi penilaian ${n.nama_siswa} ${n.materi ?? ''}`}><Pencil className="h-4 w-4" aria-hidden="true" /> Revisi</Button>
      )}
      {n.status === 'DRAFT' && bolehTerbit && (
        <Button size="sm" onClick={() => setTerbit([n])} aria-label={`Publikasikan penilaian ${n.nama_siswa} ${n.materi ?? ''}`}><Send className="h-4 w-4" aria-hidden="true" /> Terbitkan</Button>
      )}
    </div>
  );

  const sel = 'h-12 rounded-input border border-line-strong bg-surface px-3 text-[15px]';
  const loading = q.isLoading || (bolehKelas && kls.isLoading);
  const ubahField = (k: keyof FormUbah) => (e: { target: { value: string } }) => setFormUbah((f) => (f ? { ...f, [k]: e.target.value } : f));

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold">Nilai & Perkembangan</h1>
          <p className="text-sm text-ink-muted">Nilai berstatus <b>Draf</b> hanya terlihat staf. Setelah <b>diterbitkan</b>, nilai tampil di portal orang tua dan siswa dan tidak bisa diubah lagi.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {bolehTerbit && drafTampil.length > 0 && (
            <Button variant="secondary" onClick={() => setTerbit(drafTampil)}><Send className="h-4 w-4" aria-hidden="true" /> Terbitkan {drafTampil.length} draf</Button>
          )}
          {bolehTambah && <Button onClick={bukaInput}><Plus className="h-4 w-4" aria-hidden="true" /> Input nilai</Button>}
        </div>
      </div>
      {notice && (
        <div role="status" className="flex items-start justify-between gap-3 rounded-input bg-success-bg px-3.5 py-3 text-[13px] text-success">
          <span>{notice}</span>
          <button className="font-semibold" onClick={() => setNotice('')}>Tutup</button>
        </div>
      )}
      <div className="flex flex-wrap gap-2.5">
        <SearchBar value={cari} onChange={(v) => { setCari(v); setPage(1); }} placeholder="Cari siswa, kelas, materi..." label="Cari nilai" />
        {kelasList.length > 0 && <FilterSelect label="Kelas" value={fKelas} onChange={(v) => { setFKelas(v); setPage(1); }} options={[{ value: '', label: 'Semua' }, ...kelasList.map((k) => ({ value: k.kelas_id, label: k.nama_kelas }))]} />}
        <FilterSelect label="Jenis" value={fJenis} onChange={(v) => { setFJenis(v); setPage(1); }} options={[{ value: '', label: 'Semua' }, ...JENIS_NILAI.map((j) => ({ value: j, label: LABEL_JENIS[j] }))]} />
        <FilterSelect label="Status" value={fStatus} onChange={(v) => { setFStatus(v); setPage(1); }} options={[{ value: '', label: 'Semua' }, { value: 'DRAFT', label: 'Draf' }, { value: 'DIPUBLIKASIKAN', label: 'Terbit' }]} />
      </div>
      {loading ? (
        <LoadingSkeleton rows={5} />
      ) : q.isError ? (
        <ErrorState message={errorMessage(q.error)} onRetry={() => void q.refetch()} />
      ) : tersaring.length === 0 ? (
        <EmptyState title={baris.length ? 'Tidak ada nilai yang cocok' : 'Belum ada penilaian'} description="Gunakan tombol Input nilai untuk mengisi nilai satu kelas sekaligus." />
      ) : (
        <>
          <DataTable
            rows={hal.items}
            columns={kolom}
            rowKey={(n) => n.nilai_id}
            actions={aksi}
            card={(n) => (
              <div className="flex flex-col gap-1">
                <div className="flex items-start justify-between gap-2"><span className="font-bold">{n.nama_siswa}</span><StatusBadge tone={n.status === 'DIPUBLIKASIKAN' ? 'success' : 'warning'}>{n.status === 'DIPUBLIKASIKAN' ? 'Terbit' : 'Draf'}</StatusBadge></div>
                <div className="text-[13px]"><b className="tabular-nums">{angkaTampil(n)}</b>{n.persen !== null ? ` (${n.persen}%)` : ''}{n.predikat ? ` · ${n.predikat}` : ''}</div>
                <div className="text-xs text-ink-muted">{[n.nama_kelas, LABEL_JENIS[String(n.jenis_penilaian).toUpperCase()], n.materi, n.tanggal_penilaian ? formatTanggal(n.tanggal_penilaian) : ''].filter(Boolean).join(' · ')}</div>
              </div>
            )}
          />
          <Pagination page={hal.page} pageCount={hal.pageCount} total={tersaring.length} onPage={setPage} />
        </>
      )}
      {!bolehTerbit && (user?.role === 'ADMIN' || isGuru) && (
        <p className="text-xs text-ink-muted">Penerbitan nilai membutuhkan izin <b>verifikasi</b> menu NILAI. Saat ini izin itu belum aktif untuk role Anda.</p>
      )}

      {/* ---------- input nilai satu kelas ---------- */}
      <FormModal open={input} title="Input nilai" description="Isi data umum, lalu nilai tiap siswa. Baris tanpa nilai dilewati. Semua tersimpan sebagai Draf." submitLabel={`Simpan ${barisInput.filter((b) => b.nilai.trim()).length || ''} nilai`.replace('  ', ' ')} onClose={() => setInput(false)} onSubmit={simpanInput}>
        {galatInput.length > 0 && <ErrorBox message={galatInput.join(' • ')} />}
        <div className="grid gap-4 min-[480px]:grid-cols-2">
          <Field label="Kelas *">
            {(id) => (
              <select id={id} className={sel} value={umum.kelas_id} onChange={(e) => { const k = kelasList.find((x) => x.kelas_id === e.target.value); setUmum((u) => ({ ...u, kelas_id: e.target.value, pengajar_id: isGuru ? u.pengajar_id : String(k?.pengajar_id ?? '') })); setGalatInput([]); void isiPeserta(e.target.value); }}>
                <option value="">Pilih kelas…</option>
                {kelasList.map((k) => <option key={k.kelas_id} value={k.kelas_id}>{k.nama_kelas}</option>)}
              </select>
            )}
          </Field>
          {!isGuru && (
            <Field label="Pengajar *" hint="Otomatis pengajar kelas.">
              {(id, d) => (
                <select id={id} aria-describedby={d} className={sel} value={umum.pengajar_id} onChange={(e) => setUmum((u) => ({ ...u, pengajar_id: e.target.value }))}>
                  <option value="">Pilih pengajar…</option>
                  {guruList.map((g) => <option key={g.pengajar_id} value={g.pengajar_id}>{g.nama_lengkap}</option>)}
                </select>
              )}
            </Field>
          )}
          <Field label="Tanggal penilaian *">{(id) => <Input id={id} type="date" value={umum.tanggal_penilaian} onChange={(e) => setUmum((u) => ({ ...u, tanggal_penilaian: e.target.value }))} />}</Field>
          <Field label="Jenis penilaian *">
            {(id) => (
              <select id={id} className={sel} value={umum.jenis_penilaian} onChange={(e) => setUmum((u) => ({ ...u, jenis_penilaian: e.target.value }))}>
                {JENIS_NILAI.map((j) => <option key={j} value={j}>{LABEL_JENIS[j]}</option>)}
              </select>
            )}
          </Field>
          <Field label="Materi">{(id) => <Input id={id} value={umum.materi} maxLength={120} onChange={(e) => setUmum((u) => ({ ...u, materi: e.target.value }))} />}</Field>
          <Field label="Nilai maksimal *">{(id) => <Input id={id} inputMode="decimal" value={umum.nilai_maksimal} onChange={(e) => setUmum((u) => ({ ...u, nilai_maksimal: e.target.value }))} />}</Field>
        </div>
        <Field label="Indikator penilaian">{(id) => <Input id={id} value={umum.indikator_penilaian} maxLength={200} onChange={(e) => setUmum((u) => ({ ...u, indikator_penilaian: e.target.value }))} />}</Field>
        {umum.kelas_id && (
          <section aria-label="Nilai per siswa" className="flex flex-col gap-2">
            <h3 className="text-[13px] font-semibold">Nilai per siswa <span className="font-normal text-ink-muted">{sumberPeserta}</span></h3>
            {muatPeserta ? (
              <LoadingSkeleton rows={3} />
            ) : barisInput.length === 0 ? (
              <p className="rounded-input bg-background p-3 text-[13px] text-ink-muted">Kelas ini belum punya peserta aktif.</p>
            ) : (
              <div className="flex max-h-[45vh] flex-col overflow-y-auto rounded-input border border-line">
                {barisInput.map((b, i) => {
                  const galat = validasiAngka(b.nilai, umum.nilai_maksimal);
                  const ubahBaris = (k: keyof BarisInput) => (e: { target: { value: string } }) => setBarisInput((rows) => rows.map((r, j) => (j === i ? { ...r, [k]: e.target.value } : r)));
                  return (
                    <div key={b.siswa_id} className="grid grid-cols-[1fr_88px] gap-2 border-b border-line/70 px-3 py-2.5 last:border-0 tablet:grid-cols-[1fr_88px_90px_1.3fr]">
                      <div className="self-center text-sm font-semibold">{b.nama}</div>
                      <input aria-label={`Nilai ${b.nama}`} inputMode="decimal" value={b.nilai} onChange={ubahBaris('nilai')} placeholder={`0–${umum.nilai_maksimal}`} className={`h-10 rounded-input border px-2.5 text-[15px] tabular-nums ${galat ? 'border-danger' : 'border-line-strong'}`} />
                      <input aria-label={`Predikat ${b.nama}`} value={b.predikat} onChange={ubahBaris('predikat')} placeholder="Predikat" maxLength={30} className="h-10 rounded-input border border-line-strong px-2.5 text-[14px]" />
                      <input aria-label={`Deskripsi ${b.nama}`} value={b.deskripsi} onChange={ubahBaris('deskripsi')} placeholder="Deskripsi pencapaian (opsional)" maxLength={300} className="col-span-2 h-10 rounded-input border border-line-strong px-2.5 text-[14px] tablet:col-span-1" />
                      {galat && <p className="col-span-full text-xs text-danger">{galat}</p>}
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        )}
      </FormModal>

      {/* ---------- ubah satu penilaian ---------- */}
      <FormModal open={!!edit} title={revisi ? 'Revisi nilai terbit' : 'Ubah penilaian'} submitLabel={revisi ? 'Simpan revisi' : 'Simpan'} description={edit ? `${namaSiswa.get(edit.siswa_id) ?? edit.siswa_id} – ${nk(edit.kelas_id)}${revisi ? '. Nilai ini sudah dilihat orang tua; perubahan langsung tampil dan dicatat di audit log.' : ''}` : undefined} onClose={() => setEdit(null)} onSubmit={simpanUbah}>
        {formUbah && (
          <>
            {revisi && (
              <Field label="Alasan revisi *" hint="Contoh: salah ketik nilai, salah pilih materi.">
                {(id) => <Input id={id} value={alasanRevisi} onChange={(e) => setAlasanRevisi(e.target.value)} maxLength={200} />}
              </Field>
            )}
            <div className="grid gap-4 min-[480px]:grid-cols-2">
              <Field label="Tanggal penilaian *">{(id) => <Input id={id} type="date" value={formUbah.tanggal_penilaian} onChange={ubahField('tanggal_penilaian')} />}</Field>
              <Field label="Jenis penilaian">
                {(id) => (
                  <select id={id} className={sel} value={formUbah.jenis_penilaian} onChange={ubahField('jenis_penilaian')}>
                    {JENIS_NILAI.map((j) => <option key={j} value={j}>{LABEL_JENIS[j]}</option>)}
                  </select>
                )}
              </Field>
              <Field label="Nilai *">{(id) => <Input id={id} inputMode="decimal" value={formUbah.nilai} onChange={ubahField('nilai')} />}</Field>
              <Field label="Nilai maksimal *">{(id) => <Input id={id} inputMode="decimal" value={formUbah.nilai_maksimal} onChange={ubahField('nilai_maksimal')} />}</Field>
              <Field label="Materi">{(id) => <Input id={id} value={formUbah.materi} onChange={ubahField('materi')} />}</Field>
              <Field label="Predikat">{(id) => <Input id={id} value={formUbah.predikat} onChange={ubahField('predikat')} maxLength={30} />}</Field>
            </div>
            <Field label="Indikator penilaian">{(id) => <Input id={id} value={formUbah.indikator_penilaian} onChange={ubahField('indikator_penilaian')} />}</Field>
            {([['deskripsi_pencapaian', 'Deskripsi pencapaian'], ['kelebihan_siswa', 'Kelebihan siswa'], ['kendala_siswa', 'Kendala siswa'], ['rekomendasi_tindak_lanjut', 'Rekomendasi tindak lanjut'], ['catatan_pengajar', 'Catatan pengajar (internal)']] as const).map(([k, label]) => (
              <Field key={k} label={label}>
                {(id) => <textarea id={id} rows={2} maxLength={1000} value={formUbah[k]} onChange={ubahField(k)} className="rounded-input border border-line-strong px-3.5 py-2.5 text-[15px] focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20" />}
              </Field>
            ))}
          </>
        )}
      </FormModal>

      <DetailNilai n={lihat} nama={(id) => namaSiswa.get(id) ?? id} nk={nk} onClose={() => setLihat(null)} />

      <ConfirmationDialog
        open={!!terbit}
        title={terbit && terbit.length > 1 ? `Terbitkan ${terbit.length} nilai?` : 'Terbitkan nilai?'}
        message={<>Nilai yang diterbitkan <b>tampil di portal orang tua dan siswa</b> dan <b>tidak bisa diubah lagi</b>. Pastikan angkanya sudah benar.{terbit && terbit.length === 1 ? <> ({namaSiswa.get(terbit[0].siswa_id) ?? terbit[0].siswa_id}: {String(terbit[0].nilai)}/{String(terbit[0].nilai_maksimal)})</> : null}</>}
        confirmLabel="Terbitkan"
        onClose={() => setTerbit(null)}
        onConfirm={async () => {
          if (!terbit) return;
          let ok = 0;
          const gagal: string[] = [];
          for (const n of terbit) {
            try {
              await gradeCrud.publish(n.nilai_id);
              ok++;
            } catch (e) {
              gagal.push(`${namaSiswa.get(n.siswa_id) ?? n.siswa_id}: ${errorMessage(e)}`);
            }
          }
          if (ok) await segarkan(`${ok} nilai diterbitkan.`);
          if (gagal.length) throw new Error(gagal.join(' • '));
          setTerbit(null);
        }}
      />
    </div>
  );
}

function DetailNilai({ n, nama, nk, onClose }: { n: Nilai | null; nama: (id: string) => string; nk: (id: string) => string; onClose: () => void }) {
  const ref = useNativeDialog(!!n, onClose);
  const persen = n ? persenNilai(n.nilai, n.nilai_maksimal) : null;
  const baris: [string, unknown][] = n
    ? [
        ['Materi', n.materi], ['Indikator', n.indikator_penilaian], ['Predikat', n.predikat], ['Deskripsi pencapaian', n.deskripsi_pencapaian],
        ['Kelebihan siswa', n.kelebihan_siswa], ['Kendala siswa', n.kendala_siswa], ['Rekomendasi tindak lanjut', n.rekomendasi_tindak_lanjut], ['Catatan pengajar (internal)', n.catatan_pengajar],
      ]
    : [];
  return (
    <dialog ref={ref} aria-label="Detail penilaian" className={dialogClass}>
      {n && (
        <div className="flex max-h-[calc(100vh-24px)] flex-col gap-4 overflow-y-auto p-6">
          <div>
            <h2 className="text-lg font-bold">{nama(n.siswa_id)}</h2>
            <p className="text-[13px] text-ink-muted">{nk(n.kelas_id)} · {LABEL_JENIS[String(n.jenis_penilaian).toUpperCase()] ?? n.jenis_penilaian} · {n.tanggal_penilaian ? formatTanggal(n.tanggal_penilaian) : '-'}</p>
          </div>
          <div className="flex items-baseline gap-2"><span className="text-3xl font-extrabold tabular-nums">{String(n.nilai ?? '-')}</span><span className="text-ink-muted">/ {String(n.nilai_maksimal ?? '-')}{persen !== null ? ` · ${persen}%` : ''}</span></div>
          <dl className="flex flex-col gap-2.5 text-sm">
            {baris.filter(([, v]) => v !== '' && v !== null && v !== undefined).map(([k, v]) => (
              <div key={k}><dt className="text-xs text-ink-muted">{k}</dt><dd className="whitespace-pre-wrap">{String(v)}</dd></div>
            ))}
          </dl>
          <div className="flex justify-end"><Button onClick={onClose}>Tutup</Button></div>
        </div>
      )}
    </dialog>
  );
}
