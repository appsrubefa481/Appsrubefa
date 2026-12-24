import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Bell, ChevronRight, GraduationCap, UserRound } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { daftarPendaftaranAkun } from '@/services/pendaftaranAkunService';
import { psbService } from '@/services/psbService';
import { formatTanggal } from '@/utils/format';
import { angkaLencana, sumberNotifikasi } from '@/utils/notifikasi';

const MENIT = 60_000;
/** Pembacaan pendaftaran akun dicatat di log audit backend, jadi lebih jarang daripada pendaftaran siswa. */
const JEDA_AKUN = 15 * MENIT;
const JEDA_SISWA = 5 * MENIT;
const MAKS_BARIS = 5;

type Butir = { id: string; nama: string; ket: string };

/**
 * Lonceng notifikasi (Tahap 31a): pendaftaran akun dan siswa yang MENUNGGU persetujuan.
 * Kunci query sama dengan halaman pemrosesnya, sehingga angka turun begitu pendaftaran disetujui/ditolak.
 */
export function LoncengNotifikasi() {
  const { user } = useAuth();
  const uid = user?.user_id ?? 'anon';
  const sumber = sumberNotifikasi(user?.role);
  const [buka, setBuka] = useState(false);
  const wadah = useRef<HTMLDivElement>(null);
  const tombol = useRef<HTMLButtonElement>(null);
  const { pathname } = useLocation();

  const akun = useQuery({
    queryKey: [uid, 'auth.registrations.list', 'MENUNGGU'], queryFn: () => daftarPendaftaranAkun('MENUNGGU'),
    enabled: sumber.akun, staleTime: JEDA_AKUN, refetchInterval: JEDA_AKUN, refetchOnWindowFocus: true, retry: false,
  });
  const siswa = useQuery({
    queryKey: [uid, 'psb.list', 'MENUNGGU'], queryFn: () => psbService.list('MENUNGGU'),
    enabled: sumber.siswa, staleTime: JEDA_SISWA, refetchInterval: JEDA_SISWA, refetchOnWindowFocus: true, retry: false,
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

  if (!sumber.akun && !sumber.siswa) return null;

  const butirAkun: Butir[] = (akun.data ?? []).map((d) => ({ id: d.pendaftaran_id, nama: d.nama_lengkap, ket: [String(d.role_diminta ?? '').replace(/_/g, ' '), formatTanggal(d.tanggal_daftar)].filter(Boolean).join(' · ') }));
  const butirSiswa: Butir[] = (siswa.data?.items ?? []).map((p) => ({ id: p.pendaftaran_id, nama: p.siswa_nama, ket: [p.program_nama, formatTanggal(p.tanggal_daftar)].filter(Boolean).join(' · ') }));
  const total = butirAkun.length + butirSiswa.length;
  const angka = angkaLencana(total);
  const memuat = (sumber.akun && akun.isLoading) || (sumber.siswa && siswa.isLoading);
  const gagal = akun.isError || siswa.isError;

  return (
    <div ref={wadah} className="relative">
      <button ref={tombol} type="button" onClick={() => setBuka((v) => !v)} aria-expanded={buka}
        aria-label={total ? `Notifikasi: ${total} pendaftaran menunggu` : 'Notifikasi'}
        className="relative flex h-11 w-11 items-center justify-center rounded-button border border-line bg-surface text-ink hover:bg-lavender">
        <Bell className="h-5 w-5" aria-hidden="true" />
        {angka && <span className="absolute -right-1.5 -top-1.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-danger px-1 text-[11px] font-bold text-white" aria-hidden="true">{angka}</span>}
      </button>
      {buka && (
        <div role="region" aria-label="Daftar notifikasi" className="fixed inset-x-4 top-[80px] max-h-[calc(100dvh-96px)] overflow-y-auto rounded-card border border-line bg-surface p-4 shadow-float tablet:absolute tablet:inset-x-auto tablet:right-0 tablet:top-[52px] tablet:w-[360px]">
          <h2 className="text-base font-extrabold">Notifikasi</h2>
          {gagal && (
            <p role="alert" className="mt-2 text-[13px] text-danger">
              Sebagian notifikasi gagal dimuat.{' '}
              <button type="button" className="font-bold underline" onClick={() => { if (akun.isError) void akun.refetch(); if (siswa.isError) void siswa.refetch(); }}>Coba lagi</button>
            </p>
          )}
          {memuat && <p role="status" className="mt-2 text-[13px] text-ink-muted">Memuat...</p>}
          {!memuat && !gagal && !total && <p className="mt-2 text-[13px] text-ink-muted">Tidak ada pendaftaran yang menunggu persetujuan.</p>}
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
