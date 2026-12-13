import { useEffect, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Plus, Trash2 } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { Button, Field, Input } from '@/components/ui';
import { FormModal } from '@/components/shared/Dialogs';
import { LoadingSkeleton } from '@/components/shared/States';
import { call, errorMessage } from '@/services/apiClient';
import { sel } from './AssessmentPages';

/**
 * Formulir TKA (Batch 20c).
 *  tka.ref.list {} → { jenjang, mapel, kisi, indikator, level, bentuk, stimulus } (baris + id + label + aktif)
 *  tka.questions.create { soal: [..] } → { hasil: [{ ok, soal_id, kode_soal, status_soal, errors, warnings }] }
 *  tka.questions.update { id, data } (hanya DRAFT/DIVALIDASI/DITOLAK)
 *  tka.packages.create { data: { paket, soal, akses } } · update { id, data } (hanya DRAFT)
 * Kunci jawaban dihitung backend dari tanda "benar" / kategori; indikator, level, bentuk mengikuti kisi-kisi.
 */
export type RefBaris = Record<string, string> & { id: string; label: string; aktif: boolean };
export type RefTka = { jenjang: RefBaris[]; mapel: RefBaris[]; kisi: RefBaris[]; indikator: RefBaris[]; level: RefBaris[]; bentuk: RefBaris[]; stimulus: RefBaris[] };
export type Opsi = { teks_opsi: string; status_benar: boolean; kategori_opsi: string; pembahasan_opsi: string };
type Pesan = string | { pesan?: string; kode?: string };
export const teksPesan = (xs: Pesan[] | undefined) => (xs ?? []).map((x) => (typeof x === 'string' ? x : x.pesan || x.kode || '')).filter(Boolean);

export function useRefTka(aktif = true) {
  const { user } = useAuth();
  return useQuery({ queryKey: [user?.user_id, 'tka.ref.list'], queryFn: () => call<RefTka>('tka.ref.list', {}), enabled: aktif, staleTime: 5 * 60_000, retry: false });
}

/* ---------- fungsi murni (diuji) ---------- */
/** Mapel untuk jenjang (bila sheet mapel punya kolom jenjang_id). */
export function mapelUntuk(ref: RefTka | undefined, jenjang: string) {
  return (ref?.mapel ?? []).filter((m) => m.aktif && (!m.jenjang_id || !jenjang || m.jenjang_id === jenjang));
}
/** Kisi-kisi aktif untuk jenjang + mapel. */
export function kisiUntuk(ref: RefTka | undefined, jenjang: string, mapel: string) {
  return (ref?.kisi ?? []).filter((k) => k.aktif && k.jenjang_id === jenjang && k.mapel_id === mapel);
}
/** Kode bentuk (PG / PGK-MCMA / PGK-KATEGORI) dari kisi-kisi. */
export function kodeBentuk(ref: RefTka | undefined, kisiId: string) {
  const k = (ref?.kisi ?? []).find((x) => x.id === kisiId);
  const b = k ? (ref?.bentuk ?? []).find((x) => x.id === k.bentuk_soal_id) : undefined;
  return String(b?.kode_bentuk ?? '').toUpperCase();
}
export const nama = (xs: RefBaris[] | undefined, id: string) => (xs ?? []).find((x) => x.id === id)?.label ?? id;
export const opsiKosong = (kode: string): Opsi[] => Array.from({ length: kode === 'PGK-KATEGORI' ? 3 : 4 }, () => ({ teks_opsi: '', status_benar: false, kategori_opsi: kode === 'PGK-KATEGORI' ? 'BENAR' : '', pembahasan_opsi: '' }));

