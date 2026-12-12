import type { ReactNode } from 'react';
import { ChevronLeft, ChevronRight, Search } from 'lucide-react';
import { cn } from '@/lib/cn';

/** Kotak pencarian daftar. */
export function SearchBar({ value, onChange, placeholder = 'Cari...', label = 'Cari' }: { value: string; onChange: (v: string) => void; placeholder?: string; label?: string }) {
  return (
    <label className="flex h-11 min-h-11 min-w-0 flex-1 shrink-0 basis-auto items-center gap-2.5 rounded-button border border-line bg-surface px-3.5 text-ink-muted focus-within:border-primary">
      <Search className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />
      <span className="sr-only">{label}</span>
      <input type="search" value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} className="min-w-0 flex-1 bg-transparent text-sm text-ink outline-none placeholder:text-ink-soft" />
    </label>
  );
}

/** Pilihan saring sederhana. */
export function FilterSelect({ label, value, onChange, options }: { label: string; value: string; onChange: (v: string) => void; options: { value: string; label: string }[] }) {
  return (
    <label className="flex h-11 items-center gap-2 rounded-button border border-line bg-surface pl-3.5 pr-2 text-[13px] text-ink-muted">
      <span className="whitespace-nowrap">{label}</span>
      <select value={value} onChange={(e) => onChange(e.target.value)} className="h-full bg-transparent pr-1 text-sm font-semibold text-ink outline-none">
        {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    </label>
  );
}

/** Paginasi di sisi browser. */
export function Pagination({ page, pageCount, total, onPage }: { page: number; pageCount: number; total: number; onPage: (p: number) => void }) {
  if (pageCount <= 1) return <p className="text-[13px] text-ink-muted">{total} data</p>;
  return (
    <nav aria-label="Halaman" className="flex items-center justify-between gap-3 text-[13px] text-ink-muted">
      <span>{total} data · halaman {page} dari {pageCount}</span>
      <div className="flex gap-1.5">
        <button className="flex h-10 w-10 items-center justify-center rounded-button border border-line bg-surface disabled:opacity-40" onClick={() => onPage(page - 1)} disabled={page <= 1} aria-label="Halaman sebelumnya">
          <ChevronLeft className="h-4 w-4" aria-hidden="true" />
        </button>
        <button className="flex h-10 w-10 items-center justify-center rounded-button border border-line bg-surface disabled:opacity-40" onClick={() => onPage(page + 1)} disabled={page >= pageCount} aria-label="Halaman berikutnya">
          <ChevronRight className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
    </nav>
  );
}

export interface Column<T> {
  key: string;
  header: string;
  cell: (row: T) => ReactNode;
  className?: string;
}

/**
 * Daftar data: tabel di layar lebar, kartu di HP.
 * `card` menentukan tampilan kartu; bila tidak diberi, kolom ditampilkan berurutan.
 */
/** Pilihan baris (kotak centang). label: nama baris untuk pembaca layar. */
export interface RowSelect<T> { selected: Set<string>; onToggle: (id: string) => void; onToggleAll: (ids: string[]) => void; label: (r: T) => string }

export function DataTable<T>({ rows, columns, rowKey, card, actions, select }: { rows: T[]; columns: Column<T>[]; rowKey: (r: T) => string; card?: (r: T) => ReactNode; actions?: (r: T) => ReactNode; select?: RowSelect<T> }) {
  const ids = rows.map(rowKey);
  const semua = !!select && ids.length > 0 && ids.every((id) => select.selected.has(id));
  const kotak = (r: T) => select && (
    <input type="checkbox" className="h-5 w-5 shrink-0 accent-primary" checked={select.selected.has(rowKey(r))} onChange={() => select.onToggle(rowKey(r))} aria-label={`Pilih ${select.label(r)}`} />
  );
  return (
    <>
      <div className="hidden overflow-x-auto rounded-card border border-line bg-surface tablet:block">
        <table className="w-full border-collapse text-left text-sm">
          <thead>
            <tr className="border-b border-line text-[13px] text-ink-muted">
              {select && <th scope="col" className="w-10 px-4 py-3"><input type="checkbox" className="h-5 w-5 accent-primary" checked={semua} onChange={() => select.onToggleAll(ids)} aria-label="Pilih semua di halaman ini" /></th>}
              {columns.map((c) => <th key={c.key} scope="col" className={cn('px-4 py-3 font-semibold', c.className)}>{c.header}</th>)}
              {actions && <th scope="col" className="px-4 py-3 text-right font-semibold">Aksi</th>}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={rowKey(r)} className="border-b border-line/70 last:border-0 hover:bg-background/60">
                {select && <td className="px-4 py-3 align-middle">{kotak(r)}</td>}
                {columns.map((c) => <td key={c.key} className={cn('px-4 py-3 align-middle', c.className)}>{c.cell(r)}</td>)}
                {actions && <td className="px-4 py-3 text-right">{actions(r)}</td>}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {select && rows.length > 0 && (
        <label className="flex items-center gap-2 text-[13px] font-semibold tablet:hidden"><input type="checkbox" className="h-5 w-5 accent-primary" checked={semua} onChange={() => select.onToggleAll(ids)} /> Pilih semua di halaman ini</label>
      )}
      <ul className="flex flex-col gap-3 tablet:hidden">
        {rows.map((r) => (
          <li key={rowKey(r)} className="flex flex-col gap-3 rounded-card border border-line bg-surface p-4">
            {select ? <div className="flex items-start gap-3">{kotak(r)}<div className="min-w-0 flex-1">{card ? card(r) : columns.map((c) => <div key={c.key}>{c.cell(r)}</div>)}</div></div> : card ? card(r) : columns.map((c) => <div key={c.key}>{c.cell(r)}</div>)}
            {actions && <div className="flex flex-wrap gap-2 border-t border-line pt-3">{actions(r)}</div>}
          </li>
        ))}
      </ul>
    </>
  );
}
