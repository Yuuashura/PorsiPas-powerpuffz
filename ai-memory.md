# Memori proyek PorsiPas

**Terakhir diperbarui 12 Desember 2026** · Tim POWERPUFFZ · Clean Code INFORMIND FEST Vol. II · Subtema EKRAF

**Tujuan utama** — Membantu pemilik dan pengelola UMKM bakery menentukan jumlah produksi harian agar surplus berkurang tanpa menurunkan tingkat pemenuhan permintaan. Pemilik melihat alasan dan konsekuensi setiap rekomendasi serta tetap memegang keputusan akhir.

## Posisi terakhir

- **Tahap proyek** — Pengguna memilih merinci [User Flow dan Alur Bisnis PorsiPas](./docs/user-flow.md) sebelum ERD dan arsitektur. Empat diagram memetakan akses dan stok pagi, perkiraan dan rencana, bahan dan konfirmasi produksi, serta penjualan dan penutupan. Tim tiga orang masih menyusun jadwal satu minggu. Persetujuan keseluruhan rancangan dan pembagian peran belum tercatat.
- **Keputusan terbuka** — Bagaimana mencatat biaya limbah stok awal yang sudah ada sebelum PorsiPas dipakai jika biaya bahannya tidak diketahui? Usulan sementara adalah mencatat jumlah yang dibuang dan menandai biaya belum lengkap.
- **Usulan jadwal** — Rencana tujuh hari memakai 12–18 Desember 2026, awal masa pengerjaan kode lomba yang berakhir 4 Januari 2027. H1–2 siapkan proyek, akses dan data, H3 selesaikan rekomendasi, H4–5 integrasikan produksi hingga penutupan, H6 uji dan perbaiki, H7 verifikasi instalasi serta latihan demo. Target 18 Desember adalah demo internal.
- **Prioritas pengembangan** — Pengguna menetapkan Clean Code sebagai prioritas utama. Baca [AGENTS.md](./AGENTS.md) untuk rubrik audit, panduan React, contoh bedah kode, dan daftar pemeriksaan sebelum pengumpulan.
- **Desain terkini** — [PorsiPas Biru di FigCraft](<./design/PorsiPas Biru.figcraft>) memuat 20 layar desktop dan 3 layar ponsel. Dasbor memprioritaskan foto produk, nama, jenis, jumlah roti, dan jumlah loyang. Desain mencakup katalog, resep, stok, perencanaan, produksi, penjualan, penutupan, pengolahan, dan laporan. Foto dibuat sebagai contoh dengan ImageGen. [Pratinjau](./design/PorsiPas-Biru-preview.png) · [Aset foto katalog](./design/assets/roti-unyil-atlas.png).
- **Implementasi saat ini** — Dasbor, Periksa Stok Pagi, Perkiraan, Rencana Produksi, Konfirmasi Produksi, Penjualan, Tutup Hari, dan Roti Kering mengikuti desain biru FigCraft. WMA memakai tujuh catatan tertutup terbaru dan SMA menjadi pembanding. Perkiraan manual tersedia jika riwayat belum cukup. Rencana menampilkan pembulatan batch beserta konsekuensinya setelah menghitung stok dan penjualan. PorsiPas menjumlahkan bahan lintas produk dan menawarkan alternatif yang mengutamakan pemenuhan permintaan, lalu menekan surplus jika seri. Jika bahan kurang, draf dapat disimpan setelah pengguna menyetujui peringatan. Stok tetap berubah saat konfirmasi tahap. Panduan menjalankan proyek ada di [README](./README.md).
- **Database lokal** — Checkout ini memakai PostgreSQL 18 di `127.0.0.1:55432` melalui `DATABASE_URL` di `.env`. `daily_product_results` menyimpan ringkasan stok, permintaan, dan perkiraan manual. `sale_entries` menyimpan penjualan dan `production_stages` menyimpan hasil serta biaya bahan per tahap. Kapasitas di `bakeries.daily_tray_capacity` menghitung loyang yang terpakai dan tambahan yang direncanakan. Nilai demo 20 loyang. Draf memperbarui jumlah tambahan sambil mempertahankan loyang yang sudah dikonfirmasi. Biaya limbah dengan harga bahan campuran ditandai belum lengkap sampai FIFO per lot tersedia.
- **Keputusan terbaru** — Dasbor menampilkan foto, nama, jenis roti, dan jumlah produksi tiap produk. Roti sisa yang masih layak diolah dapat dijadikan Roti Kering. Pengguna memasukkan hasil aktualnya dalam keping. Penjualan tetap dapat dicatat setelah stok dikonfirmasi layak jual.
- **Pemeriksaan terakhir** — Tujuh uji lokal mencakup WMA 83 dan SMA 80, dua konsekuensi batch untuk kebutuhan 75 roti, pembagian bahan bersama, prioritas permintaan, pemecah seri surplus, dan simpan draf tanpa mutasi stok. Pencarian mempertahankan alternatif terbaik yang ditemukan dan menandai hasil jika batas komputasi tercapai. Demo lokal masih berada pada hari awal.
- **Kelanjutan** — Waktu kerja ketiga anggota berbeda. Ketersediaan Yudistira, Dea, dan Raysha pada 12–18 Desember belum dirinci. Sesuaikan penanggung jawab dan beban kerja setelah mengetahui jam mereka. Usulkan serah terima tertulis agar pekerjaan bisa dilanjutkan tanpa harus hadir bersamaan.

