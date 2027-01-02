# PorsiPas

[![PorsiPas CI](https://github.com/Yuuashura/PorsiPas-powerpuffz/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/Yuuashura/PorsiPas-powerpuffz/actions/workflows/ci.yml)
[![Lisensi MIT](https://img.shields.io/badge/lisensi-MIT-195d42.svg)](./LICENSE)

PorsiPas membantu toko roti yang memanggang sendiri menentukan berapa loyang yang dibuat hari ini. Aplikasi menghitung perkiraan permintaan dari tujuh hari operasional terakhir, mencocokkannya dengan stok, oven, dan bahan, lalu mencatat hasil produksi, penjualan, dan sisa roti. Tujuannya mengurangi roti yang terbuang tanpa membuat pembeli kehabisan.

Karya tim POWERPUFFZ untuk lomba Clean Code INFORMIND FEST Vol. II, subtema EKRAF.

![Dasbor hari ini dengan langkah berikutnya dan daftar roti yang akan dibuat](docs/gambar/dasbor.webp)

[Fitur](#fitur) · [Teknologi](#teknologi) · [Memasang](#memasang-dan-menjalankan) · [Coba alurnya](#coba-alurnya-dalam-10-menit) · [Struktur kode](#struktur-kode) · [Pemeriksaan](#pemeriksaan-kode) · [Dokumen lain](#dokumen-lain)

## Fitur

- **Stok pagi.** Roti simpanan diperiksa sebelum dijual. Hitungan yang salah bisa dibetulkan per roti sampai hari ditutup, beserta stok, limbah, dan biayanya.
- **Perkiraan permintaan.** Rata-rata tertimbang (WMA) memberi bobot lebih besar pada hari terbaru, dengan rata-rata biasa (SMA) sebagai pembanding. Hitungannya ditulis lengkap, dan halaman ini menunjukkan rata-rata meleset (MAE) keduanya di toko itu sendiri. Selama catatan belum tujuh hari, perkiraan diisi sendiri.
- **Rencana produksi.** Rekomendasi loyang dihitung dari perkiraan, stok siap jual, isi per loyang, kapasitas oven, dan bahan yang ada. Kalau kebutuhan tidak pas satu loyang, kedua pilihan ditampilkan beserta kekurangan atau surplusnya. Jumlahnya tetap bisa diubah.
- **Material Planner.** Kebutuhan bahan dari semua resep di rencana dijumlahkan, lalu dibandingkan dengan stok. Saat bahan atau oven kurang, aplikasi menawarkan rencana lain yang tetap mendahulukan permintaan. Menyimpan rencana belum mengurangi stok bahan.
- **Produksi bertahap.** Setiap tahap mencatat roti yang jadi dan bahan yang benar-benar terpakai. Stok bahan, roti siap jual, dan biaya berubah bersama atau batal bersama.
- **Penjualan.** Roti terlama keluar lebih dulu. Asal roti bisa dikoreksi, dan permintaan yang tidak terlayani saat stok habis bisa dicatat.
- **Tutup hari.** Sisa roti dibagi menjadi simpan, olah, alihkan, dan buang. Hari baru bisa ditutup setelah jumlahnya cocok untuk setiap produk.
- **Laporan & Waste Analysis.** Rencana dibanding hasil, bahan terpakai, ke mana sisa setiap roti pergi, biaya yang terbuang, dan perkembangan tujuh hari terakhir. Surplus tidak otomatis dihitung sebagai limbah. Sisa yang turun baru dihitung sebagai kemajuan kalau permintaan tetap terpenuhi dan roti yang dibuang tidak bertambah.
- **Akun toko.** Daftar dengan kode email, lupa kata sandi, ganti email dengan dua kode, dan riwayat perubahan yang bisa disaring per tanggal.
- **Pengelola.** Superadmin mengatur akun, kontak di beranda, pendaftaran, dan pengumuman untuk semua toko. Halamannya tidak menampilkan data operasional toko.
- **Panduan.** Setiap halaman dan isian dijelaskan di dalam aplikasi dan bisa dicari.
- **Beranda.** Toko 3D bisa diputar dan dibuka atapnya untuk mengenal enam area kerja. Angka contohnya dihitung dengan aturan yang sama seperti di aplikasi. Modelnya baru dimuat setelah **Jelajahi toko 3D** ditekan.

| Rencana produksi | Laporan & Waste Analysis |
|---|---|
| ![Dua pilihan jumlah loyang untuk Roti Cokelat](docs/gambar/rencana.webp) | ![Waste Analysis dengan jumlah sisa setiap roti yang disimpan, diolah, dialihkan, dan dibuang](docs/gambar/laporan.webp) |

![Dasbor, rencana produksi, dan tutup hari di layar ponsel](docs/gambar/ponsel.webp)

Siklus operasional harian di proposal berjalan di halaman berikut.

| Di proposal | Di aplikasi |
|---|---|
| 1. Setup bakery | Pengaturan & oven, Persediaan bahan, Produk & resep |
| 2. Estimasi permintaan | Perkiraan permintaan |
| 3. Rencana produksi | Rencana produksi |
| 4. Kebutuhan bahan | Bagian Material Planner di Rencana produksi |
| 5. Produksi selesai | Produksi hari ini |
| 6. Penjualan harian | Catat penjualan |
| 7. Evaluasi waste | Tutup hari, lalu Laporan & Waste Analysis |

## Teknologi

| Bagian | Yang dipakai |
|---|---|
| Tampilan | React 19, TypeScript, React Router 7, Tailwind CSS 4, Chart.js 4, Three.js 0.188, Vite 8 |
| Server | Node.js 24, Express 5, Nodemailer |
| Data | PostgreSQL 18 lewat `pg` |
| Pemeriksaan | ESLint 10, TypeScript, `node:test`, GitHub Actions |

Proposal awal menyebut Supabase Auth dan RPC, TanStack Query, Vitest, serta Prettier. Versi ini memakai sesi di Express, transaksi PostgreSQL, satu hook `useApiData`, dan `node:test`, jadi aplikasi bisa dijalankan tanpa akun layanan apa pun. [Supabase tetap bisa dipakai](./docs/konfigurasi.md#memakai-supabase) sebagai PostgreSQL biasa.

## Memasang dan menjalankan

Langkah 1 sampai 4 cukup dikerjakan sekali. Setelah itu tinggal `npm run dev`.

### 1. Siapkan alatnya

- [Git](https://git-scm.com/downloads)
- [Node.js 24](https://nodejs.org/en/download). Versi terendah yang diterima 22.15. Periksa dengan `node --version`.
- [PostgreSQL 18](https://www.postgresql.org/download/). Saat memasang di Windows, catat kata sandi untuk pengguna `postgres`.

### 2. Ambil kode dan pasang dependensi

```sh
git clone https://github.com/Yuuashura/PorsiPas-powerpuffz.git
cd PorsiPas-powerpuffz
npm ci
```

### 3. Buat database kosong

Pilih satu cara. Tabelnya dibuat sendiri oleh aplikasi.

**Windows (PowerShell)**

```powershell
& "C:\Program Files\PostgreSQL\18\bin\createdb.exe" -h 127.0.0.1 -U postgres porsipas
```

**macOS (Homebrew)**

```sh
brew install postgresql@18
brew services start postgresql@18
"$(brew --prefix postgresql@18)/bin/createdb" porsipas
```

**Linux (Debian atau Ubuntu)**

```sh
sudo -u postgres createuser --pwprompt porsipas
sudo -u postgres createdb --owner porsipas porsipas
```

**Docker, tanpa memasang PostgreSQL**

```sh
docker run --name porsipas-db -e POSTGRES_PASSWORD=porsipas -e POSTGRES_DB=porsipas -p 127.0.0.1:5432:5432 -d postgres:18
```

### 4. Isi `.env`

```sh
cp .env.example .env
```

Buka `.env`, lalu sesuaikan `DATABASE_URL` dengan cara yang dipakai di langkah 3.

| Database dibuat dengan | `DATABASE_URL` |
|---|---|
| Windows atau Docker | `postgresql://postgres:KATA_SANDI@127.0.0.1:5432/porsipas` |
| macOS dengan Homebrew | `postgresql://NAMA_PENGGUNA_MAC@127.0.0.1:5432/porsipas` |
| Linux | `postgresql://porsipas:KATA_SANDI@127.0.0.1:5432/porsipas` |

Karakter khusus di kata sandi ditulis dalam bentuk URL, misalnya `@` menjadi `%40`. Isi juga `SUPERADMIN_EMAIL` dan `SUPERADMIN_PASSWORD` kalau ingin mencoba halaman superadmin. Penjelasan setiap variabel ada di [konfigurasi](./docs/konfigurasi.md).

### 5. Jalankan

```sh
npm run dev
```

Terminal menulis `PorsiPas siap di http://127.0.0.1:5173`, lalu `Database kosong. 30 tabel PorsiPas dibuat.` Buka <http://127.0.0.1:5173>.

### 6. Daftarkan toko pertama

1. Pilih **Daftar**, lalu isi email, username, dan kata sandi. Emailnya boleh alamat contoh seperti `toko@contoh.com`.
2. Selama Gmail belum diatur, kode 6 angka muncul di **terminal**, bukan di email. Salin kodenya ke halaman.
3. Dasbor terbuka dan memandu penyiapan toko.

### Kalau ada masalah

| Yang muncul | Penyebab dan perbaikannya |
|---|---|
| `Isi DATABASE_URL di .env` | Berkas `.env` belum ada atau masih kosong. Ulangi langkah 4. |
| `PostgreSQL belum berjalan di alamat DATABASE_URL.` | Nyalakan layanan PostgreSQL dan periksa portnya. Aplikasi mencoba lagi setiap 5 detik. |
| `Nama pengguna atau kata sandi di DATABASE_URL salah.` | Perbaiki `.env`, lalu jalankan ulang `npm run dev`. |
| `Database di DATABASE_URL belum ada.` | Ulangi langkah 3, atau samakan nama databasenya. |
| `Database ini berisi tabel lain, bukan PorsiPas.` | `DATABASE_URL` menunjuk ke proyek lain. Pakai database kosong. |
| `EADDRINUSE ... 5173` | Port sedang dipakai. Hentikan program itu atau ubah `PORT` di `.env`. |
| `npm.ps1 cannot be loaded` di PowerShell | Jalankan `npm.cmd ci` dan `npm.cmd run dev`, atau pakai Command Prompt. |

### Menjalankan versi build

```sh
npm run build
npm start
```

`npm start` menyajikan hasil build dan API di alamat yang sama. Hentikan `npm run dev` lebih dulu karena portnya sama. Baca [daftar sebelum dibuka untuk umum](./docs/konfigurasi.md#sebelum-dibuka-untuk-umum) kalau aplikasi akan dipasang di server.

## Coba alurnya dalam 10 menit

Isi angka di kolom tengah, lalu cocokkan dengan kolom kanan.

| Halaman | Isi | Hasil |
|---|---|---|
| **Pengaturan & oven** | Kapasitas oven 12 loyang | |
| **Persediaan bahan** | Tepung 20.000 g seharga Rp12.000/kg, gula 5.000 g seharga Rp16.000/kg, cokelat 1.500 g seharga Rp90.000/kg | |
| **Produk & resep** | Roti Cokelat, 12 roti per loyang, resep 400 g tepung + 120 g cokelat + 60 g gula, stok awal 5. Tambahkan juga Puding Roti berjenis **Olahan** dengan satuan bungkus | |
| **Periksa stok pagi** | 4 roti layak jual | Stok siap jual 4 |
| **Perkiraan permintaan** | Riwayat tujuh hari, dari kemarin ke belakang: 89, 86, 83, 80, 77, 74, 71. Tanggalnya terisi sendiri | WMA 83, SMA 80 |
| **Rencana produksi** | 7 loyang, sudah terpilih lebih dulu | Perlu 79 roti. 6 loyang kurang 7, 7 loyang surplus 5 |
| **Produksi hari ini** | 7 loyang, jadi 82 roti | Bahan berkurang, stok siap jual 86 |
| **Catat penjualan** | 76 roti | Sisa 10 |
| **Tutup hari** | Simpan 4, olah 3 menjadi Puding Roti, alihkan 1, buang 2 | Biaya terbuang Rp2.828 |
| **Olahan sisa** | 3 roti menjadi 2 bungkus | Stok olahan 2 bungkus |
| **Laporan & Waste Analysis** | | Rencana 84, stok pagi 4, jadi 82, terjual 76, sisa 10. Terpenuhi 100%, dibuang 2 |

Asal setiap angka dijelaskan di [cara menghitung](./docs/perhitungan.md). Petunjuk tiap langkah juga ada di menu **Panduan** dalam aplikasi.

## Struktur kode

```mermaid
flowchart LR
  src["src/<br>tampilan React"] -->|"/api"| server["server/<br>Express"]
  src --> shared["shared/<br>aturan bisnis"]
  server --> shared
  server --> db[("PostgreSQL")]
```

| Folder | Isi |
|---|---|
| `shared/` | Aturan bisnis, validasi, dan bentuk data yang dipakai browser serta server. Tidak mengenal React, Express, atau database |
| `server/access/` | Akun, sesi, kode email, dan superadmin |
| `server/activity/` | Riwayat akun dan perubahan data toko |
| `server/planning-flow/`, `src/features/planning-flow/` | Mode perencanaan, alur utama aplikasi |
| `server/shift-flow/`, `src/features/shift-flow/` | Mode shift untuk toko lama |
| `src/features/` lainnya | Beranda, halaman masuk, katalog produk, persediaan, panduan, profil, kontak admin, dan superadmin |
| `src/components/`, `src/lib/` | Komponen dan fungsi yang dipakai banyak halaman |
| `public/miniatur/` | Model toko 3D dan teksturnya |
| `db/schema.sql` | Satu-satunya penjelasan bentuk database. Aman dijalankan berulang |
| `tests/` | Tes aturan bisnis dan tes API terhadap PostgreSQL sungguhan |

Rumus dan pemeriksaan ada di `shared/`, jadi formulir dan server memakai kode yang sama. Server tetap memeriksa ulang izin, stok, dan status hari di dalam transaksi, karena data bisa berubah sejak halaman dibuka.

Untuk mengenal kodenya, ikuti satu tahap produksi dari layar sampai database:

1. [`stage-form.tsx`](./src/features/planning-flow/production/stage-form.tsx) menampilkan formulir.
2. [`stage-draft.ts`](./src/features/planning-flow/production/stage-draft.ts) mengubah isian menjadi data yang siap dikirim.
3. [`shared/production.ts`](./shared/production.ts) memeriksa bahan dan menghitung biaya.
4. [`server/planning-flow/production.ts`](./server/planning-flow/production.ts) mengunci hari, memeriksa ulang, lalu menyimpan stok, lot, dan biaya dalam satu transaksi.
5. [`tests/planning-day.test.ts`](./tests/planning-day.test.ts) menjalankan satu hari penuh lewat API.

## Pemeriksaan kode

```sh
npm run lint
npm run typecheck
npm test
npm run build
```

- **Lint** memuat aturan TypeScript dan aturan React Hooks yang disarankan (`recommended`). Kompleksitas fungsi dibatasi 10, kedalaman 3, dan panjang 50 baris. Lint juga menolak impor yang melanggar batas folder, misalnya mode perencanaan yang mengambil kode mode shift.
- **Tes** memakai `node:test`. Tes API membuat skema sementara di database `DATABASE_URL` lalu menghapusnya, jadi penggunanya perlu izin membuat skema. Pakai database terpisah kalau isi database aplikasi penting.
- **[PorsiPas CI](./.github/workflows/ci.yml)** menjalankan semuanya dengan Node.js 24 dan PostgreSQL 18 pada setiap pull request dan setiap perubahan di `main`.

## Dokumen lain

- [Alur pengguna](./docs/user-flow.md) untuk mode perencanaan, mode shift, dan akun
- [Cara menghitung](./docs/perhitungan.md) beserta perbandingan WMA dan SMA
- [Konfigurasi](./docs/konfigurasi.md) untuk `.env`, Gmail, Supabase, superadmin, dan pemasangan di server
- [Panduan kontribusi](./CONTRIBUTING.md)
- [Kebijakan keamanan](./SECURITY.md)
- [Desain di Figma](https://www.figma.com/design/Ypqp9EAvjSqvdS4Bydg4Ns/PorsiPas-%C2%B7-Desain-Lengkap--Gaya-Tuku---Revisi-?node-id=0-1&p=f)

## Lisensi

Kode PorsiPas memakai [lisensi MIT](./LICENSE). Bahan dari luar:

- Huruf [Atkinson Hyperlegible Next](https://fontsource.org/fonts/atkinson-hyperlegible-next) dan [Bricolage Grotesque](https://fontsource.org/fonts/bricolage-grotesque) memakai lisensi SIL OFL 1.1.
- Foto roti di `src/assets/` dibuat dengan AI dari OpenAI. Nama toko dan angka pada gambar di halaman ini hanya contoh.
- Toko 3D di `public/miniatur/` dan gambarnya, `toko.webp` serta `dapur.webp`, dibuat di Blender lewat skrip yang disusun dengan bantuan AI. Teksturnya dihitung oleh skrip, tanpa model atau gambar dari luar.
- Notifikasi ditulis sendiri dengan melihat [Alert Toast oleh LaviKatiyar](https://21st.dev/@lavikatiyar/components/alert-toast) sebagai referensi tampilan.
- Kalender ditulis sendiri dengan melihat [Glass Date Picker oleh deepraj21](https://21st.dev/@deepraj21/components/glass-date-picker) sebagai referensi perilaku.
- Gerak buka tutup menu pilihan ditulis sendiri dengan melihat [Morphing Language Selector oleh abushaidislam7](https://21st.dev/@abushaidislam7/components/gemini-code-1790431091111) sebagai referensi.
- Sebagian kode, tes, dan dokumen disusun dengan bantuan AI, yaitu Claude dari Anthropic dan Codex dari OpenAI. Commit yang dibantu Claude mencantumkannya sebagai co-author.
