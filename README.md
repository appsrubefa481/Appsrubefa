# RUBEFA SMART SYSTEM – Frontend

Frontend untuk **Rumah Belajar Fatihah** (Integrated Education Management System).
Backend: Google Apps Script (Web App) · Database: Google Sheets · File: Google Drive · Hosting: Vercel.

## Arsitektur

```
Browser (React SPA)  ──POST /api/rpc {action, payload}──►  Vercel Function api/rpc.ts
                       cookie HttpOnly: rubefa_session          │ sisipkan token dari cookie
                                                                ▼
                                                   Apps Script doPost {action, token, payload}
```

- Token sesi **tidak pernah** sampai ke JavaScript browser. Proxy memindahkannya ke cookie `HttpOnly; Secure; SameSite=Strict`.
- Proxy tidak memeriksa role, tidak menyimpan data, dan tidak mengubah action, payload, atau respons (selain memindahkan token).
- Semua hak akses dan DataScope diperiksa backend. Menu di frontend hanya tampilan, dibangun dari `my_permissions`.

## Struktur folder

```
api/rpc.ts              Vercel Function (proxy)
api/_lib/rpc.ts         logika proxy (dipakai juga oleh dev server)
src/config/navigation.ts  peta menu ↔ kode_menu MASTER_HAK_AKSES
src/services/           apiClient.ts (satu pintu), authService.ts, ...
src/contexts/           AuthContext (sesi, menu, izin)
src/components/         ui/ (gaya shadcn), layout/, shared/
src/pages/              auth/, common/, lalu per role
src/index.css           DESIGN TOKENS (warna) – ubah di sini
tailwind.config.ts      pemetaan token, font, radius, bayangan
tests/                  unit test (vitest)
```

## Mengganti warna dan font

- **Warna:** ubah nilai di `src/index.css` bagian `:root` (format `R G B`, contoh `--primary: 91 60 196;` = #5B3CC4).
- **Font:** ubah `fontFamily` di `tailwind.config.ts` dan tautan Google Fonts di `index.html`.

## Menjalankan di komputer sendiri

1. Pasang Node.js 20 atau lebih baru.
2. `npm install`
3. Salin `.env.example` menjadi `.env.local`, isi `APPS_SCRIPT_URL` dengan URL Web App Apps Script (berakhiran `/exec`).
4. `npm run dev` lalu buka http://localhost:5173

## Pemeriksaan

```
npm run typecheck   # pemeriksaan tipe
npm test            # unit test proxy, apiClient, navigasi, format
npm run build       # build produksi ke dist/
```

## Deploy ke Vercel

1. Vercel → **Add New → Project** → pilih repo `appsrubefa`. Framework: **Vite** (terdeteksi otomatis).
2. **Settings → Environment Variables**: tambah `APPS_SCRIPT_URL` (Production dan Preview).
3. Deploy. Setiap pull request otomatis mendapat Preview Deployment.
4. Batas waktu fungsi proxy 60 detik (`vercel.json`). Disarankan mengatur region fungsi ke Singapura (`sin1`) di Settings → Functions agar lebih dekat ke pengguna.

## Status

Lihat dokumen Project "RUBEFA_Tahap1_Audit_Backend.md" untuk API mapping (290 action).

| Tahap | Isi | Status |
|---|---|---|
| 3a | Fondasi, proxy, login, ganti password, daftar akun, menu sesuai role | selesai (PR) |
| 3b | Dashboard per role dengan data asli | berikutnya |
| 4 | Halaman modul | belum |
