import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { CircleAlert, X } from 'lucide-react';
import { Button } from '@/components/ui';

/**
 * Dialog berbasis <dialog> bawaan browser: fokus terkunci di dalam dialog, Esc menutup, latar tidak bisa diklik.
 */
export function useNativeDialog(open: boolean, onClose: () => void) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    const onCancel = (e: Event) => {
      e.preventDefault();
      onClose();
    };
    d.addEventListener('cancel', onCancel);
    return () => d.removeEventListener('cancel', onCancel);
  }, [onClose]);
  return ref;
}

export const dialogClass =
  'w-[min(100vw-24px,560px)] max-h-[calc(100vh-24px)] overflow-hidden rounded-[22px] border border-line bg-surface p-0 text-ink shadow-float backdrop:bg-ink/40';

export function ErrorBox({ message }: { message: string }) {
  return (
    <div role="alert" className="flex gap-2.5 rounded-input bg-danger-bg px-3.5 py-3 text-[13px] leading-snug text-[#8E1C12]">
      <CircleAlert className="mt-px h-[18px] w-[18px] shrink-0" aria-hidden="true" />
      <span>{message}</span>
    </div>
  );
}

/** Formulir dalam dialog. `onSubmit` boleh melempar galat; pesannya ditampilkan di dalam dialog. */
export function FormModal({
  open, title, description, submitLabel = 'Simpan', onClose, onSubmit, children,
}: {
  open: boolean;
  title: string;
  description?: string;
  submitLabel?: string;
  onClose: () => void;
  onSubmit: () => Promise<void>;
  children: ReactNode;
}) {
  const ref = useNativeDialog(open, onClose);
  const titleId = useId();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    if (open) setError('');
  }, [open]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      await onSubmit();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <dialog ref={ref} aria-labelledby={titleId} className={dialogClass}>
      {open && (
        <form onSubmit={submit} noValidate className="flex max-h-[calc(100vh-24px)] flex-col">
          <header className="flex items-start justify-between gap-3 border-b border-line px-6 py-5">
            <div>
              <h2 id={titleId} className="text-lg font-bold">{title}</h2>
              {description && <p className="mt-1 text-[13px] text-ink-muted">{description}</p>}
            </div>
            <button type="button" onClick={onClose} aria-label="Tutup" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-button text-ink-muted hover:bg-background">
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          </header>
          <div className="flex flex-col gap-4 overflow-y-auto px-6 py-5">{children}</div>
          <footer className="flex flex-col gap-3 border-t border-line px-6 py-4">
            {error && <ErrorBox message={error} />}
            <div className="flex justify-end gap-2.5">
              <Button type="button" variant="ghost" onClick={onClose} disabled={busy}>Batal</Button>
              <Button type="submit" loading={busy}>{submitLabel}</Button>
            </div>
          </footer>
        </form>
      )}
    </dialog>
  );
}

/** Konfirmasi tindakan, opsional dengan isian alasan. */
export function ConfirmationDialog({
  open, title, message, confirmLabel, tone = 'primary', reasonLabel, reasonRequired, onClose, onConfirm,
}: {
  open: boolean;
  title: string;
  message: ReactNode;
  confirmLabel: string;
  tone?: 'primary' | 'danger';
  /** Bila diisi, tampil kolom alasan. */
  reasonLabel?: string;
  reasonRequired?: boolean;
  onClose: () => void;
  onConfirm: (alasan: string) => Promise<void>;
}) {
  const ref = useNativeDialog(open, onClose);
  const titleId = useId();
  const reasonId = useId();
  const [alasan, setAlasan] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    if (open) {
      setAlasan('');
      setError('');
    }
  }, [open]);

  async function confirm() {
    if (reasonLabel && reasonRequired && alasan.trim().length < 5) {
      setError('Alasan wajib diisi (minimal 5 karakter).');
      return;
    }
    setBusy(true);
    setError('');
    try {
      await onConfirm(alasan.trim());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Tindakan gagal.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <dialog ref={ref} aria-labelledby={titleId} className={dialogClass}>
      {open && (
        <div className="flex flex-col gap-4 p-6">
          <h2 id={titleId} className="text-lg font-bold">{title}</h2>
          <div className="text-sm leading-relaxed text-[#4A4D63]">{message}</div>
          {reasonLabel && (
            <div className="flex flex-col gap-2">
              <label htmlFor={reasonId} className="text-[13px] font-semibold">{reasonLabel}</label>
              <textarea
                id={reasonId}
                rows={3}
                maxLength={300}
                value={alasan}
                onChange={(e) => setAlasan(e.target.value)}
                className="rounded-input border border-line-strong px-3.5 py-2.5 text-[15px] focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
              />
            </div>
          )}
          {error && <ErrorBox message={error} />}
          <div className="flex justify-end gap-2.5">
            <Button variant="ghost" onClick={onClose} disabled={busy}>Batal</Button>
            <Button variant={tone === 'danger' ? 'danger' : 'primary'} loading={busy} onClick={() => void confirm()}>{confirmLabel}</Button>
          </div>
        </div>
      )}
    </dialog>
  );
}
