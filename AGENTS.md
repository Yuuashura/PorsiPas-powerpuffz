# PorsiPas · POWERPUFFZ | Clean Code sebagai prioritas utama

**Setiap perubahan kode harus mudah dibaca, diuji, diubah, dan dijelaskan oleh tim saat bedah kode.** Terapkan prinsip ini sejak merancang fitur hingga meninjau perubahan terakhir. Jika dua solusi sama-sama benar, pilih yang alur datanya paling jelas, paling sedikit menggandakan aturan bisnis, dan paling mudah diuji.

PorsiPas membantu UMKM bakery mengurangi surplus tanpa menurunkan tingkat pemenuhan permintaan. Pertahankan ketepatan perhitungan, integritas stok, dan pemisahan data tiap bakery selama merapikan kode.

**Awali setiap sesi** dengan membaca [agent.md](./agent.md) untuk cara kerja dan [ai-memory.md](./ai-memory.md) untuk keputusan produk serta posisi terakhir. Lakukan ini meski percakapan sebelumnya tidak tersedia. Bila ada perubahan penting untuk sesi berikutnya, perbarui memori sesuai panduan kerja.

## 1. Mengapa Clean Code menjadi prioritas

- Guidebook halaman cetak 15–16 memberi **Clean Code & Arsitektur 35%**, bobot terbesar di antara empat aspek. Aspek lain mencakup inovasi dan kesesuaian subtema 25%, kualitas UI/UX dan responsivitas 20%, serta fungsionalitas dan performa 20%.
- Technical Meeting slide 5–8 merinci **100 poin audit mesin**. Terdapat 85 poin Clean Code umum dan 15 poin khusus teknologi. Untuk React, audit berfokus pada repositori frontend utama. Instalasi dependensi dan build wajib berhasil. Backend dibahas saat demo juri.
- **Bedakan skor audit, bobot aspek, dan nilai akhir.** Guidebook halaman cetak 16 mencantumkan 20% proposal, 40% audit, dan 40% juri. Technical Meeting slide 11 mencantumkan 40% mesin dan 60% juri. Jangan menjumlahkan atau mengalikan kedua skema. Gunakan klarifikasi panitia bila perlu menentukan formula akhir.

## 2. Rubrik audit dan cara meninjau kode

Nama kategori dan poin mengikuti Technical Meeting slide 7–8. Kolom terakhir menerjemahkan rubrik menjadi panduan kerja tim PorsiPas. Angka di tabel menunjukkan alokasi poin maksimum tiap kategori.

| Kriteria audit | Poin | Yang diperiksa pada perubahan PorsiPas |
|---|---:|---|
| Duplikasi kode (DRY) | 20 | Cari rumus dan validasi yang sudah ada sebelum membuat yang baru. Dasbor dan perencana harus menggunakan aturan permintaan yang sama. Satukan aturan yang memang identik dan hindari abstraksi yang menyatukan dua proses berbeda hanya karena tampilannya mirip. |
| Kompleksitas siklomatik | 15 | Telusuri jalur keputusan yang memengaruhi hasil. Pisahkan pemilihan riwayat, perkiraan permintaan, pemilihan batch, dan pemeriksaan bahan. Uji setiap cabang yang dapat mengubah hasil. |
| Arsitektur dan ketergantungan antarmodul | 15 | Kelompokkan kode menurut fitur. Pisahkan komponen React, aturan bisnis, dan akses Supabase. Pastikan rumus WMA dapat diuji tanpa merender halaman atau membuka koneksi basis data. Hindari impor melingkar. |
| Ukuran fungsi yang proporsional | 10 | Beri satu tujuan yang jelas pada setiap fungsi. Jika satu fungsi memuat data, menghitung jumlah loyang, menyimpan transaksi, dan membentuk tampilan, pisahkan tanggung jawabnya. Hindari memecah fungsi menjadi pembungkus tanpa makna. |
| Kedalaman percabangan | 10 | Tangani data tidak valid, riwayat belum cukup, dan kondisi gagal lebih awal. Jaga alur utama mudah diikuti tanpa tumpukan kondisi bersarang. Pastikan kasus khusus tetap ditangani. |
| Kualitas web (HTML dan CSS) | 10 | Gunakan elemen semantik, label formulir, tombol yang dapat dioperasikan dengan papan ketik, serta tajuk tabel. Tampilkan satuan dan peringatan secara tertulis. Periksa layar sempit dan konsistensi pola Tailwind. |
| Kode mati atau tidak terpakai | 5 | Bersihkan impor, variabel, komponen, gaya, log debug, dan jalur lama yang tidak digunakan setelah perubahan. Periksa rujukan dinamis sebelum menghapus ekspor. |
| Aturan khusus React | 15 | Pecah komponen raksasa berdasarkan tanggung jawab. Tinjau penumpukan Hooks, pengambilan data berulang, dan efek yang saling memicu. Pisahkan logika yang memang mandiri dan hitung nilai turunan dari sumber data yang sama. |

