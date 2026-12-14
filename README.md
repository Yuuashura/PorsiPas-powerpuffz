# PorsiPas

PorsiPas adalah rancangan aplikasi web tim POWERPUFFZ untuk membantu UMKM bakery menentukan jumlah produksi harian. Tujuannya adalah mengurangi surplus tanpa menurunkan pemenuhan permintaan.

## Menjalankan PorsiPas

PorsiPas menjalankan alur biru FigCraft dari penyiapan bakery hingga laporan operasional. Data dibaca dan disimpan di PostgreSQL melalui API Express. Aplikasi lokal menyediakan akun dan sesi per bakery.

Siapkan Node.js 22.12 atau lebih baru serta satu database PostgreSQL yang dapat diakses dari mesin lokal. Isi `DATABASE_URL` pada `.env` dengan koneksi database proyek. Contohnya tersedia di `.env.example`.

```sh
npm ci
npm run db:setup
npm run dev
```

Buka [PorsiPas di localhost](http://127.0.0.1:5173). Pilih **Buka demo** untuk memakai data contoh atau **Siapkan bakery** untuk membuat ruang kerja baru. Perintah `db:setup` menyiapkan tabel dan data contoh serta mempertahankan transaksi yang sudah tersimpan.

Untuk bakery baru, simpan profil dan kapasitas oven, daftarkan bahan di **Persediaan**, lalu tambahkan produk beserta foto, hasil per loyang, dan resepnya di **Produk & resep**. Stok awal yang diisi saat menambah produk diperiksa melalui **Periksa stok pagi**.

Pada demo, dasbor menampilkan rencana 204 roti dari empat produk. Buka **Tutup hari** untuk membagi 4 Unyil Cokelat dan 10 Unyil Keju ke pilihan **Simpan**, **Olah**, **Alihkan**, dan **Dibuang**. Misalnya, simpan 1 dan olah 2 Unyil Cokelat, lalu buang 1. Simpan 2 dan olah 8 Unyil Keju. Satu roti yang dibuang menampilkan biaya bahan Rp2.000.

**Simpan dan buka pengolahan** membawa 10 roti dari kolom **Olah** ke **Roti kering**. Masukkan hasil aktual dalam keping, lalu konfirmasi. Hasil muncul di dasbor dan tersimpan saat halaman dimuat ulang. Data stok pagi, produksi aktual, penjualan, dan biaya bahan per roti berasal dari data simulasi di `db/demo.sql`. Jalankan kembali `npm run db:setup` untuk menambahkan struktur tutup hari pada database lokal yang sudah ada.

Setelah penutupan, buka kembali **Tutup hari** dan pilih **Mulai hari berikutnya**. Sistem membawa roti yang dipilih **Simpan** ke **Periksa stok pagi**. Konfirmasi jumlah layak jual untuk membuka **Penjualan**. Penjualan mengurangi stok siap jual dan jumlah sisa pada Tutup Hari. Saat suatu produk habis, catat jumlah permintaan yang tersisa, isi 0 jika semuanya terpenuhi, atau kosongkan jika belum diketahui.

Untuk mencoba tahap produksi baru, buka **Produksi** setelah mengonfirmasi stok pagi pada hari berikutnya. Pilih produk dan simpan rencana jumlah loyang. Isi loyang yang dikerjakan, roti yang benar-benar jadi, dan pemakaian bahan tiap tahap. Kebutuhan bahan dari resep menjadi isian awal yang bisa dikoreksi. Konfirmasi menyimpan biaya bahan saat itu, mengurangi stok bahan, dan menambah stok roti dalam satu transaksi. Jika sebagian rencana batal, gunakan **Tutup rencana**. Rencana hari demo pertama sudah terealisasi. Resep dan stok bahan awal demo memakai data simulasi.

Buka **Perkiraan** untuk melihat tujuh catatan operasional terbaru tiap produk, dengan bobot WMA 1–7 dan SMA sebagai pembanding. Riwayat simulasi Unyil Cokelat menghasilkan WMA 83 dan SMA 80 roti. Unyil Keju memakai perkiraan manual karena baru memiliki empat catatan. Pilih **Buka rencana produksi** untuk meneruskan produk yang dipilih. Formulir rencana memperhitungkan perkiraan, jumlah terjual, serta stok siap jual saat ini.

Di **Rencana produksi**, pilih produk untuk membandingkan batch di bawah dan di atas kebutuhan. Tiap pilihan menampilkan tambahan roti, total siap dijual, dan perkiraan kekurangan atau surplus. Bahan dihitung bersama lintas produk. Jika kurang, pilih **Pakai alternatif** untuk mencoba kombinasi yang layak, atau setujui peringatan untuk menyimpan draf. Draf tidak memakai bahan. Kapasitas harian demo adalah 20 loyang, termasuk loyang yang sudah dikonfirmasi. Pencarian alternatif sementara memiliki batas jumlah kombinasi untuk menjaga respons antarmuka.

Buka **Persediaan** untuk memilih bahan dan mencatat **Tambah bahan** atau **Koreksi stok**. Masukkan bahan yang diterima untuk penambahan. Untuk koreksi, masukkan jumlah stok fisik dalam gram dan alasan perubahan. Riwayat mencatat jumlah sebelum dan sesudah. Dari Rencana Produksi, **Perbarui stok bahan** membuka Persediaan di tab baru. Rencana menghitung ulang bahan setelah penyimpanan, sambil mempertahankan pilihan loyang di tab yang masih terbuka.

**Penjualan** mengambil roti dari lot tertua. Gunakan **Koreksi asal stok** untuk memindahkan alokasi penjualan yang tercatat jika roti fisiknya berasal dari lot lain. Kuantitas transaksi tetap sama. Saat Tutup Hari, biaya roti dibuang mengikuti lot dan harga bahan yang tersimpan. Data lama yang belum punya rincian lot memakai saldo historis yang tersedia. **Laporan** menampilkan rencana, produksi aktual, penjualan, pemilahan dan hasil olahan berdasarkan tanggal operasional.

## Pemeriksaan

```sh
npm run lint
npm run test
npm run build
npm start
```

Uji integrasi memerlukan PostgreSQL serta izin membuat skema sementara pada database proyek. Uji mencakup pemilahan sisa, stok pagi, penjualan serentak, produksi bertahap, perkiraan dari riwayat, pilihan batch, serta perubahan stok bahan dan dampaknya pada rencana. Untuk memakai hasil build, hentikan server dev sebelum menjalankan `npm start` di port yang sama.

## Dokumen proyek

| Dokumen | Isi |
|---|---|
| [Alur pengguna dan proses bisnis](./docs/user-flow.md) | Alur dari stok pagi hingga penutupan toko, termasuk cabang keputusan dan contoh perubahan stok. |
| [AGENTS.md](./AGENTS.md) | Prioritas Clean Code, rubrik audit, dan pemeriksaan kualitas. |
| [Panduan kerja tim dan AI](./agent.md) | Cara menggunakan acuan dan menjaga konteks antar sesi. |
| [Memori proyek](./ai-memory.md) | Keputusan produk, status, contoh perhitungan, dan hal yang masih perlu diputuskan. |

Proposal asli, draf, dan materi panitia disimpan secara lokal. Tim yang memiliki salinannya dapat mencocokkan rujukan dokumen dengan nama berkas yang disebutkan di panduan. Rujukan ke Pages internal disimpan secara lokal di `.porsipas-local.md`.
