import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { CalendarOff, LogIn, NotebookPen } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { Button, Card, Field, Input, StatusBadge } from '@/components/ui';
import { ErrorBox, FormModal } from '@/components/shared/Dialogs';
import { DataTable, FilterSelect, type Column } from '@/components/tables/ListTools';
import { EmptyState, ErrorState, LoadingSkeleton } from '@/components/shared/States';
import { absGuru, AGENDA_MAKS, cekAgenda, cekIzinGuru, jadwalHariIni, perluAgenda, TONE_GURU, type JadwalGuru } from '@/services/absGuruService';
import { errorMessage } from '@/services/apiClient';
import { tambahHari, tanggalJakarta } from '@/utils/dates';
import { formatHariTanggal } from '@/utils/format';
import { Judul, Notice, label, sel } from './AssessmentPages';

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

/** Absensi Saya (guru): diisi sendiri per jadwal mengajar; hanya terlihat oleh guru itu. */
export function TeacherAttendancePage() {
  const { user } = useAuth();
  const uid = user?.user_id ?? 'anon';
  const qc = useQueryClient();
  const hari = tanggalJakarta();
  const [dari, setDari] = useState(`${hari.slice(0, 8)}01`);
  const [sampai, setSampai] = useState(tambahHari(hari, 14));
  const [status, setStatus] = useState('');
  const [notice, setNotice] = useState('');
  const [galat, setGalat] = useState('');
  const [izin, setIzin] = useState<JadwalGuru | null>(null);
  const [agenda, setAgenda] = useState<{ j: JadwalGuru; mode: 'checkin' | 'agenda' } | null>(null);
  const f = { dari, sampai };
  const q = useQuery({ queryKey: [uid, 'abs.teacher.dashboard', f], queryFn: () => absGuru.dashboard(f), enabled: user?.role === 'PENGAJAR' });
  const segarkan = () => qc.invalidateQueries({ queryKey: [uid, 'abs.teacher.dashboard'] });

  if (user?.role !== 'PENGAJAR') return <EmptyState title="Khusus guru" description="Absensi guru diisi dan hanya bisa dilihat oleh masing-masing guru." />;
  const d = q.data, rk = d?.rekap;
  const sesi = (d?.sesi ?? []).filter((s) => !status || s.kehadiran === status);
  const hariIni = d ? jadwalHariIni(d.sesi, d.hari_ini) : [];

  const aksi = (s: JadwalGuru) => (
    <div className="flex flex-wrap justify-end gap-2">
      {s.bisa_checkin && <Button size="sm" onClick={() => { setGalat(''); setAgenda({ j: s, mode: 'checkin' }); }} aria-label={`Absen masuk ${s.nama_kelas} ${s.tanggal} ${s.jam_mulai}`}><LogIn className="h-4 w-4" aria-hidden="true" /> Absen masuk</Button>}
      {!s.bisa_checkin && s.bisa_agenda && <Button variant={perluAgenda(s) ? 'primary' : 'secondary'} size="sm" onClick={() => { setGalat(''); setAgenda({ j: s, mode: 'agenda' }); }} aria-label={`Agenda kelas ${s.nama_kelas} ${s.tanggal} ${s.jam_mulai}`}><NotebookPen className="h-4 w-4" aria-hidden="true" /> {perluAgenda(s) ? 'Isi agenda' : 'Ubah agenda'}</Button>}
      {s.bisa_izin && <Button variant="secondary" size="sm" onClick={() => setIzin(s)} aria-label={`Izin atau sakit ${s.nama_kelas} ${s.tanggal} ${s.jam_mulai}`}><CalendarOff className="h-4 w-4" aria-hidden="true" /> Izin/Sakit</Button>}
    </div>
  );
  const ket = (s: JadwalGuru) => [s.jam_masuk && `masuk ${s.jam_masuk}`, s.sumber_kehadiran === 'OTOMATIS' && 'dari sesi selesai', s.keterangan].filter(Boolean).join(' · ');
  const agendaTeks = (s: JadwalGuru) => (s.materi_ajar ? <span className="text-xs"><b>Materi:</b> {s.materi_ajar}{s.kegiatan_pembelajaran ? ` · ${s.kegiatan_pembelajaran}` : ''}</span> : perluAgenda(s) ? <StatusBadge tone="warning">Agenda belum diisi</StatusBadge> : null);
  const kolom: Column<JadwalGuru>[] = [
    { key: 'waktu', header: 'Jadwal', cell: (s) => <div className="text-[13px]"><div className="font-semibold">{formatHariTanggal(s.tanggal)}</div><div className="text-ink-muted">{s.jam_mulai}–{s.jam_selesai}</div></div> },
    { key: 'kelas', header: 'Kelas', cell: (s) => <span className="text-[13px]">{s.nama_kelas || s.kelas_id}</span> },
    { key: 'agenda', header: 'Agenda kelas', cell: (s) => <div className="max-w-[260px]">{agendaTeks(s) ?? <span className="text-xs text-ink-muted">-</span>}</div> },
    { key: 'hadir', header: 'Kehadiran', cell: (s) => <div className="flex flex-col items-start gap-1"><StatusBadge tone={TONE_GURU[s.kehadiran] ?? 'neutral'}>{label(s.kehadiran)}</StatusBadge>{ket(s) && <span className="text-xs text-ink-muted">{ket(s)}</span>}</div> },
  ];

  return (
    <div className="flex flex-col gap-5">
      <Judul title="Absensi Saya" sub="Diisi sendiri per jadwal mengajar · hanya terlihat oleh Anda" />
      <Notice text={notice} onClose={() => setNotice('')} />
      {galat && <ErrorBox message={galat} />}
      {q.isLoading ? <LoadingSkeleton rows={5} /> : q.isError ? <ErrorState message={errorMessage(q.error)} onRetry={() => void q.refetch()} /> : d && rk && (
        <>
          <Card className="flex flex-col gap-3 p-5">
            <h2 className="text-base font-bold">Jadwal hari ini · {formatHariTanggal(d.hari_ini)}</h2>
            {!hariIni.length ? <p className="text-[14px] text-ink-muted">Tidak ada jadwal mengajar hari ini.</p> : (
              <ul className="flex flex-col gap-2">
                {hariIni.map((s) => (
                  <li key={s.sesi_id} className="flex flex-wrap items-center justify-between gap-3 rounded-input border border-line p-3">
                    <div><div className="font-semibold">{s.jam_mulai}–{s.jam_selesai} · {s.nama_kelas || s.kelas_id}</div><div className="mt-1 flex flex-wrap items-center gap-2"><StatusBadge tone={TONE_GURU[s.kehadiran] ?? 'neutral'}>{label(s.kehadiran)}</StatusBadge><span className="text-xs text-ink-muted">{ket(s) || (s.bisa_checkin ? '' : s.kehadiran === 'HARI INI' ? 'absen masuk dibuka 60 menit sebelum mulai' : '')}</span></div></div>
                    {aksi(s)}
                  </li>
                ))}
              </ul>
            )}
          </Card>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
            <Kartu judul="Persentase hadir" nilai={persen(rk.persen_hadir)} ket="hadir + terlambat" tone={rk.persen_hadir !== null && rk.persen_hadir < 80 ? 'text-danger' : 'text-success'} />
            <Kartu judul="Hadir / terlambat" nilai={`${rk.HADIR} / ${rk.TERLAMBAT}`} />
            <Kartu judul="Izin / sakit" nilai={`${rk.IZIN} / ${rk.SAKIT}`} />
            <Kartu judul="Tidak absen" nilai={rk.TIDAK_ABSEN} ket="jadwal lewat tanpa absen" tone={rk.TIDAK_ABSEN ? 'text-danger' : ''} />
            <Kartu judul="Agenda belum diisi" nilai={rk.AGENDA_KOSONG ?? '-'} ket="jadwal hadir tanpa agenda" tone={rk.AGENDA_KOSONG ? 'text-warning' : ''} />
          </div>
          <section className="flex flex-col gap-3">
            <div className="flex flex-wrap items-end gap-2.5">
              <Field label="Dari">{(id) => <Input id={id} type="date" value={dari} max={sampai} onChange={(e) => setDari(e.target.value)} className="w-44" />}</Field>
              <Field label="Sampai">{(id) => <Input id={id} type="date" value={sampai} min={dari} onChange={(e) => setSampai(e.target.value)} className="w-44" />}</Field>
              <FilterSelect label="Kehadiran" value={status} onChange={setStatus} options={[{ value: '', label: 'Semua' }, ...['HADIR', 'TERLAMBAT', 'IZIN', 'SAKIT', 'TIDAK ABSEN', 'HARI INI', 'TERJADWAL', 'BATAL'].map((s) => ({ value: s, label: label(s) }))]} />
            </div>
            {!sesi.length ? <EmptyState title="Tidak ada jadwal" description="Belum ada jadwal mengajar Anda pada rentang ini. Jadwal diatur admin di menu Jadwal." /> : (
              <DataTable rows={sesi} columns={kolom} rowKey={(s) => s.sesi_id} actions={aksi}
                card={(s) => <div className="flex flex-col gap-1"><div className="flex items-start justify-between gap-2"><div className="font-bold">{s.nama_kelas || s.kelas_id}</div><StatusBadge tone={TONE_GURU[s.kehadiran] ?? 'neutral'}>{label(s.kehadiran)}</StatusBadge></div><div className="text-xs text-ink-muted">{formatHariTanggal(s.tanggal)} · {s.jam_mulai}–{s.jam_selesai}{ket(s) ? ` · ${ket(s)}` : ''}</div></div>} />
            )}
          </section>
          <p className="text-xs text-ink-muted">Absen masuk dibuka 60 menit sebelum jadwal; lewat 10 menit dari jam mulai tercatat terlambat. Saat absen masuk, materi yang diajarkan wajib diisi; agenda bisa dilengkapi sampai 7 hari setelah jadwal. Izin/sakit diajukan untuk jadwal hari ini atau yang akan datang. Jadwal yang lewat tanpa absen tercatat “tidak absen”.</p>
        </>
      )}
      <AgendaGuru buka={agenda} onClose={() => setAgenda(null)} onSaved={async (m) => { setAgenda(null); setGalat(''); setNotice(m); await segarkan(); }} />
      <IzinGuru jadwal={izin} onClose={() => setIzin(null)} onSaved={async (m) => { setIzin(null); setGalat(''); setNotice(m); await segarkan(); }} />
    </div>
  );
}

