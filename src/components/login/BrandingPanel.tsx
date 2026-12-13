import { useState } from 'react';
import { GraduationCap } from 'lucide-react';
import { LogoLembaga, useLembaga } from '@/components/shared/BrandLembaga';
import { NAMA_SISTEM } from '@/services/lembagaService';
import { ASET_LOGIN } from './loginLogic';

/** Logo resmi + nama lembaga + nama sistem (logo diambil dari Pengaturan Lembaga). */
export function BrandHeader({ kecil }: { kecil?: boolean }) {
  const l = useLembaga();
  return (
    <div className="flex items-center gap-3">
      <LogoLembaga l={l} ukuran={kecil ? 44 : 52} terang />
      <div className="min-w-0 leading-tight">
        <div className="truncate text-[11px] font-semibold uppercase tracking-[0.14em] text-white/75">{(l.nama_lembaga || 'Rumah Belajar Fatihah').toUpperCase()}</div>
        <div className="truncate text-[17px] font-extrabold tracking-wide text-white">{NAMA_SISTEM}</div>
      </div>
    </div>
  );
}

/**
 * Maskot resmi RUBEFA. Hanya memakai file asli di public/assets (object-fit: contain, transparansi dipertahankan).
 * Bila file belum ada, area dibiarkan kosong: maskot tidak digambar ulang atau diganti karakter lain.
 */
export function MascotSection({ className = '' }: { className?: string }) {
  const [ada, setAda] = useState(true);
  return (
    <div className={`pointer-events-none flex items-end justify-center ${className}`} aria-hidden={!ada}>
      <div className="absolute bottom-[8%] left-1/2 aspect-square w-[86%] -translate-x-1/2 rounded-full bg-[radial-gradient(circle,rgba(167,139,250,0.55)_0%,rgba(139,92,246,0.25)_45%,transparent_70%)] blur-2xl motion-safe:animate-cahaya" />
      {ada && (
        <picture className="relative h-full w-full">
          <source srcSet={ASET_LOGIN.maskotWebp} type="image/webp" />
          <img src={ASET_LOGIN.maskot} alt="Maskot RUBEFA, burung hantu kuning berkacamata dan bertopi" width={1024} height={1536} decoding="async"
            onError={() => setAda(false)} draggable={false}
            className="h-full w-full object-contain object-bottom drop-shadow-[0_24px_40px_rgba(20,10,60,0.45)] motion-safe:animate-melayang" />
        </picture>
      )}
    </div>
  );
}

function Latar() {
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
      <div className="absolute inset-0 bg-[linear-gradient(140deg,#30206F_0%,#3F2A92_38%,#5B3CC4_70%,#6D36D3_100%)]" />
      <div className="absolute -left-24 -top-24 h-[420px] w-[420px] rounded-full bg-[#8B5CF6]/30 blur-3xl motion-safe:animate-cahaya" />
      <div className="absolute -bottom-32 right-[-10%] h-[520px] w-[520px] rounded-full bg-[#A78BFA]/25 blur-3xl" />
      <div className="absolute right-[12%] top-[14%] h-56 w-56 rounded-full border border-white/10" />
      <div className="absolute right-[6%] top-[8%] h-80 w-80 rounded-full border border-white/[0.06]" />
      <div className="absolute inset-0 bg-[radial-gradient(rgba(255,255,255,0.07)_1px,transparent_1px)] [background-size:22px_22px] [mask-image:linear-gradient(to_bottom,black,transparent_70%)]" />
    </div>
  );
}

const Tagline = () => (
  <div className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-4 py-2 text-[13px] font-semibold text-white backdrop-blur">
    <GraduationCap className="h-4 w-4 text-[#FFD52A]" aria-hidden="true" /> Disinilah Lahirnya Anak Hebat.
  </div>
);

/** Panel kiri (desktop) / bagian atas (ponsel). */
export function BrandingPanel() {
  return (
    <section className="relative isolate overflow-hidden text-white lg:w-[57%]">
      <Latar />
      {/* Desktop & tablet lebar */}
      <div className="relative hidden min-h-screen flex-col px-12 py-10 lg:flex xl:px-16">
        <BrandHeader />
        <div className="relative z-10 mt-[5vh] flex max-w-[540px] flex-col gap-5 motion-safe:animate-masuk-pelan">
          <span className="w-fit rounded-full border border-white/20 bg-white/10 px-3.5 py-1.5 text-[11px] font-bold uppercase tracking-[0.16em] text-white/90">Integrated Education Management System</span>
          <h2 className="text-[44px] font-extrabold leading-[1.08] tracking-tight xl:text-[52px]">
            Satu Platform untuk Mengelola Pendidikan <span className="text-[#FFE27A]">Lebih Mudah.</span>
          </h2>
          <p className="max-w-[320px] text-[16px] leading-relaxed text-white/80 xl:max-w-[340px]">Sistem terintegrasi untuk mengelola siswa, pengajar, pembelajaran, absensi, dan keuangan Rumah Belajar Fatihah.</p>
        </div>
        <MascotSection className="absolute bottom-[2vh] right-[2%] h-[60vh] max-h-[680px] min-h-[320px] w-[46%] max-w-[480px]" />
        <div className="relative mt-auto pt-8"><Tagline /></div>
      </div>
      {/* Ponsel & tablet kecil */}
      <div className="relative flex flex-col gap-4 px-6 pb-20 pt-8 sm:px-10 lg:hidden">
        <BrandHeader kecil />
        <div className="flex items-end gap-3">
          <div className="flex flex-1 flex-col gap-2.5 pb-2 motion-safe:animate-masuk-pelan">
            <span className="w-fit rounded-full bg-white/10 px-3 py-1 text-[10px] font-bold uppercase tracking-[0.14em] text-white/85">Education Management</span>
            <h2 className="text-[26px] font-extrabold leading-tight sm:text-[32px]">Kelola Pendidikan <span className="text-[#FFE27A]">Lebih Mudah.</span></h2>
            <p className="hidden text-sm text-white/80 sm:block">Siswa, pengajar, pembelajaran, absensi, dan keuangan dalam satu sistem.</p>
          </div>
          <MascotSection className="relative h-40 w-32 shrink-0 sm:h-52 sm:w-44" />
        </div>
        <Tagline />
      </div>
    </section>
  );
}
