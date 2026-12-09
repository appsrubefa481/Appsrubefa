import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, KeyRound, PlugZap, Trash2, XCircle } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { Button, Card, Field, Input, StatusBadge } from '@/components/ui';
import { ConfirmationDialog, ErrorBox, FormModal } from '@/components/shared/Dialogs';
import { EmptyState, ErrorState, LoadingSkeleton } from '@/components/shared/States';
import { ApiError, call, errorMessage } from '@/services/apiClient';
import { formatRupiah } from '@/utils/format';

/**
 * Pengaturan AI (Batch 19) – khusus SUPERADMIN.
 *  ai.settings.get · ai.settings.update { data } · ai.models.update { model_id, data } · ai.router.update { task_type, data }
 *  ai.keys.set { provider, api_key } – WRITE-ONLY: kunci tidak pernah dibaca kembali dari server, tidak disimpan di browser,
 *  dan input dikosongkan setelah dikirim. ai.keys.clear { provider }. ai.test – uji koneksi nyata (biaya sangat kecil).
 */
type Model = { model_id: string; provider: string; nama_model: string; harga_input_usd_per_juta_token: number; harga_output_usd_per_juta_token: number; status_aktif: boolean; catatan: string };
type Router = { task_type: string; model_id_utama: string; model_id_cadangan: string; maks_token_keluaran: number; status_aktif: boolean; catatan: string };
type Pengaturan = { status: { periode: string; budget_bulanan_idr: number; terpakai_idr: number; sisa_idr: number; model: { model_id: string; siap: boolean }[] }; kunci: { provider: string; terpasang: boolean }[]; pengaturan: { ai_aktif: boolean; budget_bulanan_idr: number; kurs_usd_idr: number; batas_permintaan_per_menit: number }; model: Model[]; router: Router[] };
const sel = 'h-12 w-full rounded-input border border-line-strong bg-surface px-3 text-[15px]';
const NAMA_PROVIDER: Record<string, string> = { GEMINI: 'Google Gemini', GROQ: 'Groq', OPENAI: 'OpenAI', ANTHROPIC: 'Anthropic', CLAUDE: 'Anthropic Claude' };

/** Validasi format kunci di browser (sejalan pa19ValidasiKunci_). Tidak memeriksa keaslian kunci. */
export function validasiKunci(k: string): string {
  const t = k.trim();
  if (t.length < 20 || t.length > 300) return 'Panjang API key tidak wajar (20-300 karakter).';
  if (!/^[A-Za-z0-9._-]+$/.test(t)) return 'API key hanya boleh huruf, angka, titik, garis bawah, atau strip (tanpa spasi).';
  return '';
}

