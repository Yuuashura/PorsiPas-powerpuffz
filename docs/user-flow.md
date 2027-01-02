# Alur pengguna

PorsiPas punya dua mode. Setiap toko memakai satu mode, dan server memilihnya dari data toko (`bakeries.operation_mode`).

- **Mode perencanaan** adalah alur utama. Semua toko baru memakainya.
- **Mode shift** dipertahankan untuk toko lama yang mencatat produksi per shift. Mode ini tidak bisa dipilih dari aplikasi.

Rumus di balik setiap langkah ada di [cara menghitung](./perhitungan.md).

## Mode perencanaan

```mermaid
flowchart TD
  A[Atur kapasitas oven, bahan, produk, dan resep] --> B[Periksa stok pagi]
  B --> C[Lihat atau isi perkiraan permintaan]
  C --> D[Pilih jumlah loyang]
  D --> E{Bahan dan oven cukup?}
  E -->|Ya| F[Simpan draf]
  E -->|Oven tidak cukup| D
  E -->|Bahan kurang| G[Tambah bahan, pakai alternatif, atau simpan dengan peringatan]
  G --> F
  F --> H[Konfirmasi hasil tiap tahap]
  H --> I[Catat penjualan dan stok habis]
  I -->|Perlu tambah roti| D
  I --> J[Tutup hari: simpan, olah, alihkan, buang]
  J --> K[Laporan dan Waste Analysis]
  J --> L[Catat hasil olahan saat selesai]
  K --> M[Mulai hari berikutnya]
  M --> B
```

### Menyiapkan toko

Dasbor menunjukkan langkah yang belum selesai: kapasitas oven, bahan beserta harga, lalu produk dan resep. Resep ditulis dalam gram per loyang. Foto produk dan asal bahan boleh dikosongkan.

### Setiap hari

1. **Periksa stok pagi.** Hitung roti simpanan yang masih layak jual. Yang tidak layak keluar dari stok dan tercatat sebagai limbah hari itu. Penjualan baru bisa dicatat sesudah langkah ini. Hitungan yang salah bisa dibetulkan per roti sampai hari ditutup.
2. **Perkiraan permintaan.** Muncul sendiri setelah ada tujuh hari operasional. Supaya tidak perlu menunggu, salin penjualan dari sebelum memakai PorsiPas di **Masukkan riwayat penjualan awal**. Tanpa catatan lama, tulis perkiraan sendiri.
3. **Rencana produksi.** Pakai rekomendasi loyangnya, pilih pembulatan yang lebih kecil, atau isi sendiri. Angka 0 berarti produk sengaja tidak dibuat. **Material Planner** menjumlahkan bahan dari semua resep dan menandai yang kurang. Draf belum mengubah stok bahan.
4. **Produksi hari ini.** Koki melihat sisa loyang. Setiap tahap yang selesai dicatat dengan jumlah roti jadi dan gram bahan yang terpakai.
5. **Catat penjualan.** Roti tertua keluar lebih dulu. Saat stok habis, catat permintaan yang tidak terlayani kalau diketahui.
6. **Tutup hari.** Bagi seluruh sisa tiap produk. Roti yang masuk Olah butuh produk tujuan berjenis Olahan.

Setelah itu, hasil olahan dicatat kapan pun selesai. **Laporan & Waste Analysis** bisa dibuka per tanggal dan menunjukkan ke mana sisa setiap roti pergi.

### Hari berikutnya

Hari baru dibuka dari halaman Tutup hari. Kalau toko sempat libur, ada dua pilihan: membuka hari sesudah hari terakhir, atau langsung ke hari ini. Hari yang dilewati tidak masuk laporan dan perkiraan.

### Kalau salah catat

| Yang salah | Cara memperbaiki |
|---|---|
| Hitungan stok pagi | Pilih **Ubah hitungan** di roti itu sebelum tutup hari. Stok, limbah, biaya, dan kebutuhan produksi dihitung ulang |
| Jumlah atau produk penjualan | Hapus penjualannya sebelum tutup hari, lalu catat lagi. Roti kembali ke lot asalnya |
| Asal roti yang terjual | Koreksi asalnya. Jumlah terjual tetap |
| Riwayat penjualan awal | Isi lagi tanggal yang sama. Angka lamanya diganti |
| Stok bahan | Koreksi stok dengan alasan. Selisihnya tetap terlihat di riwayat |
| Tahap produksi, hasil olahan, atau stok olahan yang keluar | Tidak bisa diubah, jadi aplikasi menanyakan angkanya dulu sebelum menyimpan |
| Produk atau bahan salah dibuat | Hapus, selama belum pernah dipakai |