/** Periksa isian soal sebelum dikirim. Mengembalikan pesan kesalahan atau ''. */
export function cekSoal(f: { jenjang_id: string; mapel_id: string; kisi_kisi_id: string; pertanyaan: string; pembahasan: string }, opsi: Opsi[], kode: string) {
  if (!f.jenjang_id || !f.mapel_id || !f.kisi_kisi_id) return 'Pilih jenjang, mapel, dan kisi-kisi.';
  if (f.pertanyaan.trim().length < 10) return 'Pertanyaan minimal 10 karakter.';
  if (f.pembahasan.trim().length < 20) return 'Pembahasan minimal 20 karakter.';
  const isi = opsi.filter((o) => o.teks_opsi.trim());
  if (isi.length !== opsi.length) return 'Semua pilihan jawaban harus diisi (hapus yang tidak dipakai).';
  if (isi.length < 2 || isi.length > 10) return 'Jumlah pilihan jawaban 2–10.';
  const benar = isi.filter((o) => o.status_benar).length;
  if (kode === 'PGK-KATEGORI') return isi.some((o) => !o.kategori_opsi) ? 'Setiap pernyataan harus punya kategori.' : '';
  if (kode === 'PGK-MCMA') return benar < 1 ? 'Tandai minimal satu jawaban benar.' : '';
  return benar !== 1 ? 'Pilihan ganda harus punya tepat satu jawaban benar.' : '';
}
/** Rakit opsi untuk backend sesuai bentuk soal. */
export function opsiKirim(opsi: Opsi[], kode: string) {
  return opsi.map((o, i) => ({
    teks_opsi: o.teks_opsi.trim(), media_opsi: '', urutan_opsi: i + 1, pembahasan_opsi: o.pembahasan_opsi.trim(),
    kategori_opsi: kode === 'PGK-KATEGORI' ? o.kategori_opsi : '', status_benar: kode === 'PGK-KATEGORI' ? false : o.status_benar,
  }));
}

/* ================= Tulis / ubah soal TKA ================= */
type DetailSoal = { soal: Record<string, unknown>; opsi: { teks_opsi: string; kategori_opsi?: string; status_benar: boolean; pembahasan_opsi?: string; urutan_opsi?: unknown }[] };
const awalSoal = { jenjang_id: '', mapel_id: '', kisi_kisi_id: '', stimulus_id: '', judul_soal: '', tingkat_kesulitan: 'SEDANG', pertanyaan: '', pembahasan: '', catatan: '' };

