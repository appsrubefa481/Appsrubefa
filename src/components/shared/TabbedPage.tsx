import { Suspense, type ReactNode } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { Button } from '@/components/ui';
import { EmptyState, LoadingSkeleton } from '@/components/shared/States';

/**
 * Halaman gabungan bertab (refactor Assessment, Batch 26a).
 * Setiap tab punya kode menu sendiri; tab hanya tampil bila menu itu boleh dilihat.
 * Tab aktif disimpan di URL (?tab=...) supaya tautan lama dan tombol kembali tetap bekerja.
 * Ini hanya tampilan: backend tetap memeriksa hak akses di setiap permintaan.
 */
export interface TabDef {
  key: string;
  label: string;
  /** Kode menu MASTER_HAK_AKSES yang wajib boleh dilihat. Kosong = selalu tampil. */
  menu?: string;
  render: () => ReactNode;
}

/** Tab yang boleh dilihat, urutan dipertahankan. Murni, diuji di tests/navasm.test.ts. */
export function tabTerlihat<T extends { menu?: string }>(tabs: T[], can: (menu: string) => boolean): T[] {
  return tabs.filter((t) => !t.menu || can(t.menu));
}

/** Kunci tab aktif: dari URL bila valid, selain itu tab pertama. */
export function tabAktif(kunci: string | null, terlihat: { key: string }[]): string {
  return terlihat.some((t) => t.key === kunci) ? (kunci as string) : (terlihat[0]?.key ?? '');
}

export function TabbedPage({ label, tabs }: { label: string; tabs: TabDef[] }) {
  const { can } = useAuth();
  const [sp, setSp] = useSearchParams();
  const terlihat = tabTerlihat(tabs, (m) => can(m));
  const aktif = tabAktif(sp.get('tab'), terlihat);
  const tab = terlihat.find((t) => t.key === aktif);
  if (!tab) return <EmptyState title="Tidak ada bagian yang dapat dibuka" description="Akun Anda belum memiliki izin untuk bagian mana pun di halaman ini." />;

  return (
    <div className="flex flex-col gap-4">
      {terlihat.length > 1 && (
        <div role="tablist" aria-label={label} className="flex flex-wrap gap-2 border-b border-line pb-3">
          {terlihat.map((t) => (
            <Button key={t.key} role="tab" aria-selected={t.key === aktif} size="sm" variant={t.key === aktif ? 'primary' : 'secondary'}
              onClick={() => { const n = new URLSearchParams(sp); n.set('tab', t.key); setSp(n, { replace: true }); }}>
              {t.label}
            </Button>
          ))}
        </div>
      )}
      <div role="tabpanel" aria-label={tab.label}>
        <Suspense fallback={<LoadingSkeleton rows={5} />}>{tab.render()}</Suspense>
      </div>
    </div>
  );
}