export function AiSettingsPage() {
  const { user } = useAuth();
  const uid = user?.user_id ?? 'anon';
  const qc = useQueryClient();
  const q = useQuery({ queryKey: [uid, 'ai.settings.get'], queryFn: () => call<Pengaturan>('ai.settings.get'), enabled: user?.role === 'SUPERADMIN', retry: false });
  const [notice, setNotice] = useState('');
  const [galat, setGalat] = useState('');
  const [kunciUntuk, setKunciUntuk] = useState('');
  const [kunci, setKunci] = useState('');
  const [hapus, setHapus] = useState('');
  const [model, setModel] = useState<Model | null>(null);
  const [mf, setMf] = useState({ nama_model: '', masuk: '', keluar: '', aktif: 'TRUE' });
  const [router, setRouter] = useState<Router | null>(null);
  const [rf, setRf] = useState({ utama: '', cadangan: '', token: '', aktif: 'TRUE' });
  const [umum, setUmum] = useState<null | { ai_aktif: string; budget: string; kurs: string; batas: string }>(null);
  const [uji, setUji] = useState<{ ok: boolean; teks: string } | null>(null);
  const [menguji, setMenguji] = useState(false);

  if (user?.role !== 'SUPERADMIN') return <EmptyState title="Khusus Superadmin" description="Pengaturan AI hanya untuk SUPERADMIN." />;
  const segarkan = async (p: string) => { setNotice(p); setGalat(''); await Promise.all(['ai.settings.get', 'ai.status'].map((k) => qc.invalidateQueries({ queryKey: [uid, k] }))); };
  const belumAda = q.error instanceof ApiError && q.error.code === 'ACTION_NOT_FOUND';
  const d = q.data;

  async function ujiKoneksi() {
    setMenguji(true); setUji(null);
    try {
      const r = await call<{ model?: string; provider?: string; teks?: string; biaya_idr?: number }>('ai.test');
      setUji({ ok: true, teks: `Berhasil${r?.provider ? ` lewat ${r.provider}` : ''}${r?.model ? ` (${r.model})` : ''}${r?.biaya_idr !== undefined ? `, biaya ±${formatRupiah(Math.ceil(Number(r.biaya_idr) || 0))}` : ''}.` });
    } catch (e) { setUji({ ok: false, teks: errorMessage(e) }); } finally { setMenguji(false); }
  }

  return (
    <div className="flex flex-col gap-5">
      <div><h1 className="text-2xl font-extrabold">Pengaturan AI</h1><p className="text-sm text-ink-muted">API key, model, tugas AI, dan anggaran bulanan</p></div>
      {notice && <div role="status" className="flex items-start justify-between gap-3 rounded-input bg-success-bg px-3.5 py-3 text-[13px] text-success"><span>{notice}</span><button className="font-semibold" onClick={() => setNotice('')}>Tutup</button></div>}
      {galat && <ErrorBox message={galat} />}
      {q.isLoading ? <LoadingSkeleton rows={6} /> : belumAda ? (
        <EmptyState title="Backend Batch 19 belum dipasang" description="Halaman ini memerlukan rute ai.settings.* dari paket Batch 19. Setelah dipasang dan di-deploy, muat ulang halaman ini." />
      ) : q.isError ? <ErrorState message={errorMessage(q.error)} onRetry={() => void q.refetch()} /> : d && (
        <>
          <Card className="flex flex-wrap items-center justify-between gap-3 p-4">
            <div className="flex flex-col gap-1">
              <div className="flex items-center gap-2 text-sm font-bold">AI {d.pengaturan.ai_aktif ? <StatusBadge tone="success">Aktif</StatusBadge> : <StatusBadge tone="neutral">Nonaktif</StatusBadge>}</div>
              <div className="text-xs text-ink-muted">Periode {d.status.periode}: terpakai {formatRupiah(d.status.terpakai_idr)} dari {formatRupiah(d.status.budget_bulanan_idr)} · sisa {formatRupiah(d.status.sisa_idr)}</div>
              <div className="text-xs text-ink-muted">Kurs USD {formatRupiah(d.pengaturan.kurs_usd_idr)} · batas {d.pengaturan.batas_permintaan_per_menit} permintaan/menit</div>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button variant="secondary" onClick={() => setUmum({ ai_aktif: d.pengaturan.ai_aktif ? 'TRUE' : 'FALSE', budget: String(d.pengaturan.budget_bulanan_idr), kurs: String(d.pengaturan.kurs_usd_idr), batas: String(d.pengaturan.batas_permintaan_per_menit) })}>Ubah pengaturan</Button>
              <Button onClick={() => void ujiKoneksi()} loading={menguji}><PlugZap className="h-4 w-4" aria-hidden="true" /> Uji koneksi</Button>
            </div>
          </Card>
          {uji && <div role="status" className={`flex items-start gap-2 rounded-input px-3.5 py-3 text-[13px] ${uji.ok ? 'bg-success-bg text-success' : 'bg-danger-bg text-danger'}`}>{uji.ok ? <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" /> : <XCircle className="h-4 w-4 shrink-0" aria-hidden="true" />}<span>Uji koneksi: {uji.teks}</span></div>}

          <section className="flex flex-col gap-2">
            <h2 className="text-lg font-bold">API key</h2>
            <div className="grid gap-3 min-[700px]:grid-cols-2">
              {d.kunci.map((k) => (
                <Card key={k.provider} className="flex items-center justify-between gap-3 p-4">
                  <div><div className="font-bold">{NAMA_PROVIDER[k.provider] ?? k.provider}</div><div className="text-xs text-ink-muted">{k.terpasang ? 'Kunci tersimpan di server (tidak ditampilkan)' : 'Belum ada kunci'}</div></div>
                  <div className="flex gap-2">
                    <Button size="sm" variant={k.terpasang ? 'secondary' : 'primary'} onClick={() => { setKunci(''); setKunciUntuk(k.provider); }} aria-label={`${k.terpasang ? 'Ganti' : 'Isi'} API key ${k.provider}`}><KeyRound className="h-4 w-4" aria-hidden="true" /> {k.terpasang ? 'Ganti' : 'Isi'}</Button>
                    {k.terpasang && <Button size="sm" variant="danger" onClick={() => setHapus(k.provider)} aria-label={`Hapus API key ${k.provider}`}><Trash2 className="h-4 w-4" aria-hidden="true" /></Button>}
                  </div>
                </Card>
              ))}
            </div>
          </section>

          <section className="flex flex-col gap-2">
            <h2 className="text-lg font-bold">Model</h2>
            <Card className="p-4">
              <ul className="flex flex-col divide-y divide-line">
                {d.model.map((m) => {
                  const siap = d.status.model.find((x) => x.model_id === m.model_id)?.siap;
                  return (
                    <li key={m.model_id} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-[13px]">
                      <span className="min-w-0"><b>{m.model_id}</b> <span className="text-ink-muted">· {NAMA_PROVIDER[m.provider] ?? m.provider}</span><span className="block font-mono text-xs">{m.nama_model}</span><span className="block text-xs text-ink-muted">${m.harga_input_usd_per_juta_token} masuk / ${m.harga_output_usd_per_juta_token} keluar per 1 juta token</span></span>
                      <span className="flex items-center gap-2">
                        {!m.status_aktif ? <StatusBadge tone="neutral">Nonaktif</StatusBadge> : siap ? <StatusBadge tone="success">Siap</StatusBadge> : <StatusBadge tone="warning">Belum siap</StatusBadge>}
                        <Button size="sm" variant="secondary" onClick={() => { setMf({ nama_model: m.nama_model, masuk: String(m.harga_input_usd_per_juta_token), keluar: String(m.harga_output_usd_per_juta_token), aktif: m.status_aktif ? 'TRUE' : 'FALSE' }); setModel(m); }} aria-label={`Ubah model ${m.model_id}`}>Ubah</Button>
                      </span>
                    </li>
                  );
                })}
              </ul>
            </Card>
          </section>

          <section className="flex flex-col gap-2">
            <h2 className="text-lg font-bold">Tugas AI</h2>
            <Card className="p-4">
              <ul className="flex flex-col divide-y divide-line">
                {d.router.map((r) => (
                  <li key={r.task_type} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-[13px]">
                    <span><b>{r.task_type.replace(/_/g, ' ')}</b><span className="block text-xs text-ink-muted">Utama {r.model_id_utama || '-'} · cadangan {r.model_id_cadangan || '-'} · maks {r.maks_token_keluaran} token</span></span>
                    <span className="flex items-center gap-2">
                      <StatusBadge tone={r.status_aktif ? 'success' : 'neutral'}>{r.status_aktif ? 'Aktif' : 'Nonaktif'}</StatusBadge>
                      <Button size="sm" variant="secondary" onClick={() => { setRf({ utama: r.model_id_utama, cadangan: r.model_id_cadangan, token: String(r.maks_token_keluaran || ''), aktif: r.status_aktif ? 'TRUE' : 'FALSE' }); setRouter(r); }} aria-label={`Ubah tugas ${r.task_type}`}>Ubah</Button>
                    </span>
                  </li>
                ))}
              </ul>
            </Card>
          </section>
          <p className="text-xs text-ink-muted">API key disimpan di Script Properties server dan tidak pernah dikirim balik ke browser. Setiap perubahan tercatat di audit log tanpa isi kunci.</p>

          <FormModal open={!!kunciUntuk} title={`API key ${NAMA_PROVIDER[kunciUntuk] ?? kunciUntuk}`} description="Tempel kunci dari dashboard penyedia. Setelah disimpan, kunci tidak bisa dilihat lagi." submitLabel="Simpan kunci" onClose={() => { setKunci(''); setKunciUntuk(''); }}
            onSubmit={async () => {
              const v = validasiKunci(kunci); if (v) throw new Error(v);
              const p = kunciUntuk;
              try { await call('ai.keys.set', { provider: p, api_key: kunci.trim() }); } catch (e) { throw new Error(errorMessage(e)); } finally { setKunci(''); }
              setKunciUntuk(''); await segarkan(`API key ${NAMA_PROVIDER[p] ?? p} tersimpan. Jalankan Uji koneksi untuk memastikan.`);
            }}>
            <Field label="API key *" hint="Tidak disimpan di browser.">{(id, h) => <Input id={id} aria-describedby={h} type="password" autoComplete="off" spellCheck={false} value={kunci} onChange={(e) => setKunci(e.target.value)} />}</Field>
          </FormModal>
          <ConfirmationDialog open={!!hapus} title="Hapus API key?" message={<>Kunci <b>{NAMA_PROVIDER[hapus] ?? hapus}</b> dihapus dari server. Tugas AI yang memakai penyedia ini akan beralih ke cadangan atau gagal.</>} confirmLabel="Hapus" tone="danger" onClose={() => setHapus('')}
            onConfirm={async () => { const p = hapus; try { await call('ai.keys.clear', { provider: p }); } catch (e) { throw new Error(errorMessage(e)); } setHapus(''); await segarkan(`API key ${NAMA_PROVIDER[p] ?? p} dihapus.`); }} />
          <FormModal open={!!umum} title="Pengaturan AI" onClose={() => setUmum(null)}
            onSubmit={async () => {
              if (!umum) return;
              const data = { ai_aktif: umum.ai_aktif === 'TRUE', budget_bulanan_idr: Number(umum.budget), kurs_usd_idr: Number(umum.kurs), batas_permintaan_per_menit: Number(umum.batas) };
              if (!Number.isFinite(data.budget_bulanan_idr) || data.budget_bulanan_idr < 0) throw new Error('Anggaran harus angka ≥ 0.');
              if (!Number.isFinite(data.kurs_usd_idr) || data.kurs_usd_idr < 1000) throw new Error('Kurs USD tidak wajar.');
              if (!Number.isInteger(data.batas_permintaan_per_menit) || data.batas_permintaan_per_menit < 1 || data.batas_permintaan_per_menit > 60) throw new Error('Batas permintaan 1-60 per menit.');
              try { await call('ai.settings.update', { data }); } catch (e) { throw new Error(errorMessage(e)); }
              setUmum(null); await segarkan('Pengaturan AI disimpan.');
            }}>
            {umum && <>
              <Field label="Status AI">{(id) => <select id={id} className={sel} value={umum.ai_aktif} onChange={(e) => setUmum({ ...umum, ai_aktif: e.target.value })}><option value="TRUE">Aktif</option><option value="FALSE">Nonaktif</option></select>}</Field>
              <div className="grid gap-4 min-[480px]:grid-cols-3">
                <Field label="Anggaran/bulan (Rp)">{(id) => <Input id={id} inputMode="numeric" value={umum.budget} onChange={(e) => setUmum({ ...umum, budget: e.target.value })} />}</Field>
                <Field label="Kurs USD (Rp)">{(id) => <Input id={id} inputMode="numeric" value={umum.kurs} onChange={(e) => setUmum({ ...umum, kurs: e.target.value })} />}</Field>
                <Field label="Batas/menit">{(id) => <Input id={id} inputMode="numeric" value={umum.batas} onChange={(e) => setUmum({ ...umum, batas: e.target.value })} />}</Field>
              </div>
            </>}
          </FormModal>
          <FormModal open={!!model} title={`Model ${model?.model_id ?? ''}`} description="Nama model harus persis seperti di dokumentasi penyedia." onClose={() => setModel(null)}
            onSubmit={async () => {
              if (!model) return;
              if (!/^[A-Za-z0-9._:/-]{2,80}$/.test(mf.nama_model.trim())) throw new Error('Nama model tidak valid (tanpa spasi).');
              const masuk = Number(mf.masuk), keluar = Number(mf.keluar);
              if (!Number.isFinite(masuk) || masuk < 0 || !Number.isFinite(keluar) || keluar < 0) throw new Error('Harga harus angka ≥ 0.');
              try { await call('ai.models.update', { model_id: model.model_id, data: { nama_model: mf.nama_model.trim(), harga_input_usd_per_juta_token: masuk, harga_output_usd_per_juta_token: keluar, status_aktif: mf.aktif === 'TRUE' } }); } catch (e) { throw new Error(errorMessage(e)); }
              const id = model.model_id; setModel(null); await segarkan(`Model ${id} disimpan.`);
            }}>
            <Field label="Nama model *" hint="Mis. gemini-3.5-flash-lite atau llama-3.3-70b-versatile.">{(id, h) => <Input id={id} aria-describedby={h} value={mf.nama_model} onChange={(e) => setMf({ ...mf, nama_model: e.target.value })} />}</Field>
            <div className="grid gap-4 min-[480px]:grid-cols-3">
              <Field label="Harga masuk (USD/1jt)">{(id) => <Input id={id} inputMode="decimal" value={mf.masuk} onChange={(e) => setMf({ ...mf, masuk: e.target.value })} />}</Field>
              <Field label="Harga keluar (USD/1jt)">{(id) => <Input id={id} inputMode="decimal" value={mf.keluar} onChange={(e) => setMf({ ...mf, keluar: e.target.value })} />}</Field>
              <Field label="Status">{(id) => <select id={id} className={sel} value={mf.aktif} onChange={(e) => setMf({ ...mf, aktif: e.target.value })}><option value="TRUE">Aktif</option><option value="FALSE">Nonaktif</option></select>}</Field>
            </div>
          </FormModal>
          <FormModal open={!!router} title={`Tugas ${router?.task_type.replace(/_/g, ' ') ?? ''}`} onClose={() => setRouter(null)}
            onSubmit={async () => {
              if (!router) return;
              if (!rf.utama) throw new Error('Pilih model utama.');
              if (rf.cadangan && rf.cadangan === rf.utama) throw new Error('Model cadangan harus berbeda dari model utama.');
              const tok = Number(rf.token); if (!Number.isInteger(tok) || tok < 16 || tok > 32000) throw new Error('Maks token 16-32000.');
              try { await call('ai.router.update', { task_type: router.task_type, data: { model_id_utama: rf.utama, model_id_cadangan: rf.cadangan, maks_token_keluaran: tok, status_aktif: rf.aktif === 'TRUE' } }); } catch (e) { throw new Error(errorMessage(e)); }
              const t = router.task_type; setRouter(null); await segarkan(`Tugas ${t.replace(/_/g, ' ')} disimpan.`);
            }}>
            <div className="grid gap-4 min-[480px]:grid-cols-2">
              <Field label="Model utama *">{(id) => <select id={id} className={sel} value={rf.utama} onChange={(e) => setRf({ ...rf, utama: e.target.value })}><option value="">Pilih…</option>{d.model.map((m) => <option key={m.model_id} value={m.model_id}>{m.model_id}</option>)}</select>}</Field>
              <Field label="Model cadangan">{(id) => <select id={id} className={sel} value={rf.cadangan} onChange={(e) => setRf({ ...rf, cadangan: e.target.value })}><option value="">Tanpa cadangan</option>{d.model.map((m) => <option key={m.model_id} value={m.model_id}>{m.model_id}</option>)}</select>}</Field>
              <Field label="Maks token keluaran">{(id) => <Input id={id} inputMode="numeric" value={rf.token} onChange={(e) => setRf({ ...rf, token: e.target.value })} />}</Field>
              <Field label="Status">{(id) => <select id={id} className={sel} value={rf.aktif} onChange={(e) => setRf({ ...rf, aktif: e.target.value })}><option value="TRUE">Aktif</option><option value="FALSE">Nonaktif</option></select>}</Field>
            </div>
          </FormModal>
        </>
      )}
    </div>
  );
}
