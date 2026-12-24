import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Bell, ChevronRight, GraduationCap, UserRound } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { daftarPendaftaranAkun } from '@/services/pendaftaranAkunService';
import { psbService } from '@/services/psbService';
import { formatTanggal } from '@/utils/format';
import { angkaLencana, perluCadangan, sumberNotifikasi, tujuanNotifikasi, waktuLalu } from '@/utils/notifikasi';
import { notifikasiService } from '@/services/notifikasiService';
import { ApiError } from '@/services/apiClient';
import { cn } from '@/lib/cn';

const MENIT = 60_000;
const JEDA_NOTIF = 3 * MENIT;
/** Pembacaan pendaftaran akun dicatat di log audit backend, jadi lebih jarang daripada pendaftaran siswa. */
const JEDA_AKUN = 15 * MENIT;
const JEDA_SISWA = 5 * MENIT;
const MAKS_BARIS = 5;

type Butir = { id: string; nama: string; ket: string };

/**
 * Lonceng notifikasi (Tahap 31a). Utama: notif.list (pendaftaran akun/siswa, akun baru dibuat, akun baru pertama kali masuk);
 * angka = yang belum dibaca. Cadangan bila backend belum memasang Batch 31a: pendaftaran yang MENUNGGU persetujuan;
 * kunci query-nya sama dengan halaman pemroses, sehingga angka turun begitu pendaftaran disetujui/ditolak.
 */
