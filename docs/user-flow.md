# User Flow dan Alur Bisnis PorsiPas

**PorsiPas membantu pemilik bakery memutuskan berapa banyak roti yang perlu dibuat hari ini.** Setelah mengonfirmasi stok layak jual, pemilik bisa langsung melayani pembeli atau menyusun rencana produksi. Produksi dan penjualan berjalan bergantian sepanjang hari. Saat tutup, pemilik memilah sisa dan melengkapi catatan permintaan.

Alur ini mengikuti laporan tim POWERPUFFZ halaman 2–5 dan keputusan perencanaan. Empat diagram menunjukkan titik keputusan pemilik dan respons PorsiPas. Angka dalam contoh merupakan ilustrasi. Bagian terakhir memisahkan usulan yang masih perlu diputuskan.

# 1. Masuk dan memulai hari

Pemilik masuk ke ruang kerja bakery miliknya. Saat pertama kali masuk, pemilik menyiapkan data toko. Pada kunjungan berikutnya, data yang sudah tersimpan dapat langsung digunakan.

```mermaid
flowchart TD
    A([Masuk ke PorsiPas]) --> B{Akses valid?}
    B -->|Tidak| C[Periksa akun lalu coba lagi]
    C --> A
    B -->|Ya| D{Data toko siap?}
    D -->|Belum| E[Isi profil, produk, resep dan stok]
    D -->|Sudah| F[Periksa stok per produk]
    E --> F
    F --> G[Konfirmasi jumlah layak jual]
    G --> H{Ada pembeli dan stok?}
    H -->|Ya| I[Catat penjualan sekarang]
    H -->|Tidak| J[Susun rencana bila perlu]
    I --> K[Perbarui stok dan sisa permintaan]
    K --> J
```

| Kondisi | Tindakan pemilik | Respons PorsiPas |
|---|---|---|
| Akses gagal | Periksa akun dan coba masuk kembali. | Lindungi data bakery. Jangan tampilkan atau ubah data toko lain. |
| Bakery baru | Isi profil dan kapasitas. Tambahkan produk, hasil per loyang, bahan, satuan, harga, takaran resep, dan stok awal. | Simpan data per bakery. Terima riwayat penjualan jika tersedia. Setiap produk dapat mulai dengan perkiraan manual. |
| Hari operasional baru | Periksa sisa tiap produk dan konfirmasi jumlah yang layak dijual, termasuk nol. | Pakai hanya jumlah yang dikonfirmasi. Pertahankan asal produksi dan biaya sebelumnya. |
| Stok fisik berbeda | Catat pengalihan, pembuangan, atau penyesuaian sesuai kejadian sebenarnya. | Selisih jumlah tidak otomatis menjadi limbah. Hindari menghitung sisa kemarin dua kali. |
| Kembali di hari yang sama | Buka dasbor dan lanjutkan aktivitas terakhir. | Tampilkan rencana, realisasi dan stok terkini. Membuka kembali halaman tidak mencatat transaksi baru. |

**Penjualan dibuka per produk setelah stok layak jual dikonfirmasi.** Pemilik tidak perlu menunggu rencana produksi atau hasil panggangan pertama. Jika 5 roti tersedia dan pelanggan meminta 6, pemilik hanya dapat mencatat penjualan hingga 5 roti. Satu permintaan yang belum terpenuhi bisa dicatat terpisah.

**Dasbor menjadi titik kembali selama toko beroperasi.** Pemilik melihat perkiraan, rencana, realisasi, penjualan, stok, dan sisa tiap produk. Dari sana pemilik dapat meninjau produk dan resep, memperbarui persediaan, membuka rencana, mencatat penjualan, atau mengevaluasi sisa. Susunan menu masih dapat berubah.

# 2. Memperkirakan permintaan dan memilih jumlah produksi

Sistem menilai riwayat setiap produk secara terpisah. Roti cokelat bisa memakai perkiraan otomatis sementara roti keju yang baru dijual masih memakai perkiraan manual.

```mermaid
flowchart TD
    A[Riwayat per produk] --> B{Ada 7 catatan?}
    B -->|Belum| C[Isi perkiraan manual]
    B -->|Ya| D[Hitung WMA]
    C --> E[Hitung sisa permintaan dan cek stok terkini]
    D --> E
    E --> F{Perlu produksi?}
    F -->|Tidak| G([Gunakan stok tersedia])
    F -->|Ya| H{Pas kelipatan loyang?}
    H -->|Ya| I[Gunakan jumlah yang pas]
    H -->|Tidak| J[Bandingkan dua pilihan]
    I --> K([Periksa bahan dan kapasitas])
    J --> K
```

