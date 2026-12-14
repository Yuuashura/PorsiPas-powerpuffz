# Memori proyek PorsiPas

**Terakhir diperbarui 14 Desember 2026** · Tim POWERPUFFZ · Clean Code INFORMIND FEST Vol. II · Subtema EKRAF

## Posisi terakhir

- **Tujuan versi operasional** — Bantu staf bakery mencatat hasil produksi, stok bahan dari gudang pusat, pemakaian bahan harian, serah terima, dan hasil olahan sisa roti. Gunakan [alur bisnis](./docs/user-flow.md) dan [README](./README.md) untuk melanjutkan implementasi.
- **Keputusan terbaru** — Staf mencatat hasil ketika roti selesai dibuat. Dasbor menampilkan foto, nama, jenis, produksi aktual, dan hitungan stok terakhir. Pada ganti shift, sebagian stok boleh masuk olahan dan sisanya diteruskan. Pada closing, semua stok fisik tersisa masuk olahan. Catat hasil roti kering dalam bungkus, termasuk setelah closing.
- **Persediaan** — Penerimaan berasal dari gudang pusat. Kuantitas bahan disimpan dalam gram. Pemakaian aktual disimpan satu kali saat closing dan mengurangi persediaan secara atomik. Koreksi stok mencatat alasan dan saldo sebelum serta sesudah.
- **Cakupan sebelumnya** — Proposal tim mencakup rekomendasi produksi dari riwayat penjualan dan resep. Pengguna mengalihkan versi operasional ke produksi aktual. Resep, harga, penjualan, perkiraan, target produksi, dan biaya limbah keluar dari menu serta API aktif. Proposal dan sumber awal tetap menjadi dokumen tim.
- **Penyimpanan** — Express mengakses PostgreSQL lokal melalui `DATABASE_URL` di `.env`. `production_shifts` menyimpan pergantian shift, `production_entries` menyimpan hasil, `shift_stock_counts` menyimpan hitungan, dan `daily_material_usage` menyimpan penggunaan harian. Data lama dipertahankan. Riwayat roti kering yang dicatat dalam keping ditampilkan terpisah dari hasil bungkus.
- **Desain** — Alur aktif memakai tema biru dan aset foto dari [PorsiPas Biru di FigCraft](<./design/PorsiPas Biru.figcraft>). Dokumen FigCraft adalah referensi visual versi sebelumnya. Menu produksi mengikuti alur operasional terbaru.
- **Pemeriksaan** — Instalasi bersih, lint, pemeriksaan tipe, build, dan enam tes integrasi lulus dengan PostgreSQL 18 sementara. Uji Chrome pada lebar 390 piksel mencakup penerimaan dan koreksi bahan, produksi, ganti shift, closing, hasil bungkus, laporan, unggah foto, serta perbedaan isian kosong dan nol.
- **CI** — [PorsiPas CI](./.github/workflows/ci.yml) menggantikan workflow Webpack. Pipeline berjalan pada PR dan push ke `main`, dengan Node.js 24 dan PostgreSQL 18 sementara. Setelah lint, penyiapan database, tes, dan build lolos, GitHub Actions mengunggah `dist/` sebagai artefak `porsipas-frontend`.
- **Clean Code** — Ikuti [AGENTS.md](./AGENTS.md). Validasi dan simpan transaksi stok di server. Pisahkan pengambilan data, aturan operasional, dan komponen tampilan. Jaga isolasi per bakery dan idempotensi pada pengiriman ulang.
- **Refaktor terbaru** — Halaman operasional berbagi judul, isian angka, kartu produk, dan pola penyimpanan. Hitungan stok serah terima memakai fungsi yang sama di formulir, dasbor, dan laporan. API memisahkan rute shift dan persediaan serta memakai penguncian transaksi per bakery dari lapisan database.

## Acuan

- `Laporan_Mahasiswa_powerpuffz.pdf` adalah proposal resmi tim dengan identitas lengkap. Halaman 2–5 berisi tujuan awal dan rancangan.
- `Laporan_Karya_PorsiPas_POWERPUFFZ (1).docx` merupakan draf pembanding.
- `Guidebook_CleanCode_Updated_v0.2 (1).pdf` dan `Technical Meeting Lomba Clean Code - DevTalks by INFORMIND FEST.pdf` memuat rubrik dan aturan panitia. Guidebook halaman cetak 16 dan Technical Meeting slide 11 memakai susunan bobot akhir yang berbeda. Gunakan klarifikasi panitia jika angka akhir dibutuhkan.
- Rujukan Pages tim tersedia di `.porsipas-local.md` jika berkas lokal tersebut tersedia.
