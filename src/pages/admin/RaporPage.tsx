import { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Copy, Eye, Printer, X } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { Button, StatusBadge } from '@/components/ui';
import { DataTable, FilterSelect, type Column } from '@/components/tables/ListTools';
import { dialogClass, ErrorBox, useNativeDialog } from '@/components/shared/Dialogs';
import { EmptyState, ErrorState, LoadingSkeleton } from '@/components/shared/States';
import { useLembaga } from '@/components/shared/BrandLembaga';
import { ApiError, errorMessage } from '@/services/apiClient';
import { classCrud } from '@/services/classService';
import { logoDataUrl } from '@/services/lembagaService';
import { angka, htmlRapor, labelBulan, labelStatus, MAKS_CATATAN, persen, pilihanBulan, predikat, raporService, selisih, sorotan, teksWa, type RaporKelas, type RaporSiswa } from '@/services/raporService';
import { cetakHtml } from '@/utils/cetak';
import { tanggalJakarta } from '@/utils/dates';
import { formatTanggal } from '@/utils/format';
import { Judul, Notice } from './AssessmentPages';

const toneNilai = (p: number | null) => (p === null ? 'neutral' : p >= 75 ? 'success' : p >= 60 ? 'warning' : 'danger');
const jumlahHadir = (r: RaporSiswa) => r.hadir.HADIR + r.hadir.TERLAMBAT;

