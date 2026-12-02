# Laris Print Bridge (Windows)

Cetak struk langsung ke printer thermal USB yang terpasang di Windows, **tanpa dialog cetak**.
Aplikasi Laris (di browser) mengirim baris struk ke server kecil ini di `http://127.0.0.1:9123`,
lalu server mencetak lewat driver printer Windows (PowerShell + System.Drawing).

## Pasang (sekali per komputer kasir)

1. Pasang driver printer thermal sampai printer muncul di **Settings > Printers & scanners**
   dan tes cetak Windows berhasil. Atur ukuran kertas driver ke 58mm (atau 80mm).
2. Pasang [Node.js](https://nodejs.org) versi 18 atau lebih baru.
3. Salin folder `print-bridge` ini ke komputer kasir, lalu klik dua kali `mulai-print-bridge.bat`.
   Biarkan jendelanya terbuka selama kasir berjalan.
   Supaya otomatis jalan saat Windows menyala: tekan `Win+R`, ketik `shell:startup`,
   lalu taruh shortcut `mulai-print-bridge.bat` di folder itu.
4. Di Laris buka **Pengaturan > Struk dan printer**, pilih cara cetak
   **Printer Windows (USB, tanpa dialog)**, tekan **Cari printer**, pilih printernya, lalu **Tes cetak**.

### Printer Bluetooth di Windows

1. Pair printer di **Settings > Bluetooth & devices**. Windows biasanya membuat port COM
   (lihat **More Bluetooth settings > COM Ports**, pakai yang *Outgoing*).
2. Kalau printer belum muncul sebagai printer Windows: **Add a printer > The printer that I want isn't listed >
   Add a local printer**, pilih port COM tadi, driver **Generic > Generic / Text Only**.
3. Di Laris pilih printer itu dan atur **Cara kirim ke printer** ke **ESC/POS langsung**.
   Mode ini mengirim byte ESC/POS yang sama dengan jalur Web Bluetooth, jadi tebal, huruf besar,
   dan potong kertas ikut jalan. Untuk printer dengan driver resmi, pakai **Lewat driver Windows**.

Chrome bisa menanyakan izin "akses perangkat di jaringan lokal" saat pertama kali. Pilih **Izinkan**.

## Opsi

| Variabel | Bawaan | Fungsi |
|---|---|---|
| `PORT` | `9123` | Port server. Kalau diubah, ubah juga alamat bridge di pengaturan Laris. |
| `LARIS_ALLOWED_ORIGINS` | (semua) | Batasi situs yang boleh mencetak, mis. `https://laris.example.com`. |

Uji tanpa Windows: `node laris-print-bridge.mjs --dry-run`.
Uji ke PDF: pilih printer "Microsoft Print to PDF".

## Endpoint

- `GET /health` status bridge
- `GET /printers` daftar printer Windows (`name`, `isDefault`)
- `POST /print` `{ printerName, mode?: "driver" | "escpos", lines, data?, paperWidth: "58mm" | "80mm", title? }`
  (`data` = byte ESC/POS base64, wajib untuk mode `escpos`)
  dengan `lines` berformat `ReceiptLine` dari `src/domain/services/printer.ts`.