export function TulisSoalTka({ open, editId, onClose, onSaved }: { open: boolean; editId?: string; onClose: () => void; onSaved: (pesan: string) => void }) {
  const { user } = useAuth();
  const ref = useRefTka(open);
  const r = ref.data;
  const det = useQuery({ queryKey: [user?.user_id, 'tka.questions.get', editId], queryFn: () => call<DetailSoal>('tka.questions.get', { id: editId }), enabled: open && !!editId, retry: false });
  const [f, setF] = useState(awalSoal);
  const [opsi, setOpsi] = useState<Opsi[]>(opsiKosong('PG'));
  const kode = kodeBentuk(r, f.kisi_kisi_id) || 'PG';

  useEffect(() => {
    if (!open) return;
    if (!editId) { setF(awalSoal); setOpsi(opsiKosong('PG')); return; }
    const d = det.data;
    if (!d) return;
    const s = d.soal;
    const g = (k: string) => String(s[k] ?? '');
    setF({ jenjang_id: g('jenjang_id'), mapel_id: g('mapel_id'), kisi_kisi_id: g('kisi_kisi_id'), stimulus_id: g('stimulus_id'), judul_soal: g('judul_soal'), tingkat_kesulitan: g('tingkat_kesulitan') || 'SEDANG', pertanyaan: g('pertanyaan'), pembahasan: g('pembahasan'), catatan: g('catatan') });
    setOpsi([...d.opsi].sort((a, b) => Number(a.urutan_opsi) - Number(b.urutan_opsi)).map((o) => ({ teks_opsi: o.teks_opsi ?? '', status_benar: !!o.status_benar, kategori_opsi: String(o.kategori_opsi ?? ''), pembahasan_opsi: String(o.pembahasan_opsi ?? '') })));
  }, [open, editId, det.data]);

  const set = (k: keyof typeof awalSoal) => (e: { target: { value: string } }) => setF((o) => ({ ...o, [k]: e.target.value }));
  const kisi = kisiUntuk(r, f.jenjang_id, f.mapel_id);
  const kisiTerpilih = (r?.kisi ?? []).find((k) => k.id === f.kisi_kisi_id);
  const stimulus = (r?.stimulus ?? []).filter((s) => s.aktif && (!s.mapel_id || s.mapel_id === f.mapel_id));
  const ubahOpsi = (i: number, p: Partial<Opsi>) => setOpsi((xs) => xs.map((o, j) => (j === i ? { ...o, ...p } : kode === 'PG' && p.status_benar ? { ...o, status_benar: false } : o)));

  return (
    <FormModal open={open} title={editId ? 'Ubah soal TKA' : 'Tulis soal TKA'} submitLabel={editId ? 'Simpan perubahan' : 'Simpan sebagai draf'}
      description="Soal tersimpan sebagai draf, lalu jalankan Validasi otomatis dan ajukan tinjauan." onClose={onClose}
      onSubmit={async () => {
        const err = cekSoal(f, opsi, kode);
        if (err) throw new Error(err);
        const data = { ...f, pertanyaan: f.pertanyaan.trim(), pembahasan: f.pembahasan.trim(), opsi: opsiKirim(opsi, kode) };
        try {
          if (editId) {
            await call('tka.questions.update', { id: editId, data });
            onSaved('Soal diperbarui. Jalankan Validasi otomatis lagi.');
          } else {
            const res = await call<{ hasil: { ok: boolean; kode_soal?: string; pesan?: string; errors?: Pesan[]; warnings?: Pesan[] }[] }>('tka.questions.create', { soal: [data] });
            const h = res?.hasil?.[0];
            if (!h?.ok) throw new Error(h?.pesan || teksPesan(h?.errors).join(' ') || 'Soal gagal disimpan.');
            const catatan = teksPesan(h.errors).concat(teksPesan(h.warnings));
            onSaved(`Soal ${h.kode_soal ?? ''} tersimpan sebagai draf.${catatan.length ? ' Catatan: ' + catatan.join(' ') : ''}`);
          }
        } catch (e) { throw new Error(errorMessage(e)); }
      }}>
      {ref.isLoading || (editId && det.isLoading) ? <LoadingSkeleton rows={4} /> : ref.isError ? <p className="text-[13px] text-danger">Referensi TKA belum bisa dimuat: {errorMessage(ref.error)}</p> : (
        <>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Jenjang">{(id) => <select id={id} className={sel} value={f.jenjang_id} onChange={(e) => setF((o) => ({ ...o, jenjang_id: e.target.value, mapel_id: '', kisi_kisi_id: '' }))}><option value="">Pilih jenjang</option>{(r?.jenjang ?? []).filter((j) => j.aktif).map((j) => <option key={j.id} value={j.id}>{j.label}</option>)}</select>}</Field>
            <Field label="Mata pelajaran">{(id) => <select id={id} className={sel} value={f.mapel_id} onChange={(e) => setF((o) => ({ ...o, mapel_id: e.target.value, kisi_kisi_id: '' }))}><option value="">Pilih mapel</option>{mapelUntuk(r, f.jenjang_id).map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}</select>}</Field>
          </div>
          <Field label="Kisi-kisi" hint={f.jenjang_id && f.mapel_id && !kisi.length ? 'Belum ada kisi-kisi aktif untuk jenjang & mapel ini.' : undefined}>
            {(id, d) => <select id={id} aria-describedby={d} className={sel} value={f.kisi_kisi_id} onChange={(e) => { const kb = kodeBentuk(r, e.target.value) || 'PG'; setF((o) => ({ ...o, kisi_kisi_id: e.target.value })); if (kb !== kode) setOpsi(opsiKosong(kb)); }}><option value="">Pilih kisi-kisi</option>{kisi.map((k) => <option key={k.id} value={k.id}>{k.label}</option>)}</select>}
          </Field>
          {kisiTerpilih && <p className="rounded-input bg-[#F7F8FC] px-3 py-2 text-[13px]">Indikator: {nama(r?.indikator, kisiTerpilih.indikator_id)} · Level: {nama(r?.level, kisiTerpilih.level_id)} · Bentuk: <b>{nama(r?.bentuk, kisiTerpilih.bentuk_soal_id)}</b></p>}
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Tingkat kesulitan">{(id) => <select id={id} className={sel} value={f.tingkat_kesulitan} onChange={set('tingkat_kesulitan')}>{['MUDAH', 'SEDANG', 'SULIT', 'HOTS'].map((x) => <option key={x} value={x}>{x === 'HOTS' ? 'HOTS' : x.charAt(0) + x.slice(1).toLowerCase()}</option>)}</select>}</Field>
            <Field label="Bacaan/stimulus (opsional)">{(id) => <select id={id} className={sel} value={f.stimulus_id} onChange={set('stimulus_id')}><option value="">Tanpa bacaan</option>{stimulus.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}</select>}</Field>
          </div>
          <Field label="Judul soal (opsional)">{(id) => <Input id={id} value={f.judul_soal} onChange={set('judul_soal')} maxLength={150} />}</Field>
          <Field label="Pertanyaan" hint="Minimal 10 karakter.">{(id, d) => <textarea id={id} aria-describedby={d} className="min-h-[110px] w-full rounded-input border border-line-strong bg-surface p-3 text-[15px]" value={f.pertanyaan} onChange={set('pertanyaan')} maxLength={4000} />}</Field>
          <fieldset className="flex flex-col gap-2">
            <legend className="mb-1 text-[13px] font-semibold">{kode === 'PGK-KATEGORI' ? 'Pernyataan & kategori jawabannya' : kode === 'PGK-MCMA' ? 'Pilihan jawaban (centang semua yang benar)' : 'Pilihan jawaban (pilih satu yang benar)'}</legend>
            {opsi.map((o, i) => (
              <div key={i} className="flex flex-col gap-1.5 rounded-input border border-line p-2.5">
                <div className="flex items-center gap-2">
                  <b className="w-5 text-[13px]">{kode === 'PGK-KATEGORI' ? i + 1 : String.fromCharCode(65 + i)}</b>
                  <Input aria-label={`Teks pilihan ${i + 1}`} value={o.teks_opsi} onChange={(e) => ubahOpsi(i, { teks_opsi: e.target.value })} />
                  {kode === 'PGK-KATEGORI' ? (
                    <select aria-label={`Kategori pernyataan ${i + 1}`} className={sel + ' !w-32'} value={o.kategori_opsi} onChange={(e) => ubahOpsi(i, { kategori_opsi: e.target.value })}><option value="BENAR">Benar</option><option value="SALAH">Salah</option></select>
                  ) : (
                    <label className="flex shrink-0 items-center gap-1 text-[13px]"><input type={kode === 'PGK-MCMA' ? 'checkbox' : 'radio'} name="benar" checked={o.status_benar} onChange={(e) => ubahOpsi(i, { status_benar: kode === 'PGK-MCMA' ? e.target.checked : true })} aria-label={`Pilihan ${i + 1} benar`} /> Benar</label>
                  )}
                  <Button type="button" variant="ghost" size="sm" disabled={opsi.length <= 2} onClick={() => setOpsi((xs) => xs.filter((_, j) => j !== i))} aria-label={`Hapus pilihan ${i + 1}`}><Trash2 className="h-4 w-4" aria-hidden="true" /></Button>
                </div>
              </div>
            ))}
            {opsi.length < 10 && <Button type="button" variant="secondary" size="sm" className="self-start" onClick={() => setOpsi((xs) => [...xs, { teks_opsi: '', status_benar: false, kategori_opsi: kode === 'PGK-KATEGORI' ? 'BENAR' : '', pembahasan_opsi: '' }])}><Plus className="h-4 w-4" aria-hidden="true" /> Tambah pilihan</Button>}
          </fieldset>
          <Field label="Pembahasan" hint="Minimal 20 karakter.">{(id, d) => <textarea id={id} aria-describedby={d} className="min-h-[90px] w-full rounded-input border border-line-strong bg-surface p-3 text-[15px]" value={f.pembahasan} onChange={set('pembahasan')} />}</Field>
        </>
      )}
    </FormModal>
  );
}

