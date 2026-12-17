# Laris FE

Frontend aplikasi kasir **Laris** untuk kafe dan restoran: PWA, offline first, dengan dashboard penjualan.
Backend ada di repo [`lairs-be`](https://github.com/Rinkuu253/lairs-be) (ElysiaJS + Bun). Kontrak API: [`docs/api-contract.md`](docs/api-contract.md).

## Tech stack

| Kebutuhan | Pilihan |
|---|---|
| UI | React 19, Vite 8, Tailwind CSS 4 |
| State | Zustand 5 (persist ke IndexedDB untuk keranjang) |
| Validasi | Zod 4 (form dan respons server) |
| HTTP | Axios (satu instance, interceptor token dan error) |
| Penyimpanan lokal | Dexie (IndexedDB) |
| PWA | vite-plugin-pwa (Workbox, precache, pembaruan saat keranjang kosong) |
| Test | Vitest + fake-indexeddb |

## Menjalankan

```bash
npm install
cp .env.example .env      # atur VITE_API_PROXY ke backend (bawaan http://localhost:3000)
npm run dev               # http://localhost:5173
npm test                  # unit test domain
npm run build             # build produksi + service worker
npm run preview           # coba PWA hasil build
```

Mode demo (data contoh di perangkat, PIN demo tampil di layar PIN) mati secara bawaan. Nyalakan dengan `VITE_ENABLE_DEMO=true`, lalu pilih **Coba mode demo tanpa server** di layar masuk.

## Cetak struk

Tiga cara cetak, dipilih per perangkat di **Pengaturan > Struk dan printer**:

- **Printer Windows (USB, tanpa dialog)**: lewat [Laris Print Bridge](print-bridge/README.md) yang dijalankan di komputer kasir Windows.
- **Bluetooth (ESC/POS 58mm)**: Chrome di Android atau laptop (mendukung Bluetooth Klasik SPP / USB OTG maupun Bluetooth LE).
- **Dialog cetak browser**: cadangan untuk perangkat lain.

Semua kertas cetak (struk, rekap kas, dan yang baru) disusun lewat modul `src/domain/receipt` dan dicetak lewat hook `usePrintReceipt`. Aturan 58mm, ESC/POS, dan cara menambah kertas cetak baru: [`docs/cetak-struk-58mm.md`](docs/cetak-struk-58mm.md).

## Arsitektur (clean architecture)

```
src/
  core/            utilitas murni: uang (rupiah bulat), UUIDv7, tanggal, PBKDF2, AppError
  domain/          aturan bisnis, tidak tahu React/Axios/Dexie
    entities/      tipe + skema Zod (order, menu, karyawan, struk, sync, dashboard)
    repositories/  port (antarmuka) yang dipakai use case
    receipt/       modul cetak 58mm: aturan 32 kolom, ReceiptBuilder, struk penjualan, rekap kas
    services/      port printer
    usecases/      hitung total, keranjang, bayar, verifikasi PIN, sinkron outbox, ringkasan dashboard
  data/            implementasi port
    api/           Axios + parse respons dengan Zod
    db/            skema Dexie, storage Zustand di IndexedDB
    repositories/  *-api (server) dan *-local (IndexedDB)
    printer/       ESC/POS + Web Bluetooth, printer Windows lewat bridge, cadangan dialog cetak browser
    demo/          implementasi mode demo
  di/              container: satu-satunya tempat yang merangkai implementasi konkret
  presentation/    React
    components/    ui (Button, Field, Card, Dialog, ...), layout, brand (logo)
    features/      auth, pin, pos, payment, receipt, dashboard, settings, legal
    stores/        Zustand: sesi, kasir, keranjang, sinkron, printer
    router/        rute dan guard
```

Arah ketergantungan: `presentation → domain ← data`, dirangkai di `di/`. Use case menerima port, jadi bisa dites tanpa browser.

## Alur offline first

1. Pemilik masuk (tenant) lalu mendaftarkan perangkat (`KSR1`). Perangkat menyimpan `deviceToken`.
2. `GET /sync/pull` menyalin menu, karyawan (hash PIN), dan pengaturan struk ke IndexedDB.
3. Karyawan masuk dengan PIN 4 digit, dicek di perangkat (PBKDF2), lalu buka shift.
4. Bayar: order `paid` dan entri outbox ditulis dalam satu transaksi IndexedDB, struk dicetak, lalu outbox dikirim ke `POST /sync/push` saat online (jeda 5 dtk, 15 dtk, 1 mnt, 5 mnt; Web Locks agar satu tab saja).

## Desain

Mengikuti Satu Inti UI: biru brand `#2F5EA2` untuk aksi, ungu core `#5E2F80` hanya identitas (nav aktif, logo, badge peran), sidebar `#17142B`, tanpa gradient, Plus Jakarta Sans, radius badge 6 / kontrol 10 / card 14 / dialog 20 (card dalam lebih tajam dari card luar). Token ada di `src/index.css`.

## Belum dikerjakan

- Tutup shift dan laporan shift, void/refund dengan PIN supervisor, riwayat dan cetak ulang transaksi lama.
- Kelola menu dan kategori dari dashboard, unggah logo struk (`POST /settings/receipt/logo`) dan cetak logo raster.
- Split payment, diskon, nomor meja.
- Teks Syarat dan Ketentuan serta Kebijakan Privasi masih draf, perlu ditinjau ahli hukum.

## Deploy ke Vercel

1. Import repo ini di Vercel. Pengaturan build sudah ada di `vercel.json` (Vite, `npm run build`, output `dist`, rewrite SPA, header service worker).
2. Environment Variables (Production dan Preview): `VITE_API_BASE_URL=https://<domain-api>/api/v1`. Nilai ini ditanam saat build, jadi redeploy setelah mengubahnya.
   Tanpa env ini, app berjalan penuh di browser (IndexedDB): daftar akun kafe, PIN, kasir, shift, dashboard, karyawan, dan pengaturan struk tersimpan di perangkat itu saja.
3. Di backend (lairs-be, `deploy/.env`), tambahkan domain Vercel ke `CORS_ORIGINS`, lalu jalankan `update.sh`. Backend wajib HTTPS (`API_DOMAIN` terisi), karena halaman HTTPS tidak boleh memanggil API HTTP.
