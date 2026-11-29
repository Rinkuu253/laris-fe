/** DRAF: perlu ditinjau ahli hukum. Placeholder [..] wajib diisi sebelum rilis. */
export interface LegalSection {
  title: string
  body: string
}

export const termsEffective = '[TANGGAL BERLAKU]'

export const terms: LegalSection[] = [
  { title: '1. Layanan', body: 'Laris adalah aplikasi kasir dan dashboard penjualan untuk kafe dan restoran. Aplikasi menyimpan transaksi di perangkat terlebih dahulu, lalu mengirimnya ke server saat ada internet.' },
  { title: '2. Akun kafe dan perangkat', body: 'Pemilik bertanggung jawab atas keamanan email dan kata sandi akun kafe, perangkat yang didaftarkan, serta PIN yang diberikan kepada karyawan. Segera nonaktifkan karyawan atau perangkat yang tidak lagi dipakai.' },
  { title: '3. Penggunaan saat offline', body: 'Transaksi yang belum tersinkron hanya tersimpan di perangkat. Kami tidak bertanggung jawab atas data yang hilang karena perangkat rusak, hilang, atau datanya dihapus sebelum sinkronisasi. Aplikasi memberi peringatan bila ada data belum tersinkron lebih dari 24 jam.' },
  { title: '4. Pembayaran pelanggan', body: 'Aplikasi tidak memproses uang. Pembayaran QRIS dan kartu lewat mesin EDC dicatat manual oleh kasir dan belum terhubung ke payment gateway. Pemilik bertanggung jawab mencocokkan catatan dengan mutasi rekening.' },
  { title: '5. Pajak dan service charge', body: 'Tarif pajak (PB1 atau PPN) dan service charge diatur sendiri oleh pemilik. Kepatuhan pajak tetap menjadi tanggung jawab pemilik usaha.' },
  { title: '6. Biaya langganan', body: '[BELUM DITENTUKAN: paket, harga, masa uji coba, dan cara pembayaran langganan.]' },
  { title: '7. Penghentian', body: 'Pemilik dapat menutup akun kapan saja dan mengekspor data transaksi sebelum ditutup. Kami dapat menangguhkan akun yang melanggar hukum atau ketentuan ini.' },
  { title: '8. Hukum yang berlaku', body: 'Ketentuan ini tunduk pada hukum Republik Indonesia. Kontak: [EMAIL DUKUNGAN].' },
]

export const privacy: LegalSection[] = [
  { title: '1. Data yang kami kumpulkan', body: 'Data akun pemilik (nama, email, nomor telepon), data kafe (nama, alamat, logo, NPWP bila diisi), data karyawan (nama, peran, PIN yang disimpan dalam bentuk hash), data transaksi, dan data perangkat (nama dan kode perangkat).' },
  { title: '2. Data pelanggan kafe', body: 'Versi ini tidak meminta data pribadi pelanggan. Bila kasir mengetik nama pelanggan di catatan atau item custom, data itu tersimpan sebagai bagian transaksi.' },
  { title: '3. Tujuan penggunaan', body: 'Menjalankan kasir, mencetak struk, menyinkronkan data antar perangkat, menampilkan dashboard penjualan, dan memberi dukungan teknis. Kami tidak menjual data Anda.' },
  { title: '4. Tempat penyimpanan', body: 'Data disimpan di perangkat kasir (penyimpanan browser) dan di server kami di [LOKASI SERVER]. Penyedia infrastruktur: [NAMA PENYEDIA].' },
  { title: '5. Lama penyimpanan', body: 'Transaksi yang sudah tersinkron disimpan di perangkat selama 30 hari, dan di server selama akun aktif. Setelah akun ditutup, data dihapus dalam [JANGKA WAKTU] kecuali wajib disimpan menurut hukum.' },
  { title: '6. Keamanan', body: 'Koneksi memakai HTTPS, PIN tidak disimpan dalam bentuk asli, dan akses dashboard memakai akun pemilik. Perangkat kasir sebaiknya dikunci saat ditinggal.' },
  { title: '7. Hak Anda', body: 'Anda berhak mengakses, memperbaiki, mengekspor, dan meminta penghapusan data pribadi, serta menarik persetujuan. Ajukan lewat [EMAIL PRIVASI].' },
  { title: '8. Perubahan kebijakan', body: 'Perubahan penting akan diberitahukan di dashboard paling lambat [JUMLAH] hari sebelum berlaku.' },
]
