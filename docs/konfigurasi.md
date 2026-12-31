# Konfigurasi

Pengaturan server dibaca dari berkas `.env` di folder proyek. Salin dari [`.env.example`](../.env.example). Berkas `.env` tidak ikut ke Git, jadi jangan membagikannya lewat chat atau repositori.

| Variabel | Wajib | Isi |
|---|---|---|
| `DATABASE_URL` | Ya | Alamat PostgreSQL, misalnya `postgresql://postgres:KATA_SANDI@127.0.0.1:5432/porsipas` |
| `PORT` | | Port aplikasi. Bawaannya 5173 |
| `SUPERADMIN_EMAIL`, `SUPERADMIN_PASSWORD` | | Akun pengelola. Kata sandinya 8 sampai 128 karakter |
| `GMAIL_USER`, `GMAIL_APP_PASSWORD` | | Pengirim kode email |
| `TRUSTED_PROXIES` | | Jumlah proxy di depan aplikasi. Bawaannya 0 |
| `VITE_ADMIN_WHATSAPP`, `VITE_ADMIN_EMAIL` | | Kontak awal di beranda. Dipakai server sekali, saat pengaturan website belum ada di database |

Jalankan ulang aplikasi setelah mengubah `.env`. Kontak di beranda hanya diambil dari sana sekali, saat pengaturan website belum ada di database, walau waktu itu masih kosong. Setelah itu kontak, jam layanan, pemberitahuan di beranda, dan pendaftaran diatur lewat halaman admin **Pengaturan website**.

## Database

Aplikasi menyiapkan tabelnya sendiri setiap kali dinyalakan dan menulis hasilnya di terminal. Tidak ada perintah migrasi.

| Keadaan database | Yang dilakukan |
|---|---|
| Kosong | Membuat semua tabel, lalu akun superadmin dan kontak awal di beranda dari `.env` |
| Lengkap | Tidak mengubah apa pun |
| Ada tabel atau kolom tambahan yang kurang | Menambahkan yang kurang. Data lama tetap |
| Kolom utama hilang | Tidak mengubah apa pun dan menyebut nama kolomnya, karena datanya harus dipulihkan dari cadangan |
| Berisi tabel proyek lain | Menolak, supaya `DATABASE_URL` yang salah tidak mengotori database itu |
| PostgreSQL belum berjalan | Menulis penyebabnya, lalu mencoba lagi setiap 5 detik |

### Memakai Supabase

Supabase bisa dipakai sebagai PostgreSQL biasa.

1. Di dasbor Supabase buka **Connect**, pilih **Session pooler**, lalu salin alamatnya ke `DATABASE_URL`. Alamat `db.<ref>.supabase.co` hanya bisa dipakai dari jaringan IPv6.
2. Pilih region yang dekat, misalnya Singapura, karena setiap permintaan menempuh jarak itu beberapa kali.
3. Aplikasi menyalakan enkripsi sendiri untuk alamat Supabase, tetapi tidak memeriksa sertifikatnya. Untuk memeriksanya, unduh sertifikat dari dasbor Supabase lalu tambahkan `?sslmode=verify-full&sslrootcert=LOKASI_SERTIFIKAT` di ujung alamat.

Supabase juga menyajikan tabel lewat web API publik. Aplikasi menyalakan Row Level Security tanpa kebijakan di semua tabelnya, jadi web API itu tidak bisa membaca apa pun. Jangan menambahkan kebijakan atau mematikan RLS.

## Superadmin

Superadmin dibuat dari `.env` saat aplikasi dinyalakan dan belum ada superadmin. Untuk mengganti email atau kata sandinya, ubah `.env` lalu jalankan:

```sh
npm run db:setup
```

Hanya ada satu superadmin, dan sesi lamanya berakhir setiap kali perintah itu dijalankan. Superadmin masuk dari halaman yang sama dengan toko.

## Mengirim kode lewat Gmail

Selama Gmail belum diisi, `npm run dev` menampilkan kode di terminal. `npm start` tidak pernah menampilkan kode dan menolak pendaftaran sampai Gmail diisi.

1. Aktifkan Verifikasi 2 Langkah di akun Google yang akan mengirim email.
2. Buat sandi aplikasi di [halaman Sandi aplikasi Google](https://myaccount.google.com/apppasswords). Google memberi 16 huruf. Kata sandi Gmail biasa tidak bisa dipakai.
3. Isi `GMAIL_USER` dengan alamat Gmail itu dan `GMAIL_APP_PASSWORD` dengan 16 huruf tadi. Spasinya boleh ikut disalin.

## Sebelum dibuka untuk umum

- Pakai `npm run build` lalu `npm start`. `npm run dev` hanya untuk komputer sendiri, karena server pengembangan ikut menyajikan berkas proyek.
- Letakkan aplikasi di belakang HTTPS. Aplikasi hanya mendengarkan `127.0.0.1`, jadi harus ada proxy seperti Caddy atau Nginx di depannya.
- Isi `TRUSTED_PROXIES` dengan jumlah proxy itu, biasanya 1. Tanpa ini, semua pengunjung dihitung sebagai satu orang dan cookie sesi tidak ditandai khusus HTTPS.
- Pakai kata sandi superadmin yang tidak dipakai di tempat lain, dan siapkan cadangan database.
- Jalankan satu proses server. Hitungan percobaan masuk disimpan di memori proses, jadi beberapa proses akan menghitung sendiri-sendiri.
