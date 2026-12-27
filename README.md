# PorsiPas

PorsiPas membantu bakery merencanakan produksi berdasarkan permintaan, memantau bahan baku, dan memanfaatkan surplus roti. Frontend memakai React, TypeScript, Tailwind CSS, dan Vite. Express melayani API dengan PostgreSQL lokal.

## Menjalankan aplikasi

Siapkan Node.js 24 agar versinya sama dengan CI, serta PostgreSQL lokal. Salin `.env.example` ke `.env` dan sesuaikan `DATABASE_URL` dengan database proyek.

```sh
npm ci
npm run db:setup
npm run dev
```

Buka [PorsiPas di localhost](http://127.0.0.1:5173). Pilih **Buka demo** untuk masuk ke Toko Roti Hangat dengan bahan, produk, stok awal, dan riwayat contoh. Pilih **Siapkan bakery** lalu masuk dengan akun baru untuk menyiapkan toko dengan katalog kosong. Jalankan `npm run db:setup` saat memperbarui database. Setup menambahkan struktur baru dan mempertahankan transaksi yang sudah tersimpan, termasuk data demo yang telah diubah.

## Mencoba alur perencanaan

1. Isi kapasitas oven di **Pengaturan & oven**. Daftarkan bahan, stok dalam gram, dan harga per kg di **Persediaan bahan**. Gunakan **Catat bahan masuk** untuk menambah stok, misalnya 5.000 g tepung yang dibeli di pasar. Tulis asal pembelian jika perlu. Tambahkan roti, foto, hasil per loyang, dan resep di **Produk & resep**.
2. Konfirmasi roti layak jual di **Periksa stok**. Di **Perkiraan**, masukkan riwayat awal atau isi perkiraan manual jika belum ada tujuh hari operasional. Contoh Unyil Cokelat memakai penjualan 71, 74, 77, 80, 83, 86, dan 89. WMA menghasilkan 83 roti dan SMA 80 roti.
3. Di **Rencana produksi**, bandingkan dua pilihan batch jika jumlah kebutuhan berada di antara ukuran loyang. Saat bahan kurang, tinjau alternatif atau simpan draf dengan peringatan. Di **Produksi**, konfirmasi hasil dan gram aktual per tahap. Stok bahan, roti siap jual, dan biaya bahan diperbarui bersama.
4. Catat penjualan dan permintaan yang tidak terpenuhi jika diketahui. Staf dapat mengoreksi asal lot penjualan. Di **Tutup hari**, cocokkan alokasi simpan, olah, alihkan, dan buang dengan sisa tiap produk. Biaya limbah mengikuti biaya bahan yang tercatat untuk lot yang dibuang.
5. Jika akan mengolah sisa, buat produk berjenis **Olahan** dan pilih satuannya di **Produk & resep**. Saat tutup hari, pilih produk tujuan untuk sisa yang masuk **Olah**. Konfirmasi hasil di **Olahan sisa** setelah pengolahan selesai dan catat penjualan atau pengeluaran lain. Di **Laporan harian**, periksa produksi, pemakaian bahan, pemilahan, hasil olahan, dan stok keluar.

Petunjuk per langkah tersedia melalui **Buka panduan** di Dasbor.

### Ruang kerja shift yang sudah ada

Akun lama tetap membuka alur shift berdasarkan mode yang disimpan oleh server.

1. Tambahkan jenis roti beserta foto di **Produk**. Daftarkan bahan di **Persediaan** dan catat bahan masuk dalam gram. Gunakan koreksi jika hitungan fisik bahan berubah.
2. Buka **Produksi** dan pilih **Mulai hari produksi**. Setiap kali pembuatan selesai, catat jenis dan jumlah roti yang jadi. Dasbor menampilkan hasil per jenis.
3. Saat **Ganti shift**, isi stok fisik semua jenis. Pilih jumlah yang akan diolah. Stok yang tersisa diteruskan ke shift berikutnya.
4. Saat **Tutup hari**, hitung stok lagi dan isi pemakaian aktual setiap bahan, termasuk nol jika tidak dipakai. Seluruh sisa masuk antrean pengolahan. Saldo bahan berkurang saat closing tersimpan.
5. Isi jumlah **bungkus** di **Roti kering** saat pengolahan selesai. Hasil tetap terhubung ke shift asal meski dikonfirmasi setelah closing. Lihat rekap produksi, stok, bahan, dan hasil olahan di **Laporan**.

## Pemeriksaan

```sh
npm run lint
npm run typecheck
npm test
npm run build
```

Tes memakai `node:test`. Uji integrasi menggunakan PostgreSQL dan membutuhkan izin untuk membuat skema sementara. Untuk menjalankan hasil build, hentikan server dev yang memakai port sama lalu jalankan `npm start`.

### GitHub Actions

Workflow **PorsiPas CI** berjalan pada pull request ke `main` dan push ke `main`. Workflow juga bisa dijalankan dari tab **Actions** setelah tersedia di branch default. Runner memasang dependensi dari lockfile dengan Node.js 24, menjalankan lint dan tes di PostgreSQL 18 sementara, lalu memeriksa tipe dan menjalankan build Vite. Build yang lulus dapat diunduh sebagai artefak **porsipas-frontend**.

- [Alur pengguna dan proses bisnis](./docs/user-flow.md)
- [Desain demo di Figma](https://www.figma.com/design/Ypqp9EAvjSqvdS4Bydg4Ns/PorsiPas-%C2%B7-Desain-Lengkap--Gaya-Tuku---Revisi-?node-id=0-1&p=f)
- [Panduan Clean Code](./AGENTS.md)
- [Panduan kerja tim dan AI](./agent.md)
- [Keputusan proyek](./ai-memory.md)
- PorsiPas membangun notifikasi dengan React dan CSS proyek. [Referensi tampilan Alert Toast oleh LaviKatiyar](https://21st.dev/@lavikatiyar/components/alert-toast)
