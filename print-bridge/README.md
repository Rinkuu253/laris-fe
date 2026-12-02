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
- `POST /print` `{ printerName, lines, paperWidth: "58mm" | "80mm", title? }`
  dengan `lines` berformat `ReceiptLine` dari `src/domain/services/printer.ts`.
