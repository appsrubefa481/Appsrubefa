import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { LogIn, Pencil } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { Button, Card, Field, Input, StatusBadge } from '@/components/ui';
import { ErrorBox, FormModal } from '@/components/shared/Dialogs';
import { DataTable, FilterSelect, type Column } from '@/components/tables/ListTools';
import { EmptyState, ErrorState, LoadingSkeleton } from '@/components/shared/States';
import { absGuru, cekCatatGuru, STATUS_GURU, TONE_GURU, totalRekap, type RekapGuru, type SesiGuru } from '@/services/absGuruService';
import { errorMessage } from '@/services/apiClient';
import { tanggalJakarta } from '@/utils/dates';
import { formatHariTanggal } from '@/utils/format';
import { Judul, Notice, label, sel } from './AssessmentPages';

const awalBulan = (t: string) => `${t.slice(0, 8)}01`;
const persen = (v: number | null) => (v === null ? '-' : `${v}%`);

function Kartu({ judul, nilai, ket, tone }: { judul: string; nilai: string | number; ket?: string; tone?: string }) {
  return (
    <Card className="p-4">
      <div className="text-[12px] font-semibold uppercase text-ink-muted">{judul}</div>
      <div className={`mt-1 text-2xl font-bold ${tone ?? ''}`}>{nilai}</div>
      {ket && <div className="text-xs text-ink-muted">{ket}</div>}
    </Card>
  );
}

