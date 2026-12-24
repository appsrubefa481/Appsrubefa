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
api/rpc.ts              Vercel Function (proxy); logikanya dipakai juga oleh dev server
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

## Aplikasi di HP (PWA, Tahap 30a)
- Nama, warna, dan ikon aplikasi: `public/manifest.webmanifest` dan `public/icons/`.
- `public/sw.js` hanya menyimpan halaman "Tidak ada internet". Data dan panggilan `/api` tidak pernah disimpan di perangkat.
- Tombol "Pasang aplikasi": `src/components/shared/TombolInstal.tsx` (halaman login dan menu samping pengelola).

## Sumber data dashboard (Tahap 3b)

| Role | Action yang dipanggil |
|---|---|
| SUPERADMIN | students.list, teachers.list, classes.list, abs.sessions.list, abs.changes.list, intel.keuangan.overview, announcements.list |
| ADMIN | sama seperti SUPERADMIN tanpa intel.keuangan.overview |
| ADMIN_KEUANGAN | intel.keuangan.overview, cash.balance, invoices.list, payments.list |
| PENGAJAR | students.list, abs.sessions.list, abs.changes.list |
| ORANG_TUA | students.list, invoices.list, abs.my.list, announcements.list |
| SISWA | asm.exam.list, abs.my.list, announcements.list |

Sejak Tahap 3c dashboard memakai **`dashboard.summary`** (Batch 18b): semua aksi di atas dijalankan backend dalam SATU panggilan.
Bila rute itu gagal atau belum terpasang, setiap kartu otomatis kembali memanggil aksinya sendiri (cadangan).

## Status

Lihat dokumen Project "RUBEFA_Tahap1_Audit_Backend.md" untuk API mapping (290 action).