## Acuan yang perlu diketahui

| Sumber | Cara menggunakannya |
|---|---|
| `Laporan_Mahasiswa_powerpuffz.pdf` | Acuan utama yang dipilih pengguna, lengkap dengan identitas tim. Halaman 2–3 menjelaskan tujuan dan evaluasi. Halaman 4–5 menjelaskan teknologi dan alur. |
| `Laporan_Karya_PorsiPas_POWERPUFFZ (1).docx` | Pembanding untuk pengelompokan fitur. Pembagian tugas di draf belum menjadi keputusan tim. |
| `Guidebook_CleanCode_Updated_v0.2 (1).pdf` | Persyaratan, integritas kode, dan penilaian lomba. |
| `Technical Meeting Lomba Clean Code - DevTalks by INFORMIND FEST.pdf` | Tahapan lomba, pemeriksaan repositori, presentasi, dan pembatasan perubahan saat code freeze. |

Alur bisnis versi repositori tersedia di [User Flow dan Alur Bisnis PorsiPas](./docs/user-flow.md). Dokumen sumber dan catatan Pages tim dapat dirujuk dari `.porsipas-local.md` jika tersedia di folder kerja. Keputusan di bawah memadukan proposal dan hasil diskusi setelahnya.

## Lingkup produk

**Dua fungsi pendukung** mencakup autentikasi dengan ruang kerja terpisah untuk tiap bakery, serta pengaturan profil, kapasitas, stok awal, produk, resep, dan riwayat penjualan jika tersedia.

| Tujuh kelompok fitur utama | Kegunaan bagi pemilik |
|---|---|
| 1. Dasbor harian | Menampilkan foto, nama, jenis, jumlah roti dan loyang yang direncanakan per produk. Ringkasan memperlihatkan stok pagi serta tindakan berikutnya. |
| 2. Perkiraan permintaan | Memperkirakan permintaan setiap produk dari riwayat atau masukan manual. |
| 3. Rencana dan realisasi produksi | Membandingkan jumlah loyang, merevisi rencana, mengonfirmasi hasil bertahap, dan menutup rencana. |
| 4. Perencanaan bahan baku | Menggabungkan kebutuhan resep semua produk, menunjukkan kekurangan, dan menawarkan alternatif. |
| 5. Produk, resep, dan persediaan | Mengelola takaran, satuan, harga bahan, hasil per batch, stok, dan mutasi persediaan. |
| 6. Penjualan dan riwayat permintaan | Mencatat penjualan aktual, stok habis, dan permintaan yang belum terpenuhi. |
| 7. Pemilahan sisa, pengolahan, dan limbah | Memilah sisa, mencatat input roti sisa dan hasil aktual Roti Kering, serta menghitung biaya bahan pada roti yang dibuang. |

Kelompok fitur ini belum menentukan jumlah layar atau menu. Fokus PorsiPas adalah pendukung keputusan produksi. Kasir lengkap dan menu simulasi terpisah belum menjadi komitmen fitur.

## Aturan bisnis yang sudah dipilih

### 1. Riwayat dan perkiraan permintaan

