# Audit Clean Code PorsiPas

POWERPUFFZ · INFORMIND FEST Vol. II · 28 Desember 2026

## 1. Ringkasan eksekutif

Acuan awal adalah `b7d6d1b317b80f2e27ceb1dfaa147b11d9b66931` di `feat/yudis`. Audit ini membandingkan commit tersebut dengan salinan bersih berisi seluruh perubahan audit. Refaktor mengikuti batas Code Freeze. Tidak ada fitur bisnis, dependensi, algoritma prediksi atau konfigurasi penilaian baru.

**Hasil yang dapat diukur** — kompleksitas siklomatik tertinggi turun dari 33 menjadi 10. Semua komponen terukur di bawah 80 baris. Dua lintasan impor melingkar yang melibatkan tipe hilang. Empat formulir prioritas punya tes untuk masukan, keputusan bisnis, dan data kiriman. Pada Chrome, permintaan sumber FIFO sebelum konfirmasi stok pagi turun dari satu menjadi nol.

**Target internal 90+ belum bisa dipastikan.** Rentang estimasi di bagian 9 melintasi angka 90. Panitia belum memberikan skor resmi untuk perubahan ini.

## 2. Temuan delapan kategori

| Rubrik mesin | Masalah awal | Perbaikan dan bukti |
|---|---|---|
| DRY · 20 | Dua editor produk mengulang foto, identitas, konfirmasi dan pengiriman. Ringkasan bahan dicek ulang di beberapa tempat. | [ProductEditor](../../src/features/catalog/product-editor.tsx) dipakai kedua mode. [summarizePlan](../../shared/planning.ts) menghasilkan kekurangan dan daftar resep kosong sekali. 222 pola token berulang turun menjadi 43. |
| Kompleksitas · 15 | 32 fungsi di atas 10, termasuk parser produk dan transaksi tahap. | [Parser katalog](../../server/planning-flow/catalog.ts) memisahkan identitas, stok awal dan resep. [Produksi](../../server/planning-flow/production-stages.ts) membedakan pengiriman ulang, kapasitas dan pemakaian. Tidak ada fungsi terukur di atas 10. |
| Arsitektur dan coupling · 15 | Kontrak dasbor, satuan olahan dan katalog membentuk dua jalur kembali pada graf statis. | Daftar dan tipe satuan tinggal di [processed-stock.ts](../../shared/processed-stock.ts). Tidak ada siklus pada graf akhir. Relasi impor bertambah 24 saat model draf dan komponen dipisah. |
| Ukuran fungsi · 10 | Lima komponen setidaknya 80 baris. | Formulir fokus pada interaksi. [Chart.js](../../src/components/bread-bar-chart.tsx) memisahkan pembacaan tema dan sumbu dari pembuatan dan penghancuran grafik. Pembacaan SQL dan pencarian kombinasi masih memiliki pengecualian. |
| Kedalaman · 10 | Jalur rencana aktif di ProductionEditor mencapai empat tingkat. | [ActivePlanControls](../../src/features/planning-flow/production/production-page.tsx) menampilkan sisa loyang serta tindakan menutup rencana. Kedalaman maksimum seluruh sumber menjadi tiga. |
| HTML dan CSS · 10 | Saat ukuran layar berubah dari desktop ke 320 px, Laporan sempat selebar 400 px. Judul tabel dan angka bahan terpecah per huruf. | Lebar kanvas dibatasi oleh induknya. [QuantityCell](../../src/features/planning-flow/quantity-cell.tsx) mengikat label dan nilai pada tabel bahan serta laporan. Header tabel tetap tersedia untuk teknologi bantu. |
| Kode tak terpakai · 5 | Tipe dan fungsi lokal diekspor tanpa pemakai eksternal. | Pemeriksaan referensi TypeScript dan pencarian nama mendahului perubahan ekspor. Impor dinamis Chart.js dan alias satuan lintas modul tetap ada. Lint serta pemeriksaan tipe lulus di salinan bersih. |
| React · 15 | Form menyimpan beberapa isian yang selalu direset bersama. Penjualan meminta data lot walau belum boleh mencatat. | Satu draf per tahap dan mutasi. Biaya, peringatan dan kelayakan diturunkan tiap render. [ActiveSale](../../src/features/planning-flow/operations/sales-page.tsx) baru dimuat saat hari terbuka dan stok dikonfirmasi. |

