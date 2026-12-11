# PorsiPas

PorsiPas adalah rancangan aplikasi web tim POWERPUFFZ untuk membantu UMKM bakery menentukan jumlah produksi harian. Tujuannya adalah mengurangi surplus tanpa menurunkan pemenuhan permintaan.

## Menjalankan PorsiPas

Versi ini mencakup dasbor produksi, tutup hari, dan konfirmasi hasil roti kering. Antarmuka mengikuti desain biru FigCraft. Data dibaca dan disimpan di PostgreSQL melalui API Express.

Siapkan Node.js 22.12 atau lebih baru serta satu database PostgreSQL yang dapat diakses dari mesin lokal. Isi `DATABASE_URL` pada `.env` dengan koneksi database proyek. Contohnya tersedia di `.env.example`.

```sh
npm ci
npm run db:setup
npm run dev
```

Buka [PorsiPas di localhost](http://127.0.0.1:5173). Perintah `db:setup` menyiapkan tabel dan data contoh. Menjalankan perintah itu lagi mempertahankan hasil olahan yang sudah dikonfirmasi.

Pada demo, dasbor menampilkan rencana 204 roti dari empat produk. Buka **Tutup hari** untuk membagi 4 Unyil Cokelat dan 10 Unyil Keju ke pilihan **Simpan**, **Olah**, **Alihkan**, dan **Dibuang**. Misalnya, simpan 1 dan olah 2 Unyil Cokelat, lalu buang 1. Simpan 2 dan olah 8 Unyil Keju. Satu roti yang dibuang menampilkan biaya bahan Rp2.000.

**Simpan dan buka pengolahan** membawa 10 roti dari kolom **Olah** ke **Roti kering**. Masukkan hasil aktual dalam keping, lalu konfirmasi. Hasil muncul di dasbor dan tersimpan saat halaman dimuat ulang. Data stok pagi, produksi aktual, penjualan, dan biaya bahan per roti berasal dari data simulasi di `db/demo.sql`. Jalankan kembali `npm run db:setup` untuk menambahkan struktur tutup hari pada database lokal yang sudah ada.

## Pemeriksaan

```sh
npm run lint
npm run test
npm run build
npm start
```

Uji integrasi memerlukan PostgreSQL serta izin membuat skema sementara pada database proyek. Uji memeriksa validasi pemilahan, pembatalan transaksi saat batch gagal dibuat, pemisahan data bakery, serta pengiriman ulang tutup hari dan konfirmasi hasil. Untuk memakai hasil build, hentikan server dev sebelum menjalankan `npm start` di port yang sama.

## Dokumen proyek

| Dokumen | Isi |
|---|---|
| [Alur pengguna dan proses bisnis](./docs/user-flow.md) | Alur dari stok pagi hingga penutupan toko, termasuk cabang keputusan dan contoh perubahan stok. |
| [AGENTS.md](./AGENTS.md) | Prioritas Clean Code, rubrik audit, dan pemeriksaan kualitas. |
| [Panduan kerja tim dan AI](./agent.md) | Cara menggunakan acuan dan menjaga konteks antar sesi. |
| [Memori proyek](./ai-memory.md) | Keputusan produk, status, contoh perhitungan, dan hal yang masih perlu diputuskan. |

Proposal asli, draf, dan materi panitia disimpan secara lokal. Tim yang memiliki salinannya dapat mencocokkan rujukan dokumen dengan nama berkas yang disebutkan di panduan. Rujukan ke Pages internal disimpan secara lokal di `.porsipas-local.md`.
