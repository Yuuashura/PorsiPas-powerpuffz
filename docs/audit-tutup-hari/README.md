# Audit Tutup Hari PorsiPas

27 Desember 2026 · POWERPUFFZ · INFORMIND FEST Vol. II

**Hasil utama.** Jika katalog berubah saat staf mengisi Tutup Hari, server menolak draf lama tanpa menulis apa pun. Tombol **Muat ulang data** kini mempertahankan pilihan yang masih valid dan menampilkan sisa produk baru. Di Chrome, skenario yang sebelumnya membuat halaman kosong berhasil dilanjutkan sampai laporan serta stok pagi berikutnya.

## Cara mengulang kasus dua tab

Gunakan bakery uji dengan data contoh perencanaan yang baru. Angka di bawah berasal dari pengujian pada PostgreSQL terpisah.

1. Konfirmasikan stok pagi 4 Unyil Cokelat dan 8 Unyil Keju. Di tab A, buka Tutup Hari. Simpan 3 Cokelat, olah 1 menjadi Roti Kering dan simpan 8 Keju.
2. Di tab B dalam sesi yang sama, daftarkan Unyil Pisang sebagai roti Manis. Isi 10 roti per loyang, 500 g Adonan dasar per loyang dan stok awal 2. Konfirmasi stok pagi sehingga total menjadi 14 roti.
3. Kembali ke tab A. Konfirmasikan tutup hari. Permintaan pertama ditolak dengan HTTP 400 karena daftar produk berubah. Tekan **Muat ulang data**.
4. Pastikan pemilahan Cokelat, tujuan Roti Kering dan isian Keju masih ada. Pisang memiliki empat alokasi nol. Pesan pada barisnya menyebut 2 roti belum dipilah. Tombol simpan masih nonaktif.
5. Simpan kedua Pisang. Setelah konfirmasi, server menjawab HTTP 200. Buka laporan. Jumlahnya 13 disimpan, 1 masuk antrean olahan, 0 dialihkan dan 0 dibuang. Buka hari berikutnya. Stok awal Cokelat, Keju dan Pisang masing-masing 3, 8 dan 2. Staf tetap perlu memeriksa kelayakannya.

**Sebelum refaktor** pada `3c78ae3`, 12 tes lama lulus. Saat langkah 3 dijalankan di Chrome, `summarizeClosing` membaca properti `stored` dari alokasi produk baru yang belum ada. Konsol mencatat `Cannot read properties of undefined (reading 'stored')` dan halaman menjadi kosong.

**Sesudah refaktor**, skenario yang sama lulus dua kali. Pada putaran kedua, permintaan muat ulang pertama sengaja diberi respons 503 di browser. Formulir tetap terpasang, tombol simpan terkunci saat memuat dan setelah gagal, lalu percobaan berikutnya memulihkan data. Penyimpanan draf hanya berlaku di formulir aktif pada hari yang sama. F5 atau menutup tab mengakhiri draf.

Bukti tampilan setelah muat ulang tersedia pada [320 px](open-320.png), [390 px](open-390.png) dan [1366 px](open-1366.png). Lihat juga [hasil tersimpan pada 360 px](closed-360.png).

## Temuan menurut rubrik

Acuan audit adalah slide 5–11 dalam PDF lokal `Technical Meeting Lomba Clean Code - DevTalks by INFORMIND FEST.pdf` dan [AGENTS.md](../../AGENTS.md). Poin menunjukkan bobot maksimum. Penilaian resmi mengikuti rapor panitia. Audit ini menjaga batas Code Freeze dengan memperbaiki alur yang ada. Tidak ada perubahan skema aplikasi, endpoint, dependensi, konfigurasi lint atau aturan bisnis.

