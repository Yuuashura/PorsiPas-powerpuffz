# Panduan kontribusi

Terima kasih sudah membantu PorsiPas. Panduan ini dipakai tim sendiri dan siapa pun yang ingin mengirim perubahan.

## Menyiapkan komputer

Ikuti [cara memasang di README](./README.md#memasang-dan-menjalankan). Untuk tes, buat satu database lagi supaya data percobaan di aplikasi tidak bercampur, lalu arahkan `DATABASE_URL` ke sana hanya saat menjalankan tes.

```sh
DATABASE_URL=postgresql://postgres:KATA_SANDI@127.0.0.1:5432/porsipas_uji npm test
```

Di PowerShell:

```powershell
$env:DATABASE_URL = "postgresql://postgres:KATA_SANDI@127.0.0.1:5432/porsipas_uji"; npm test; Remove-Item Env:DATABASE_URL
```

Baris itu menghapus `DATABASE_URL` lagi setelah tes. Tanpa itu, `npm run dev` di jendela yang sama akan membuka database uji yang kosong.

## Mengirim perubahan

1. Buat branch dari `main`, misalnya `fix/stok-pagi`.
2. Kalau memperbaiki kesalahan, tulis dulu tes yang gagal karena kesalahan itu.
3. Jalankan keempat pemeriksaan di bawah sampai lulus.
4. Tulis pesan commit dalam bahasa Inggris dengan awalan `feat:`, `fix:`, `docs:`, `refactor:`, `test:`, atau `chore:`.
5. Buka pull request ke `main`. Jelaskan yang berubah, alasannya, cara mencobanya, dan yang belum diuji. CI harus hijau sebelum digabung.

```sh
npm run lint
npm run typecheck
npm test
npm run build
```

## Aturan kode

- **Aturan bisnis ada di `shared/`** sebagai fungsi biasa yang bisa dites tanpa browser dan database. Halaman hanya menampilkan dan mengirim.
- **Server selalu memeriksa ulang.** Perubahan stok berjalan dalam transaksi yang mengunci data toko, lewat `withBakeryTransaction` atau `withOpenDay`. Pengiriman ulang dengan `id` yang sama tidak boleh tercatat dua kali.
- **Mode perencanaan dan mode shift tidak saling mengimpor.** Yang dipakai keduanya masuk ke `shared/`, `src/components/`, atau folder fitur bersama.
- **Satu aturan ditulis sekali.** Cari dulu fungsi yang sudah ada sebelum menulis yang baru.
- **Fungsi pendek dan namanya menjelaskan isinya.** Batas kompleksitas 10, kedalaman 3, dan 50 baris dijaga ESLint. Jangan memakai `eslint-disable` untuk melewatinya.
- **Komentar menjelaskan alasan**, bukan mengulang isi kode.
- **Teks di layar** memakai bahasa Indonesia sehari-hari. Alasan penolakan muncul di dekat isian yang salah. Kode, komentar, dan nama tes memakai bahasa Inggris.
- **Rute tulis baru** butuh penjelasan riwayat di `server/activity/`. Tes menolak rute yang terlewat.
- **Halaman dan isian baru** butuh penjelasan di Panduan: di `src/features/guide/` kalau sama di kedua mode, atau di folder `guide/` milik modenya. Tes menolak yang terlewat.
- **`db/schema.sql` harus aman dijalankan berulang** dan tidak mengubah data toko yang sudah ada.

## Yang tidak boleh ikut

Kata sandi, isi `.env`, data pelanggan, dan identitas pribadi. Laporkan celah keamanan lewat [SECURITY.md](./SECURITY.md), bukan lewat issue.