function IzinGuru({ jadwal, onClose, onSaved }: { jadwal: JadwalGuru | null; onClose: () => void; onSaved: (m: string) => void }) {
  const [f, setF] = useState({ status: 'IZIN', keterangan: '' });
  const [buka, setBuka] = useState('');
  if (jadwal && buka !== jadwal.sesi_id) { setBuka(jadwal.sesi_id); setF({ status: jadwal.kehadiran === 'SAKIT' ? 'SAKIT' : 'IZIN', keterangan: jadwal.keterangan }); }
  if (!jadwal && buka) setBuka('');
  return (
    <FormModal open={!!jadwal} title="Izin / sakit" submitLabel="Kirim" description={jadwal ? `${jadwal.nama_kelas || jadwal.kelas_id} · ${formatHariTanggal(jadwal.tanggal)} ${jadwal.jam_mulai}` : ''} onClose={onClose}
      onSubmit={async () => {
        if (!jadwal) return;
        const err = cekIzinGuru(f);
        if (err) throw new Error(err);
        try { await absGuru.izin({ sesi_id: jadwal.sesi_id, status: f.status as 'IZIN' | 'SAKIT', keterangan: f.keterangan.trim() }); } catch (e) { throw new Error(errorMessage(e)); }
        onSaved(`${label(f.status)} tercatat untuk ${formatHariTanggal(jadwal.tanggal)} ${jadwal.jam_mulai}.`);
      }}>
      <Field label="Jenis">{(id) => <select id={id} className={sel} value={f.status} onChange={(e) => setF((o) => ({ ...o, status: e.target.value }))}><option value="IZIN">Izin</option><option value="SAKIT">Sakit</option></select>}</Field>
      <Field label="Keterangan" hint="Minimal 3 karakter.">{(id, dsc) => <Input id={id} aria-describedby={dsc} value={f.keterangan} maxLength={300} onChange={(e) => setF((o) => ({ ...o, keterangan: e.target.value }))} />}</Field>
    </FormModal>
  );
}

