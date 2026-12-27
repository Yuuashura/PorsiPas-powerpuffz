# Bukti verifikasi

## Lingkungan dan salinan uji

Windows, Node.js 24.15.0, npm 11.12.1, ESLint 10.16.0, TypeScript 5.9.3, React 19.3.1, Express 5.3.0, Chart.js 4.6.4, Vite 8.4.2, PostgreSQL 18.3 dan Chrome 153.0.8010.53.

Salinan awal berasal dari `git clone --no-hardlinks` lokal pada `b7d6d1b`. Salinan verifikasi berasal dari commit yang sama ditambah sumber, tes, berkas baru, dokumentasi, dan bagian memori khusus audit. Tidak ada commit sementara atau perubahan pada index pengguna. Perintah `git add --intent-to-add` hanya berjalan dalam salinan uji untuk memasukkan berkas baru ke pemeriksaan diff. Salinan tidak membawa `.env`, node_modules atau runtime GitHub Modernize dari folder kerja.

PostgreSQL berjalan di klaster sementara tersendiri, pada loopback. Skema baru dengan nama acak dibuat dan dibersihkan per skenario. Gunakan URL basis data uji milik sendiri bila mengulang pemeriksaan. Jangan menjalankan setup pada basis data toko.

| Pemeriksaan | Hasil | Bukti |
|---|---|---|
| npm ci | Lulus, 268 paket diinstal dari lockfile | [Instalasi](evidence/final-ci.txt) |
| npm run lint | Lulus, kode keluar 0 di checkout bersih | [Lint](evidence/final-lint.txt) |
| npm run typecheck | Lulus, kode keluar 0 | [TypeScript](evidence/final-typecheck.txt) |
| npm run db:setup | Lulus di PostgreSQL uji | [Setup](evidence/final-db-setup.txt) |
| npm test | 25 tes lama tetap aktif dan 12 tambahan lulus. Tidak ada tes dilewati. | [Awal](evidence/base-test.txt) · [Akhir](evidence/final-test.txt) |
| npm run build | Lulus, 113 modul diubah oleh Vite. JavaScript utama 122,72 kB gzip dibanding 121,90 kB awal. Grafik tetap dimuat terpisah. | [Build](evidence/final-build.txt) |
| git diff --check | Lulus, kode keluar 0 dengan berkas baru | Periksa salinan yang memuat seluruh patch. |