| Kategori | Sebelum | Perbaikan dan bukti |
|---|---|---|
| DRY · 20 | Laporan menjumlahkan empat jenis alokasi sendiri. Form cukup memeriksa ada isian tujuan. | [Aturan bersama](../../shared/closing.ts) memeriksa selisih dan tujuan melalui `evaluateClosingItem`. Form, transaksi dan [laporan](../../server/planning-flow/reports.ts) memakai `totalAllocations`. |
| Kompleksitas siklomatik · 15 | Status, perhitungan dan penanganan simpan bercampur. | Kompleksitas `ClosingForm` turun dari 18 ke 13, `recordClosing` dari 12 ke 8, parser dari 16 ke 11 dan `readReport` dari 8 ke 6. |
| Arsitektur dan ketergantungan · 15 | Peta alokasi dibuat sekali saat React memasang form. Pembacaan ulang katalog tidak mengisi kode baru. | [Model draf](../../src/features/planning-flow/closing/closing-draft.ts) menelusuri katalog terbaru berdasarkan kode produk. [Server](../../server/planning-flow/closing.ts) tetap menolak daftar yang berubah dan memeriksa ulang stok dalam transaksi. |
| Ukuran fungsi · 10 | `ClosingForm` 112 baris, `recordClosing` 56 dan `readReport` 35. | Menjadi 76, 44 dan 27 baris. [Tabel alokasi](../../src/features/planning-flow/closing/allocation-table.tsx) menangani baris serta pilihan tujuan, [form](../../src/features/planning-flow/closing/closing-page.tsx) menangani konfirmasi dan pengiriman. |
| Kedalaman percabangan · 10 | Status lengkap, tujuan dan petunjuk besok diputuskan di JSX utama. | `ClosingStatus` menangani draf belum lengkap lebih dulu. `validateOpenClosing` mengembalikan kesalahan sebelum penulisan. |
| Kualitas web · 10 | Label “Sisa fisik” mengesankan angka di layar sudah dihitung staf. Tabel perlu digeser ke samping di layar sempit. | Label “Sisa tercatat”, instruksi hitung fisik dan pesan per produk. [CSS](../../src/features/planning-flow/planning-theme.css) menata empat alokasi dalam dua kolom di ponsel dan mempertahankan tajuk tabel dalam struktur aksesibilitas. |
| Kode mati · 5 | Jalur lama menggabungkan agregasi dan estimasi biaya, termasuk saat hari telah ditutup. | Fungsi lama dan perulangan manual di laporan dihapus. Estimasi FIFO hanya dipakai untuk draf terbuka dan penutupan pertama. Lint penuh dan pemeriksaan tipe lulus di checkout bersih. |
| React · 15 | Dua state berisi seluruh alokasi dan target sejak render pertama. | Satu state menyimpan perubahan staf. Status, ringkasan dan isi permintaan diturunkan dari data terbaru tanpa efek sinkronisasi. [Pemuatan ulang](../../src/lib/api.ts) mempertahankan data saat percobaan gagal. [Aksi simpan](../../src/lib/use-json-action.ts) menutup [notifikasi kegagalan terkait](../../src/components/action-toast.tsx) saat dicoba lagi. |

Angka kompleksitas dan baris diukur pada sumber awal dan akhir dengan aturan diagnostik `complexity` dan `max-lines-per-function` ESLint 10.16.0, tanpa mengubah konfigurasi proyek. Ada penambahan cabang di `AllocationRow` dari 2 ke 5 untuk pesan kekurangan, kelebihan dan tujuan. `ClosingPage` berubah dari 10 ke 11 untuk membedakan kesalahan muat awal dari kesalahan penyegaran. Panitia tidak menyatakan ambang angka tersebut.

## Bukti verifikasi

Checkout bersih berisi perubahan aplikasi dan tes saja di atas `3c78ae3`. Dua belas berkas tersebut cocok dengan sumber kerja. Node.js 24.15.0 dan PostgreSQL 18.3 dijalankan tanpa memakai konfigurasi pribadi. Setiap tes integrasi membuat skema acak pada instans uji lokal. Instans tersebut telah dihentikan.

| Pemeriksaan | Hasil |
|---|---|
| `npm ci` | Lulus, 268 paket terpasang dari lockfile |
| `npm run lint` dan `npm run typecheck` | Lulus, tanpa perubahan aturan |
| `npm run db:setup` lalu `npm test` | Lulus 25 dari 25 tes, termasuk 13 tes tambahan |
| `npm run build` dan `git diff --check` | Lulus. Checkout tetap bersih setelah build |
| [Tes draf](../../tests/closing.test.ts) | Urutan katalog berubah, stok nol, tujuan kosong atau kedaluwarsa, hari ditutup dari luar, selisih antarproduk dan biaya historis |
| [Tes integrasi](../../tests/operations.test.ts) | Penambahan produk dan penjualan sebelum simpan, permintaan bersamaan, pengulangan, rollback, isolasi bakery, FIFO, antrean dan stok esok |
| Browser mode perencanaan | Chrome pada 320, 360, 390 dan 1366 px. Sesudah hari ditutup, diperiksa lagi pada ketiga lebar ponsel. Tidak ada luapan horizontal pada halaman maupun tabel. |
| Browser mode shift | Serah terima 15 roti, 5 diolah dan 10 diteruskan. Saat closing 4 roti lagi diolah dan adonan terpakai 300 g. Laporan memuat 9 roti dalam 2 antrean. |

Dua permintaan serentak yang identik memperoleh 200 dan 200, dengan satu batch dan dua sumber. Dua pilihan tujuan yang berbeda dan valid memperoleh 200 dan 409. Tes mencocokkan isi tersimpan dengan permintaan yang menang tanpa mengasumsikan urutan. Pengiriman ulang dengan urutan baris berbeda tetap diterima. Mengubah jumlah atau tujuan setelah penutupan ditolak dengan 409.