/** Batch 24d: absen masuk + agenda kelas (materi wajib), atau isi/ubah agenda jadwal yang sudah hadir. */
function AgendaGuru({ buka, onClose, onSaved }: { buka: { j: JadwalGuru; mode: 'checkin' | 'agenda' } | null; onClose: () => void; onSaved: (m: string) => void }) {
  const kosong = { materi_ajar: '', kegiatan_pembelajaran: '', catatan_kelas: '' };
  const [f, setF] = useState(kosong);
  const [kunci, setKunci] = useState('');
  const k = buka ? `${buka.mode}|${buka.j.sesi_id}` : '';
  if (k !== kunci) { setKunci(k); if (buka) setF({ materi_ajar: buka.j.materi_ajar ?? '', kegiatan_pembelajaran: buka.j.kegiatan_pembelajaran ?? '', catatan_kelas: buka.j.catatan_kelas ?? '' }); }
  const j = buka?.j, checkin = buka?.mode === 'checkin';
  const set = (n: keyof typeof kosong) => (e: { target: { value: string } }) => setF((o) => ({ ...o, [n]: e.target.value }));
  return (
    <FormModal open={!!buka} title={checkin ? 'Absen masuk & agenda kelas' : 'Agenda kelas'} submitLabel={checkin ? 'Absen masuk' : 'Simpan agenda'}
      description={j ? `${j.nama_kelas || j.kelas_id} · ${formatHariTanggal(j.tanggal)} ${j.jam_mulai}–${j.jam_selesai}` : ''} onClose={onClose}
      onSubmit={async () => {
        if (!j) return;
        const a = { materi_ajar: f.materi_ajar.trim(), kegiatan_pembelajaran: f.kegiatan_pembelajaran.trim(), catatan_kelas: f.catatan_kelas.trim() };
        const err = cekAgenda(a);
        if (err) throw new Error(err);
        try {
          if (checkin) { const r = await absGuru.checkin(j.sesi_id, a); onSaved(`Absen masuk tercatat pukul ${r?.jam_masuk ?? ''} (${label(r?.status).toLowerCase()}) beserta agenda kelas.`); }
          else { await absGuru.agenda(j.sesi_id, a); onSaved(`Agenda kelas ${formatHariTanggal(j.tanggal)} ${j.jam_mulai} tersimpan.`); }
        } catch (e) { throw new Error(errorMessage(e)); }
      }}>
      <Field label="Materi yang diajarkan" hint="Wajib, minimal 3 karakter.">{(id, dsc) => <Input id={id} aria-describedby={dsc} value={f.materi_ajar} maxLength={AGENDA_MAKS.materi_ajar} onChange={set('materi_ajar')} placeholder="Contoh: Pecahan senilai" />}</Field>
      <Field label="Kegiatan pembelajaran" hint="Opsional.">{(id, dsc) => <textarea id={id} aria-describedby={dsc} className={`${sel} min-h-[80px] py-2`} value={f.kegiatan_pembelajaran} maxLength={AGENDA_MAKS.kegiatan_pembelajaran} onChange={set('kegiatan_pembelajaran')} placeholder="Contoh: Diskusi kelompok dan latihan soal 1–10" />}</Field>
      <Field label="Catatan kelas" hint="Opsional. Misalnya siswa yang perlu perhatian atau PR.">{(id, dsc) => <textarea id={id} aria-describedby={dsc} className={`${sel} min-h-[80px] py-2`} value={f.catatan_kelas} maxLength={AGENDA_MAKS.catatan_kelas} onChange={set('catatan_kelas')} />}</Field>
      {checkin && <p className="text-xs text-ink-muted">Kegiatan dan catatan bisa dilengkapi nanti, sampai 7 hari setelah jadwal.</p>}
    </FormModal>
  );
}
