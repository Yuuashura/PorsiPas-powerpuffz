# PorsiPas

PorsiPas membantu staf bakery mencatat produksi roti, stok bahan, serah terima shift, dan pengolahan roti sisa.

## Menjalankan aplikasi

Siapkan Node.js 24 agar versinya sama dengan CI, serta PostgreSQL lokal. Salin `.env.example` ke `.env` dan sesuaikan `DATABASE_URL` dengan database proyek.

```sh
npm ci
npm run db:setup
npm run dev
```

Buka [PorsiPas di localhost](http://127.0.0.1:5173). Pilih **Buka demo** untuk memakai contoh produk dan bahan, atau **Siapkan bakery** untuk membuat ruang kerja sendiri. Jalankan `npm run db:setup` juga saat memperbarui database dari versi sebelumnya. Setup menambahkan struktur baru dan mempertahankan data historis.

## Mencoba alur produksi

1. Tambahkan jenis roti beserta foto di **Produk**. Daftarkan bahan di **Persediaan** dan catat penerimaan dari gudang pusat dalam gram. Gunakan koreksi jika hitungan fisik bahan berubah.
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

Uji integrasi menggunakan PostgreSQL dan membutuhkan izin untuk membuat skema sementara. Untuk menjalankan hasil build, hentikan server dev yang memakai port sama lalu jalankan `npm start`.

### GitHub Actions

Workflow **PorsiPas CI** berjalan pada pull request ke `main` dan push ke `main`. Workflow juga bisa dijalankan dari tab **Actions** setelah tersedia di branch default. Runner memasang dependensi dari lockfile dengan Node.js 24, menjalankan lint dan tes di PostgreSQL 18 sementara, lalu memeriksa tipe dan menjalankan build Vite. Build yang lulus dapat diunduh sebagai artefak **porsipas-frontend**.

- [Alur pengguna dan proses bisnis](./docs/user-flow.md)
- [Panduan Clean Code](./AGENTS.md)
- [Panduan kerja tim dan AI](./agent.md)
- [Keputusan proyek](./ai-memory.md)