Log berasal dari satu putaran verifikasi bersih. Waktu tes dan build bisa berubah tiap eksekusi. Peringatan `.env not found` di salinan uji sesuai harapan karena variabel koneksi diberikan lewat proses. Lint di workspace pengguna terpisah dari hasil checkout bersih seperti dijelaskan di [bagian risiko](README.md#10-risiko-tersisa).

## Urutan regresi dan pemeriksaan angka

1. Jalankan 25 tes awal. Tambahkan empat regresi di atas kode lama untuk katalog, rebutan loyang, rollback dan koreksi stok. Seluruh 29 lulus. Sesudah pemisahan produk, rencana, tahap dan mutasi, suite berturut-turut berisi 31, 33, 34 dan 35 tes yang lulus. Dua regresi input akun, riwayat dan transaksi ditambahkan serta dijalankan pada sumber awal sebelum refaktor lanjutan.
2. Masukkan tujuh hari operasional berselang dengan permintaan 71, 74, 77, 80, 83, 86, 89. Salah satu nilai 74 berasal dari 70 terjual dan tambahan 4. WMA 83, SMA 80. Stok habis dengan tambahan tak diketahui ditandai. Periksa dua batch dan alternatif dengan stok bersama. Hasil kombinasi uji memenuhi 19 roti dengan surplus 1.
3. Kirim dua ID berbeda untuk satu loyang terakhir. Satu mendapat 200 dan satu 409. Kirim ulang pemenang lalu ubah isinya. Hasilnya 200 dan 409. Resep yang tidak lengkap, hasil di atas kapasitas dan seluruh gram nol ditolak.
4. Tambahkan constraint sementara pada skema uji agar pembaruan hasil harian gagal sesudah penulisan lot, pemakaian dan tahap. PostgreSQL mengembalikan 23514. Pastikan lot baru, riwayat dan pemotongan stok batal. Ulangi ID sama sesudah constraint dilepas. Uji serupa melindungi Tutup Hari.
5. Pada skenario demo, ubah harga adonan di antara dua tahap. Kueri langsung `bread_lots` menunjukkan Rp333 dan Rp375 per roti. FIFO memilih empat stok awal dan satu roti dari tahap pertama. Koreksi menjadi lima dari tahap kedua, lalu periksa `sale_lot_sources` dan saldo 23. Tutup hari dengan 5 disimpan, 22 diolah, 2 dialihkan, 2 dibuang. Laporan dan basis data mencatat Rp3.584 biaya limbah dan tiga bungkus hasil. Tes terpisah menjaga Rp1.792 serta biaya tidak diketahui ketika harga berubah setelah closing.
6. Verifikasi sesi anonim, data toko kedua, target olahan beda bakery, produk berkode sama, riwayat stok, penutupan bersamaan dan stok pagi berikutnya. Satu tes khusus membandingkan surplus dan pemenuhan terhadap SMA serta produksi terakhir.

## Browser dan antarmuka

Pengujian memakai Playwright Core yang sudah tersedia di komputer dan server Express yang menjalankan hasil build. Skrip otomasi bersifat lokal sementara. Untuk mengulang secara manual, ikuti urutan berikut dengan toko uji baru dan demo terpisah. Log dan gambar berasal dari data simulasi.

| Skenario | Hasil yang diamati |
|---|---|
| [Pendaftaran sampai laporan](evidence/forms.log.txt) | Daftar, login, katalog kosong, oven empat loyang. Tambah tepung Rp12.000/kg lalu terima 5.000 g. Buat roti tawar delapan per loyang dengan 400 g tepung. Uji berkas salah, unggah gambar lalu simpan perubahan tanpa mengganti foto. Nilai gambar tetap sama. |
| Rencana dan tahap | Konfirmasi pagi nol, simpan perkiraan manual 20, pilih tiga loyang dan buka Persediaan. Kembali, pilihan tetap tiga. Simulasikan HTTP 503 pada konfirmasi 24 roti, lalu kirim ulang. ID sama, pemakaian 1.200 g. |
| Penjualan dan laporan | Catat 20 terjual melalui UI, simpan empat, cek 3.800 g bahan. Buka laporan dan periksa grafik. Hari berikutnya konfirmasi empat, arahkan ke olahan dan catat dua porsi. Periksa laporan kembali. |
| [Perubahan stok dari tab lain](evidence/stock.log.txt) | A mengisi koreksi 600 g. B menambah 100 g sehingga saldo 20.100 g. A menerima 409 lalu memuat ulang tanpa kehilangan 600 g. Tambahkan 1 g dari B setelah A menyetujui kekurangan. Persetujuan dibatalkan. Pilih alternatif. Koreksi ke 500 g saat tahap memerlukan 600 g. Tampil kurang 100 g dan konfirmasi nonaktif. |
| [Tutup Hari dua tab](evidence/tabs.log.txt) | Tambah produk Pisang di B dan konfirmasi pagi. A mendapat 400 saat katalog berubah. Kegagalan muat ulang 503 tetap menyimpan isian. Saat berhasil, alokasi awal Pisang nol. Setelah dilengkapi, laporan menunjukkan 13 disimpan dan satu diolah. Besok stok pembuka 3, 8, 2. |
| [Stok kosong dan usang](evidence/empty.log.txt) | Periksa syarat pagi, tautan tujuan yang belum ada, perubahan penjualan, stok habis, muat ulang, dan closing tanpa olahan. |
| [Shift](evidence/shift.log.txt) | Skema shift terpisah. Hitung 15, olah 5, teruskan 10 ke shift kedua. Saat closing seluruh sisa 4 diolah. Dua antrean dan pemakaian 300 g tercatat. Tes API juga mencatat hasil bungkus belakangan. |
| Pengambilan lot | [Awal](evidence/reads-base.log.txt) dan [akhir](evidence/reads.log.txt) menunjukkan GET sumber lot sebelum konfirmasi pagi turun 1 → 0, sedangkan sesudah konfirmasi tetap satu. Grafik perkiraan tidak meluap pada lima lebar. |

### Pemeriksaan Antislop During pada bagian yang berubah

| Aturan | Hasil dan bukti |
|---|---|
| R-02, R-15, R-16 | PASS. Label tindakan menyebut objek dan tujuan, misalnya Simpan draf, Simpan koreksi dan Konfirmasi 24 roti. |
| R-03 | PASS. Periksa 320, 360, 390, 768 dan 1366 px. Tidak ada luapan halaman pada alur uji. Di 320 px, sel kebutuhan dan stok sama-sama selebar 122 px dengan scrollWidth 122 px. Grafik tetap di dalam kontainer ketika layar menyempit. |
| R-25 | PASS untuk sampel warna. Teks utama #201d17 pada #fffdf7 memiliki kontras 16,52 banding 1. Teks sekunder #595449 mencapai 7,40 dan fokus #765023 mencapai 7,02. |
| R-26, R-27, R-32, R-39 | PASS. Label isian diperiksa lewat DOM, Tab mencapai fokus yang terlihat pada input atau pembungkus gram, Enter mengirim penerimaan, Escape membatalkan modal, dropdown jenis dan tujuan dapat diubah, kegagalan 503 dapat dicoba lagi. |
| R-31, R-33 | PASS pada sumber akhir. CSS membatasi kanvas dan memakai pola dua kolom di layar sempit agar satuan terbaca. Komponen tabel berisi label per nilai. Tidak ada skrip penambal UI di proyek atau proses build. |
| R-35, R-36, R-38 | PASS. Uji Chrome memakai data terpisah. Halaman, kartu dan modal diperiksa bersama preferensi pengurangan gerak. Laporan membedakan angka uji dan dampak nyata. |

Gambar pada lebar 320 px tersedia untuk [produk](evidence/product-320.png), [bahan](evidence/inventory-320.png), [rencana](evidence/plan-320.png), [tahap](evidence/stage-320.png), [Tutup Hari](evidence/open-320.png) dan [laporan](evidence/report-320.png).