## Riwayat yang dipakai

- **Belum ada tujuh catatan.** Pemilik memasukkan perkiraan manual. Hari ketika produk tidak ditawarkan, toko tutup, atau data kosong dilewati. Nol penjualan yang dikonfirmasi saat produk ditawarkan tetap dihitung.

- **Sudah ada tujuh catatan.** Ambil tujuh hari operasional produk yang paling baru, meskipun tidak berurutan. WMA memberi bobot 1 sampai 7 dari data terlama ke terbaru dan membagi jumlah tertimbang dengan 28. SMA memakai data yang sama untuk evaluasi tim.

- **Data setiap hari.** Jumlahkan penjualan aktual dan permintaan yang tercatat masih belum terpenuhi saat tutup. Jika stok habis dan permintaan tambahan tidak diketahui, gunakan penjualan aktual serta tandai bahwa permintaan sebenarnya mungkin lebih tinggi.

## Keputusan pemilik

**Saat membuka rencana, PorsiPas memperhitungkan penjualan yang sudah terjadi.** Kurangi perkiraan permintaan sehari penuh dengan jumlah terjual hari ini untuk memperoleh sisa perkiraan permintaan. Kurangi lagi dengan stok layak jual yang tersedia saat itu. Jika hasilnya negatif, kebutuhan produksi menjadi nol. Perhitungan ini tidak mengubah stok.

| Kondisi | Sisa perkiraan permintaan | Stok siap jual | Kebutuhan produksi |
|---|---|---|---|
| Sebelum ada penjualan | 83 | 8 | 75 roti |
| Setelah 3 roti terjual | 80 | 5 | 75 roti |
| Setelah 8 roti terjual | 75 | 0 | 75 roti |

Penjualan dari stok pagi mengurangi sisa permintaan dan stok dalam jumlah yang sama. Perkiraan sehari penuh tetap 83. Hanya stok yang sudah tersedia diperhitungkan. Rencana dan hasil yang belum dikonfirmasi belum bisa dijual.

| Hasil perhitungan | Yang dilihat pemilik | Langkah berikutnya |
|---|---|---|
| Stok mencukupi | Kebutuhan produksi 0. | Gunakan stok yang tersedia. Tidak perlu membuat batch kosong. |
| Kebutuhan pas dengan ukuran batch | Jumlah loyang yang tepat. | Periksa kapasitas dan kebutuhan bahan. |
| Kebutuhan di antara dua ukuran | Dua pilihan dengan total tersedia, kekurangan, dan sisa. | Pilih atau revisi jumlah lalu cek gabungan seluruh produk. |

**Contoh roti cokelat.** Riwayat 71, 74, 77, 80, 83, 86, dan 89 menghasilkan WMA 83 roti. Stok layak 8 menyisakan kebutuhan 75. Satu loyang menghasilkan 12 roti.

| Pilihan | Dibuat | Total tersedia | Jika permintaan 83 |
|---|---|---|---|
| 6 loyang | 72 | 80 | Kurang 3 |
| 7 loyang | 84 | 92 | Sisa 9 |

# 3. Memeriksa bahan dan mengonfirmasi produksi

PorsiPas menjumlahkan takaran seluruh resep setelah menyamakan satuan. Satu persediaan tepung dapat dipakai oleh beberapa produk. Kapasitas dan ukuran batch juga membatasi pilihan.

```mermaid
flowchart TD
    A[Cek semua resep dan kapasitas] --> B{Layak?}
    B -->|Tidak| C[Peringatan dan opsi draf]
    C --> D[Revisi atau tambah bahan]
    D --> A
    B -->|Ya| E[Kerjakan satu tahap]
    E --> F{Bahan cukup?}
    F -->|Tidak| G([Tunda konfirmasi])
    F -->|Ya| H([Catat pemakaian dan hasil])
```

## Saat rencana belum bisa dijalankan

**Contoh dua produk.** Tujuh loyang cokelat memakai 500 g tepung per loyang. Tiga loyang keju memakai 400 g per loyang. Kebutuhannya 4,7 kg. Jika tersedia 4,5 kg, PorsiPas menunjukkan kekurangan 200 g.