/** Rapor bulanan per kelas: dihitung otomatis dari absensi, latihan di aplikasi, dan nilai guru yang sudah dipublikasikan. */
export function RaporPage() {
  const { user } = useAuth();
  const uid = user?.user_id ?? 'anon';
  const lembaga = useLembaga();
  const hariIni = tanggalJakarta();
  const [bulan, setBulan] = useState(hariIni.slice(0, 7));
  const [kelas, setKelas] = useState('');
  const [buka, setBuka] = useState<string | null>(null);
  const [notice, setNotice] = useState('');
  const [galat, setGalat] = useState('');
  const kls = useQuery({ queryKey: [uid, 'classes.list'], queryFn: classCrud.list, retry: false });
  const daftarKelas = (kls.data ?? []).filter((k) => user?.role !== 'PENGAJAR' || !user.terkait_id || k.pengajar_id === user.terkait_id);
  const q = useQuery({ queryKey: [uid, 'rapor.get', bulan, kelas], queryFn: () => raporService.kelas(bulan, kelas), enabled: !!kelas, retry: false });
  const siswa = q.data?.siswa ?? [];

  function cetak(rows: RaporSiswa[]) {
    if (!q.data) return;
    const ok = cetakHtml(`Rapor ${labelBulan(bulan)}${rows.length === 1 ? ` - ${rows[0]!.nama_lengkap}` : ''}`, htmlRapor(rows, q.data, { nama: lembaga.nama_lembaga, logo: logoDataUrl(lembaga.logo) }, formatTanggal(hariIni)));
    setGalat(ok ? '' : 'Jendela cetak diblokir browser. Izinkan pop-up untuk alamat ini, lalu coba lagi.');
  }

  const kolom: Column<RaporSiswa>[] = [
    { key: 'nama', header: 'Siswa', cell: (r) => <div><div className="font-semibold">{r.nama_lengkap}</div><div className="text-xs text-ink-muted">{r.nomor_induk || '-'}</div></div> },
    { key: 'hadir', header: 'Kehadiran', cell: (r) => (r.hadir.total ? <div><span className="font-semibold">{persen(r.hadir.persen)}</span><div className="text-xs text-ink-muted">{jumlahHadir(r)} dari {r.hadir.total} pertemuan</div></div> : <span className="text-ink-muted">Belum ada data</span>) },
    { key: 'rata', header: 'Rata-rata nilai', cell: (r) => <div className="flex items-center gap-2"><span className="font-semibold">{angka(r.rata)}</span><StatusBadge tone={toneNilai(r.rata)}>{predikat(r.rata)}</StatusBadge></div> },
    { key: 'lewat', header: 'Belum dikerjakan', cell: (r) => (r.terlewat.length ? `${r.terlewat.length} tugas` : '-') },
    { key: 'cat', header: 'Catatan', cell: (r) => (r.catatan.length ? 'Ada' : <span className="text-ink-muted">Belum</span>) },
  ];
  const belumPasang = q.error instanceof ApiError && q.error.code === 'ACTION_NOT_FOUND';
  const terpilih = siswa.find((r) => r.siswa_id === buka) ?? null;

  return (
    <div className="flex flex-col gap-5">
      <Judul title="Rapor Bulanan" sub="Kehadiran, latihan, dan tugas siswa dalam satu bulan" action={siswa.length > 0 && <Button onClick={() => cetak(siswa)}><Printer className="h-4 w-4" aria-hidden="true" /> Cetak semua ({siswa.length})</Button>} />
      <Notice text={notice} onClose={() => setNotice('')} />
      {galat && <ErrorBox message={galat} />}
      <div className="flex flex-wrap items-end gap-3">
        <FilterSelect label="Bulan" value={bulan} onChange={setBulan} options={pilihanBulan(hariIni)} />
        <FilterSelect label="Kelas" value={kelas} onChange={setKelas} options={[{ value: '', label: kls.isLoading ? 'Memuat kelas...' : 'Pilih kelas' }, ...daftarKelas.map((k) => ({ value: k.kelas_id, label: String(k.nama_kelas ?? k.kelas_id) }))]} />
      </div>
      {q.data?.sementara && <p className="rounded-input bg-info-bg px-3.5 py-3 text-[13px] text-info">Bulan ini belum selesai, jadi angkanya masih bisa berubah.</p>}
      {q.data && !q.data.assessment && <p className="rounded-input bg-warning-bg px-3.5 py-3 text-[13px] text-warning">Database Assessment belum disiapkan. Rapor hanya memuat absensi dan nilai guru.</p>}
      {kls.isError ? <ErrorState message={errorMessage(kls.error)} onRetry={() => void kls.refetch()} />
        : !kelas ? <EmptyState title="Pilih kelas" description="Rapor semua siswa di kelas itu akan dihitung otomatis." />
        : q.isLoading ? <LoadingSkeleton rows={5} />
        : belumPasang ? <EmptyState title="Backend rapor belum dipasang" description="Pasang Batch 32a di Apps Script, lalu terbitkan versi baru." />
        : q.isError ? <ErrorState message={errorMessage(q.error)} onRetry={() => void q.refetch()} />
        : !siswa.length ? <EmptyState title="Belum ada siswa" description="Kelas ini belum memiliki siswa pada bulan tersebut." />
        : <DataTable rows={siswa} columns={kolom} rowKey={(r) => r.siswa_id}
            actions={(r) => <Button size="sm" variant="secondary" onClick={() => setBuka(r.siswa_id)} aria-label={`Buka rapor ${r.nama_lengkap}`}><Eye className="h-4 w-4" aria-hidden="true" /> Buka rapor</Button>}
            card={(r) => (
              <div className="flex flex-col gap-1.5">
                <div className="flex items-start justify-between gap-2"><div className="font-bold">{r.nama_lengkap}</div><StatusBadge tone={toneNilai(r.rata)}>{predikat(r.rata)}</StatusBadge></div>
                <div className="text-[13px] text-ink-muted">Hadir {persen(r.hadir.persen)} · Nilai {angka(r.rata)}{r.terlewat.length ? ` · ${r.terlewat.length} tugas belum dikerjakan` : ''}</div>
              </div>
            )} />}
      <DialogRapor r={terpilih} data={q.data ?? null} kunci={[uid, 'rapor.get', bulan, kelas]} onClose={() => setBuka(null)} onCetak={(r) => cetak([r])} lembaga={lembaga.nama_lembaga} />
    </div>
  );
}

