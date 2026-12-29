# PorsiPas

PorsiPas membantu bakery merencanakan produksi berdasarkan permintaan, memantau bahan baku, dan memanfaatkan surplus roti. Frontend memakai React, TypeScript, Tailwind CSS, dan Vite. Express melayani API dengan PostgreSQL lokal.

## Menjalankan aplikasi

Siapkan Node.js 24 agar versinya sama dengan CI, serta PostgreSQL lokal. Buat satu database kosong, misalnya dengan `createdb porsipas`. Salin `.env.example` ke `.env`, sesuaikan `DATABASE_URL` dengan database itu, lalu isi `SUPERADMIN_EMAIL` dan `SUPERADMIN_PASSWORD` (8–128 karakter).

```sh
npm ci
npm run dev
```

Buka [PorsiPas di localhost](http://127.0.0.1:5173).

Setiap kali dinyalakan, aplikasi memeriksa database dan menulis hasilnya di terminal:

| Keadaan database | Yang dilakukan |
|---|---|
| Kosong | Membuat semua tabel, lalu akun superadmin dari `.env` |
| Lengkap | Tidak membuat apa pun. Data dan superadmin yang ada tidak disentuh |
| Ada tabel atau kolom tambahan yang kurang | Menambahkan yang kurang saja. Data lama tetap |
| Kolom utama hilang | Tidak mengubah apa pun dan menyebut nama kolomnya, karena datanya harus dipulihkan dari cadangan |
| Berisi tabel proyek lain | Menolak, supaya `DATABASE_URL` yang salah tidak mengotori database itu |
| PostgreSQL belum berjalan, atau databasenya belum ada | Menulis penyebabnya, lalu mencoba lagi setiap 5 detik |

### Memakai Supabase

Supabase bisa dipakai sebagai PostgreSQL biasa. Di dasbor Supabase buka **Connect**, pilih **Session pooler** atau **Transaction pooler**, lalu salin alamatnya ke `DATABASE_URL`. Aplikasi menyalakan enkripsi sendiri untuk alamat Supabase. Pilih region yang dekat, misalnya Singapura, karena setiap permintaan menempuh jarak itu beberapa kali. Alamat `db.<ref>.supabase.co` hanya bisa dipakai dari jaringan IPv6.

Supabase juga menyajikan tabel lewat web API publik. Aplikasi menyalakan Row Level Security tanpa kebijakan di semua tabelnya, jadi web API itu tidak bisa membaca apa pun. Jangan menambahkan kebijakan atau mematikan RLS.

### Superadmin

Untuk mengganti email atau kata sandi superadmin, ubah `.env` lalu jalankan `npm run db:setup`. Hanya ada satu superadmin, dan sesi lamanya berakhir setiap kali perintah itu dijalankan. Tanpa kedua variabel itu, superadmin yang tersimpan tidak berubah.

## Beranda, akun, dan halaman Masuk

Pengunjung yang belum masuk melihat beranda di `/` berisi penjelasan aplikasi, contoh hitungan, alur harian, dan kontak admin. Sesudah masuk, alamat yang sama membuka dasbor bakery atau daftar akun superadmin. Isi `VITE_ADMIN_WHATSAPP` atau `VITE_ADMIN_EMAIL` di `.env` untuk menampilkan kontak. Keduanya terlihat oleh semua pengunjung, jadi jangan memakai email masuk superadmin. Jalankan ulang `npm run dev` atau `npm run build` setelah mengubahnya.

1. **Daftar** (`/daftar`) meminta email, username, dan kata sandi, lalu mengirim kode 6 angka ke email itu. Akun baru dibuat setelah kodenya benar. Username menjadi nama awal toko dan bisa dipakai untuk masuk.
2. **Lupa kata sandi** (`/lupa-kata-sandi`) mengirim kode ke email akun. Kata sandi baru mengeluarkan bakery dari semua perangkat.
3. Kode berlaku 10 menit. Satu email bisa meminta kode sekali per menit dan 5 kali per jam. Tiga puluh kode salah dalam sehari memblokir email itu selama 2 jam, baik untuk meminta kode maupun memasukkannya. Login ikut diblokir hanya dari jaringan yang memasukkan kode salah, supaya orang lain tidak bisa mengunci pemilik akun. Halaman daftar dan reset tidak memberi tahu apakah sebuah email punya akun. Jika email yang didaftarkan sudah punya toko, kodenya membuka toko itu dengan kata sandi yang baru ditulis, dan datanya tetap.
4. Jika pendaftaran belum selesai, masuk dengan email atau username dan kata sandi yang sama membuka pop-up **Akun belum diverifikasi** dan mengirim kode baru. Pendaftaran yang belum diverifikasi disimpan 7 hari.
5. Tiga puluh kata sandi salah mengunci akun itu selama 15 menit untuk pengunjung tersebut. Pengunjung lain dan akun lain tidak ikut terkunci. Mengganti kata sandi lewat email membuka kuncinya.
6. Superadmin masuk dari halaman yang sama. Superadmin melihat daftar akun, bisa mendaftarkan bakery tanpa kode, mengganti kata sandinya, dan menonaktifkan akun tanpa menghapus data toko. Superadmin tidak bisa membuka data operasional bakery. Kata sandi superadmin hanya diganti lewat `.env`.

### Mengelola akun dan melihat riwayat

Buka **Profil bakery** (`/pengaturan`) di kedua mode.

- **Akun dan keamanan** mengganti email, username, atau kata sandi. Setiap perubahan meminta kata sandi sekarang. Username harus belum dipakai. Email baru harus dibuktikan dengan kode, lalu email lama mendapat pemberitahuan. Mengganti kata sandi mengeluarkan perangkat lain.
- **Riwayat akun** mencatat login, percobaan masuk yang gagal, perubahan akun, dan setiap perubahan data toko beserta nilai sebelum dan sesudahnya. Setiap catatan menyimpan waktu, perangkat, dan alamat IP. Hanya bakery itu yang bisa melihatnya. Perubahan sebelum fitur ini ada tidak tercatat.

Riwayat akun, Riwayat mutasi bahan, Olahan sisa atau Roti kering, dan daftar akun superadmin menampilkan 20 baris per halaman. Nomor halaman tersimpan di alamat, jadi muat ulang dan tombol kembali tetap di halaman yang sama. Olahan yang menunggu hasil selalu berada paling atas. Superadmin bisa mencari akun lewat nama, email, atau username.

### Mengirim kode lewat Gmail

1. Aktifkan Verifikasi 2 Langkah di akun Google yang akan mengirim email.
2. Buat sandi aplikasi di [halaman Sandi aplikasi Google](https://myaccount.google.com/apppasswords). Google memberi 16 huruf. Kata sandi Gmail biasa tidak bisa dipakai.
3. Isi `GMAIL_USER` dengan alamat Gmail itu dan `GMAIL_APP_PASSWORD` dengan 16 huruf tadi di `.env`, lalu jalankan ulang aplikasi.

Selama keduanya kosong, `npm run dev` menampilkan kode di terminal supaya alurnya tetap bisa dicoba. `npm start` tidak pernah menampilkan kode dan menolak pendaftaran sampai Gmail diisi.

### Sebelum dibuka untuk umum

Jalankan aplikasi di belakang HTTPS. Isi `TRUSTED_PROXIES` dengan jumlah proxy di depan aplikasi, biasanya 1, supaya batas percobaan dihitung per pengunjung dan cookie sesi hanya dikirim lewat HTTPS. Batas percobaan disimpan di memori satu proses. Jika nanti memakai beberapa proses server, pindahkan ke penyimpanan bersama.

## Struktur kode

| Folder | Isi |
|---|---|
| `shared/` | Aturan bisnis dan validasi yang dipakai browser serta server |
| `server/access/` | Akun, sesi, kode email, pendaftaran, reset kata sandi, dan pengaturan akun |
| `server/activity/` | Riwayat akun. Setiap rute tulis harus punya penjelasan di sini, dan tes menolak rute yang terlewat |
| `server/planning-flow/`, `src/features/planning-flow/` | Mode perencanaan |
| `server/shift-flow/`, `src/features/shift-flow/` | Mode shift |
| `src/features/access/`, `home/`, `superadmin/`, `workspace/` | Halaman masuk, beranda, pengelolaan akun, dan profil bakery |
| `src/components/`, `src/lib/` | Komponen dan fungsi bersama |

`npm run lint` menolak impor yang melanggar batas ini, misalnya mode perencanaan yang mengambil kode mode shift.

## Validasi isian

Alasan penolakan tampil di bawah kolomnya dalam bahasa Indonesia, dan kursor pindah ke kolom pertama yang perlu diperbaiki. Aturan teks, kode, email, username, kata sandi, dan jam buka ada di [`shared/field-rules.ts`](./shared/field-rules.ts). Formulir dan API memakai aturan yang sama, jadi alasannya juga sama. [`form-field.tsx`](./src/components/form-field.tsx) dan [`quantity-field.tsx`](./src/components/quantity-field.tsx) menampilkannya dengan validasi bawaan browser. Harga bahan per kg dan biaya per roti dibatasi Rp100.000.000 untuk mencegah salah ketik. Stok, izin, dan status hari tetap diperiksa ulang di server.

## Mencoba alur perencanaan

1. Isi kapasitas oven di **Pengaturan & oven**. Daftarkan bahan, stok dalam gram, dan harga per kg di **Persediaan bahan**. Gunakan **Ubah stok** di baris bahannya, lalu **Catat bahan masuk**, untuk menambah stok, misalnya 5.000 g tepung yang dibeli di pasar beserta harga per kg-nya. Harga terakhir dipakai untuk perhitungan berikutnya, dan harga setiap pembelian tetap ada di riwayat. Tulis asal pembelian jika perlu. Tambahkan roti, foto, hasil per loyang, dan resep di **Produk & resep**.
2. Konfirmasi roti layak jual di **Periksa stok pagi**. Sisa simpanan yang tidak layak jual tercatat sebagai limbah hari itu dengan biaya lot tertuanya. Di **Perkiraan**, masukkan riwayat awal atau isi perkiraan manual jika belum ada tujuh hari operasional. Contoh Unyil Cokelat memakai penjualan 71, 74, 77, 80, 83, 86, dan 89. WMA menghasilkan 83 roti dan SMA 80 roti.
3. Di **Rencana produksi**, bandingkan dua pilihan batch jika jumlah kebutuhan berada di antara ukuran loyang, atau isi sendiri jumlah loyangnya. Isi 0 jika produk tidak dibuat, dan tambah loyang jika pembeli melebihi perkiraan. Saat bahan kurang, tinjau alternatif atau simpan draf dengan peringatan. **Produksi hari ini** menampilkan sisa loyang untuk koki. Konfirmasi hasil dan gram aktual per tahap di halaman yang sama. Stok bahan, roti siap jual, dan biaya bahan diperbarui bersama.
4. Catat penjualan dan permintaan yang tidak terpenuhi jika diketahui. Staf dapat mengoreksi asal lot atau menghapus penjualan yang salah catat sebelum tutup hari. Di **Tutup hari**, cocokkan alokasi simpan, olah, alihkan, dan buang dengan sisa tiap produk. Biaya limbah mengikuti biaya bahan yang tercatat untuk lot yang dibuang.
5. Jika akan mengolah sisa, buat produk berjenis **Olahan** dan pilih satuannya di **Produk & resep**. Saat tutup hari, pilih produk tujuan untuk sisa yang masuk **Olah**. Konfirmasi hasil di **Olahan sisa** setelah pengolahan selesai dan catat penjualan atau pengeluaran lain. Di **Laporan harian**, periksa produksi, pemakaian bahan, pemilahan, hasil olahan, dan stok keluar.

Petunjuk per langkah tersedia lewat **Panduan** di kanan atas, yang terbuka di tab baru supaya isian tidak hilang. Di HP, Panduan ada di dalam **Menu**.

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