Uji rollback memaksa pembaruan terakhir gagal melalui constraint khusus skema uji. PostgreSQL mengembalikan `23514`. Isi `production_days`, `daily_product_results`, `bread_lots`, `production_plan`, `drying_batches` dan `drying_inputs` sama dengan kondisi awal. Setelah constraint uji dilepas, pengiriman ulang berhasil. Uji biaya mengubah biaya satuan setelah penutupan. Laporan tetap menampilkan Rp1.792 atau nilai tidak diketahui sesuai data saat tutup.

**Catatan lingkungan.** Perintah lint tambahan di folder kerja utama menemukan empat variabel tidak terpakai pada `.github/modernize/.runtime/agent-hooks/guardModernizeDelegation.mjs` baris 1, 214, 225 dan 426. Berkas lokal GitHub Modernize itu sudah diabaikan Git dan tidak ikut checkout. Berkas tersebut maupun aturan lint tidak diubah.

**Batas verifikasi.** Tes otomatis Node dan PostgreSQL ada di repositori. Pengujian dua tab dengan Chrome dijalankan melalui skrip sementara di luar repositori. Belum diuji langsung dengan pembaca layar, perangkat fisik, Safari, Firefox, GitHub Actions atau mesin penilaian panitia.

## Catatan Antislop During

- **PASS R-02, R-15, R-16, R-36 dan R-38.** Istilah mengikuti pekerjaan staf. Contoh angka berasal dari pengujian, dan pesan kesalahan menunjukkan tindakan per produk.
- **PASS R-03, R-25 dan R-39.** Pada 320–390 px, satuan terbaca, empat angka bisa diisi tanpa menggeser tabel, 12 isian pada tiga produk memiliki nama aksesibel, serta enam tajuk kolom terdeteksi. Warna memakai palet lama dan kesalahan dijelaskan dengan teks.
- **PASS R-26, R-27, R-32 dan R-35.** Chrome menguji Tab, Shift+Tab, fokus terlihat, tombol panah pada tujuan, Enter, Escape, konfirmasi, batal, muat ulang, kegagalan 503, stok habis, laporan dan pembukaan hari berikutnya.
- **PASS R-31 dan R-33.** Perubahan ditulis di sumber proyek. Komentar pada tujuan menjelaskan beda `null` dan `undefined`. Tidak ada perubahan tema, navigasi, ilustrasi atau animasi.

## Naskah bedah kode sekitar dua menit

“Di Tutup Hari, staf mencocokkan roti yang dihitung di toko dengan sisa yang tercatat. Angka di layar berasal dari stok pagi ditambah produksi aktual, lalu dikurangi penjualan. Misalnya, ada empat Cokelat dan delapan Keju. Staf menyimpan tiga Cokelat, mengolah satu menjadi Roti Kering dan menyimpan delapan Keju.

Masalah muncul ketika rekan kerja menambahkan dua Pisang dari tab lain. Dulu, formulir hanya menyiapkan alokasi saat pertama dibuka. Ketika daftar baru masuk, program mencoba membaca alokasi Pisang yang belum ada. Akibatnya halaman kosong.

Sekarang React menyimpan perubahan staf berdasarkan kode produk. Saat data dimuat ulang, kami mencocokkan perubahan itu dengan daftar terbaru. Pilihan Cokelat dan Keju tetap ada. Pisang dimulai dari nol dan ditandai masih kurang dua. Setiap produk harus cocok sendiri. Kelebihan satu jenis tidak bisa menutup kekurangan jenis lain.

Setelah staf menyimpan dua Pisang dan mengonfirmasi, Express menerima kode produk, empat angka pemilahan dan tujuan olahan. Identitas toko berasal dari sesi. PostgreSQL mengunci bakery dan hari operasional. Server membaca ulang produk, stok dan tujuan yang sah. Jika daftarnya berubah, server menolak permintaan sebelum menulis.

Kami menggunakan FIFO untuk menelusuri asal roti. Jika ada roti dibuang, biayanya mengikuti biaya bahan pada lot asal. Hasil per produk, saldo lot, antrean olahan dan penutupan rencana disimpan dalam satu transaksi. Kami menguji kegagalan di langkah terakhir dan memastikan seluruh perubahan batal.

Laporan memakai penjumlahan yang sama dan membaca biaya yang sudah tersimpan. Pada contoh ini, tiga belas roti disimpan untuk diperiksa besok. Satu masuk antrean olahan. Jumlah bungkus baru dicatat setelah pengolahan selesai. Pengiriman ulang yang sama tidak menggandakan antrean.”
