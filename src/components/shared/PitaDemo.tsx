/**
 * Batch 29a: penanda lingkungan demo. Hanya tampil bila proyek Vercel demo memasang
 * Environment Variable VITE_RUBEFA_DEMO=1 (aplikasi asli tidak memasangnya).
 */
export const MODE_DEMO = import.meta.env.VITE_RUBEFA_DEMO === '1';

export function PitaDemo({ className = '' }: { className?: string }) {
  if (!MODE_DEMO) return null;
  return (
    <div role="note" className={`bg-warning px-4 py-1.5 text-center text-[13px] font-bold text-white ${className}`}>
      LINGKUNGAN DEMO · semua data adalah contoh dan dapat dihapus sewaktu-waktu
    </div>
  );
}
