# Cara PorsiPas menghitung

Semua rumus di halaman ini ada di folder [`shared/`](../shared/) sebagai fungsi biasa. Formulir di browser dan API di server memanggil fungsi yang sama, dan tes menjalankannya tanpa browser maupun database.

Contoh angkanya mengikuti [panduan 10 menit di README](../README.md#coba-alurnya-dalam-10-menit).

## Permintaan satu hari

```text
permintaan = roti terjual + permintaan yang belum terpenuhi
```

Roti yang habis sebelum toko tutup bisa membuat angka terjual lebih kecil dari permintaannya. Contohnya, 60 roti terjual lalu 5 lagi masih dicari pembeli. Permintaan hari itu 65 roti.

Kalau stok habis dan tidak ada yang tahu berapa pembeli yang pulang, jumlah tambahannya dicatat sebagai **belum diketahui**, bukan 0. Perkiraan tetap memakai jumlah terjual, tetapi harinya diberi tanda belum lengkap. Kalau roti habis lagi setelah produksi tambahan, jumlahnya kembali belum diketahui sampai staf mengisi ulang.

Kode: [`shared/forecast.ts`](../shared/forecast.ts)

## Perkiraan untuk hari ini

PorsiPas memakai tujuh hari operasional terbaru dari setiap produk. Tanggalnya tidak harus berurutan, jadi hari libur tidak menarik angkanya turun. Kalau catatan belum tujuh hari, perkiraan diisi sendiri.

| Hari | 1 | 2 | 3 | 4 | 5 | 6 | 7 |
|---|---:|---:|---:|---:|---:|---:|---:|
| Permintaan | 71 | 74 | 77 | 80 | 83 | 86 | 89 |
| Bobot WMA | 1 | 2 | 3 | 4 | 5 | 6 | 7 |

```text
WMA = (71×1 + 74×2 + 77×3 + 80×4 + 83×5 + 86×6 + 89×7) / 28 = 2324 / 28 = 83
SMA = (71 + 74 + 77 + 80 + 83 + 86 + 89) / 7               =  560 / 7  = 80
```

WMA dipakai untuk rencana. SMA hanya pembanding.

### Seberapa meleset keduanya

[`tests/forecast-accuracy.test.ts`](../tests/forecast-accuracy.test.ts) memperkirakan setiap hari dari tujuh hari sebelumnya, lalu menghitung rata-rata selisih mutlaknya (MAE) selama 28 hari. Semakin kecil semakin baik.

| Pola permintaan buatan | MAE WMA | MAE SMA |
|---|---:|---:|
| Naik 2 roti setiap hari | **6,00** | 8,00 |
| Naik turun sedikit di sekitar 80 | 3,46 | **3,18** |
| Ramai setiap akhir pekan | 15,59 | **13,63** |

- Saat permintaan bergerak ke satu arah, WMA lebih cepat mengikuti.
- Saat permintaan stabil, SMA sedikit lebih tenang karena tidak mengejar naik turun harian.
- Keduanya tidak mengenal pola mingguan. Untuk hari yang biasanya ramai, staf bisa mengubah jumlah loyang di rencana.

Halaman **Perkiraan permintaan** menghitung angka yang sama dari catatan toko itu sendiri. Setiap produk diuji pada paling banyak tujuh hari terakhir yang punya tujuh catatan sebelumnya. Hari yang permintaannya tidak diketahui dilewati. Tes dan halaman itu memakai fungsi yang sama, `meanErrors`.

Pada pola naik, tes yang sama membandingkan rencana dari WMA dengan membuat jumlah yang sama setiap hari. Keduanya memakai loyang penuh berisi 12 roti. Jumlah tetap terkecil yang melayani sedikitnya sebanyak rencana WMA adalah 10 loyang, yaitu 120 roti.

| Selama 28 hari | Permintaan terpenuhi | Sisa roti |
|---|---:|---:|
| Rencana dari WMA | 97,9% | **28** |
| Tetap 120 roti per hari | 99,3% | 552 |

Permintaan di tabel ini buatan. Hasilnya menjelaskan perilaku rumus dan bukan bukti penghematan di toko sungguhan.

## Berapa loyang

```text
perlu dibuat = perkiraan − sudah terjual − stok siap jual = 83 − 0 − 4 = 79 roti
```

Satu loyang berisi 12 roti, jadi 79 tidak pas. PorsiPas menampilkan pembulatan ke bawah dan ke atas.

| Pilihan | Dibuat | Tersedia | Akibat |
|---|---:|---:|---|
| 6 loyang | 72 | 76 | Kurang 7 roti |
| 7 loyang | 84 | 88 | Surplus 5 roti |

Yang terpilih lebih dulu adalah pembulatan ke atas, karena permintaan didahulukan. Staf bisa memilih yang lain atau mengisi sendiri jumlahnya. Kebutuhan bahan dijumlahkan dari semua produk sebelum dibandingkan dengan stok, karena beberapa roti memakai tepung yang sama. Jumlah loyang dari semua produk juga tidak boleh melewati kapasitas oven sehari.

Kalau bahan atau oven tidak cukup, PorsiPas mencari kombinasi loyang yang memenuhi permintaan sebanyak mungkin. Kalau ada beberapa yang sama baik, dipilih yang surplusnya paling kecil. Pencarian berhenti setelah 50.000 langkah, dan halaman memberi tahu kalau hasilnya belum tentu yang terbaik.

Kode: [`shared/planning.ts`](../shared/planning.ts)

## Biaya per roti

Biaya dihitung saat tahap produksi dikonfirmasi, dari bahan yang benar-benar terpakai dan harga pada saat itu.

| Bahan | Terpakai | Harga per kg | Biaya |
|---|---:|---:|---:|
| Tepung | 2.800 g | Rp12.000 | Rp33.600 |
| Cokelat | 840 g | Rp90.000 | Rp75.600 |
| Gula | 420 g | Rp16.000 | Rp6.720 |
| **Total untuk 82 roti** | | | **Rp115.920** |

```text
biaya per roti = 115.920 / 82 = 1.413,66, dibulatkan menjadi Rp1.414
```

Angka ini disimpan bersama lot rotinya. Harga bahan yang berubah besok tidak mengubah biaya hari ini. Produksi tidak bisa dikonfirmasi selama ada bahan tanpa harga. Stok awal yang biayanya dikosongkan membuat biaya limbahnya **belum lengkap**, bukan Rp0. Loyang yang gagal seluruhnya tidak punya roti yang menanggung biayanya, jadi biayanya tampil sendiri di laporan.

Kode: [`shared/production.ts`](../shared/production.ts)

## Roti mana yang keluar lebih dulu

Setiap tahap produksi menjadi satu lot. Penjualan mengambil lot tertua lebih dulu (FIFO). Stok awal hari itu selalu dianggap lebih tua daripada roti yang dibuat pada hari yang sama. Kalau roti yang diambil ternyata dari lot lain, staf bisa mengoreksi asalnya tanpa mengubah jumlah terjual. Kalau hitungan stok pagi dibetulkan, FIFO dihitung ulang untuk penjualan hari itu, kecuali yang asalnya sudah dipilih staf.

Kode: [`shared/bread-stock.ts`](../shared/bread-stock.ts)

## Tutup hari

```text
sisa = stok pagi + roti jadi − terjual = 4 + 82 − 76 = 10
simpan 4 + olah 3 + alihkan 1 + buang 2 = 10
```

Hari hanya bisa ditutup kalau jumlah empat pilihan sama dengan sisa untuk setiap produk. Biaya roti yang dibuang memakai biaya lot tertua yang masih tersisa: 2 × Rp1.414 = **Rp2.828**.

Roti simpanan yang ternyata tidak layak jual besok paginya dicatat sebagai limbah hari itu, terpisah dari limbah saat tutup hari.

Kode: [`shared/closing.ts`](../shared/closing.ts)

## Kapan surplus dianggap membaik

```text
pemenuhan = roti terjual / permintaan
```

Sisa roti mudah dikecilkan dengan memproduksi sedikit, tetapi pembeli jadi kehabisan. Karena itu laporan hanya menandai kemajuan kalau sisa turun, roti yang dibuang tidak bertambah, **dan** pemenuhan tidak turun dibanding hari sebelumnya. Hari yang permintaannya tidak diketahui, atau tanpa pembeli sama sekali, tidak dibandingkan.

Kode: [`shared/reports.ts`](../shared/reports.ts)