Slide 8 menyoroti ukuran komponen dan penumpukan Hooks tanpa menetapkan ambang numerik. Jangan mengarang batas baris, jumlah Hooks, tingkat percabangan, atau skor kelulusan. Gunakan tanggung jawab fungsi, keterbacaan, dan hasil pemeriksaan yang tersedia untuk menjelaskan keputusan.

## 3. Standar implementasi React, TypeScript, dan Supabase

Ikuti proposal utama tim `Laporan_Mahasiswa_powerpuffz.pdf` halaman 4–5, khususnya bagian 4.3. Terapkan batas tanggung jawab berikut sesuai struktur proyek yang tersedia.

| Bagian | Tanggung jawab |
|---|---|
| Antarmuka React | Menerima masukan, menampilkan alasan rekomendasi, dan menangani keadaan memuat, kosong, berhasil, serta gagal. Komponen tampilan cukup menerima hasil perhitungan dan tindakan yang dapat dipilih pengguna. |
| Hooks dan pengelolaan data | Mengatur pengambilan data, perubahan data, dan penyegaran setelah transaksi berhasil. Hindari menyimpan salinan nilai yang dapat dihitung langsung dari data yang tersedia. |
| Logika bisnis TypeScript | Hitung permintaan, WMA, SMA, pilihan batch, kebutuhan bahan, dan estimasi biaya dengan masukan serta keluaran yang jelas. Pisahkan perhitungan dari efek samping agar kasus yang sama bisa diuji berulang. |
| Akses data dan basis data | Pusatkan komunikasi dengan Supabase. Gunakan RLS untuk membatasi akses per bakery. Validasi izin, status, dan stok saat menyimpan transaksi melalui RPC. Pastikan perubahan yang saling bergantung berhasil atau batal bersama. |

- **Gunakan nama yang menjelaskan arti dan satuan.** Misalnya, `confirmedUnits`, `flourGrams`, dan `unitCostIdr` membantu pembaca membedakan jumlah roti, berat bahan, dan nilai rupiah. Hindari nama samar seperti `data2` atau `temp` untuk nilai bisnis.
- **Pertahankan makna tipe data.** Bedakan jumlah permintaan tambahan yang tidak diketahui dari nol yang dikonfirmasi. Validasi data dari formulir dan basis data. Hindari `any` dan pemaksaan tipe untuk menutupi kesalahan.
- **Jelaskan keputusan yang mudah disalahartikan.** Komentar sebaiknya menjawab mengapa biaya bahan disimpan saat konfirmasi atau mengapa hari tutup dilewati. Pilih nama fungsi yang sudah menjelaskan operasi sederhana.
- **Jaga satu sumber aturan.** Jika ada validasi di antarmuka untuk umpan balik cepat, tetap tegakkan aturan integritas di basis data. Uji kesesuaian keduanya. Jangan menghapus pemeriksaan hak akses demi mengurangi duplikasi.

## 4. Contoh bedah kode PorsiPas

**Kasus konfirmasi produksi.** Pemilik merencanakan 84 roti dan baru menyelesaikan 72. Ketika meninjau implementasi, pastikan tim dapat menelusuri alur berikut dari awal sampai akhir.