function Angka({ judul, nilai, ket, banding }: { judul: string; nilai: string; ket: string; banding: string }) {
  return <div className="flex-1 rounded-xl bg-background p-4"><div className="text-[13px] text-ink-muted">{judul}</div><div className="text-2xl font-extrabold">{nilai}</div><div className="text-[13px]">{ket}</div>{banding && <div className="text-xs text-ink-muted">{banding}</div>}</div>;
}

function DialogRapor({ r, data, kunci, onClose, onCetak, lembaga }: { r: RaporSiswa | null; data: RaporKelas | null; kunci: unknown[]; onClose: () => void; onCetak: (r: RaporSiswa) => void; lembaga: string }) {
  const ref = useNativeDialog(!!r, onClose);
  const qc = useQueryClient();
  const { user, can } = useAuth();
  const bolehCatat = can('NILAI', 'ubah') || can('NILAI', 'tambah');
  const milik = r?.catatan.find((c) => c.milik_saya)?.teks ?? '';
  const [teks, setTeks] = useState('');
  const [busy, setBusy] = useState(false);
  const [galat, setGalat] = useState('');
  const [info, setInfo] = useState('');
  useEffect(() => { setTeks(milik); }, [r?.siswa_id, milik]);
  useEffect(() => { setGalat(''); setInfo(''); }, [r?.siswa_id]);
  const s = r ? sorotan(r) : null;

  async function simpan() {
    if (!r || !data) return;
    setBusy(true); setGalat(''); setInfo('');
    try {
      const h = await raporService.simpanCatatan(data.bulan, r.siswa_id, teks);
      qc.setQueryData<RaporKelas>(kunci, (d) => d && { ...d, siswa: d.siswa.map((x) => (x.siswa_id !== r.siswa_id ? x : { ...x, catatan: [...x.catatan.filter((c) => !c.milik_saya), ...(h.catatan ? [{ nama: user?.nama_lengkap ?? '', teks: h.catatan, milik_saya: true }] : [])] })) });
      setInfo('Catatan tersimpan.');
    } catch (e) { setGalat(errorMessage(e)); }
    finally { setBusy(false); }
  }
  async function salin() {
    if (!r || !data) return;
    try { await navigator.clipboard.writeText(teksWa(r, data.bulan, lembaga)); setInfo('Ringkasan disalin. Tempel di WhatsApp orang tua.'); }
    catch { setGalat('Ringkasan gagal disalin oleh browser.'); }
  }

  return (
    <dialog ref={ref} aria-labelledby="judul-rapor" className={dialogClass}>
      {r && data && s && (
        <div className="flex max-h-[calc(100vh-24px)] flex-col">
          <header className="flex items-start justify-between gap-3 border-b border-line px-6 py-4">
            <div><h2 id="judul-rapor" className="text-lg font-bold">{r.nama_lengkap}</h2><p className="text-[13px] text-ink-muted">{labelBulan(data.bulan)} · {r.kelas.join(', ') || '-'}</p></div>
            <button type="button" onClick={onClose} aria-label="Tutup" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-button text-ink-muted hover:bg-background"><X className="h-5 w-5" aria-hidden="true" /></button>
          </header>
          <div className="flex flex-col gap-5 overflow-y-auto px-6 py-5 text-sm">
            <div className="flex flex-col gap-3 tablet:flex-row">
              <Angka judul="Kehadiran" nilai={persen(r.hadir.persen)} ket={r.hadir.total ? `${jumlahHadir(r)} dari ${r.hadir.total} pertemuan` : 'Belum ada data'} banding={selisih(r.hadir.persen, r.bulan_lalu.persen_hadir)} />
              <Angka judul="Rata-rata latihan dan tugas" nilai={angka(r.rata)} ket={predikat(r.rata)} banding={selisih(r.rata, r.bulan_lalu.rata)} />
            </div>
            <section>
              <h3 className="mb-1 font-bold">Latihan dan tugas</h3>
              {!r.latihan.length ? <p className="text-ink-muted">Belum ada nilai pada bulan ini.</p> : (
                <ul className="divide-y divide-line">{r.latihan.map((x, i) => (
                  <li key={i} className="flex items-center justify-between gap-3 py-2"><div className="min-w-0"><div className="font-semibold">{x.sumber === 'GURU' ? `${x.jenis === 'EVALUASI' ? 'Evaluasi' : 'Latihan'} ${x.nama}` : x.nama}</div><div className="text-xs text-ink-muted">{[formatTanggal(x.tanggal), x.mapel, x.materi, x.sumber === 'GURU' ? 'nilai dari guru' : '', x.percobaan > 1 ? `terbaik dari ${x.percobaan} percobaan` : ''].filter(Boolean).join(' · ')}</div></div><span className="text-base font-extrabold">{angka(x.persen)}</span></li>
                ))}</ul>
              )}
              {r.terlewat.length > 0 && <p className="mt-2 rounded-input bg-warning-bg px-3 py-2 text-[13px] text-warning">Belum dikerjakan: {r.terlewat.map((t) => `${t.nama} (batas ${formatTanggal(t.batas)})`).join('; ')}</p>}
              {s.kuat.length > 0 && <p className="mt-2"><b>Materi yang dikuasai:</b> {s.kuat.join(', ')}</p>}
              {s.latih.length > 0 && <p className="mt-1"><b>Perlu dilatih lagi:</b> {s.latih.join(', ')}</p>}
            </section>
            <section>
              <h3 className="mb-1 font-bold">Kehadiran</h3>
              {!r.pertemuan.length ? <p className="text-ink-muted">Belum ada pertemuan pada bulan ini.</p> : (
                <ul className="divide-y divide-line">{r.pertemuan.map((p, i) => <li key={i} className="flex justify-between gap-3 py-1.5 text-[13px]"><span>{formatTanggal(p.tanggal)} · {p.nama_kelas}</span><span className="font-semibold">{labelStatus(p.status)}</span></li>)}</ul>
              )}
            </section>
            <section className="flex flex-col gap-2">
              <h3 className="font-bold">Catatan guru</h3>
              {r.catatan.filter((c) => !c.milik_saya).map((c, i) => <p key={i} className="whitespace-pre-wrap rounded-input bg-background px-3 py-2">{c.teks}<span className="block text-xs text-ink-muted">{c.nama}</span></p>)}
              {bolehCatat && (data.catatan_siap ? (
                <>
                  <textarea aria-label="Catatan saya" className="min-h-[90px] w-full rounded-input border border-line-strong bg-surface p-3 text-[15px]" maxLength={MAKS_CATATAN} placeholder="Tulis perkembangan dan saran untuk orang tua" value={teks} onChange={(e) => setTeks(e.target.value)} />
                  <Button size="sm" variant="secondary" className="self-end" loading={busy} disabled={teks.trim() === milik} onClick={() => void simpan()}>Simpan catatan</Button>
                </>
              ) : <p className="text-ink-muted">Catatan belum bisa disimpan. Jalankan jalankanSetupRapor di Apps Script.</p>)}
            </section>
          </div>
          <footer className="flex flex-col gap-2 border-t border-line px-6 py-4">
            {galat && <ErrorBox message={galat} />}
            {info && <p role="status" className="text-[13px] font-semibold text-success">{info}</p>}
            {teks.trim() !== milik && <p className="text-[13px] text-warning">Catatan belum disimpan dan belum ikut tercetak.</p>}
            <div className="flex flex-wrap justify-end gap-2.5">
              <Button variant="secondary" onClick={() => void salin()}><Copy className="h-4 w-4" aria-hidden="true" /> Salin untuk WhatsApp</Button>
              <Button onClick={() => onCetak(r)}><Printer className="h-4 w-4" aria-hidden="true" /> Cetak / PDF</Button>
            </div>
          </footer>
        </div>
      )}
    </dialog>
  );
}