- Pemilik dapat menyimpan draf dengan peringatan, memasukkan bahan yang baru diterima, merevisi jumlah, atau memilih alternatif otomatis. Setelah perubahan, periksa kembali kebutuhan seluruh produk.

- Alternatif harus memenuhi stok, kapasitas, dan ukuran batch. Dahulukan jumlah permintaan yang bisa dipenuhi untuk produk yang benar. Jika jumlahnya sama, pilih surplus terendah. Pemilik menentukan pilihan akhir.

- Jika tidak ada alternatif yang layak, pertahankan draf dan tampilkan kendalanya. Draf dan revisi tidak memakai persediaan. Tahap yang benar-benar selesai tetap dapat dicatat jika kebutuhan tahap tersebut terpenuhi.

## Saat hasil produksi selesai

| Kejadian | Tindakan sistem | Dampak pada persediaan |
|---|---|---|
| Pemilik mengonfirmasi satu tahap | Periksa akses, status, bahan, dan apakah tahap sudah dicatat. | Kurangi bahan aktual dan tambahkan roti jadi sekaligus. Simpan biaya per roti pada tahap ini. |
| Tahap berikutnya selesai | Catat hanya hasil tambahan. | Roti dapat segera dijual tanpa menunggu seluruh rencana selesai. |
| Bahan tidak cukup atau transaksi gagal | Tampilkan kendala. Pemilik bisa memperbaiki data atau menambah bahan sebelum mencoba lagi. | Tahap ini tidak mengubah stok. Tahap sebelumnya tetap tersimpan. |
| Konfirmasi yang sama dikirim ulang | Gunakan hasil yang sudah tercatat. | Tidak ada pemotongan bahan atau penambahan roti kedua kali. |
| Sebagian rencana batal | Tutup rencana dengan realisasi aktual dan catat selisihnya. | Jumlah yang batal tidak menjadi stok, limbah, atau tambahan target besok. |

**Contoh penutupan rencana.** Jika hanya 6 dari 7 loyang dibuat, realisasi 72 roti dan selisih 12 roti. Tutup rencana untuk mengakhiri pencatatan produksi tersebut. Pemilahan roti yang tersisa dilakukan berdasarkan stok fisik saat toko tutup.

# 4. Menjual roti dan menutup hari

Penjualan dan produksi dapat berlangsung bergantian. Setiap konfirmasi menambah jumlah yang siap dijual. Setiap penjualan mengurangi stok produk sesuai jumlah yang benar-benar terjual.

```mermaid
flowchart TD
    A[Stok terkonfirmasi] --> B{Kegiatan toko}
    B -->|Jual| C[Catat penjualan]
    C --> D[Tandai jika habis]
    D --> A
    B -->|Produksi| F[Konfirmasi tahap baru]
    F --> A
    B -->|Tutup| G[Cocokkan transaksi]
    G --> H[Pilah sisa roti per produk]
    H -->|Simpan| I([Periksa esok pagi])
    H -->|Olah| J[Catat roti yang digunakan]
    J --> K([Masukkan hasil aktual roti kering])
    H -->|Alihkan atau buang| L([Catat sesuai kejadian])
```

## Jika stok habis

Pemilik menandai produk habis dan boleh mencatat jumlah permintaan tambahan. Penjualan tidak boleh melebihi stok jual. Permintaan yang belum terlayani tidak menambah penjualan atau mengurangi stok.

| Situasi | Catatan yang digunakan untuk perkiraan berikutnya |
|---|---|
| Terjual 80, jumlah tambahan tidak diketahui | Gunakan 80 sebagai batas bawah. Kolom tambahan kosong dan data ditandai belum lengkap. |
| Terjual 80, pemilik memastikan tidak ada permintaan tambahan | Gunakan 80 dengan tambahan 0 yang dikonfirmasi. |
| Terjual 80, ada 5 permintaan tambahan, lalu 3 terlayani | Saat tutup penjualan 83 dan belum terpenuhi 2. Data permintaan 85. |

## Asal stok dan biaya bahan

**FIFO otomatis dengan koreksi manual.** Untuk penjualan, pengalihan, dan pembuangan, gunakan lebih dahulu stok tertua dari produk yang sama. Jika kurang, lanjutkan ke tahap berikutnya. Pemilik dapat mengubah asal roti pada transaksi yang sama selama stok tiap tahap mencukupi.

