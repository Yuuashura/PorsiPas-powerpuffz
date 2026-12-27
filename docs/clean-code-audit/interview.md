# Bedah kode untuk tiga anggota POWERPUFFZ

## Naskah dua menit

### Anggota 1 · Dari resep ke rencana · 0–40 detik

“Contohnya toko menjual roti tawar. Satu loyang menghasilkan delapan roti dan memakai 400 gram tepung seharga Rp12.000 per kilogram. Saat kami isi resep, estimasinya Rp4.800 per loyang atau Rp600 per roti. Harga ini membantu staf mengisi biaya stok awal.

Hari pertama belum ada tujuh catatan operasional. Staf memperkirakan permintaan 20 roti dan mengonfirmasi stok pagi nol. Di Rencana, dua loyang menghasilkan 16, kurang empat. Tiga menghasilkan 24, surplus empat. Kami pilih tiga. Fungsi `summarizePlan` memeriksa total pemakaian oven dan bahan semua produk. Menyimpan draf belum mengurangi stok.”

Tunjukkan [form produk](../../src/features/planning-flow/catalog/product-page.tsx), [aturan rencana](../../shared/planning.ts) dan [draf yang dikirim](../../src/features/planning-flow/planning/plan-draft.ts).

### Anggota 2 · Dari formulir ke PostgreSQL · 40–80 detik

“Staf mencatat tiga loyang, 24 roti jadi, dan 1.200 gram tepung aktual. `assessStage` membedakan kolom kosong dan angka nol. React hanya mengirim data tahap yang lengkap. Express memeriksa tipe dan sesi. Di dalam transaksi, server mengunci hari serta memeriksa lagi sisa loyang, resep, stok, dan harga milik bakery ini.

Biayanya Rp14.400. Tepung turun dari 5.000 ke 3.800 gram. Lot 24 roti, pemakaian, harga saat itu, dan hasil harian tersimpan bersama. Kalau penulisan terakhir gagal, semua dibatalkan. Bila respons hilang, formulir menggunakan identitas tahap yang sama agar pengiriman ulang tidak menambah stok lagi.”

Tunjukkan [draf produksi](../../src/features/planning-flow/production/stage-draft.ts), [validasi bahan](../../shared/production.ts) dan [transaksi](../../server/planning-flow/production-stages.ts).

### Anggota 3 · Dari stok ke laporan · 80–120 detik

“Dari 24 roti tadi, 20 terjual. Penjualan memakai lot tertua lebih dulu. Kami menghitung empat roti di rak, cocok dengan sisa tercatat. Di Tutup Hari kami simpan keempatnya. Server memastikan total pemilahan cocok dengan stok terbaru sebelum mencatat hasilnya. Laporan menampilkan 24 dibuat, 20 terjual, empat disimpan, dan 1.200 gram tepung terpakai.

Besoknya empat roti ini harus diperiksa lagi. Dalam simulasi kami, semuanya kemudian masuk olahan dan menghasilkan dua porsi. Jumlah roti sumber tetap empat. Kami juga menguji dua staf yang berebut loyang terakhir dan memastikan hanya satu tahap yang tercatat.”

Tunjukkan [FIFO](../../shared/bread-stock.ts), [Tutup Hari](../../server/planning-flow/closing.ts), [laporan](../../server/planning-flow/reports.ts) dan [tes transaksi](../../tests/operations.test.ts).

## Pertanyaan teknis yang mungkin diajukan

| Pertanyaan | Jawaban singkat |
|---|---|
| Kenapa WMA dan SMA bisa berbeda? | Untuk 71, 74, 77, 80, 83, 86, 89, SMA menghasilkan 80. WMA memakai bobot 1 sampai 7 dari paling lama ke terbaru, sehingga 2.324 dibagi 28 menghasilkan 83. Keduanya memakai tujuh catatan yang sama. |
| Kalau toko tutup atau jumlah permintaan tambahan tidak diketahui? | Riwayat memilih tanggal operasional produk yang memenuhi syarat. Tambahan yang diketahui dijumlahkan dengan penjualan. Saat stok habis dan tambahan tidak diketahui, angka penjualan ditandai sebagai batas bawah. Nol eksplisit tetap berbeda dari kosong. |
| Bagaimana memilih alternatif saat dua produk memakai bahan sama? | Cari kombinasi yang memenuhi permintaan paling banyak. Jika seri, utamakan surplus lebih kecil. Kurangi stok setiap kali menelusuri pilihan. Bila batas pencarian 50.000 kunjungan tercapai, UI menyebut hasil terbaik yang ditemukan. |
| Apakah draf dengan kekurangan bahan bisa diproduksi? | Draf bisa disimpan setelah staf mengakui kekurangan. Kapasitas oven tetap mengikat. Pada konfirmasi, server memeriksa pemakaian aktual terhadap bahan yang tersedia. |
| Bagaimana kalau staf mengedit gram lalu mengganti jumlah loyang? | Nilai gram yang diedit tetap dipakai. Bahan lain mengikuti resep dikali loyang. Tahap baru dimulai sesudah respons berhasil. |
| Mengapa tidak semua aturan hanya di React? | Data bisa berubah di tab lain. Aturan bersama memberi umpan balik cepat, sedangkan izin, status hari, stok dan penulisan tetap berada di dalam batas transaksi server. |
| Bagaimana menangani tab lain yang mengubah stok? | Koreksi mengirim saldo yang dilihat lewat `expectedGrams`. Jika beda, API memberi 409. Staf memuat ulang dan meninjau angka fisik. Penerimaan merupakan penambahan ke saldo terkini. |
| Apakah harga sekarang mengubah limbah bulan lalu? | Tahap menyimpan harga dan biaya lot saat produksi. Tutup Hari menyimpan biaya limbah, termasuk nilai kosong jika biaya tidak diketahui. Laporan membaca hasil tersebut. |
| Kenapa masih ada fungsi 45 baris? | Penelusuran alternatif menyimpan batas pencarian, stok, dan hasil terbaik dalam satu lingkup. Memisahkan rekursi akan menambah parameter yang harus disinkronkan. Uji kombinasi dan kasus seri lebih melindungi perilakunya. |
| Apa beda mode shift dan perencanaan? | Shift meneruskan sebagian sisa saat serah terima dan memotong pemakaian bahan sekali pada closing. Mode perencanaan memotong bahan setiap tahap. Hasil olahan dicatat terpisah sesuai satuannya. |
| Bagaimana membuktikan rollback? | Di skema uji, tambahkan constraint yang menolak pembaruan hasil terakhir. Periksa stok, lot dan riwayat tetap sama. Lepas constraint lalu kirim ulang ID tersebut. |
| Apakah sistem ini pasti menurunkan surplus? | Simulasi menguji pemenuhan dan surplus terhadap SMA dan produksi terakhir. Pengaruh di toko memerlukan data operasional nyata dan pengamatan selama periode yang sebanding. |
| Apa bukti kualitas kode? | Buka tabel sebelum dan sesudah, telusuri satu fungsi ke tesnya, lalu tunjukkan hasil checkout bersih. Angka penilaian internal tidak menggantikan rapor panitia. |