/* ================= Buat / ubah paket TKA ================= */
type RingkasSoal = { soal_id: string; kode_soal: string; pertanyaan_ringkas: string; tingkat_kesulitan: string };
/** Semua soal DITERBITKAN untuk jenjang & mapel (server membatasi 50 per halaman). */
export async function soalTerbitSemua(jenjang_id: string, mapel_id: string, ambil = call): Promise<{ items: RingkasSoal[]; total: number }> {
  const items: RingkasSoal[] = [];
  for (let page = 1; page <= 100; page++) {
    const r = (await ambil<{ items: RingkasSoal[]; total: number }>('tka.questions.list', { status_soal: 'DITERBITKAN', jenjang_id, mapel_id, page, limit: 50 })) ?? { items: [], total: 0 };
    items.push(...r.items);
    if (!r.items.length || items.length >= r.total) return { items, total: r.total };
  }
  return { items, total: items.length };
}
type DetailPaket = { paket: Record<string, unknown>; deskripsi?: string; acak_soal: boolean; acak_opsi: boolean; tampilkan_pembahasan: boolean; soal: { soal_id: string; bobot_nilai: number; kode_soal: string; pertanyaan: string }[]; akses: { tipe_akses: string; target_id: string }[] };
const awalPaket = { nama_paket: '', jenjang_id: '', mapel_id: '', jenis_paket: 'LATIHAN', durasi_menit: '60', tanggal_mulai: '', tanggal_selesai: '', deskripsi: '', jenis_akses: 'SEMUA', acak_soal: false, acak_opsi: false, tampilkan_pembahasan: true };
/** "2026-12-10T08:00:00.000Z" / Date string → nilai input datetime-local (WIB). */
export function keLokal(v: unknown) {
  if (!v) return '';
  const t = new Date(String(v));
  if (isNaN(t.getTime())) return '';
  return new Date(t.getTime() + 7 * 3600_000).toISOString().slice(0, 16);
}
/** Nilai datetime-local (WIB) → ISO dengan zona +07:00. */
export const dariLokal = (v: string) => (v ? `${v}:00+07:00` : '');
/** Periksa isian paket. */
export function cekPaket(p: typeof awalPaket, soal: { soal_id: string; bobot_nilai: number }[], akses: { tipe_akses: string; target_id: string }[]) {
  if (p.nama_paket.trim().length < 3) return 'Nama paket minimal 3 karakter.';
  if (!p.jenjang_id || !p.mapel_id) return 'Pilih jenjang dan mapel.';
  const d = Number(p.durasi_menit);
  if (!(d >= 5 && d <= 240)) return 'Durasi 5–240 menit.';
  if (p.tanggal_mulai && p.tanggal_selesai && p.tanggal_selesai < p.tanggal_mulai) return 'Tanggal selesai tidak boleh sebelum tanggal mulai.';
  if (!soal.length) return 'Pilih minimal satu soal.';
  if (soal.some((s) => !(s.bobot_nilai > 0))) return 'Bobot setiap soal harus lebih dari 0.';
  if (p.jenis_akses === 'TERBATAS' && !akses.length) return 'Pilih kelas atau siswa yang boleh mengerjakan.';
  return '';
}