1. Formulir mengirim tambahan hasil 72 roti beserta identitas tahap produksi. Rencana yang disimpan sebagai draf belum mengubah persediaan.
2. Logika bisnis memeriksa satuan dan menghitung kebutuhan. Lapisan akses data mengirim satu permintaan konfirmasi.
3. Basis data memeriksa izin, status, kecukupan bahan, dan apakah tahap itu sudah tercatat. Pemakaian bahan, penambahan 72 roti, dan biaya bahan saat konfirmasi dicatat bersama.
4. Setelah berhasil, tampilan menunjukkan 72 dari 84 roti selesai. Pengiriman ulang tahap yang sama tidak boleh menambah 72 roti lagi. Jika permintaan gagal, data aktual sebelumnya tetap utuh.

Jika tombol konfirmasi mengandung semua langkah tersebut, pisahkan bagian yang mengubah tampilan, menghitung kebutuhan, dan mencatat transaksi. Pertahankan perilakunya dengan pengujian sebelum dan sesudah refaktor.

## 5. Bukti yang perlu disiapkan sebelum menyatakan pekerjaan selesai

Untuk perubahan kode, pilih pemeriksaan yang sesuai dengan bagian yang disentuh. Gunakan skrip, pengelola paket, dan lockfile yang benar-benar ada. Sebelum pengumpulan, periksa proyek secara menyeluruh.

- [ ] Tinjau perubahan dari sudut pandang pembaca baru. Dapatkah anggota tim menemukan aturan bisnis, menyebutkan sumber data, dan menjelaskan efek perubahan tanpa menebak?
- [ ] Cocokkan perubahan dengan delapan kategori audit di atas. Periksa cabang gagal, kode mati, dan duplikasi lintas fitur.
- [ ] Uji aturan yang berubah. Contoh untuk Vitest tercantum di [memori proyek](./ai-memory.md). Untuk tujuh catatan 71, 74, 77, 80, 83, 86, 89, WMA harus menghasilkan 83 dan SMA 80.
- [ ] Untuk transaksi, uji stok tidak cukup, konfirmasi berulang, pembatalan seluruh transaksi saat gagal, dan isolasi antar-bakery. Untuk koreksi FIFO, pastikan jumlah stok akhir tetap sama saat hanya asal roti yang berubah.
- [ ] Untuk antarmuka, periksa alur utama, kegagalan penyimpanan, navigasi papan ketik, dan tampilan seluler. Pastikan pengguna dapat memahami dampak tiap pilihan sebelum mengonfirmasi.
- [ ] Periksa instalasi bersih dari lockfile, lint, pemeriksaan tipe, pengujian, dan build produksi. Verifikasi petunjuk README dari lingkungan bersih tanpa kredensial pribadi. Hindari ketergantungan pada basis data aktif saat kompilasi.
- [ ] Laporkan pemeriksaan yang dijalankan, hasilnya, dan yang belum dapat diverifikasi. Jika ada temuan, sebutkan lokasi, dampak, serta perbaikan yang dilakukan atau masih diperlukan. Hanya laporkan skor resmi bila tersedia rapor panitia.

## 6. Integritas dan kesiapan wawancara

**Jangan mengakali penilaian.** Guidebook halaman cetak 12 dan Technical Meeting slide 11 memperingatkan tentang plagiarisme serta manipulasi linter. Jangan melemahkan konfigurasi, mengecualikan kode bermasalah dari audit, atau menyebar `eslint-disable` untuk menyembunyikan temuan. Perbaiki akar masalah. Saat *code freeze* berlaku, ikuti batas refaktor pada slide 9 dan jangan menambah fitur baru.

**Pastikan tim dapat mempertanggungjawabkan kode.** Pada rubrik wawancara di slide 10, kepemilikan dan bedah kode mendapat 40 dari 100 poin juri. Demonstrasi dan pitching mendapat 30 poin, sedangkan etika dan komunikasi mendapat 30 poin. Untuk perubahan penting, siapkan penjelasan singkat tentang masalah pengguna, alur data dan state, alasan memilih rancangan, alternatif yang dipertimbangkan, serta pengujian yang membuktikan perilakunya.
