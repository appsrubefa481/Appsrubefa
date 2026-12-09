import { useEffect, useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ImageOff } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { call } from '@/services/apiClient';
import { base64KeBlob } from '@/utils/download';

/**
 * Gambar soal lewat backend (asm.media.get, Batch 21a): file Drive tidak perlu dibagikan ke publik.
 * Siswa wajib mengirim sesi_id ujiannya; backend hanya memberi gambar soal di paket sesi itu.
 */
export function GambarSoal({ fileId, sesiId, alt, className }: { fileId: string; sesiId?: string; alt: string; className?: string }) {
  const { user } = useAuth();
  const q = useQuery({
    queryKey: [user?.user_id, 'asm.media.get', fileId],
    queryFn: () => call<{ mime: string; base64: string }>('asm.media.get', sesiId ? { file_id: fileId, sesi_id: sesiId } : { file_id: fileId }),
    enabled: !!fileId, staleTime: Infinity, gcTime: 30 * 60_000, retry: 1,
  });
  const url = useMemo(() => (q.data?.base64 && q.data.mime.startsWith('image/') ? URL.createObjectURL(base64KeBlob(q.data.base64, q.data.mime)) : ''), [q.data]);
  useEffect(() => () => { if (url) URL.revokeObjectURL(url); }, [url]);
  if (!fileId) return null;
  if (q.isLoading) return <div className={`flex h-40 w-full max-w-md animate-pulse items-center justify-center rounded-input bg-[#F0F1F6] text-xs text-ink-muted ${className ?? ''}`}>Memuat gambar…</div>;
  if (!url) return <div className="flex items-center gap-2 rounded-input border border-dashed border-line-strong px-3 py-2 text-xs text-ink-muted"><ImageOff className="h-4 w-4" aria-hidden="true" /> Gambar tidak dapat dimuat.</div>;
  return <img src={url} alt={alt} className={className ?? 'max-h-80 self-start rounded-input border border-line'} />;
}