export function LoncengNotifikasi() {
  const { user } = useAuth();
  const uid = user?.user_id ?? 'anon';
  const sumber = sumberNotifikasi(user?.role);
  const [buka, setBuka] = useState(false);
  const wadah = useRef<HTMLDivElement>(null);
  const tombol = useRef<HTMLButtonElement>(null);
  const { pathname } = useLocation();

  const qc = useQueryClient();
  const boleh = sumber.akun || sumber.siswa;
  const kunci = [uid, 'notif.list'];
  const notif = useQuery({
    queryKey: kunci, queryFn: notifikasiService.list, enabled: boleh, retry: false, refetchOnWindowFocus: true, staleTime: JEDA_NOTIF,
    refetchInterval: (q) => (q.state.error instanceof ApiError && perluCadangan(q.state.error.code) ? false : JEDA_NOTIF),
  });
  const cadangan = notif.error instanceof ApiError && perluCadangan(notif.error.code);
  const baca = useMutation({ mutationFn: notifikasiService.baca, onSuccess: (d) => qc.setQueryData(kunci, d) });

  const akun = useQuery({
    queryKey: [uid, 'auth.registrations.list', 'MENUNGGU'], queryFn: () => daftarPendaftaranAkun('MENUNGGU'),
    enabled: cadangan && sumber.akun, staleTime: JEDA_AKUN, refetchInterval: JEDA_AKUN, refetchOnWindowFocus: true, retry: false,
  });
  const siswa = useQuery({
    queryKey: [uid, 'psb.list', 'MENUNGGU'], queryFn: () => psbService.list('MENUNGGU'),
    enabled: cadangan && sumber.siswa, staleTime: JEDA_SISWA, refetchInterval: JEDA_SISWA, refetchOnWindowFocus: true, retry: false,
  });

  useEffect(() => setBuka(false), [pathname]);
  useEffect(() => {
    if (!buka) return;
    const luar = (e: PointerEvent) => { if (!wadah.current?.contains(e.target as Node)) setBuka(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') { setBuka(false); tombol.current?.focus(); } };
    document.addEventListener('pointerdown', luar);
    document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('pointerdown', luar); document.removeEventListener('keydown', esc); };
  }, [buka]);

  if (!boleh) return null;

  const butirAkun: Butir[] = (akun.data ?? []).map((d) => ({ id: d.pendaftaran_id, nama: d.nama_lengkap, ket: [String(d.role_diminta ?? '').replace(/_/g, ' '), formatTanggal(d.tanggal_daftar)].filter(Boolean).join(' · ') }));
  const butirSiswa: Butir[] = (siswa.data?.items ?? []).map((p) => ({ id: p.pendaftaran_id, nama: p.siswa_nama, ket: [p.program_nama, formatTanggal(p.tanggal_daftar)].filter(Boolean).join(' · ') }));
  const items = cadangan ? [] : notif.data?.items ?? [];
  const total = cadangan ? butirAkun.length + butirSiswa.length : notif.data?.belum_dibaca ?? 0;
  const angka = angkaLencana(total);
  const memuat = notif.isLoading || akun.isLoading || siswa.isLoading;
  const gagal = cadangan ? akun.isError || siswa.isError : notif.isError || baca.isError;

  return (
    <div ref={wadah} className="relative">
      <button ref={tombol} type="button" onClick={() => setBuka((v) => !v)} aria-expanded={buka}
        aria-label={total ? cadangan ? `Notifikasi: ${total} pendaftaran menunggu` : `Notifikasi: ${total} belum dibaca` : 'Notifikasi'}
        className="relative flex h-11 w-11 items-center justify-center rounded-button border border-line bg-surface text-ink hover:bg-lavender">
        <Bell className="h-5 w-5" aria-hidden="true" />
        {angka && <span className="absolute -right-1.5 -top-1.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-danger px-1 text-[11px] font-bold text-white" aria-hidden="true">{angka}</span>}
      </button>
      {buka && (
        <div role="region" aria-label="Daftar notifikasi" className="fixed inset-x-4 top-[80px] max-h-[calc(100dvh-96px)] overflow-y-auto rounded-card border border-line bg-surface p-4 shadow-float tablet:absolute tablet:inset-x-auto tablet:right-0 tablet:top-[52px] tablet:w-[360px]">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-base font-extrabold">Notifikasi</h2>
            {!cadangan && total > 0 && <button type="button" disabled={baca.isPending} onClick={() => baca.mutate({ semua: true })} className="text-[13px] font-bold text-primary disabled:opacity-60">{baca.isPending ? 'Menyimpan...' : 'Tandai semua dibaca'}</button>}
          </div>
          {gagal && (
            <p role="alert" className="mt-2 text-[13px] text-danger">
              Sebagian notifikasi gagal dimuat.{' '}
              <button type="button" className="font-bold underline" onClick={() => { baca.reset(); if (!cadangan) void notif.refetch(); if (akun.isError) void akun.refetch(); if (siswa.isError) void siswa.refetch(); }}>Coba lagi</button>
            </p>
          )}
          {memuat && <p role="status" className="mt-2 text-[13px] text-ink-muted">Memuat...</p>}
          {!memuat && !gagal && !total && !items.length && <p className="mt-2 text-[13px] text-ink-muted">{cadangan ? 'Tidak ada pendaftaran yang menunggu persetujuan.' : 'Belum ada notifikasi.'}</p>}
          {items.length > 0 && (
            <ul className="mt-2 flex flex-col gap-0.5">
              {items.map((n) => (
                <li key={n.notifikasi_id}>
                  <Link to={tujuanNotifikasi(n.jenis)} onClick={() => { setBuka(false); if (!n.dibaca) baca.mutate({ ids: [n.notifikasi_id] }); }}
                    className={cn('flex gap-3 rounded-xl px-3 py-2.5', n.dibaca ? 'hover:bg-background' : 'bg-lavender')}>
                    <span className="min-w-0 flex-1">
                      <span className={cn('block text-sm', n.dibaca ? 'font-medium' : 'font-bold')}>{n.judul}{!n.dibaca && <span className="sr-only"> (belum dibaca)</span>}</span>
                      <span className="block text-[13px] leading-snug text-ink-muted">{n.isi}</span>
                      <span className="mt-0.5 block text-xs text-ink-muted">{waktuLalu(n.waktu, Date.now())}</span>
                    </span>
                    {!n.dibaca && <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-primary" aria-hidden="true" />}
                  </Link>
                </li>
              ))}
            </ul>
          )}
          <Kelompok judul="Akun baru" ikon={<UserRound className="h-4 w-4" aria-hidden="true" />} ke="/sistem/akun" butir={butirAkun} onPilih={() => setBuka(false)} />
          <Kelompok judul="Siswa baru" ikon={<GraduationCap className="h-4 w-4" aria-hidden="true" />} ke="/data/pendaftaran-siswa" butir={butirSiswa} onPilih={() => setBuka(false)} />
        </div>
      )}
    </div>
  );
}

function Kelompok({ judul, ikon, ke, butir, onPilih }: { judul: string; ikon: ReactNode; ke: string; butir: Butir[]; onPilih: () => void }) {
  if (!butir.length) return null;
  const sisa = butir.length - MAKS_BARIS;
  return (
    <section className="mt-4">
      <h3 className="flex items-center gap-2 text-[13px] font-bold text-primary">{ikon} {judul} ({butir.length})</h3>
      <ul className="mt-1">
        {butir.slice(0, MAKS_BARIS).map((b) => (
          <li key={b.id}>
            <Link to={ke} onClick={onPilih} className="flex items-center gap-2 rounded-xl px-2 py-2.5 hover:bg-background">
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-semibold">{b.nama}</span>
                <span className="block truncate text-xs text-ink-muted">{b.ket}</span>
              </span>
              <ChevronRight className="h-4 w-4 shrink-0 text-ink-soft" aria-hidden="true" />
            </Link>
          </li>
        ))}
      </ul>
      {sisa > 0 && <Link to={ke} onClick={onPilih} className="block px-2 py-1.5 text-[13px] font-bold text-primary">Lihat {sisa} lainnya</Link>}
    </section>
  );
}