## 3. Cakupan dan berkas

[Daftar 50 berkas aplikasi dan tes](files.md) memuat tautan ke setiap lokasi. Seluruh `src`, `shared` dan `server` diukur. Tim mempertahankan komponen dengan tanggung jawab yang sudah jelas.

| Alur yang ditelusuri | Keputusan |
|---|---|
| Pendaftaran, autentikasi, profil, dasbor | Pisahkan formulir akun dari status masuk dan demo. Nama bakery dinormalisasi pada pendaftaran dan perubahan profil. Periksa zona, urutan jam, kapasitas dan status setup. |
| Produk, resep dan persediaan | Foto tak berubah tidak dikirim ulang. Hanya roti panggang baru yang mengirim stok awal. Resep kosong diizinkan. Baris yang belum lengkap menghalangi penyimpanan. Penerimaan menambah stok, koreksi mengganti saldo fisik. |
| Stok pagi dan perkiraan | Pertahankan konfirmasi manual, batas stok pembuka, tujuh tanggal operasional terbaru dan pembobotan. Impor riwayat memeriksa isi tiap baris sebelum menolak tanggal duplikat. |
| Rencana dan produksi | Pertahankan dua pilihan pembulatan, peringatan yang terikat kondisi bahan terbaru, batas oven dan konfirmasi bertahap. |
| Penjualan, Tutup Hari, olahan dan laporan | Gunakan prasyarat penjualan bersama pada API. Pisahkan status pemulihan draf dari tabel. Pertahankan alokasi dan biaya lot, antrean hasil, satuan per produk, serta angka laporan. |
| Panduan dan shift | Panduan memilih materi sesuai mode. Pada mode shift, dasbor dan produksi membaca status yang sama. Validasi hasil hitung fisik tetap membedakan serah terima dan penutupan harian. |

## 4. Metrik sebelum dan sesudah

| Ukuran | Awal | Akhir |
|---|---:|---:|
| Berkas dalam tiga folder, termasuk CSS | 111 | 118 |
| Sumber TS dan TSX | 106 | 113 |
| Fungsi, termasuk fungsi anonim | 792 | 836 |
| Fungsi di src / shared / server | 476 / 60 / 256 | 496 / 72 / 268 |
| Entri bernama callback dalam inventaris | 477 | 466 |
| Kompleksitas maksimum / fungsi di atas 10 | 33 / 32 | 10 / 0 |
| Komponen mulai 80 baris | 5 | 0 |
| Kedalaman tertinggi / fungsi di atas 3 | 4 / 1 | 3 / 0 |
| Rentang 50 token berbeda / berulang | 64.219 / 222 | 66.053 / 43 |
| Relasi impor lokal / lintasan kembali | 459 / 2 | 483 / 0 |
| Pemanggilan Hook / useState | 203 / 55 | 187 / 42 |
| useEffect / useLayoutEffect / useMemo | 9 / 3 / 3 | 9 / 3 / 3 |
| Tes yang lulus | 25 | 37 |

| Komponen induk | Baris | Kompleksitas | Hook langsung |
|---|---:|---:|---:|
| [ProductForm perencanaan](../../src/features/planning-flow/catalog/product-page.tsx) | 132 → 28 | 33 → 8 | 11 → 3 |
| [PlanEditor](../../src/features/planning-flow/planning/planning-page.tsx) | 90 → 65 | 23 → 9 | 7 → 5 |
| [StageForm](../../src/features/planning-flow/production/stage-form.tsx) | 84 → 60 | 18 → 5 | 5 → 2 |
| [StockAdjustmentForm](../../src/features/inventory/stock-adjustment-form.tsx) | 81 → 49 | 17 → 5 | 6 → 3 |

Angka induk tidak mencakup Hook komponen anak. Misalnya, ProductEditor kini memakai lima Hook langsung dan melayani dua mode. Jumlah fungsi meningkat 44 dan berkas TS/TSX meningkat tujuh. Angka tersebut membantu menilai biaya pemisahan tanggung jawab.