/** Dasbor Absensi Guru: admin melihat & mencatat semua guru; pengajar melihat rekap sendiri dan absen masuk. */
export function TeacherAttendancePage() {
  const { user } = useAuth();
  const uid = user?.user_id ?? 'anon';
  const admin = user?.role === 'SUPERADMIN' || user?.role === 'ADMIN';
  const qc = useQueryClient();
  const hari = tanggalJakarta();
  const [dari, setDari] = useState(awalBulan(hari));
  const [sampai, setSampai] = useState(hari);
  const [guru, setGuru] = useState('');
  const [status, setStatus] = useState('');
  const [notice, setNotice] = useState('');
  const [catat, setCatat] = useState<SesiGuru | null>(null);
  const [busy, setBusy] = useState('');
  const [galat, setGalat] = useState('');
  const f = { dari, sampai, pengajar_id: admin ? guru : '' };
  const q = useQuery({ queryKey: [uid, 'abs.teacher.dashboard', f], queryFn: () => absGuru.dashboard(f) });
  const d = q.data;
  const t = totalRekap(d?.rekap ?? []);
  const sesi = (d?.sesi ?? []).filter((s) => !status || s.kehadiran === status);
  const segarkan = () => qc.invalidateQueries({ queryKey: [uid, 'abs.teacher.dashboard'] });

  async function checkin(s: SesiGuru) {
    setBusy(s.sesi_id); setGalat('');
    try { const r = await absGuru.checkin(s.sesi_id); setNotice(`Absen masuk tercatat pukul ${r?.jam_masuk ?? ''}: ${label(r?.status)}.`); await segarkan(); }
    catch (e) { setNotice(''); setGalat(errorMessage(e)); }
    finally { setBusy(''); }
  }

  const kolomRekap: Column<RekapGuru>[] = [
    { key: 'nama', header: 'Guru', cell: (r) => <div><div className="font-semibold">{r.nama_pengajar}</div><div className="text-xs text-ink-muted">{r.jumlah_sesi} sesi{r.menggantikan ? ` · menggantikan ${r.menggantikan}` : ''}</div></div> },
    { key: 'hadir', header: 'Hadir', cell: (r) => <span className="text-[13px]">{r.HADIR} · terlambat {r.TERLAMBAT}</span> },
    { key: 'absen', header: 'Tidak hadir', cell: (r) => <span className="text-[13px]">izin {r.IZIN} · sakit {r.SAKIT} · alpa {r.ALPA} · diganti {r.DIGANTI}</span> },
    { key: 'belum', header: 'Belum dicatat', cell: (r) => (r.BELUM_DICATAT ? <StatusBadge tone="danger">{r.BELUM_DICATAT}</StatusBadge> : <span className="text-[13px]">0</span>) },
    { key: 'persen', header: '% Hadir', cell: (r) => <b className={r.persen_hadir !== null && r.persen_hadir < 80 ? 'text-danger' : ''}>{persen(r.persen_hadir)}</b> },
  ];
  const kolomSesi: Column<SesiGuru>[] = [
    { key: 'waktu', header: 'Waktu', cell: (s) => <div className="text-[13px]"><div className="font-semibold">{formatHariTanggal(s.tanggal)}</div><div className="text-ink-muted">{s.jam_mulai}–{s.jam_selesai}</div></div> },
    { key: 'kelas', header: 'Kelas', cell: (s) => <div className="text-[13px]"><div>{s.nama_kelas || s.kelas_id}</div><div className="text-xs text-ink-muted">{label(s.jenis_sesi)}</div></div> },
    ...(admin ? [{ key: 'guru', header: 'Guru', cell: (s: SesiGuru) => <span className="text-[13px]">{s.nama_pengajar}</span> }] : []),
    { key: 'hadir', header: 'Kehadiran guru', cell: (s) => (
      <div className="flex flex-col items-start gap-1">
        <StatusBadge tone={TONE_GURU[s.kehadiran] ?? 'neutral'}>{label(s.kehadiran)}</StatusBadge>
        <span className="text-xs text-ink-muted">{[s.jam_masuk && `masuk ${s.jam_masuk}`, s.sumber_kehadiran === 'OTOMATIS' && 'dari sesi selesai', s.nama_pengganti && `pengganti: ${s.nama_pengganti}`, s.keterangan].filter(Boolean).join(' · ')}</span>
      </div>
    ) },
  ];

  return (
    <div className="flex flex-col gap-5">
      <Judul title="Absensi Guru" sub={d ? `${d.rentang.dari} s.d. ${d.rentang.sampai}` : 'Memuat data...'} />
      <Notice text={notice} onClose={() => setNotice('')} />
      {galat && <ErrorBox message={galat} />}
      <div className="flex flex-wrap items-end gap-2.5">
        <Field label="Dari">{(id) => <Input id={id} type="date" value={dari} max={sampai} onChange={(e) => setDari(e.target.value)} className="w-44" />}</Field>
        <Field label="Sampai">{(id) => <Input id={id} type="date" value={sampai} min={dari} onChange={(e) => setSampai(e.target.value)} className="w-44" />}</Field>
        {admin && <FilterSelect label="Guru" value={guru} onChange={setGuru} options={[{ value: '', label: 'Semua guru' }, ...(d?.pengajar ?? []).map((p) => ({ value: p.pengajar_id, label: p.nama_lengkap || p.pengajar_id }))]} />}
        <FilterSelect label="Kehadiran" value={status} onChange={setStatus} options={[{ value: '', label: 'Semua' }, ...[...STATUS_GURU, 'BELUM DICATAT', 'HARI INI', 'TERJADWAL', 'BATAL'].map((s) => ({ value: s, label: label(s) }))]} />
      </div>
      {q.isLoading ? <LoadingSkeleton rows={5} /> : q.isError ? <ErrorState message={errorMessage(q.error)} onRetry={() => void q.refetch()} /> : d && (
        <>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
            <Kartu judul="Persentase hadir" nilai={persen(t.persen)} ket="hadir + terlambat" tone={t.persen !== null && t.persen < 80 ? 'text-danger' : 'text-success'} />
            <Kartu judul="Sesi" nilai={t.jumlah_sesi} ket="tidak termasuk sesi batal" />
            <Kartu judul="Terlambat" nilai={t.terlambat} />
            <Kartu judul="Izin / sakit / alpa" nilai={`${t.izinSakit} / ${t.alpa}`} ket={t.diganti ? `${t.diganti} sesi diganti` : undefined} />
            <Kartu judul="Belum dicatat" nilai={t.belum} ket="sesi lewat tanpa catatan" tone={t.belum ? 'text-danger' : ''} />
          </div>
          {admin && d.rekap.length > 0 && (
            <section className="flex flex-col gap-2">
              <h2 className="text-base font-bold">Rekap per guru</h2>
              <DataTable rows={d.rekap} columns={kolomRekap} rowKey={(r) => r.pengajar_id}
                card={(r) => <div className="flex items-start justify-between gap-2"><div><div className="font-bold">{r.nama_pengajar}</div><div className="text-xs text-ink-muted">{r.jumlah_sesi} sesi · belum dicatat {r.BELUM_DICATAT}</div></div><b>{persen(r.persen_hadir)}</b></div>} />
            </section>
          )}
          <section className="flex flex-col gap-2">
            <h2 className="text-base font-bold">Sesi mengajar</h2>
            {!sesi.length ? <EmptyState title="Tidak ada sesi" description="Belum ada sesi belajar pada rentang/filter ini. Sesi dibuat di menu Sesi Belajar & Peserta." /> : (
              <DataTable rows={sesi} columns={kolomSesi} rowKey={(s) => s.sesi_id}
                actions={(s) => (
                  <div className="flex flex-wrap justify-end gap-2">
                    {s.bisa_checkin && <Button size="sm" loading={busy === s.sesi_id} onClick={() => void checkin(s)} aria-label={`Absen masuk ${s.nama_kelas}`}><LogIn className="h-4 w-4" aria-hidden="true" /> Absen masuk</Button>}
                    {admin && s.kehadiran !== 'BATAL' && <Button variant="secondary" size="sm" onClick={() => setCatat(s)} aria-label={`Catat kehadiran ${s.nama_pengajar} ${s.tanggal}`}><Pencil className="h-4 w-4" aria-hidden="true" /> Catat</Button>}
                  </div>
                )}
                card={(s) => <div className="flex flex-col gap-1"><div className="flex items-start justify-between gap-2"><div className="font-bold">{s.nama_kelas || s.kelas_id}</div><StatusBadge tone={TONE_GURU[s.kehadiran] ?? 'neutral'}>{label(s.kehadiran)}</StatusBadge></div><div className="text-xs text-ink-muted">{formatHariTanggal(s.tanggal)} · {s.jam_mulai}–{s.jam_selesai}{admin ? ` · ${s.nama_pengajar}` : ''}</div></div>} />
            )}
            {d.terpotong && <p className="text-xs text-warning">Hanya 500 sesi pertama yang ditampilkan. Persempit rentang tanggal.</p>}
          </section>
          <p className="text-xs text-ink-muted">Sesi yang sudah difinalisasi dianggap hadir bila belum ada catatan. Absen masuk guru dibuka 60 menit sebelum sesi; lewat 10 menit dari jam mulai tercatat terlambat.</p>
        </>
      )}
      <CatatGuru sesi={catat} pengajar={d?.pengajar ?? []} hariIni={d?.hari_ini ?? hari} onClose={() => setCatat(null)} onSaved={async (m) => { setCatat(null); setNotice(m); await segarkan(); }} />
    </div>
  );
}