Permintaan yang terkirim dua kali, misalnya karena koneksi putus, hanya tercatat sekali. Dua perangkat yang menyimpan bersamaan tidak bisa memakai stok yang sama. Yang kalah cepat mendapat alasan dan diminta memuat ulang.

## Mode shift

```mermaid
flowchart TD
  A[Daftarkan roti dan catat bahan masuk] --> B[Mulai hari produksi]
  B --> C[Catat hasil roti yang selesai per jenis]
  C --> D{Waktu menghitung stok fisik}
  D -->|Ganti shift| E[Pilih jumlah roti untuk diolah]
  E --> F[Serahkan sisa stok ke shift berikutnya]
  F --> C
  D -->|Tutup hari| G[Isi pemakaian bahan aktual per bahan]
  G --> H[Kurangi saldo bahan dan kirim seluruh sisa ke antrean]
  E --> I[Antrean roti kering]
  H --> I
  I --> J[Catat hasil bungkus saat selesai]
  H --> K[Laporan harian]
  J --> K
```

- Produksi dicatat dalam buah per jenis dan bisa ditambahkan beberapa kali pada shift aktif.
- Saat ganti shift, stok yang diteruskan adalah hitungan fisik dikurangi jumlah yang masuk olahan. Saat tutup hari, semua stok fisik masuk olahan.
- Pemakaian bahan dicatat sekali saat tutup hari, dalam gram per bahan. Kalau saldonya kurang, hari tetap terbuka supaya catatannya bisa diperbaiki.
- Setiap shift yang mengolah roti membuat satu antrean. Antrean menunggu sampai jumlah bungkusnya dikonfirmasi, dan laporan mengaitkannya dengan tanggal dan shift asal.

**Contoh.** Shift pertama membuat 80 roti cokelat. Staf menghitung 15 roti fisik, mengolah 5, dan menyerahkan 10 ke shift berikutnya. Shift kedua membuat 20. Saat tutup hari ada 4 roti dan semuanya masuk olahan. Laporan mencatat **100 roti diproduksi** dan **9 roti masuk olahan**. Tes [`shift-day.test.ts`](../tests/shift-day.test.ts) memakai angka yang sama.

## Akun

```mermaid
flowchart LR
  A[Daftar] --> B[Kode 6 angka ke email] --> C[Ruang kerja toko]
  D[Masuk] --> C
  D -->|Lupa kata sandi| E[Kode ke email] --> F[Kata sandi baru] --> D
  D -->|Superadmin| G[Daftar akun toko]
```

- **Daftar** meminta email, username, dan kata sandi. Akun dibuat setelah kodenya benar. Kalau pendaftaran terputus, masuk dengan kata sandi yang sama mengirim kode baru.
- **Lupa kata sandi** mengeluarkan akun dari semua perangkat.
- **Profil bakery** mengganti username atau kata sandi dengan meminta kata sandi sekarang. Mengganti email memakai dua kode: kode pertama ke email sekarang, lalu email baru ditulis dan dibuktikan dengan kode kedua.
- **Riwayat akun** mencatat login, percobaan yang gagal, dan setiap perubahan data toko beserta nilai sebelum dan sesudahnya. Hanya toko itu yang bisa melihatnya.
- Di **Riwayat akun**, pilih jenis riwayat dan isi **Dari**, **Sampai**, atau keduanya. Tanggal mengikuti zona waktu toko. Untuk melihat satu hari penuh, pilih tanggal yang sama di kedua kolom. Kosongkan keduanya untuk menampilkan semua tanggal.
- **Superadmin** mendaftarkan toko, mengganti email dan kata sandinya, dan menonaktifkan akun tanpa menghapus data. Halamannya tidak menampilkan data operasional toko. Setiap penggantian kata sandi oleh superadmin mengeluarkan semua perangkat toko itu dan tercatat di Riwayat akun.
- **Pengaturan website** milik superadmin mengatur kontak dan pemberitahuan di beranda, membuka atau menutup pendaftaran, dan mengirim pengumuman ke semua toko. Pengumuman tampil dari hari pertama sampai hari terakhir menurut zona waktu tiap toko.

Batas percobaan dan penyimpanan kata sandi dijelaskan di [kebijakan keamanan](../SECURITY.md).