export function PaketTkaForm({ open, editId, onClose, onSaved }: { open: boolean; editId?: string; onClose: () => void; onSaved: (pesan: string) => void }) {
  const { user, can } = useAuth();
  const uid = user?.user_id;
  const ref = useRefTka(open);
  const r = ref.data;
  const det = useQuery({ queryKey: [uid, 'tka.packages.get', editId], queryFn: () => call<DetailPaket>('tka.packages.get', { id: editId }), enabled: open && !!editId, retry: false });
  const [p, setP] = useState(awalPaket);
  const [pilih, setPilih] = useState<{ soal_id: string; bobot_nilai: number; kode_soal: string; teks: string }[]>([]);
  const [akses, setAkses] = useState<{ tipe_akses: string; target_id: string }[]>([]);
  const [cari, setCari] = useState('');

  useEffect(() => {
    if (!open) return;
    setCari('');
    if (!editId) { setP(awalPaket); setPilih([]); setAkses([]); return; }
    const d = det.data;
    if (!d) return;
    const g = (k: string) => String(d.paket[k] ?? '');
    setP({ nama_paket: g('nama_paket'), jenjang_id: g('jenjang_id'), mapel_id: g('mapel_id'), jenis_paket: g('jenis_paket') || 'LATIHAN', durasi_menit: g('durasi_menit'), tanggal_mulai: keLokal(d.paket.tanggal_mulai), tanggal_selesai: keLokal(d.paket.tanggal_selesai), deskripsi: d.deskripsi ?? g('deskripsi'), jenis_akses: g('jenis_akses') || 'SEMUA', acak_soal: !!d.acak_soal, acak_opsi: !!d.acak_opsi, tampilkan_pembahasan: d.tampilkan_pembahasan !== false });
    setPilih(d.soal.map((s) => ({ soal_id: s.soal_id, bobot_nilai: Number(s.bobot_nilai) || 1, kode_soal: s.kode_soal, teks: s.pertanyaan })));
    setAkses(d.akses.map((a) => ({ tipe_akses: a.tipe_akses, target_id: a.target_id })));
  }, [open, editId, det.data]);

  // Semua soal terbit jenjang & mapel ini (dari semua kelas), diambil per 50 sampai habis; pencarian di perangkat.
  const bank = useQuery({
    queryKey: [uid, 'tka.questions.list', 'semua-terbit', p.jenjang_id, p.mapel_id],
    queryFn: () => soalTerbitSemua(p.jenjang_id, p.mapel_id),
    enabled: open && !!p.jenjang_id && !!p.mapel_id, retry: false,
  });
  const tampil = useMemo(() => {
    const c = cari.trim().toLowerCase();
    return (bank.data?.items ?? []).filter((s) => !c || `${s.kode_soal} ${s.pertanyaan_ringkas}`.toLowerCase().includes(c));
  }, [bank.data, cari]);
  const terbatas = p.jenis_akses === 'TERBATAS';
  const kelas = useQuery({ queryKey: [uid, 'classes.list'], queryFn: async () => { const x = await call<unknown>('classes.list'); return (Array.isArray(x) ? x : []) as { kelas_id: string; nama_kelas: string }[]; }, enabled: open && terbatas && can('KELAS'), retry: false });
  const siswa = useQuery({ queryKey: [uid, 'students.list'], queryFn: async () => { const x = await call<unknown>('students.list'); return (Array.isArray(x) ? x : []) as { siswa_id: string; nama_lengkap: string }[]; }, enabled: open && terbatas && can('SISWA'), retry: false });
  const set = (k: keyof typeof awalPaket) => (e: { target: { value: string } }) => setP((o) => ({ ...o, [k]: e.target.value }));
  const dipilih = useMemo(() => new Set(pilih.map((s) => s.soal_id)), [pilih]);
  const punyaAkses = (t: string, id: string) => akses.some((a) => a.tipe_akses === t && a.target_id === id);
  const toggleAkses = (t: string, id: string) => setAkses((xs) => (punyaAkses(t, id) ? xs.filter((a) => !(a.tipe_akses === t && a.target_id === id)) : [...xs, { tipe_akses: t, target_id: id }]));
  const gantiRef = (k: 'jenjang_id' | 'mapel_id', v: string) => { setP((o) => ({ ...o, [k]: v, ...(k === 'jenjang_id' ? { mapel_id: '' } : {}) })); setPilih([]); };
  const cek = (label: string, k: 'acak_soal' | 'acak_opsi' | 'tampilkan_pembahasan') => <label className="flex items-center gap-2 text-[14px]"><input type="checkbox" checked={p[k]} onChange={(e) => setP((o) => ({ ...o, [k]: e.target.checked }))} /> {label}</label>;

  return (
    <FormModal open={open} title={editId ? 'Ubah paket TKA' : 'Buat paket TKA'} submitLabel={editId ? 'Simpan perubahan' : 'Simpan sebagai draf'}
      description="Paket tersimpan sebagai draf. Admin menerbitkannya setelah lolos validasi." onClose={onClose}
      onSubmit={async () => {
        const soal = pilih.map((s) => ({ soal_id: s.soal_id, bobot_nilai: s.bobot_nilai }));
        const ak = terbatas ? akses : [];
        const err = cekPaket(p, soal, ak);
        if (err) throw new Error(err);
        const paket = { ...p, nama_paket: p.nama_paket.trim(), durasi_menit: Number(p.durasi_menit), tanggal_mulai: dariLokal(p.tanggal_mulai), tanggal_selesai: dariLokal(p.tanggal_selesai) };
        let res: { ok?: boolean; errors?: Pesan[]; warnings?: Pesan[] } | undefined;
        try {
          res = editId ? await call('tka.packages.update', { id: editId, data: { paket, soal, akses: ak } }) : await call('tka.packages.create', { data: { paket, soal, akses: ak } });
        } catch (e) { throw new Error(errorMessage(e)); }
        const galat = teksPesan(res?.errors);
        onSaved(`${editId ? 'Paket diperbarui' : 'Paket dibuat sebagai draf'}.${res?.ok === false && galat.length ? ' Belum lolos validasi: ' + galat.join(' ') : ' Lolos validasi.'}`);
      }}>
      {ref.isLoading || (editId && det.isLoading) ? <LoadingSkeleton rows={4} /> : ref.isError ? <p className="text-[13px] text-danger">Referensi TKA belum bisa dimuat: {errorMessage(ref.error)}</p> : (
        <>
          <Field label="Nama paket">{(id) => <Input id={id} value={p.nama_paket} onChange={set('nama_paket')} maxLength={150} />}</Field>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Jenjang">{(id) => <select id={id} className={sel} value={p.jenjang_id} onChange={(e) => gantiRef('jenjang_id', e.target.value)}><option value="">Pilih jenjang</option>{(r?.jenjang ?? []).filter((j) => j.aktif).map((j) => <option key={j.id} value={j.id}>{j.label}</option>)}</select>}</Field>
            <Field label="Mata pelajaran">{(id) => <select id={id} className={sel} value={p.mapel_id} onChange={(e) => gantiRef('mapel_id', e.target.value)}><option value="">Pilih mapel</option>{mapelUntuk(r, p.jenjang_id).map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}</select>}</Field>
            <Field label="Jenis paket">{(id) => <select id={id} className={sel} value={p.jenis_paket} onChange={set('jenis_paket')}><option value="LATIHAN">Latihan</option><option value="TRYOUT">Tryout</option><option value="ULANGAN">Ulangan</option></select>}</Field>
            <Field label="Durasi (menit)">{(id) => <Input id={id} type="number" min={5} max={240} value={p.durasi_menit} onChange={set('durasi_menit')} />}</Field>
            <Field label="Mulai (opsional)">{(id) => <Input id={id} type="datetime-local" value={p.tanggal_mulai} onChange={set('tanggal_mulai')} />}</Field>
            <Field label="Selesai (opsional)">{(id) => <Input id={id} type="datetime-local" value={p.tanggal_selesai} onChange={set('tanggal_selesai')} />}</Field>
          </div>
          <Field label="Deskripsi (opsional)">{(id) => <textarea id={id} className="min-h-[60px] w-full rounded-input border border-line-strong bg-surface p-3 text-[15px]" value={p.deskripsi} onChange={set('deskripsi')} maxLength={500} />}</Field>
          <div className="flex flex-wrap gap-4">{cek('Acak urutan soal', 'acak_soal')}{cek('Acak pilihan jawaban', 'acak_opsi')}{cek('Tampilkan pembahasan', 'tampilkan_pembahasan')}</div>

          <fieldset className="flex flex-col gap-2">
            <legend className="mb-1 text-[13px] font-semibold">Soal terpilih ({pilih.length})</legend>
            {!pilih.length ? <p className="text-[13px] text-ink-muted">Belum ada soal. Centang dari daftar di bawah.</p> : (
              <ol className="flex flex-col gap-1.5">
                {pilih.map((s, i) => (
                  <li key={s.soal_id} className="flex items-center gap-2 rounded-input border border-line p-2 text-[13px]">
                    <b className="w-6 shrink-0">{i + 1}.</b><span className="line-clamp-2 flex-1">{s.kode_soal} · {s.teks}</span>
                    <label className="flex items-center gap-1 text-xs">Bobot <input type="number" min={0.5} step={0.5} aria-label={`Bobot ${s.kode_soal}`} className="h-9 w-16 rounded-input border border-line-strong px-2" value={s.bobot_nilai} onChange={(e) => setPilih((xs) => xs.map((x) => (x.soal_id === s.soal_id ? { ...x, bobot_nilai: Number(e.target.value) } : x)))} /></label>
                    <Button type="button" variant="ghost" size="sm" onClick={() => setPilih((xs) => xs.filter((x) => x.soal_id !== s.soal_id))} aria-label={`Keluarkan ${s.kode_soal}`}><Trash2 className="h-4 w-4" aria-hidden="true" /></Button>
                  </li>
                ))}
              </ol>
            )}
          </fieldset>
          <fieldset className="flex flex-col gap-2">
            <legend className="mb-1 text-[13px] font-semibold">Soal terbit yang tersedia{bank.data ? ` (${bank.data.items.length})` : ''}</legend>
            <p className="text-xs text-ink-muted">Dari semua kelas di jenjang yang dipilih untuk mapel ini.</p>
            {!p.jenjang_id || !p.mapel_id ? <p className="text-[13px] text-ink-muted">Pilih jenjang dan mapel dulu.</p> : (
              <>
                <Input aria-label="Cari soal terbit" placeholder="Cari pertanyaan atau kode..." value={cari} onChange={(e) => setCari(e.target.value)} />
                {bank.isLoading ? <LoadingSkeleton rows={2} /> : bank.isError ? <p className="text-[13px] text-danger">{errorMessage(bank.error)}</p> : !(bank.data?.items ?? []).length ? <p className="text-[13px] text-ink-muted">Tidak ada soal berstatus Terbit untuk jenjang & mapel ini.</p> : !tampil.length ? <p className="text-[13px] text-ink-muted">Tidak ada soal yang cocok dengan pencarian.</p> : (
                  <ul className="flex max-h-56 flex-col gap-1 overflow-y-auto">
                    {tampil.map((s) => (
                      <li key={s.soal_id}><label className="flex items-start gap-2 rounded-input px-2 py-1.5 text-[13px] hover:bg-background">
                        <input type="checkbox" className="mt-0.5" checked={dipilih.has(s.soal_id)} onChange={() => setPilih((xs) => (dipilih.has(s.soal_id) ? xs.filter((x) => x.soal_id !== s.soal_id) : [...xs, { soal_id: s.soal_id, bobot_nilai: 1, kode_soal: s.kode_soal, teks: s.pertanyaan_ringkas }]))} aria-label={`Pilih ${s.kode_soal}`} />
                        <span><b>{s.kode_soal}</b> · {s.pertanyaan_ringkas}</span>
                      </label></li>
                    ))}
                  </ul>
                )}
              </>
            )}
          </fieldset>

          <Field label="Siapa yang boleh mengerjakan">{(id) => <select id={id} className={sel} value={p.jenis_akses} onChange={set('jenis_akses')}><option value="SEMUA">Semua siswa sesuai jenjang</option><option value="TERBATAS">Kelas / siswa tertentu</option></select>}</Field>
          {terbatas && (
            <div className="grid gap-3 sm:grid-cols-2">
              <fieldset className="flex flex-col gap-1"><legend className="mb-1 text-[13px] font-semibold">Kelas</legend>
                <div className="flex max-h-40 flex-col gap-1 overflow-y-auto">{(kelas.data ?? []).map((k) => <label key={k.kelas_id} className="flex items-center gap-2 text-[13px]"><input type="checkbox" checked={punyaAkses('KELAS', k.kelas_id)} onChange={() => toggleAkses('KELAS', k.kelas_id)} /> {k.nama_kelas}</label>)}{!can('KELAS') && <p className="text-xs text-ink-muted">Anda tidak punya akses daftar kelas.</p>}</div>
              </fieldset>
              <fieldset className="flex flex-col gap-1"><legend className="mb-1 text-[13px] font-semibold">Siswa</legend>
                <div className="flex max-h-40 flex-col gap-1 overflow-y-auto">{(siswa.data ?? []).map((s) => <label key={s.siswa_id} className="flex items-center gap-2 text-[13px]"><input type="checkbox" checked={punyaAkses('SISWA', s.siswa_id)} onChange={() => toggleAkses('SISWA', s.siswa_id)} /> {s.nama_lengkap}</label>)}{!can('SISWA') && <p className="text-xs text-ink-muted">Anda tidak punya akses daftar siswa.</p>}</div>
              </fieldset>
            </div>
          )}
        </>
      )}
    </FormModal>
  );
}