### Cara mengulang pengukuran

Jalankan `npm ci` pada masing-masing salinan. Dari direktori akar salinan yang diukur jalankan `node <lokasi-absolut-measure.mjs> <folder-keluaran>` menggunakan [skrip yang sama](measure.mjs). Skrip memakai ESLint 10.16.0 dari instalasi proyek. Aturan kompleksitas diagnostik bernilai nol hanya untuk mengeluarkan nilai seluruh fungsi. Perintah lint resmi tetap `eslint .` dengan konfigurasi repositori. Pemeriksaan ulang mencocokkan posisi diagnostik secara eksak dan menghitung leluhur berdasarkan tipe simpul AST.

- Panjang inklusif dihitung dari baris pertama sampai terakhir, termasuk isi callback yang juga punya baris inventaris sendiri. Komponen dikenali dari nama berawalan huruf kapital di TSX. Hook dihitung dari pemanggilan `useX` pada fungsi pemilik terdekat, termasuk Hook aplikasi.
- Kedalaman menghitung if, else-if sebagai if anak, kondisi ternary, loop, switch dan try di dalam fungsi yang sama. Ekspresi logika dihitung oleh kompleksitas ESLint. Kedalaman JSX tidak dihitung sebagai struktur kendali.
- Graf mencakup impor lokal TS/TSX, termasuk tipe, ekspor ulang dan impor dinamis literal. Dua jalur awal melibatkan tipe. Temuan ini tidak membuktikan adanya kegagalan saat runtime.
- Pola duplikat berarti rangkaian persis 50 token berurutan yang muncul lebih dari sekali. Jendela bertumpang tindih, komentar dan spasi diabaikan, nama serta literal dipertahankan. Nilai ini bukan persentase JSCPD. Daftar lokasi menggabungkan baris yang sama. CSS diperiksa secara terpisah lewat tampilan dan inspeksi aturan.
- Inventaris awal memuat [ringkasan](before/summary.json), [fungsi](before/functions.csv), [impor](before/imports.csv) dan [pengulangan](before/duplicates.txt). Inventaris akhir memuat [ringkasan](after/summary.json), [fungsi](after/functions.csv), [impor](after/imports.csv) dan [pengulangan](after/duplicates.txt).

## 5. Fungsi yang lebih sederhana

[Perbandingan 26 fungsi](improvements.csv) memasangkan nama dan jalur berkas yang unik dengan ejaan persis. Kolom baris awal dan akhir mengarah ke versi masing-masing. Callback anonim dan nama ganda seperti `submit` tetap tercatat di kedua inventaris, tanpa dipasangkan secara spekulatif.

Tiga contoh di luar formulir adalah `parseProduct` perencanaan dari 28 ke 9, `parseImportedHistory` dari 16 ke 7, serta `SelectedSale` dari 14 ke 3. Pada contoh terakhir, komponen baru `ActiveSale` memiliki kompleksitas 10. Ia memiliki pemuatan lot dan interaksi penjualan selama produk sudah bisa dijual.

## 6. Duplikasi yang dihilangkan

- Kedua mode memakai satu editor untuk identitas, validasi pilihan jenis, pemrosesan foto, konfirmasi, penyimpanan dan pemberitahuan. Mode shift tetap membatasi pembuatan olahan. API memakai `parseProductIdentity` yang sama, lalu menerapkan aturan per mode.
- `MAX_RECIPE_LINES` menjadi batas tunggal di editor resep dan parser API. Pemeriksaan kode katalog dan nama digunakan kembali untuk bahan dan produk.
- `summarizePlan` memberi `shortages` dan `hasShortage` kepada tabel bahan, rekomendasi, draf dan server. Perubahan pilihan membatalkan persetujuan. Pembaruan stok membuat peringatan dievaluasi lagi.
- `assessStageUsage` memeriksa kelengkapan dan kekurangan, kemudian menghitung biaya dengan harga yang diterima. UI memakai bahan yang ditampilkan. Server memakai hasil baca terkunci.
- `buildStockAdjustment` menyusun penerimaan atau koreksi beserta saldo acuan. `stockAfterAdjustment` menghitung saldo. `readSalesProduct` menyatukan prasyarat penjualan dan pencatatan stok habis.
- `shiftStatus` menentukan status operasional dan tindakan pada dua layar. `QuantityCell` menampilkan angka dan label terkait pada dua tabel sempit.

