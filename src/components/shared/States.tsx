import type { ReactNode } from 'react';
import { CircleAlert, Construction, LoaderCircle, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui';

export function FullPageLoader({ label = 'Memuat...' }: { label?: string }) {
  return (
    <div className="flex min-h-full flex-col items-center justify-center gap-3 p-8 text-ink-muted" role="status">
      <LoaderCircle className="h-8 w-8 animate-spin text-primary" aria-hidden="true" />
      <p className="text-sm">{label}</p>
    </div>
  );
}

export function LoadingSkeleton({ rows = 3 }: { rows?: number }) {
  return (
    <div className="flex flex-col gap-3" role="status" aria-label="Memuat data">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="h-16 animate-pulse rounded-card bg-line/70" />
      ))}
    </div>
  );
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="flex flex-col items-center gap-3 rounded-card border border-line bg-surface p-8 text-center" role="alert">
      <CircleAlert className="h-8 w-8 text-danger" aria-hidden="true" />
      <p className="max-w-md text-sm text-ink">{message}</p>
      {onRetry && (
        <Button variant="secondary" size="sm" onClick={onRetry}>
          <RefreshCw className="h-4 w-4" aria-hidden="true" /> Coba lagi
        </Button>
      )}
    </div>
  );
}

export function EmptyState({ title, description, action }: { title: string; description?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-2 rounded-card border border-dashed border-line-strong bg-surface p-10 text-center">
      <p className="text-base font-bold text-ink">{title}</p>
      {description && <p className="max-w-md text-sm text-ink-muted">{description}</p>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}

/** Untuk modul yang halamannya belum dibangun (Tahap 4) – bukan data palsu. */
export function ComingSoon({ title }: { title: string }) {
  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-2xl font-bold">{title}</h1>
      <div className="flex flex-col items-center gap-3 rounded-card border border-line bg-surface p-10 text-center">
        <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-lavender text-primary">
          <Construction className="h-7 w-7" aria-hidden="true" />
        </div>
        <p className="text-base font-bold">Halaman ini sedang dibangun</p>
        <p className="max-w-md text-sm text-ink-muted">Modul {title} sudah didukung backend dan akan dibuat pada tahap pengembangan modul berikutnya.</p>
      </div>
    </div>
  );
}