| Tahap | Isi | Status |
|---|---|---|
| 3a | Fondasi, proxy, login, ganti password, daftar akun, menu sesuai role | selesai (PR #1) |
| 3b | Dashboard per role (SUPERADMIN, ADMIN, ADMIN_KEUANGAN, PENGAJAR, ORANG_TUA, SISWA) dari endpoint yang ada | selesai (PR #2) |
| 3c | Dashboard memakai dashboard.summary + cadangan; halaman Pembayaran portal dengan unduh e-kwitansi (payments.receipt.get) | selesai (PR #3) |
| 4a | Data Siswa: daftar, cari, saring, tambah, ubah, nonaktifkan, aktifkan kembali (students.*) | selesai (PR #4) |
| 4b | Data Orang Tua & Relasi Siswa–Orang Tua; akun login orang tua dibuat saat menghubungkan anak (parents.account.create, Batch 18c); Teacher Quality & Development di dashboard (tq.dashboard, Batch 18c, dengan cadangan); halaman AI Engine & Analisa Guru (tq.ai.*, ai.status) | selesai (PR #5) |
| 4c | Data Pengajar: daftar, cari, tambah, ubah, nonaktifkan, kelas diampu, status akun (teachers.*) | selesai (PR #6) |
| 4d | Akun login pengajar dari Data Pengajar (teachers.account.create, Batch 18d) | selesai (PR #7) |
| 4e | Kelas (classes.*) dan Relasi Siswa–Kelas (student_class.*): tambah banyak peserta sekaligus, cuti, keluarkan, aktifkan kembali | selesai (PR #8) |
| 4f | Jadwal (schedules.*): tampilan mingguan & daftar, beberapa hari sekaligus, peringatan bentrok, nonaktif/aktifkan | selesai (PR #9) |
| 4g | Nilai & Perkembangan (grades.*): input nilai satu kelas sekaligus, ubah draf, detail, terbitkan (satu/banyak) | selesai (PR #10) |
| 4h | Absensi (abs.*): sesi belajar, buat dari jadwal, sesi tambahan, isi absensi, finalisasi, ubah setelah final, peserta tambahan/pengganti, pengajuan, hak pengganti, log, konfigurasi | selesai (PR #11) |
| 4i | Pengumuman (announcements.*): buat/ubah/nonaktifkan, target per kelas, lampiran; portal pengumuman | selesai (PR #12) |
| 4j | Keuangan bagian 1: Tagihan dengan rincian (invoices.*), Pembayaran: catat, verifikasi, tolak, lihat bukti, unduh kwitansi (payments.*), E-Kwitansi, Rekening (bank_accounts.*) | selesai (PR #13) |
| 4k | Keuangan bagian 2: Pengeluaran (draf, setujui, batal, bukti), Kas & Saldo (mutasi manual, transfer antar akun, batal), Laporan Keuangan (laba rugi, neraca, neraca saldo, buku besar, cetak), Jurnal Umum, Daftar Akun | selesai (PR #14) |
| 4l | Portal orang tua & siswa: Profil, Jadwal (mingguan + pertemuan mendatang), Absensi (rekap & riwayat), Perkembangan (nilai terbit), Hak Pengganti, Tagihan + kirim bukti transfer (payments.proof.*) | selesai (PR #15) |
| 4m | Intelligence Siswa (status risiko, penanda, per kelas, detail), Intelligence Operasional (kapasitas kelas, beban pengajar, bentrok jadwal), Intelligence Keuangan (arus kas, koleksi, umur piutang, penunggak) | selesai (PR #16) |
| 4n | Pendaftaran & Akun (setujui/tolak pendaftaran, daftar akun, reset password, keluarkan sesi) dan Pengaturan AI (API key write-only, model, tugas AI, anggaran, uji koneksi). Daftar akun dan Pengaturan AI memerlukan backend Batch 19 | selesai (PR #17) |
| 4o | Portal siswa: Ujian & Latihan (asm.exam.*), Ujian TKA (tka.exam.*: PG, PG kompleks, benar/salah, bacaan), timer server + kumpul otomatis, lanjutkan sesi, pembahasan; Hasil Assessment siswa & orang tua (asm.my.results) | selesai (PR #18) |
| 4p | Portal siswa: Kuesioner Guru anonim (tq.survey.my_tasks/submit) | selesai (PR #19) |
| 4q | Assessment guru/admin: Ringkasan, Bank Soal (PG & PG kompleks, alur draf→tinjau→terbit, versi), Paket (susun soal, validasi, terbit, salin, arsip), Penugasan (kelas/siswa, jadwal WIB, perpanjang, batal), Hasil & Analisis (per siswa, butir, materi, unduh CSV) | selesai (PR #20) |
| 4r | TKA admin: Bank Soal (validasi otomatis, tinjau, setujui, terbit, tolak, arsip, detail), Paket (detail & validasi, terbit, tutup, arsip), Ujian & Hasil (pantau sesi, izinkan ulang). Pembuatan soal/paket TKA menunggu rute referensi TKA di backend | selesai (PR #21) |
| 4s | Assessment: Mapel & Referensi materi (CP/TP), Pengaturan Assessment (Superadmin), Laporan & Ekspor CSV | selesai (PR #22) |
| 4t | Generator Soal AI: buat otomatis (≤10 soal, memakai AI Engine) atau prompt manual + impor jawaban; riwayat & lanjutkan proses | selesai (PR #23) |
| 4u | Program (baca saja, dari abs.config.get + jumlah kelas). Semua menu kini punya halaman | selesai (PR #24) |
| 4v | Batch 20a: Pengaturan Hak Akses (SUPERADMIN), Program bisa ditambah/diubah, revisi nilai terbit, sumber dana KAS-RUBEFA | selesai (PR #26) |
| 4w | Bank soal: ekspor/impor Excel (soal baru & revisi), gambar/ilustrasi/diagram soal (unggah, tempel, tautan Drive) lewat backend | selesai (PR #27) |
| 4x | Kualitas Guru: format lembar observasi kelas, format kuesioner siswa, aturan bawaan tes kompetensi (ubah & cetak) | selesai (PR #28) |
| 4y | Pengaturan Lembaga (identitas, kontak, logo); nama & logo lembaga + "RUBEFA SMART SYSTEM" di semua dasbor dan login | selesai (PR #29) |
| 4z | Ekspor & Impor Data master (program, pengajar, kelas, siswa, orang tua, relasi, jadwal) lewat Excel | selesai (PR #30) |
| 5a | Tes Kompetensi Guru: bank soal, paket & jadwal tes, hasil, halaman Tes Kompetensi Saya untuk pengajar | selesai (PR #31) |
| 5b | Tagihan: unduh PDF invoice (admin & portal), ubah tagihan dengan jurnal koreksi, batalkan dengan jurnal pembalik | selesai (PR #32) |
| 5c | TKA: rute referensi + formulir tulis/ubah soal dan buat/ubah paket di dashboard | selesai (PR #33) |
| 6a | Dasbor Absensi Guru: rekap per guru, absen masuk mandiri pengajar, pencatatan izin/sakit/alpa/diganti oleh admin | selesai (PR #34) |
| 6b | Profil Saya untuk semua akun (edit data diri), pendidikan terakhir guru, kolom pendidikan di Data Pengajar | selesai (PR #35) |
| 6c | Absensi guru mandiri: diisi guru sendiri per jadwal mengajar (absen masuk, izin/sakit), hanya terlihat oleh guru itu | selesai (PR #36) |
| 7a | Formulir Pendaftaran Siswa Baru (publik, program boleh lebih dari 1) + menu admin Pendaftaran Siswa: setujui membuat siswa, orang tua, kelas, akun | selesai (PR #37) |
| 8a | Refactor Assessment: navigasi Assessment Reguler (6) + Modul TKA (3), Bank Soal 3 tab, Paket & Penugasan satu menu | selesai (PR #38) |
| 8b | Aksi massal Bank Soal Umum & TKA: pilih banyak, Terbitkan/Arsipkan/Hapus terpilih atau semua sesuai filter, konfirmasi jumlah terdampak (backend Batch 26b) | selesai (PR #39) |
| 8c | Agenda kelas di Absensi Saya (materi wajib saat absen masuk, bisa dilengkapi 7 hari) + ekspor/impor Excel Bank Soal TKA (backend Batch 24d + 20d) | selesai (PR #40) |
| 9a | Halaman login premium (split ungu, maskot dari public/assets/rubefa-mascot.png, Ingat saya via cookie sesi proxy, info Lupa password) | selesai (PR #41) |
| 9c | SUPERADMIN langsung menerbitkan soal draf (Umum & TKA, satuan & massal; AI wajib ditinjau, TKA wajib lolos validasi) – backend Batch 26b-2 | selesai (PR #43) |
| 9d | Nomor induk siswa otomatis TTTTBB + urut per bulan (Data Siswa, impor, persetujuan pendaftaran) – backend Batch 25b | selesai (PR #44) |
| 9e | Impor Siswa & Orang Tua sekaligus (parsial, bisa paling awal, aman diimpor ulang) + pesan urutan impor diperbaiki – backend Batch 23c | selesai (PR #45) |
| 4 | Halaman modul lainnya | belum |