function CatatGuru({ sesi, pengajar, hariIni, onClose, onSaved }: { sesi: SesiGuru | null; pengajar: { pengajar_id: string; nama_lengkap: string }[]; hariIni: string; onClose: () => void; onSaved: (m: string) => void }) {
  const [f, setF] = useState({ status: 'HADIR', pengganti_id: '', jam_masuk: '', keterangan: '' });
  const [buka, setBuka] = useState('');
  if (sesi && buka !== sesi.sesi_id) {
    setBuka(sesi.sesi_id);
    const awal = ['HADIR', 'TERLAMBAT', 'IZIN', 'SAKIT', 'ALPA', 'DIGANTI'].includes(sesi.kehadiran) ? sesi.kehadiran : sesi.tanggal > hariIni ? 'IZIN' : 'HADIR';
    setF({ status: awal, pengganti_id: sesi.pengganti_id, jam_masuk: sesi.jam_masuk, keterangan: sesi.keterangan });
  }
  if (!sesi && buka) setBuka('');
  const masaDepan = !!sesi && sesi.tanggal > hariIni;
  return (
    <FormModal open={!!sesi} title="Catat kehadiran guru" description={sesi ? `${sesi.nama_pengajar} · ${sesi.nama_kelas || sesi.kelas_id} · ${formatHariTanggal(sesi.tanggal)} ${sesi.jam_mulai}` : ''} onClose={onClose}
      onSubmit={async () => {
        if (!sesi) return;
        const err = cekCatatGuru(f, sesi.pengajar_id);
        if (err) throw new Error(err);
        try { await absGuru.record({ sesi_id: sesi.sesi_id, status: f.status, pengganti_id: f.status === 'DIGANTI' ? f.pengganti_id : '', jam_masuk: ['HADIR', 'TERLAMBAT'].includes(f.status) ? f.jam_masuk : '', keterangan: f.keterangan.trim() }); }
        catch (e) { throw new Error(errorMessage(e)); }
        onSaved(`Kehadiran ${sesi.nama_pengajar} dicatat: ${label(f.status)}.`);
      }}>
      <Field label="Status kehadiran" hint={masaDepan ? 'Sesi belum berlangsung: hanya izin, sakit, atau diganti.' : undefined}>
        {(id, dsc) => <select id={id} aria-describedby={dsc} className={sel} value={f.status} onChange={(e) => setF((o) => ({ ...o, status: e.target.value }))}>{STATUS_GURU.filter((s) => !masaDepan || ['IZIN', 'SAKIT', 'DIGANTI'].includes(s)).map((s) => <option key={s} value={s}>{label(s)}</option>)}</select>}
      </Field>
      {f.status === 'DIGANTI' && (
        <Field label="Guru pengganti">{(id) => <select id={id} className={sel} value={f.pengganti_id} onChange={(e) => setF((o) => ({ ...o, pengganti_id: e.target.value }))}><option value="">Pilih guru</option>{pengajar.filter((p) => p.pengajar_id !== sesi?.pengajar_id).map((p) => <option key={p.pengajar_id} value={p.pengajar_id}>{p.nama_lengkap || p.pengajar_id}</option>)}</select>}</Field>
      )}
      {['HADIR', 'TERLAMBAT'].includes(f.status) && <Field label="Jam masuk (opsional)">{(id) => <Input id={id} type="time" value={f.jam_masuk} onChange={(e) => setF((o) => ({ ...o, jam_masuk: e.target.value }))} />}</Field>}
      <Field label={['IZIN', 'SAKIT', 'ALPA', 'DIGANTI'].includes(f.status) ? 'Keterangan' : 'Keterangan (opsional)'}>{(id) => <Input id={id} value={f.keterangan} maxLength={300} onChange={(e) => setF((o) => ({ ...o, keterangan: e.target.value }))} />}</Field>
    </FormModal>
  );
}
