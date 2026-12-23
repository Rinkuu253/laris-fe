# Cetak struk thermal 58mm

Panduan cara Laris mencetak ke printer thermal 58mm. Aturan di sini sudah dicoba di printer asli
(Bluetooth SPP di tablet Android, dialog browser, dan printer Windows lewat Print Bridge), jadi
semua kertas cetak baru wajib memakai modul yang sama, jangan menyusun baris sendiri di halaman.

## Alur singkat

```
data (order, rekap, ...)                      src/domain/receipt
  └─ build...() pakai ReceiptBuilder  ──►  ReceiptLine[]  (32 kolom)
                                              │
            ┌─────────────────────────────────┼───────────────────────────┐
            ▼                                 ▼                           ▼
  ReceiptPreview (layar)        usePrintReceipt().print(lines)      tes / snapshot
                                   └─ usePrinterStore.print
                                        ├─ bluetooth: encodeEscPos → SPP / BLE
                                        ├─ windows:   Print Bridge (driver | escpos)
                                        └─ browser:   .print-sheet + window.print()
```

| Bagian | File | Tugas |
|---|---|---|
| Aturan kertas | `src/domain/receipt/layout.ts` | `PAPER_58` (32 kolom, 16 kolom big), `wrapText`, `pairLine` |
| Penyusun | `src/domain/receipt/builder.ts` | `ReceiptBuilder`: `title`, `center`, `text`, `hanging`, `pair`, `total`, `divider`, `feed` |
| Dokumen | `src/domain/receipt/sales-receipt.ts`, `kitchen-ticket.ts`, `cash-recap.ts` | `buildReceipt`, `receiptHeader`, `buildKitchenTicket` (pesanan dapur, tanpa harga), `buildBillTicket` (item baru open bill), `buildCashRecap` |
| Bentuk baris | `src/domain/services/printer.ts` | `ReceiptLine` (`text`, `pair`, `divider`, `feed`) |
| ESC/POS | `src/data/printer/escpos.ts` | Ubah `ReceiptLine[]` jadi byte untuk printer |
| Printer | `src/data/printer/*-printer.ts` | Bluetooth (SPP/BLE), Windows bridge, dialog browser |
| Pilihan printer | `src/presentation/stores/printer-store.ts` | Printer aktif perangkat ini, disimpan di localStorage |
| Pemicu cetak | `src/presentation/hooks/usePrintReceipt.ts` | `print(lines)` → `ok` / `cancelled` / `failed`, plus `printing` |
| Pratinjau | `src/presentation/features/receipt/ReceiptPreview.tsx` | Tampilan 260px yang meniru 32 kolom |

## Aturan tata letak 58mm

1. **32 karakter per baris** (font A). Semua teks dibungkus per kata dengan `wrapText`.
2. **Judul (nama outlet)** selalu lewat `ReceiptBuilder.title()`: huruf kapital, tebal, rata tengah.
   - ≤ 16 huruf: font **big** (2x lebar + 2x tinggi, hanya 16 kolom).
   - > 16 huruf: font **tall** (2x tinggi saja, tetap 32 kolom). Ini mencegah nama outlet terpotong.
3. **Baris kiri-kanan** (`pair`) selalu tepat 32 kolom; label kiri dipotong bila tidak muat.
   Bila nilai kanan sendiri lebih dari 30 karakter, builder memecahnya jadi dua baris.
4. **TOTAL** lewat `ReceiptBuilder.total()`: tebal + tall, diapit garis putus-putus.
5. Garis pemisah `divider` = 32 tanda `-`.
6. Akhiri dokumen dengan `feed(4)` agar bagian akhir melewati pisau potong.
7. Karakter non-ASCII diubah di encoder: huruf beraksen dibuang aksennya, `·` dan `−` jadi `-`,
   sisanya jadi `?`. Hindari emoji dan simbol khusus.
8. Angka uang: `formatPlain` di struk penjualan (tanpa "Rp", hemat kolom), `formatRupiah` di rekap.

## Perintah ESC/POS yang dipakai

| Perintah | Byte | Arti |
|---|---|---|
| Init | `1B 40` | Reset printer di awal setiap cetak |
| Rata | `1B 61 n` | 0 kiri, 1 tengah, 2 kanan |
| Tebal | `1B 45 n` | 1 nyala, 0 mati |
| Ukuran | `1D 21 n` | `00` normal, `01` tall, `11` big |
| Dorong kertas | `1B 64 n` | Maju n baris |
| Potong | `1D 56 42 00` | Potong kertas bila printer punya pisau |

## Jalur printer

- **Bluetooth SPP** (Bluetooth Klasik lewat Web Serial, UUID `00001101-...`): jalur utama untuk tablet Android.
  Kirim per 256 byte dengan jeda 15ms, tunggu 350ms sebelum menutup port, cooldown 900ms sebelum membuka ulang,
  coba buka ulang sampai 3 kali. Ini yang membuat printer jalan tanpa harus dimatikan-nyalakan.
- **Bluetooth BLE** (Web Bluetooth): kirim per 20 byte dengan jeda 12ms. Karakteristik tulis yang dikenal
  dicoba lebih dulu (`18f0/2af1`, `e7810a71...`, `49535343...`, `ff00`, `ffe0`, `fee7`).
- Semua cetak Bluetooth lewat antrean, jadi dua struk tidak tercampur.
- **Windows**: kirim `lines` (mode driver) atau byte ESC/POS base64 (mode escpos) ke Laris Print Bridge
  `http://127.0.0.1:9123/print`. Lihat `print-bridge/README.md`.
- **Browser**: menyusun `#laris-print-sheet` lalu `window.print()`. CSS `@page { size: 58mm auto; margin: 0 }`
  di `src/index.css`.

## Membuat kertas cetak baru

1. Buat fungsi murni di `src/domain/receipt/<nama>.ts` yang mengembalikan `ReceiptLine[]`:

   ```ts
   import { ReceiptBuilder } from './builder'

   export function buildContohLaporan(data: Data): ReceiptLine[] {
     const r = new ReceiptBuilder()
     r.title(data.outletName).center('LAPORAN CONTOH', { bold: true }).divider()
     for (const row of data.rows) r.pair(row.label, formatRupiah(row.amount))
     r.total('TOTAL', formatRupiah(data.total))
     return r.feed(4).build()
   }
   ```
2. Ekspor dari `src/domain/receipt/index.ts`.
3. Tambah tes di `src/domain/receipt/receipt.test.ts`: setiap baris muat 32 kolom (16 untuk big).
4. Di halaman, cetak dengan hook, lalu tampilkan pesan sesuai hasil:

   ```tsx
   const { print, printing } = usePrintReceipt()
   const res = await print(buildContohLaporan(data))
   if (res.status === 'failed') showError(res.message) // 'cancelled' = pengguna menutup pemilih printer
   ```
5. Untuk pratinjau di layar pakai `<ReceiptPreview lines={...} />`.

Jangan memanggil `navigator.serial`, `navigator.bluetooth`, atau menyusun string 32 kolom sendiri di halaman.
