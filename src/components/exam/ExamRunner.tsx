import { useCallback, useEffect, useRef, useState } from 'react';
import { CheckCircle2, ChevronLeft, ChevronRight, Clock, CloudOff, Loader2, XCircle } from 'lucide-react';
import { Button, Card, StatusBadge } from '@/components/ui';
import { ConfirmationDialog, ErrorBox } from '@/components/shared/Dialogs';
import { GambarSoal } from '@/components/shared/GambarSoal';
import { ApiError, errorMessage } from '@/services/apiClient';
import { formatSisa, terjawab, type HasilUjian, type Jawaban, type Keadaan, type LayananUjian, type MuatanUjian, type SoalUjian } from '@/services/examService';
import { cn } from '@/lib/cn';
import { ambilKiriman, bacaLokal, gabungAwal, hapusLokal, jedaCoba, jedaNormal, setelahTerkirim, tambahTertunda, tulisLokal, type Tertunda } from './antrianJawaban';

/** Media hanya ditampilkan bila berupa URL http(s); teks soal ditampilkan sebagai teks biasa (bukan HTML). */
const urlAman = (u?: string) => (u && /^https:\/\//i.test(u) ? u : '');
function Teks({ children, className }: { children: string; className?: string }) {
  return <div className={cn('whitespace-pre-line break-words', className)}>{children}</div>;
}

type Simpan = 'idle' | 'menyimpan' | 'menunggu' | 'gagal';
const tidur = (ms: number) => new Promise<void>((r) => window.setTimeout(r, ms));

export function ExamRunner({ layanan, awal, onKeluar }: { layanan: LayananUjian; awal: Keadaan; onKeluar: () => void }) {
  const [keadaan, setKeadaan] = useState<Keadaan>(awal);
  if (keadaan.selesai) return <HasilView hasil={keadaan.hasil} onKeluar={onKeluar} />;
  return <Pengerjaan key={keadaan.muatan.sesi_id} layanan={layanan} m={keadaan.muatan} onSelesai={setKeadaan} />;
}

function Pengerjaan({ layanan, m, onSelesai }: { layanan: LayananUjian; m: MuatanUjian; onSelesai: (k: Keadaan) => void }) {
  // Batch 28a: bila layanan punya jawabBanyak (TKA), jawaban disimpan di perangkat lalu dikirim berkelompok.
  const berkelompok = !!layanan.jawabBanyak;
  const tertunda = useRef<Tertunda>(berkelompok ? bacaLokal(m.sesi_id) : {});
  const [idx, setIdx] = useState(0);
  const [jawaban, setJawaban] = useState<Record<string, Jawaban>>(() => (berkelompok ? gabungAwal(m.jawaban, tertunda.current) : m.jawaban));
  const [simpan, setSimpan] = useState<Record<string, Simpan>>(() => Object.fromEntries(Object.keys(tertunda.current).map((k) => [k, 'menunggu' as Simpan])));
  const [jmlTunda, setJmlTunda] = useState(Object.keys(tertunda.current).length);
  const [gangguan, setGangguan] = useState(false);
  const [galat, setGalat] = useState('');
  const [konfirmasi, setKonfirmasi] = useState(false);
  const [mengumpul, setMengumpul] = useState(false);
  const akhir = useRef(Date.now() + m.sisa_detik * 1000);
  const [sisa, setSisa] = useState(m.sisa_detik);
  const antre = useRef<Promise<unknown>>(Promise.resolve());
  const selesaiRef = useRef(false);
  const kirim = useRef<{ sibuk: boolean; timer: number | null; gagal: number }>({ sibuk: false, timer: null, gagal: 0 });
  const versi = useRef(0);
  const nomorDari = (id: string) => m.soal.find((x) => x.soal_id === id)?.nomor ?? '?';
  const sisaSekarang = () => Math.max(0, Math.round((akhir.current - Date.now()) / 1000));

  const selesaiKarenaWaktu = useCallback(async () => {
    selesaiRef.current = true;
    try { hapusLokal(m.sesi_id); onSelesai(await layanan.state(m.sesi_id)); } catch (e2) { setGalat(errorMessage(e2)); }
  }, [layanan, m.sesi_id, onSelesai]);

  /** Mengirim semua jawaban yang tertunda. 'ok' = tidak ada sisa, 'gagal' = masih ada, 'selesai' = waktu habis. */
  const kirimSekarang = useCallback(async (): Promise<'ok' | 'gagal' | 'selesai'> => {
    const k = kirim.current;
    if (k.timer !== null) { window.clearTimeout(k.timer); k.timer = null; }
    if (k.sibuk || !layanan.jawabBanyak) return 'gagal';
    const { item, versi: v } = ambilKiriman(tertunda.current);
    if (!item.length) return 'ok';
    k.sibuk = true;
    setSimpan((x) => ({ ...x, ...Object.fromEntries(item.map((i) => [i.soal_id, 'menyimpan' as Simpan])) }));
    let hasil: 'ok' | 'gagal' | 'selesai' = 'gagal';
    try {
      const r = await layanan.jawabBanyak(m.sesi_id, item);
      const ditolak = new Map((r?.ditolak ?? []).map((d) => [d.soal_id, d.pesan]));
      tertunda.current = setelahTerkirim(tertunda.current, v);
      tulisLokal(m.sesi_id, tertunda.current);
      if (typeof r?.sisa_detik === 'number') akhir.current = Date.now() + r.sisa_detik * 1000;
      k.gagal = 0; setGangguan(false);
      setSimpan((x) => ({ ...x, ...Object.fromEntries(item.map((i) => [i.soal_id, (ditolak.has(i.soal_id) ? 'gagal' : tertunda.current[i.soal_id] ? 'menunggu' : 'idle') as Simpan])) }));
      if (ditolak.size) setGalat([...ditolak].map(([id, p]) => `Jawaban nomor ${nomorDari(id)} tidak diterima: ${p}`).join(' '));
      hasil = Object.keys(tertunda.current).length ? 'gagal' : 'ok';
    } catch (e) {
      if (e instanceof ApiError && e.code === 'TIME_UP') { hasil = 'selesai'; await selesaiKarenaWaktu(); }
      else {
        k.gagal++; setGangguan(true);
        setSimpan((x) => ({ ...x, ...Object.fromEntries(item.map((i) => [i.soal_id, 'menunggu' as Simpan])) }));
      }
    } finally {
      k.sibuk = false;
      setJmlTunda(Object.keys(tertunda.current).length);
      if (hasil !== 'selesai' && !selesaiRef.current && Object.keys(tertunda.current).length) {
        k.timer = window.setTimeout(() => { k.timer = null; void kirimSekarang(); }, k.gagal ? jedaCoba(k.gagal) : jedaNormal(sisaSekarang()));
      }
    }
    return hasil;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [layanan, m.sesi_id, selesaiKarenaWaktu]);

  const jadwalKirim = useCallback(() => {
    const k = kirim.current;
    if (k.timer !== null || k.sibuk) return;
    k.timer = window.setTimeout(() => { k.timer = null; void kirimSekarang(); }, k.gagal ? jedaCoba(k.gagal) : jedaNormal(sisaSekarang()));
  }, [kirimSekarang]);

  // Kirim yang tertunda dari kunjungan sebelumnya; kirim saat koneksi kembali / tab ditinggalkan; bersihkan pengatur waktu.
  useEffect(() => {
    if (!berkelompok) return;
    if (Object.keys(tertunda.current).length) jadwalKirim();
    const online = () => { void kirimSekarang(); };
    const tersembunyi = () => { if (document.visibilityState === 'hidden') void kirimSekarang(); };
    window.addEventListener('online', online);
    document.addEventListener('visibilitychange', tersembunyi);
    const k = kirim.current;
    return () => { window.removeEventListener('online', online); document.removeEventListener('visibilitychange', tersembunyi); if (k.timer !== null) { window.clearTimeout(k.timer); k.timer = null; } };
  }, [berkelompok, jadwalKirim, kirimSekarang]);

  const kumpul = useCallback(async (otomatis = false) => {
    if (selesaiRef.current) return;
    selesaiRef.current = true; setMengumpul(true); setGalat('');
    try {
      if (berkelompok) {
        for (let i = 0; i < 4 && Object.keys(tertunda.current).length; i++) {
          while (kirim.current.sibuk) await tidur(200);
          const h = await kirimSekarang();
          if (h === 'selesai') return;
          if (h === 'gagal') await tidur(1500 * (i + 1));
        }
        const n = Object.keys(tertunda.current).length;
        if (n && !otomatis) { selesaiRef.current = false; setGalat(`${n} jawaban belum terkirim. Periksa koneksi internet, lalu tekan Kumpulkan lagi. Jawaban tetap aman di perangkat ini.`); jadwalKirim(); return; }
        if (otomatis) await tidur(Math.round(Math.random() * 10000));   // sebar beban saat waktu habis serentak
      } else await antre.current.catch(() => undefined);
      const hasilAkhir = await layanan.kumpul(m.sesi_id);
      hapusLokal(m.sesi_id);
      onSelesai(hasilAkhir);
    }
    catch (e) { selesaiRef.current = false; setGalat(errorMessage(e)); }
    finally { setMengumpul(false); }
  }, [berkelompok, jadwalKirim, kirimSekarang, layanan, m.sesi_id, onSelesai]);

  useEffect(() => {
    const t = window.setInterval(() => {
      const s = sisaSekarang();
      setSisa(s);
      if (berkelompok && s <= 30 && s > 0 && Object.keys(tertunda.current).length && !kirim.current.sibuk && !kirim.current.gagal) void kirimSekarang();
      if (s <= 0) { window.clearInterval(t); void kumpul(true); }
    }, 1000);
    return () => window.clearInterval(t);
  }, [berkelompok, kirimSekarang, kumpul]);

  function ubah(soal: SoalUjian, nilai: Jawaban | null) {
    setJawaban((j) => { const n = { ...j }; if (nilai === null) delete n[soal.soal_id]; else n[soal.soal_id] = nilai; return n; });
    if (berkelompok) {
      tertunda.current = tambahTertunda(tertunda.current, soal.soal_id, nilai, ++versi.current);
      tulisLokal(m.sesi_id, tertunda.current);
      setJmlTunda(Object.keys(tertunda.current).length);
      setSimpan((x) => ({ ...x, [soal.soal_id]: 'menunggu' }));
      jadwalKirim();
      return;
    }
    setSimpan((x) => ({ ...x, [soal.soal_id]: 'menyimpan' }));
    antre.current = antre.current.catch(() => undefined).then(async () => {
      try {
        const r = await layanan.jawab(m.sesi_id, soal.soal_id, nilai);
        if (typeof r?.sisa_detik === 'number') akhir.current = Date.now() + r.sisa_detik * 1000;
        setSimpan((x) => ({ ...x, [soal.soal_id]: 'idle' }));
      } catch (e) {
        setSimpan((x) => ({ ...x, [soal.soal_id]: 'gagal' }));
        if (e instanceof ApiError && e.code === 'TIME_UP') { selesaiRef.current = true; try { onSelesai(await layanan.state(m.sesi_id)); } catch (e2) { setGalat(errorMessage(e2)); } }
        else setGalat(`Jawaban nomor ${soal.nomor} belum tersimpan: ${errorMessage(e)}. Pilih ulang jawabannya.`);
      }
    });
  }

  const soal = m.soal[idx]!;
  const belum = m.soal.filter((x) => !terjawab(jawaban[x.soal_id])).length;
  const menyimpan = Object.values(simpan).includes('menyimpan');
  const j = jawaban[soal.soal_id];

  return (
    <div className="flex flex-col gap-4">
      <div className="sticky top-0 z-10 -mx-4 flex items-center justify-between gap-3 border-b border-line bg-bg/95 px-4 py-2.5 backdrop-blur">
        <div className="min-w-0"><div className="truncate text-sm font-bold">{m.nama_paket}</div><div className="text-xs text-ink-muted">Soal {idx + 1} dari {m.soal.length} · {m.soal.length - belum} terjawab</div></div>
        <div role="timer" aria-live="off" aria-label={`Sisa waktu ${formatSisa(sisa)}`} className={cn('flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-extrabold tabular-nums', sisa <= 60 ? 'bg-danger-bg text-danger' : sisa <= 300 ? 'bg-warning-bg text-warning' : 'bg-lavender text-primary')}>
          <Clock className="h-4 w-4" aria-hidden="true" /> {formatSisa(sisa)}
        </div>
      </div>
      {galat && <ErrorBox message={galat} />}
      {berkelompok && (gangguan || jmlTunda > 0) && (
        <p role="status" className={cn('flex items-center gap-2 rounded-input px-3 py-2 text-[13px] font-semibold', gangguan ? 'bg-warning-bg text-warning' : 'bg-lavender text-primary')}>
          {gangguan ? <CloudOff className="h-4 w-4 shrink-0" aria-hidden="true" /> : <Loader2 className="h-4 w-4 shrink-0 animate-spin" aria-hidden="true" />}
          {gangguan ? `Koneksi terganggu. ${jmlTunda} jawaban aman di perangkat ini dan dikirim ulang otomatis. Jangan tutup halaman ini.` : `${jmlTunda} jawaban menunggu dikirim…`}
        </p>
      )}

      <Card className="flex flex-col gap-4 p-4 min-[600px]:p-6">
        {soal.stimulus && (
          <div className="rounded-input border border-line bg-[#F7F8FC] p-3 text-[14px]">
            {soal.stimulus.judul && <div className="mb-1 font-bold">{soal.stimulus.judul}</div>}
            {soal.stimulus.isi && <Teks>{soal.stimulus.isi}</Teks>}
            {urlAman(soal.stimulus.media) && <img src={urlAman(soal.stimulus.media)} alt="Gambar bacaan" className="mt-2 max-h-72 rounded-input" referrerPolicy="no-referrer" />}
          </div>
        )}
        <div className="flex items-start gap-3">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary text-sm font-bold text-white">{soal.nomor}</span>
          <div className="flex min-w-0 flex-1 flex-col gap-2">
            {soal.judul && <div className="font-bold">{soal.judul}</div>}
            <Teks className="text-[16px] leading-relaxed">{soal.pertanyaan}</Teks>
            {soal.mediaId ? <GambarSoal fileId={soal.mediaId} sesiId={m.sesi_id} alt={`Gambar soal ${soal.nomor}`} className="max-h-80 max-w-full self-start rounded-input border border-line" />
              : urlAman(soal.media) && <img src={urlAman(soal.media)} alt={`Gambar soal ${soal.nomor}`} className="max-h-80 self-start rounded-input border border-line" referrerPolicy="no-referrer" />}
            <p className="text-xs font-semibold text-ink-muted">{soal.petunjuk}</p>
          </div>
        </div>
        <Pilihan soal={soal} nilai={j} onUbah={(v) => ubah(soal, v)} />
        <div className="flex min-h-5 items-center gap-1.5 text-xs text-ink-muted" aria-live="polite">
          {simpan[soal.soal_id] === 'menyimpan' ? <><Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> Menyimpan…</> : simpan[soal.soal_id] === 'menunggu' ? <><Clock className="h-3.5 w-3.5" aria-hidden="true" /> Tersimpan di perangkat, segera dikirim</> : simpan[soal.soal_id] === 'gagal' ? <span className="flex items-center gap-1.5 text-danger"><CloudOff className="h-3.5 w-3.5" aria-hidden="true" /> Belum tersimpan</span> : terjawab(j) ? <><CheckCircle2 className="h-3.5 w-3.5 text-success" aria-hidden="true" /> Tersimpan</> : null}
        </div>
      </Card>

      <div className="flex items-center justify-between gap-2">
        <Button variant="secondary" disabled={idx === 0} onClick={() => setIdx(idx - 1)}><ChevronLeft className="h-4 w-4" aria-hidden="true" /> Sebelumnya</Button>
        {idx < m.soal.length - 1 ? <Button onClick={() => setIdx(idx + 1)}>Berikutnya <ChevronRight className="h-4 w-4" aria-hidden="true" /></Button>
          : <Button onClick={() => setKonfirmasi(true)} loading={mengumpul}>Kumpulkan</Button>}
      </div>

      <nav aria-label="Nomor soal" className="flex flex-wrap gap-1.5">
        {m.soal.map((x, i) => (
          <button key={x.soal_id} onClick={() => setIdx(i)} aria-current={i === idx ? 'step' : undefined} aria-label={`Soal ${x.nomor}${terjawab(jawaban[x.soal_id]) ? ', terjawab' : ''}`}
            className={cn('h-10 w-10 rounded-button text-sm font-bold', i === idx ? 'ring-2 ring-primary ring-offset-1' : '', simpan[x.soal_id] === 'gagal' ? 'bg-danger-bg text-danger' : terjawab(jawaban[x.soal_id]) ? 'bg-primary text-white' : 'border border-line-strong bg-surface')}>
            {x.nomor}
          </button>
        ))}
      </nav>
      <Button variant="secondary" className="self-start" onClick={() => setKonfirmasi(true)} loading={mengumpul}>Kumpulkan jawaban</Button>

      <ConfirmationDialog open={konfirmasi} title="Kumpulkan jawaban?" confirmLabel="Kumpulkan" onClose={() => setKonfirmasi(false)}
        message={<>{belum > 0 ? <><b>{belum} soal belum dijawab.</b> </> : 'Semua soal sudah dijawab. '}{menyimpan || jmlTunda > 0 ? 'Jawaban yang belum terkirim akan dikirim dulu. ' : ''}Setelah dikumpulkan, jawaban tidak bisa diubah.</>}
        onConfirm={async () => { setKonfirmasi(false); await kumpul(false); }} />
    </div>
  );
}

function Pilihan({ soal, nilai, onUbah }: { soal: SoalUjian; nilai: Jawaban | undefined; onUbah: (v: Jawaban | null) => void }) {
  if (soal.bentuk === 'KATEGORI') {
    const peta = (nilai && typeof nilai === 'object' && !Array.isArray(nilai) ? nilai : {}) as Record<string, string>;
    const kat = soal.kategori?.length ? soal.kategori : ['BENAR', 'SALAH'];
    return (
      <div className="flex flex-col gap-2">
        {soal.opsi.map((o) => (
          <fieldset key={o.opsi_id} className="flex flex-col gap-2 rounded-input border border-line p-3 min-[600px]:flex-row min-[600px]:items-center">
            <legend className="sr-only">Pernyataan {o.kode ?? ''}</legend>
            <Teks className="flex-1 text-[15px]">{o.teks}</Teks>
            <div className="flex gap-2">
              {kat.map((k) => {
                const aktif = peta[o.opsi_id] === k;
                return (
                  <button key={k} type="button" aria-pressed={aktif} onClick={() => { const n = { ...peta }; if (aktif) delete n[o.opsi_id]; else n[o.opsi_id] = k; onUbah(Object.keys(n).length ? n : null); }}
                    className={cn('h-10 min-w-20 rounded-button px-3 text-sm font-bold', aktif ? 'bg-primary text-white' : 'border border-line-strong bg-surface')}>
                    {k.charAt(0) + k.slice(1).toLowerCase()}
                  </button>
                );
              })}
            </div>
          </fieldset>
        ))}
      </div>
    );
  }
  const multi = soal.bentuk === 'MCMA';
  const dipilih = multi ? (Array.isArray(nilai) ? nilai : []) : typeof nilai === 'string' ? [nilai] : [];
  return (
    <div role={multi ? 'group' : 'radiogroup'} aria-label="Pilihan jawaban" className="flex flex-col gap-2">
      {soal.opsi.map((o, i) => {
        const aktif = dipilih.includes(o.opsi_id);
        const huruf = o.kode || String.fromCharCode(65 + i);
        return (
          <button key={o.opsi_id} type="button" role={multi ? 'checkbox' : 'radio'} aria-checked={aktif}
            onClick={() => { if (multi) { const n = aktif ? dipilih.filter((x) => x !== o.opsi_id) : [...dipilih, o.opsi_id]; onUbah(n.length ? n : null); } else onUbah(aktif ? null : o.opsi_id); }}
            className={cn('flex min-h-12 items-start gap-3 rounded-input border p-3 text-left text-[15px] transition-colors', aktif ? 'border-primary bg-lavender' : 'border-line-strong bg-surface hover:bg-[#F7F8FC]')}>
            <span className={cn('flex h-7 w-7 shrink-0 items-center justify-center text-sm font-bold', multi ? 'rounded-md' : 'rounded-full', aktif ? 'bg-primary text-white' : 'border border-line-strong')}>{huruf}</span>
            <span className="min-w-0 flex-1"><Teks>{o.teks}</Teks>{urlAman(o.media) && <img src={urlAman(o.media)} alt={`Gambar pilihan ${huruf}`} className="mt-2 max-h-40 rounded-input" referrerPolicy="no-referrer" />}</span>
          </button>
        );
      })}
    </div>
  );
}

const STATUS_TONE: Record<string, 'success' | 'danger' | 'warning' | 'neutral'> = { BENAR: 'success', SALAH: 'danger', SEBAGIAN: 'warning', KOSONG: 'neutral' };
export function HasilView({ hasil, onKeluar }: { hasil: HasilUjian; onKeluar: () => void }) {
  const lulus = hasil.lulus;
  return (
    <div className="flex flex-col gap-4">
      <Card className="flex flex-col items-center gap-2 p-6 text-center">
        <CheckCircle2 className="h-10 w-10 text-success" aria-hidden="true" />
        <h2 className="text-xl font-extrabold">Jawaban terkumpul</h2>
        <p className="text-sm text-ink-muted">{hasil.nama_paket}</p>
        {hasil.terbuka && hasil.nilai !== null && hasil.nilai !== undefined ? (
          <>
            <div className="text-4xl font-extrabold text-primary">{Math.round(hasil.nilai * 10) / 10}<span className="text-lg text-ink-muted"> / {hasil.nilai_maksimal}</span></div>
            {hasil.nilai_minimal ? <StatusBadge tone={lulus ? 'success' : 'danger'}>{lulus ? 'Tuntas' : `Belum tuntas (KKM ${hasil.nilai_minimal})`}</StatusBadge> : null}
            <p className="text-sm">Benar {hasil.benar ?? '-'} · salah {hasil.salah ?? '-'} · kosong {hasil.kosong ?? '-'}</p>
          </>
        ) : <p className="text-sm">{hasil.pesan || 'Hasil akan dibuka oleh guru.'}</p>}
        <Button className="mt-2" onClick={onKeluar}>Kembali ke daftar</Button>
      </Card>
      {hasil.terbuka && hasil.soal.length > 0 && (
        <section className="flex flex-col gap-3">
          <h3 className="text-lg font-bold">Pembahasan</h3>
          {hasil.soal.map((x) => (
            <Card key={x.nomor} className="flex flex-col gap-2 p-4">
              <div className="flex items-start justify-between gap-2"><Teks className="flex-1 font-semibold">{`${x.nomor}. ${x.pertanyaan}`}</Teks><StatusBadge tone={STATUS_TONE[x.status] ?? 'neutral'}>{x.status || 'KOSONG'}</StatusBadge></div>
              <ul className="flex flex-col gap-1 text-[14px]">
                {x.opsi.map((o) => x.bentuk === 'KATEGORI' ? (
                  <li key={o.opsi_id} className="flex items-start justify-between gap-2 rounded-input border border-line px-2.5 py-1.5"><Teks className="flex-1">{o.teks}</Teks><span className="shrink-0 text-xs">Jawabanmu: <b className={o.kategoriSiswa === o.kategoriKunci ? 'text-success' : 'text-danger'}>{o.kategoriSiswa || '-'}</b> · kunci <b>{o.kategoriKunci}</b></span></li>
                ) : (
                  <li key={o.opsi_id} className={cn('flex items-start gap-2 rounded-input px-2.5 py-1.5', o.kunci ? 'bg-success-bg' : o.dipilih ? 'bg-danger-bg' : '')}>
                    {o.kunci ? <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-success" aria-label="Kunci" /> : o.dipilih ? <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-danger" aria-label="Pilihanmu" /> : <span className="h-4 w-4 shrink-0" />}
                    <Teks className="flex-1">{o.teks}</Teks>{o.dipilih && <span className="shrink-0 text-xs font-semibold">pilihanmu</span>}
                  </li>
                ))}
              </ul>
              {x.pembahasan && <div className="rounded-input bg-[#F7F8FC] p-2.5 text-[13px]"><b>Pembahasan:</b> <Teks className="inline">{x.pembahasan}</Teks></div>}
            </Card>
          ))}
        </section>
      )}
    </div>
  );
}
