# Memori proyek PorsiPas

**Terakhir diperbarui 25 Desember 2026** · Tim POWERPUFFZ · Clean Code INFORMIND FEST Vol. II · Subtema EKRAF

## Posisi terakhir

- **Demo lomba dan akun baru** — Gunakan alur lengkap proposal dan desain Figma revisi. Setelah daftar, pengguna masuk dengan email yang sudah terisi. Setup kapasitas oven, harga, produk, resep, dan stok sebelum merencanakan produksi. Tombol Buka demo memilih Toko Roti Hangat, dengan data terpisah dan seed yang aman dijalankan ulang. Lihat [README](./README.md) dan [rencana yang disetujui](https://chatgpt.com/space/page_2395fde8526c8191818fea94a805c5b8).
- **Perkiraan dan rencana** — Gunakan tujuh catatan operasional terbaru per produk, dengan bobot WMA 1–7. SMA memakai catatan yang sama. Permintaan harian menjumlahkan penjualan aktual dan permintaan tambahan yang diketahui. Penanda stok habis tetap terlihat ketika tambahan tidak diketahui. Jika riwayat kurang, gunakan perkiraan manual. Rencana menyajikan pembulatan batch, kebutuhan bahan gabungan, alternatif yang mendahulukan pemenuhan, serta draf dengan peringatan.
- **Produksi dan penjualan** — Konfirmasi stok layak jual setiap pagi. Simpan produksi bertahap, pemakaian bahan aktual, dan harga bahan saat konfirmasi dalam satu transaksi. Penjualan memakai FIFO dengan koreksi asal yang mempertahankan total. Saat tutup hari, akhiri rencana dan rekap penggunaan bahan. Besok dihitung ulang dari hasil konfirmasi stok.
- **Pemilahan dan olahan** — Pilah sisa menjadi simpan, olah, alihkan, atau buang. Simpan biaya bahan lot yang dibuang. Hasil olahan baru menambah stok saat dikonfirmasi dalam satuan produk. Penjualan dan pengeluaran lain mengurangi saldo. Riwayat keping dan bungkus lama memakai satuan asal masing-masing.
- **Ruang kerja shift** — Bakery lama mencatat produksi aktual, penerimaan dari gudang, ganti shift, pemakaian bahan saat closing, dan hasil roti kering dalam bungkus. Alur ini mengacu pada [alur bisnis shift](./docs/user-flow.md) dan [desain biru FigCraft](<./design/PorsiPas Biru.figcraft>).
- **Penyimpanan** — Express mengakses PostgreSQL lokal melalui `DATABASE_URL` di `.env`. Server memilih alur dari `bakeries.operation_mode`. Kode perencanaan berada di `server/planning-flow` dan `src/features/planning-flow`. Persediaan, profil, autentikasi, dan komponen yang berlaku lintas mode dipakai bersama.
- **Pemeriksaan** — Instalasi bersih, lint, pemeriksaan tipe, build, dan 11 tes lulus dengan PostgreSQL 18. Uji simulasi membandingkan WMA, SMA, dan produksi terakhir dengan mengukur surplus dan tingkat pemenuhan secara terpisah. Uji browser mencakup pendaftaran, penolakan kata sandi salah, setup oven, stok pagi, WMA/SMA, draf yang tetap terpilih setelah membuka persediaan, produksi, penjualan, dialog closing dengan keyboard, hasil dua satuan olahan, dan laporan. Closing dan laporan juga diuji pada viewport 390 piksel.
- **CI** — [PorsiPas CI](./.github/workflows/ci.yml) menggantikan workflow Webpack. Pipeline berjalan pada PR dan push ke `main`, dengan Node.js 24 dan PostgreSQL 18 sementara. Setelah lint, penyiapan database, tes, dan build lolos, GitHub Actions mengunggah `dist/` sebagai artefak `porsipas-frontend`.
- **Clean Code** — Ikuti [AGENTS.md](./AGENTS.md). Validasi dan simpan transaksi stok di server. Pisahkan pengambilan data, aturan operasional, dan komponen tampilan. Jaga isolasi per bakery dan idempotensi pada pengiriman ulang.
- **Refaktor terbaru** — Halaman operasional berbagi judul, isian angka, kartu produk, dan pola penyimpanan. Hitungan stok serah terima memakai fungsi yang sama di formulir, dasbor, dan laporan. API memisahkan rute shift dan persediaan serta memakai penguncian transaksi per bakery dari lapisan database.

## Acuan

- `Laporan_Mahasiswa_powerpuffz.pdf` adalah proposal resmi tim dengan identitas lengkap. Halaman 2–5 berisi tujuan awal dan rancangan.
- `Laporan_Karya_PorsiPas_POWERPUFFZ (1).docx` merupakan draf pembanding.
- `Guidebook_CleanCode_Updated_v0.2 (1).pdf` dan `Technical Meeting Lomba Clean Code - DevTalks by INFORMIND FEST.pdf` memuat rubrik dan aturan panitia. Guidebook halaman cetak 16 dan Technical Meeting slide 11 memakai susunan bobot akhir yang berbeda. Gunakan klarifikasi panitia jika angka akhir dibutuhkan.
- Rujukan Pages tim tersedia di `.porsipas-local.md` jika berkas lokal tersebut tersedia.
