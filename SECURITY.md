# Kebijakan keamanan

## Versi yang didukung

Perbaikan keamanan hanya dibuat untuk isi terbaru branch `main`.

## Melaporkan celah

Jangan menulis rincian celah di issue publik.

1. Buka tab **Security** di repositori ini, lalu pilih **Report a vulnerability**. Laporannya hanya terlihat oleh pengelola.
2. Kalau tombol itu tidak ada, buat issue berjudul "Laporan keamanan" tanpa rincian. Pengelola akan memberi jalur lain.

Tulis langkah untuk mengulanginya, akibatnya, dan commit yang diuji. Pakai data buatan sendiri dan jangan membuka data toko orang lain. Tim membalas lewat jalur yang sama.

## Yang sudah dijaga

| Bagian | Perlindungan |
|---|---|
| Kata sandi | Disimpan sebagai hash scrypt dengan salt acak untuk setiap akun |
| Sesi | Token acak 256 bit. Database hanya menyimpan hash-nya. Cookie bersifat `HttpOnly`, `SameSite=Strict`, dan khusus HTTPS di belakang proxy tepercaya. Berlaku 7 hari |
| Ganti kata sandi | Mengakhiri sesi lain. Login yang sedang berjalan dengan kata sandi lama ikut ditolak |
| Ganti email | Meminta kode dari email sekarang, lalu kode dari email baru. Email lama diberi tahu setelah alamatnya berganti. Superadmin bisa mengganti email toko tanpa kode kalau pemiliknya tidak bisa membuka email lama, lalu kedua alamat diberi tahu |
| Data toko | Setiap kueri dibatasi `bakery_id` dari sesi, bukan dari isian pengguna. Halaman dan API superadmin tidak menampilkan data operasional toko |
| SQL | Semua nilai dikirim sebagai parameter |
| Kode email | Enam angka, berlaku 10 menit. Untuk tiap keperluan paling banyak lima per jam, dan sekali per menit kecuali saat masuk dengan akun yang belum diverifikasi. Tiga puluh kode salah dalam sehari memblokir alamat itu dua jam |
| Percobaan masuk | Tiga puluh kata sandi salah mengunci satu akun paling lama 15 menit, hanya untuk pengunjung yang menebak. Email dan username dihitung terpisah |
| Akun yang ada | Pendaftaran, reset, dan masuk memberi jawaban yang sama untuk email yang terdaftar maupun tidak |
| Halaman | Content Security Policy, larangan ditampilkan di dalam situs lain, dan penolakan perubahan yang dikirim dari situs lain |
| Riwayat | Setiap perubahan data toko dicatat beserta perangkat dan alamat IP |
| Rahasia | `.env` tidak ikut ke Git. Server tidak pernah menampilkan kode email saat berjalan dengan `npm start` |

Stok, izin, dan status hari diperiksa ulang di server dalam transaksi yang terkunci, jadi permintaan bersamaan tidak bisa memakai stok yang sama.

## Batas yang diketahui

- Superadmin bisa mengganti kata sandi toko, jadi secara teknis bisa masuk ke toko itu. Penggantiannya mengeluarkan semua perangkat dan tercatat di Riwayat akun toko.
- Hitungan percobaan masuk ada di memori satu proses server dan kembali nol saat aplikasi dinyalakan ulang.
- Koneksi ke Supabase dienkripsi tetapi sertifikatnya tidak diperiksa, kecuali `sslmode=verify-full` ditulis di `DATABASE_URL`.
- `npm run dev` tidak untuk internet. Lihat [daftar sebelum dibuka untuk umum](./docs/konfigurasi.md#sebelum-dibuka-untuk-umum).
- Aplikasi belum diperiksa oleh penguji keamanan dari luar tim.