- Hitung per produk. Permintaan harian = penjualan aktual + permintaan yang tercatat masih belum terpenuhi saat tutup. Jika pelanggan akhirnya dilayani pada hari itu, hitung pembeliannya satu kali.
- Saat stok habis, pemilik menandai kejadian tersebut. Jumlah permintaan tambahan boleh kosong. Kosong berarti tidak diketahui, sedangkan 0 berarti dipastikan tidak ada yang belum terpenuhi. Jika tidak diketahui, pakai penjualan aktual sebagai batas bawah dan tandai data belum lengkap.
- Sebelum ada 7 hari operasional produk yang tercatat, gunakan perkiraan manual. Sesudahnya, gunakan **7 catatan operasional terbaru**, meski tanggalnya tidak berurutan. Hitung hari dengan nol penjualan yang dikonfirmasi jika produk ditawarkan. Lewati hari tutup, produk tidak ditawarkan, dan catatan kosong.
- WMA menjadi metode utama. Dari data terlama ke terbaru, bobotnya 1, 2, 3, 4, 5, 6, 7. Bagi jumlah tertimbang dengan 28. SMA pembanding memakai rata-rata biasa dari tujuh data yang sama.

### 2. Rencana harian dan bahan bersama

- Setiap pagi pemilik mengonfirmasi ulang jumlah sisa yang layak dijual per produk. Pemilik boleh langsung menjual hingga jumlah stok siap jual yang sudah dikonfirmasi. Tidak perlu menunggu rencana atau produksi pertama.
- Kebutuhan produksi saat menyusun rencana = maksimum antara nol dan (perkiraan permintaan sehari penuh − penjualan hari ini − stok layak jual saat ini). Jika 3 dari 8 roti terjual sebelum perencanaan, sisa perkiraan permintaan 80 dari 83 dan stok tinggal 5. Kebutuhan tetap 75 roti. Draf tidak menambah persediaan.
- Jika kebutuhan berada di antara dua kelipatan batch, tampilkan kedua pilihan, jumlah yang dibuat, total tersedia, dan perkiraan kekurangan atau surplus. Pertimbangkan kapasitas. Pemilik boleh merevisi pilihan.
- Jumlahkan kebutuhan bahan lintas produk dengan satuan yang konsisten. Jika bahan kurang, tunjukkan nama dan jumlah kekurangannya. Izinkan draf dengan peringatan, penambahan bahan, atau revisi. Menyimpan draf dan memilih alternatif tidak mengubah stok.
- Tawarkan kombinasi yang memenuhi batas bahan, kapasitas, dan batch secara otomatis. Utamakan jumlah unit permintaan yang terpenuhi, dengan batas permintaan masing-masing produk. Jika seri, dahulukan surplus lebih rendah. Kelebihan produk A tidak menutup kekurangan produk B.

### 3. Hasil produksi dan penutupan

- Satu rencana bisa dikonfirmasi beberapa kali. Catat hanya tambahan hasil dan pemakaian bahan aktual tahap tersebut. Periksa hak akses, status, dan kecukupan bahan. Catat pengurangan bahan dan penambahan roti dalam satu transaksi yang berhasil atau batal seluruhnya.
- Roti yang selesai langsung tersedia untuk dijual. Konfirmasi yang sama tidak boleh diproses dua kali. Jika tahap baru gagal, tahap sebelumnya tetap tersimpan. Cegah stok negatif.
- Tutup rencana berdasarkan realisasi. Sisa rencana yang batal adalah selisih produksi. Tidak ada perubahan stok, limbah, atau penambahan otomatis ke rencana esok. Hitung ulang kebutuhan besok.

### 4. Stok keluar dan biaya limbah

- Untuk penjualan, pengalihan, dan pembuangan, dahulukan stok produk yang sama dari produksi terlama yang masih tersedia (FIFO). Jika kurang, lanjutkan ke tahap berikutnya. Pemilik dapat mengoreksi asal roti secara manual.
- Koreksi mengganti pembagian antarproduksi pada transaksi yang sama. Periksa stok tiap tahap dan perhitungkan transaksi lain. Hindari pengurangan stok ganda. Hitung ulang biaya limbah bila asal roti yang dibuang berubah.
- Pilah sisa per produk menjadi simpan, olah menjadi roti kering, alihkan, atau buang. Hanya jumlah yang benar-benar dibuang menjadi limbah. Stok yang disimpan tetap memiliki asal produksi dan biaya semula ketika diperiksa esok pagi.
- Roti sisa yang dipilih untuk diolah keluar dari stok siap jual produk asal satu kali. Catat sumber dan jumlah yang digunakan. Saat pengolahan selesai, pemilik memasukkan hasil aktual dalam keping dan mengonfirmasinya untuk menambah stok produk Roti Kering. Catat hasil olahan dan limbah aktual secara terpisah.
- Saat setiap tahap produksi dikonfirmasi, simpan biaya bahan per roti berdasarkan harga saat itu. Samakan satuan, jumlahkan takaran resep × harga per satuan, lalu bagi dengan hasil resep. Perubahan harga setelah konfirmasi tidak mengubah biaya produksi lama.
- Untuk setiap tahap, kalikan jumlah roti yang dibuang dengan biaya bahan per roti dari tahap itu. Jumlahkan hasil semua tahap untuk memperoleh estimasi biaya limbah. Jangan kurangi bahan lagi. Perhitungan ini hanya mencakup bahan resep, tanpa harga jual, upah, energi, atau laba.