**Biaya mengikuti tahap produksi.** Jumlahkan biaya bahan dari takaran dan harga saat konfirmasi, lalu bagi dengan hasil resep. Untuk roti yang dibuang, kalikan jumlah dari tiap tahap dengan biaya per rotinya dan jumlahkan. Jangan memotong bahan lagi. Perubahan harga di kemudian hari tidak mengubah biaya lama.

Misalkan tersisa 1 roti pagi dengan biaya Rp2.000 dan 6 roti siang dengan biaya Rp2.500 per buah. Saat 3 roti dibuang, FIFO menghitung Rp7.000. Jika pemilik mengoreksi bahwa semua berasal dari produksi siang, biaya menjadi Rp7.500. Stok akhir tetap 4 roti dan limbah tetap 3.

## Satu hari yang dapat dicoba tim

Contoh ini melanjutkan pilihan 6 loyang roti cokelat. Permintaan yang diperkirakan 83 roti. Pada hari contoh, 76 roti benar-benar terjual. Tidak ada permintaan tambahan yang tercatat.

| Kejadian | Stok produk setelah kejadian | Yang perlu diperiksa |
|---|---|---|
| Periksa 8 roti sisa pagi ini | 8 | Stok kemarin tidak ditambahkan dua kali. |
| Simpan rencana 6 loyang | 8 | Target 72 roti belum masuk stok. |
| Konfirmasi 4 loyang | 56 | Bertambah 48 roti dan bahan berkurang untuk 4 loyang. |
| Jual 20 roti | 36 | Penjualan berjalan di antara dua tahap produksi. |
| Konfirmasi 2 loyang lagi | 60 | Bertambah 24. Total produksi hari ini 72. |
| Jual 56 roti lagi | 4 | Total terjual 76. Surplus sebelum pemilahan 4. |
| Simpan 2, alihkan 1, buang 1 | 2 menunggu pemeriksaan | Bila biaya bahan roti yang dibuang Rp2.000, biaya limbahnya Rp2.000. |
| Pagi berikutnya | Sesuai hasil pemeriksaan | Jika keduanya layak dan perkiraan baru 74, kebutuhan tepat 72 roti. |

**Saat menutup hari,** cocokkan produksi, penjualan, permintaan yang masih belum terlayani, dan stok fisik per produk. Pilah setiap roti sisa tepat satu kali. Pilih simpan, olah menjadi roti kering, alihkan, atau buang. Dasbor membedakan surplus sebelum pemilahan, jumlah yang diolah, jumlah dialihkan, dan limbah aktual beserta biayanya.

**Esok pagi,** periksa kembali stok yang disimpan dan hitung kebutuhan baru. Permintaan yang dipenuhi belakangan pada hari sebelumnya tidak dihitung dua kali. Hari yang tidak memiliki aktivitas produk tidak diisi nol secara otomatis.

## Dari roti sisa ke roti kering

1. Pilih jumlah roti sisa yang masih layak diolah dari setiap produk. PorsiPas menyimpan produk dan tahap produksi asalnya. Jumlah yang dipilih keluar dari stok siap jual roti asal satu kali.
2. Setelah pengolahan selesai, masukkan total keping yang benar-benar dihasilkan dan konfirmasi. PorsiPas menambahkan jumlah itu ke stok **Roti Kering**, produk jenis Olahan dengan satuan keping.
3. Tinjau laporan. Jumlah roti asal yang diolah, jumlah keping yang dihasilkan, dan roti yang benar-benar dibuang dicatat masing-masing.

**Contoh desain.** Dari 14 roti tersisa, 10 roti diolah, 3 disimpan untuk diperiksa besok, dan 1 dibuang. Pemilik memasukkan hasil aktual 16 keping. Stok Roti Kering bertambah 16 keping. Limbah aktual tercatat 1 roti dengan biaya bahan Rp2.000.

**Dasbor produksi.** Setiap kartu roti dalam rencana menampilkan foto dari katalog, nama, jenis, jumlah roti yang direncanakan, dan jumlah loyang. Foto studi kasus dan jumlah produksi pada mockup menggunakan data contoh.

# Keputusan yang masih terbuka

**Stok awal tanpa biaya produksi.** Ketika toko pertama memakai PorsiPas, sebagian roti mungkin sudah dibuat sebelum pencatatan dimulai. Usulnya, simpan asalnya sebagai stok awal. Jika harga historis tidak diketahui, tetap catat jumlah yang dibuang dan tandai estimasi biaya belum lengkap. Keputusan pengisian biaya awal masih perlu dibahas.