Pola tersisa antara lain pemuatan halaman detail produk kedua mode, impor komponen olahan dan struktur tabel pilihan produk. Pemanggilan untuk menyegarkan stok berbeda antarmode. Menambahkan pembungkus generik hanya untuk menghilangkan kemiripan tersebut akan menyulitkan penelusuran.

## 7. Keputusan arsitektur

**Draf dan efek.** React menyimpan masukan pengguna dan identitas transaksi. Fungsi di [produk](../../src/features/planning-flow/catalog/product-draft.ts), [rencana](../../src/features/planning-flow/planning/plan-draft.ts), [tahap](../../src/features/planning-flow/production/stage-draft.ts) dan [persediaan](../../src/features/inventory/adjustment-draft.ts) menghitung keputusan dan payload. Pembuatan UUID terpisah dari penilaian draf. Tombol simpan memanggil aksi asinkron setelah keputusan valid. ID tahap atau koreksi tetap sama selama percobaan ulang tanpa mengganti jenis transaksi.

**Sumber data.** Draf Rencana disimpan sementara di workspace untuk perjalanan ke Persediaan pada tanggal yang sama. Draf Tutup Hari dipulihkan berdasarkan kode produk saat Muat ulang data. Nilai yang bisa dihitung, termasuk sisa loyang dan biaya taksiran, tidak disalin ke state. Pencarian alternatif yang mahal tetap memakai memo. Semua sembilan efek biasa dan tiga efek tata letak ditelusuri. Tugasnya mencakup pembatalan fetch, perubahan stok antarjendela, session expiry, fokus dan dialog, sidebar, reset input, waktu toast, animasi serta siklus hidup grafik.

**Penyimpanan.** Express mengenali bakery dari sesi. [Penguncian per bakery](../../server/database.ts) dan [penguncian hari](../../server/planning-flow/day-transaction.ts) melindungi operasi yang terkait. Pengiriman ulang identik dibedakan dari ID sama dengan isi berbeda. Harga dan jumlah bahan disimpan pada tahap. Laporan tetap membaca biaya limbah historis. Draf belum memotong bahan, konfirmasi produksi memotong bahan aktual, dan mode shift menunggu closing.

**Penamaan dan batas modul.** Nilai berbobot, gram, loyang, satuan produk serta rupiah memiliki makna terpisah. Contoh nama yang ditelusuri meliputi `afterGrams`, `costPerBreadIdr`, `missingGrams`, `usedTrays` dan `previousTrays`. Kontrak API lama dipertahankan agar klien dan server tetap kompatibel.

## 8. Bukti pengujian

[Catatan verifikasi](verification.md) merinci urutan, hasil, kasus negatif dan bukti browser. Lihat [tes draf](../../tests/forms.test.ts), [tes rencana dan produksi](../../tests/planning.test.ts), [tes transaksi](../../tests/operations.test.ts) serta [regresi Tutup Hari](../../tests/closing.test.ts).

## 9. Estimasi internal menurut kategori

Kisaran berikut adalah penilaian teknis tim berdasarkan bukti di atas. Ujung bawah memberi penalti lebih besar pada keterbatasan alat, fungsi besar, dan jalur yang belum diuji. Ujung atas mengasumsikan penilaian lebih menekankan frontend dan keterbacaan. Tidak ada konversi resmi dari hitungan lokal menjadi poin.