## Contoh untuk memeriksa konsistensi

Semua angka berikut merupakan ilustrasi. Belum ada hasil uji aplikasi atau bukti dampak lapangan.

| Kasus | Hasil yang diharapkan |
|---|---|
| Terjual 80, ada permintaan tambahan 5, kemudian 3 terlayani | Penjualan 83, belum terpenuhi 2, data permintaan 85. |
| Tujuh catatan berurutan dari yang terlama bernilai 71, 74, 77, 80, 83, 86, 89 | WMA 83 dan SMA 80. |
| Permintaan 83, stok layak 8, setiap loyang berisi 12 | 6 loyang memberi total 80, kurang 3. Sebanyak 7 loyang memberi total 92, sisa 9. |
| Rencana 7 loyang, hanya 6 dikonfirmasi | Realisasi 72 roti. Selisih 12 roti tidak menjadi limbah atau target tambahan besok. |
| Tersisa 1 roti pagi dan 6 roti siang. Biaya bahan per roti Rp2.000 untuk produksi pagi dan Rp2.500 untuk produksi siang. Ada 3 roti dibuang. | FIFO menghasilkan biaya Rp7.000. Koreksi menjadi 3 roti siang menghasilkan Rp7.500. Stok akhir tetap 4 dan limbah tetap 3. |

## Cara menilai keberhasilan

- Bandingkan WMA dan SMA pada produk, hari uji, dan tujuh catatan yang sama. Ukur rata-rata selisih absolut (MAE) terhadap permintaan. Hanya gunakan riwayat yang tersedia sebelum hari uji.
- Nilai rekomendasi PorsiPas terhadap **dua pembanding secara terpisah**. Pembanding pertama adalah rencana berbasis SMA dengan aturan produksi sama. Pembanding kedua mengulang jumlah produksi aktual terakhir setiap produk dari seluruh tahap pada hari operasional terakhirnya.
- Gunakan permintaan sintetis, kondisi awal, resep, batch, dan kapasitas yang sama. Hitung tingkat pemenuhan dari total unit yang terpenuhi sesuai produk dibagi total permintaan. Bandingkan sebelum pembulatan.
- **Berhasil terhadap satu pembanding jika surplus lebih rendah dan tingkat pemenuhan sama atau lebih tinggi.** Penurunan pemenuhan sekecil apa pun menggagalkan kriteria tersebut. Laporkan limbah aktual secara terpisah.
- Usulan teknis simulasi yang belum dikunci ialah mempertahankan sisa stok tiap skenario selama simulasi beberapa hari dan melaporkan terpisah pengulangan produksi terakhir yang tak layak karena bahan atau kapasitas.

## Rancangan teknis dan lomba

- Proposal memilih React, TypeScript, Vite, Tailwind CSS, React Router, TanStack Query, Supabase Auth, dan PostgreSQL. Pisahkan antarmuka, logika bisnis, dan akses data per fitur. Gunakan RLS untuk membatasi akses antar-bakery dan fungsi basis data (RPC) untuk perubahan inventori yang harus dicatat bersama.
- Rencana pemeriksaan meliputi Vitest untuk perhitungan, uji integrasi stok dan isolasi data, lint, pemeriksaan tipe, dan build. Periksa perintah aktual setelah proyek tersedia. Build seharusnya dapat berjalan tanpa koneksi basis data saat kompilasi.
- Untuk pengumpulan, panitia meminta satu repositori GitHub publik tim dengan README cara menjalankan proyek. Siapkan contoh konfigurasi tanpa rahasia dan lockfile. Instalasi dependensi dan build harus berhasil. Jangan memanipulasi linter. Saat code freeze berlaku, jangan menambah fitur baru.
- **Perbedaan sumber** — Guidebook halaman cetak 16 menyebut bobot akhir 20% proposal, 40% sistem, dan 40% juri. Technical Meeting slide 11 menyebut 40% mesin dan 60% juri. Cek klarifikasi panitia bila keputusan bergantung pada bobot akhir.
