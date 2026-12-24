import { Component, type ErrorInfo, type ReactNode } from 'react';
import { CircleAlert, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui';

/** Tahap 30b: pengganti layar putih bila sebuah halaman gagal dimuat atau rusak. */
export class PenangkapGalat extends Component<{ children: ReactNode }, { galat: boolean }> {
  override state = { galat: false };

  static getDerivedStateFromError() {
    return { galat: true };
  }

  override componentDidCatch(error: unknown, info: ErrorInfo) {
    console.error('Halaman gagal ditampilkan', error, info.componentStack);
  }

  override render() {
    if (!this.state.galat) return this.props.children;
    return (
      <div role="alert" className="flex min-h-screen flex-col items-center justify-center gap-3 bg-background p-8 text-center">
        <CircleAlert className="h-10 w-10 text-danger" aria-hidden="true" />
        <h1 className="text-xl font-extrabold">Halaman gagal ditampilkan</h1>
        <p className="max-w-sm text-sm text-ink-muted">Periksa koneksi internet, lalu muat ulang. Bila tetap terjadi, hubungi admin dan sebutkan menu yang dibuka.</p>
        <Button onClick={() => window.location.reload()}><RefreshCw className="h-4 w-4" aria-hidden="true" /> Muat ulang</Button>
        <a href="/" className="text-sm font-bold text-primary">Kembali ke beranda</a>
      </div>
    );
  }
}