| Kategori | Estimasi | Dasar dan ketidakpastian |
|---|---:|---|
| DRY | 17–19 / 20 | Aturan bersama dan pengurangan pola identik terukur. Detektor token lokal tidak mengenali semua kemiripan semantik. |
| Kompleksitas | 14–15 / 15 | Maksimum 10 dengan ESLint. Perhitungan operator dan callback panitia mungkin berbeda. |
| Arsitektur | 13–14 / 15 | Graf bebas siklus dan model teruji mandiri. Relasi impor bertambah dan sebagian rute tetap terkelompok. |
| Ukuran | 8–9 / 10 | Semua komponen terukur di bawah 80 baris. Beberapa fungsi SQL dan algoritma tetap panjang. |
| Kedalaman | 9–10 / 10 | Maksimum tiga tingkat menurut AST. Kerumitan JSX bersyarat masih perlu penilaian manusia. |
| Web | 8–9 / 10 | Alur keyboard dan lima lebar diverifikasi di Chrome. Pembaca layar dan mesin browser lain belum diuji. |
| Kode mati | 4–5 / 5 | Lint bersih pada snapshot, pemeriksaan referensi dan ekspor. Cakupan pemakaian CSS dinamis terbatas. |
| React | 13–14 / 15 | State berkurang, pemuatan lot ditunda, pengujian draf dan efek nyata. Belum ada pengukuran profil render katalog besar. |

Jumlah rentang **86–95 dari 100**. Target internal 90+ berada di dalam rentang. Belum ada dasar untuk mengklaim target tercapai atau menetapkan nilai akhir lomba.

Technical Meeting slide 5–11 mencakup gerbang instalasi dan build, fokus audit React, delapan kategori mesin, Code Freeze dan wawancara. Guidebook halaman cetak 12 dan 15–16 memuat integritas dan aspek lomba. Bobot Clean Code dan Arsitektur sebesar 35% adalah bobot aspek. Formula proposal 20%, audit 40%, juri 40% pada Guidebook berbeda dari mesin 40% dan juri 60% pada Technical Meeting. Keduanya tidak digabungkan.

## 10. Risiko tersisa

- `recommendAlternative` tetap 45 baris agar batas kunjungan, stok dan rekursi berada pada lingkup yang sama. Untuk katalog besar, hasil bisa berhenti pada kombinasi layak terbaik yang sudah ditemukan.
- `readForecasts`, `readClosing`, `recordClosing` dan `readDashboard` memuat SQL atau urutan penulisan yang masih lebih panjang dari pedoman 40 baris. Memecah teks SQL atau transaksi hanya demi jumlah baris dapat menyulitkan audit urutan penguncian.
- Pemulihan formulir berlaku dalam alur Muat ulang data. Menutup tab atau menekan F5 menghapus draf lokal. Perpindahan fokus dan kejadian storage bisa sama-sama memicu pembacaan stok. Keakuratan stok diprioritaskan.
- Lint di folder kerja utama melaporkan empat variabel tak terpakai di `.github/modernize/.runtime/agent-hooks/guardModernizeDelegation.mjs` pada baris 1, 214, 225 dan 426. Hook lokal ini tidak dilacak Git. Tidak ada perubahan konfigurasi, pengecualian tambahan atau penonaktifan lint.
- Perubahan lokal yang sudah ada di `AGENTS.md`, `ai-memory.md`, `src/components/selection-button.tsx`, `.codex/`, `.opencode/`, diagram Draw.io dan `output/` dipertahankan. Atribut tinggi SVG panah pada salinan lokal mengandung garis miring terbalik setelah angka 12. Snapshot audit memakai versi commit untuk atribut tersebut.

## 11. Pemeriksaan yang belum dilakukan

Belum ada mesin penilaian panitia, hasil JSCPD resmi, GitHub Actions untuk perubahan lokal, uji beban produksi, pengukuran cakupan cabang, Safari, Firefox, perangkat fisik, atau uji pembaca layar. Tidak ada akses ke data operasional toko selama verifikasi. Hasil simulasi belum membuktikan pengurangan surplus di toko nyata.

## 12. Naskah bedah kode

[Naskah dua menit untuk tiga anggota](interview.md#naskah-dua-menit) memakai angka dari simulasi toko baru.

## 13. Prediksi pertanyaan juri

[Tanya jawab teknis](interview.md#pertanyaan-teknis-yang-mungkin-diajukan) mencakup WMA, kapasitas, harga historis, validasi, kegagalan, isolasi, rollback dan alasan mempertahankan fungsi panjang.
