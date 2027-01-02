import { dailySteps } from "../../../lib/daily-steps";
import { pageTopic, type GuideTopic } from "../../guide/guide-content";

const [, , , productionStep, salesStep, closingStep] = dailySteps;

const production: GuideTopic = {
  ...pageTopic(productionStep),
  purpose: "Langkah 4. Menunjukkan target koki, lalu mencatat roti yang selesai dipanggang.",
  before: ["Produk sudah punya rencana dan resep, dan semua bahan resepnya punya harga."],
  steps: [
    "Lihat Target hari ini untuk sisa loyang semua produk. Tabel Target per produk menunjukkan rinciannya.",
    "Setelah satu tahap selesai dipanggang, pilih produknya di tabel.",
    "Isi Loyang tahap ini dan Tambahan roti jadi dengan hasil tahap itu saja.",
    "Cocokkan berat bahan yang benar-benar dipakai.",
    "Pilih tombol Konfirmasi, periksa lagi angkanya di pertanyaan yang muncul, lalu pilih Catat tahap.",
    "Ulangi untuk tahap berikutnya. Setelah semua loyang satu roti tercatat, halaman pindah sendiri ke roti berikutnya.",
  ],
  fields: [
    { name: "Loyang tahap ini", rule: "Wajib, 1 sampai sisa loyang", text: "Loyang yang baru selesai, bukan total sehari. Rencana 7 loyang boleh dicatat 4 dulu, lalu 3." },
    { name: "Tambahan roti jadi", rule: "Wajib, 0 sampai hasil penuh loyangnya", text: "Roti layak jual yang benar-benar keluar dari oven. Boleh lebih sedikit dari hasil penuh. Isi 0 jika semuanya gagal." },
    { name: "Pemakaian bahan aktual", rule: "Wajib, satu isian per bahan, dalam gram", text: "Terisi dari resep. Ubah jika pemakaiannya berbeda. Stok bahan berkurang sebesar angka ini." },
  ],
  buttons: [
    { name: "Tutup rencana", text: "Menghentikan rencana satu produk sebelum hari berakhir, misalnya karena bahannya habis. Rencananya tidak bisa dibuka lagi hari ini." },
    { name: "Tambah loyang", text: "Muncul setelah semua loyang tercatat, atau saat rencananya 0 loyang. Membuka Rencana produksi untuk menambah target." },
    { name: "Bandingkan pilihan batch", text: "Muncul jika roti itu belum punya rencana. Membuka Rencana produksi. Batch berarti satu loyang penuh." },
    { name: "Isi resep", text: "Muncul jika produk belum punya resep. Membuka detail produknya." },
  ],
  readings: [
    { name: "Sisa loyang", text: "Loyang rencana dikurangi loyang yang sudah dicatat." },
    { name: "Rencana, Jadi, dan Sudah jadi", text: "Jumlah roti jika semua loyang terisi penuh, dan jumlah roti yang benar-benar jadi." },
    { name: "Biaya bahan", text: "Berat bahan yang dipakai dikali harga per kg. Biaya ini melekat pada roti tersebut, walau harga bahannya berubah kemudian." },
    { name: "Selesai", text: "Semua loyang di rencana sudah dicatat." },
    { name: "Tidak dibuat dan Belum ada", text: "Rencananya 0 loyang, atau roti itu belum punya rencana hari ini." },
    { name: "Ditutup", text: "Rencananya sudah dihentikan. Roti tidak terealisasi adalah roti yang direncanakan tetapi tidak jadi dibuat." },
    { name: "Tahap terkonfirmasi", text: "Daftar tahap yang sudah disimpan hari ini, terbaru di atas." },
  ],
  notes: [
    "Tahap yang sudah dicatat tidak bisa diubah atau dihapus.",
    "Bahan berkurang dan stok roti bertambah saat tahap dikonfirmasi, bukan saat rencana disimpan.",
  ],
};

const sales: GuideTopic = {
  ...pageTopic(salesStep),
  purpose: "Langkah 5. Mencatat roti yang terjual dan roti yang masih dicari pembeli setelah stok habis. Judul halamannya Penjualan hari ini.",
  before: ["Stok pagi produknya sudah dikonfirmasi."],
  steps: [
    "Pilih produk di tabel, isi Jumlah terjual, lalu pilih Simpan penjualan. Boleh dicatat berkali-kali dalam sehari.",
    "Saat stoknya 0, formulir berganti menjadi Catat stok habis. Isi berapa roti lagi yang masih dicari pembeli jika kamu tahu, lalu pilih Simpan catatan. Satu pembeli yang ingin 5 roti dihitung 5.",
    "Pembeli masih berdatangan? Pilih Tambah loyang untuk menambah rencana.",
    "Salah catat? Buka penjualannya di Koreksi penjualan.",
  ],
  fields: [
    { name: "Jumlah terjual", rule: "Wajib, 1 sampai stok yang tersedia", text: "Roti yang terjual pada catatan ini, bukan total sehari." },
    { name: "Permintaan yang belum terpenuhi", rule: "Opsional", text: "Roti yang masih dicari pembeli setelah stok habis, dihitung untuk seharian. Isi 0 jika semua terlayani, kosongkan jika tidak tahu. Angka baru menggantikan angka lama." },
    { name: "Asal roti di Koreksi penjualan", rule: "Wajib, jumlahnya sama dengan penjualan itu", text: "Aplikasi menganggap roti yang dibuat lebih dulu terjual lebih dulu. Jika yang terjual ternyata roti yang lebih baru, pindahkan angkanya ke jam pembuatan yang benar." },
  ],
  buttons: [
    { name: "Simpan koreksi asal", text: "Mengganti asal roti tanpa mengubah jumlah terjual." },
    { name: "Hapus penjualan", text: "Mengembalikan roti ke stok. Jika jumlahnya salah, hapus lalu catat lagi. Catatan stok habis yang dibuat setelah penjualan itu ikut terhapus." },
    { name: "Perbarui permintaan yang belum terpenuhi", text: "Muncul jika ada stok lagi setelah sempat habis. Misalnya tadi tertulis 7 roti belum terpenuhi, lalu 5 di antaranya akhirnya terjual. Ganti angkanya menjadi 2 supaya tidak terhitung dua kali." },
  ],
  readings: [
    { name: "Tersedia", text: "Stok siap jual, yaitu stok pagi ditambah roti jadi dikurangi yang terjual." },
    { name: "Asal stok FIFO", text: "Kelompok roti yang akan keluar, mulai dari yang tertua. Ada 4 roti kemarin dan 48 roti pagi ini, lalu terjual 10: aplikasi mengambil 4 dari kemarin dan 6 dari pagi ini." },
    { name: "Produksi 08.15, Stok pagi, Stok tercatat", text: "Nama asal roti: tahap yang dicatat pukul 08.15, stok awal yang ditulis saat produk didaftarkan, dan stok lama yang asalnya tidak diketahui." },
    { name: "Data permintaan", text: "Terjual ditambah permintaan yang belum terpenuhi. Angka inilah yang dipakai perkiraan." },
    { name: "Stok habis", text: "Tidak ada lagi roti yang bisa dijual." },
    { name: "Belum diperiksa", text: "Stok pagi produk itu belum dikonfirmasi." },
  ],
  notes: [
    "Penjualan yang menghabiskan stok otomatis ditandai stok habis, dengan permintaan yang belum diketahui. Lengkapi angkanya jika kamu tahu.",
    "Jika roti habis lagi setelah produksi tambahan, isi ulang catatan stok habisnya.",
    "Penjualan bisa dibetulkan sampai hari ditutup. Produk olahan dicatat di Olahan sisa, bukan di sini.",
  ],
};

const closing: GuideTopic = {
  ...pageTopic(closingStep),
  purpose: "Langkah 6. Memilah semua roti yang tersisa, lalu mengunci catatan hari itu.",
  before: ["Semua penjualan dan hasil produksi hari itu sudah dicatat.", "Stok pagi semua produk sudah dikonfirmasi."],
  steps: [
    "Hitung roti yang tersisa di toko, lalu cocokkan dengan Sisa tercatat.",
    "Bagi sisa setiap roti ke Simpan, Olah, Alihkan, dan Buang sampai jumlahnya sama dengan sisanya.",
    "Jika mengisi Olah, pilih Tujuan olahan untuk roti tersebut.",
    "Pilih Simpan dan tutup hari, lalu Konfirmasi tutup hari. Jika ada yang diolah, tombolnya bertuliskan Tutup hari dan buka olahan.",
    "Saat toko buka lagi, kembali ke halaman ini dan pilih Mulai hari berikutnya.",
  ],
  fields: [
    { name: "Simpan", rule: "Opsional, kosong dihitung 0", text: "Masih layak dan akan dijual lagi. Diperiksa ulang di stok pagi hari berikutnya." },
    { name: "Olah", rule: "Opsional, kosong dihitung 0", text: "Dijadikan produk lain, misalnya roti kering." },
    { name: "Alihkan", rule: "Opsional, kosong dihitung 0", text: "Keluar untuk donasi, promo, atau dimakan sendiri. Tidak dihitung terjual dan tidak dihitung limbah." },
    { name: "Buang", rule: "Opsional, kosong dihitung 0", text: "Menjadi limbah. Jumlah dan biaya bahannya tampil di Laporan & Waste Analysis." },
    { name: "Tujuan olahan", rule: "Wajib jika Olah diisi", text: "Produk berjenis Olahan yang akan dihasilkan. Jika daftarnya kosong, pilih Daftarkan produk olahan." },
  ],
  buttons: [
    { name: "Muat ulang data", text: "Muncul setelah penyimpanan gagal. Mengambil angka terbaru tanpa menghapus isian yang masih berlaku." },
    { name: "Mulai hari berikutnya", text: "Ada di atas halaman setelah hari ditutup. Membuka tanggal sesudahnya dan pindah ke Periksa stok pagi. Bisa ditekan pada malam yang sama. Jika tanggalnya lebih jauh dari besok, aplikasi bertanya dulu." },
    { name: "Mulai hari ini", text: "Muncul jika toko sempat tidak buka. Melompati hari libur. Hari yang dilompati tidak masuk laporan dan perkiraan, dan tidak bisa dibuka lagi." },
    { name: "Mulai, diikuti tanggal", text: "Muncul di sebelah Mulai hari ini. Membuka tepat sehari setelah hari yang ditutup, untuk menyusul catatan yang tertinggal." },
  ],
  readings: [
    { name: "Produksi aktual", text: "Roti yang jadi dari semua tahap hari itu." },
    { name: "Sisa tercatat", text: "Stok pagi ditambah produksi aktual dikurangi terjual." },
    { name: "Belum dipilah dan Kelebihan", text: "Belum dipilah berarti masih ada roti sisa yang belum kamu bagi. Kelebihan berarti jumlah yang kamu isi lebih banyak dari sisanya. Hari ini tidak bisa ditutup selama salah satunya masih tampil." },
    { name: "Habis, tetapi permintaan yang belum terpenuhi masih kosong", text: "Roti yang habis tanpa catatan berapa lagi yang dicari pembeli. Isi dulu di Catat penjualan jika kamu tahu, karena setelah hari ditutup angkanya tidak bisa ditambahkan." },
    { name: "Biaya bahan yang terbuang", text: "Biaya bahan dari roti yang kamu isi di Buang. Bukan harga jualnya." },
    { name: "Biaya belum lengkap", text: "Ada roti dibuang yang biaya bahannya tidak diketahui, misalnya stok awal yang biayanya dikosongkan." },
    { name: "Pemakaian bahan aktual", text: "Total gram tiap bahan dari semua tahap produksi hari itu." },
  ],
  notes: [
    "Hari yang sudah ditutup tidak bisa dibuka lagi. Penjualan, produksi, dan pemilahannya terkunci.",
    "Jika hitunganmu berbeda dari Sisa tercatat, betulkan dulu penjualannya di Catat penjualan, stok paginya di Periksa stok pagi, atau catat loyang yang tertinggal di Produksi hari ini. Halaman ini tidak punya kolom untuk selisihnya.",
    "Roti tertua dibuang lebih dulu, lalu dialihkan, lalu diolah. Yang disimpan adalah roti terbaru.",
    "Roti yang tidak layak saat pagi sudah tercatat terpisah. Jangan dimasukkan lagi ke Buang.",
  ],
};

const processed: GuideTopic = {
  id: "roti-kering",
  label: "Olahan sisa",
  path: "/roti-kering",
  purpose: "Mencatat hasil pengolahan roti sisa, lalu mencatat saat hasilnya terjual atau keluar. Judul halamannya Olahan sisa roti.",
  before: ["Ada roti yang diisi di Olah saat tutup hari."],
  steps: [
    "Setelah pengolahan selesai, cari kartunya di Antrean dan hasil olahan. Isi Jumlah hasil, lalu pilih Konfirmasi hasil.",
    "Saat produk olahan keluar, cari kartunya di Stok olahan. Pilih Jenis stok keluar, isi Jumlah keluar, lalu pilih Catat stok keluar.",
  ],
  fields: [
    { name: "Jumlah hasil", rule: "Wajib, mulai dari 0", text: "Yang benar-benar jadi, dalam keping, bungkus, atau porsi. 20 roti tidak berarti 20 bungkus. Isi 0 jika semuanya gagal." },
    { name: "Jenis stok keluar", rule: "Pilih satu", text: "Penjualan jika dibeli pelanggan. Pengeluaran lain jika rusak, dibagikan, atau dimakan sendiri." },
    { name: "Jumlah keluar", rule: "Wajib, 1 sampai stok olahan", text: "Jumlah yang keluar pada catatan ini." },
  ],
  buttons: [{ name: "Tampilkan semua olahan", text: "Muncul jika halaman dibuka dari Tutup hari atau Laporan. Dari Tutup hari hanya tampil olahan tanggal itu, dari Laporan hanya olahan yang kamu pilih." }],
  readings: [
    { name: "Kartu antrean", text: "Tanggal hari kerja saat roti itu dipisahkan untuk diolah, dan daftar rotinya. Roti dengan tujuan yang sama pada satu hari digabung dalam satu kartu." },
    { name: "Hasil dikonfirmasi", text: "Hasilnya sudah masuk stok olahan." },
  ],
  notes: [
    "Halaman ini bisa dipakai kapan saja, juga setelah hari ditutup.",
    "Hasil yang sudah dikonfirmasi dan stok keluar tidak bisa diubah. Periksa angkanya di pertanyaan yang muncul.",
  ],
};

const report: GuideTopic = {
  id: "laporan",
  label: "Laporan & Waste Analysis",
  path: "/laporan",
  purpose: "Membaca hasil satu hari dan membandingkannya dengan hari-hari sebelumnya. Tidak ada data yang berubah di sini.",
  steps: [
    "Pilih Tanggal operasional.",
    "Baca angka besar di atas, lalu bandingkan rencana dan hasilnya di Rencana dan realisasi.",
    "Lihat Waste Analysis untuk tahu roti mana yang paling banyak dibuang.",
    "Lihat Perkembangan hari terakhir untuk tahu apakah sisa roti berkurang tanpa membuat pembeli kehabisan.",
  ],
  fields: [{ name: "Tanggal operasional", rule: "Pilih satu", text: "Hari yang ingin dilihat, sampai 120 hari kerja terakhir. Hari libur tidak bisa dipilih." }],
  readings: [
    { name: "Terjual", text: "Roti yang terjual hari itu. Penjualan olahan tidak termasuk." },
    { name: "Surplus, atau Belum terjual", text: "Roti yang tersisa saat tutup hari. Belum tentu terbuang. Selama hari masih berjalan tulisannya Belum terjual." },
    { name: "Diolah", text: "Roti yang masuk pilihan Olah." },
    { name: "Dibuang", text: "Roti yang dibuang saat tutup hari ditambah roti simpanan yang tidak layak saat pagi, beserta biaya bahannya. Biaya belum tersedia berarti sebagian rotinya tidak punya catatan biaya." },
    { name: "Asal limbah hari ini", text: "Muncul jika ada roti yang terbuang atau loyang yang gagal seluruhnya. Roti yang dibuang saat tutup hari dipisahkan dari yang tidak layak saat pagi, lengkap dengan biaya bahannya." },
    { name: "Rencana, Stok pagi, Jadi, Terjual, Sisa", text: "Roti yang ditargetkan, yang sudah ada saat pagi, yang benar-benar dibuat, yang terjual, dan yang tersisa. Sisa adalah stok pagi ditambah jadi dikurangi terjual. Contoh: stok pagi 4, jadi 84, terjual 83, maka sisa 5." },
    { name: "Perkembangan hari terakhir", text: "Terisi setelah dua hari ditutup, paling banyak 7 hari kerja. Permintaan adalah roti terjual ditambah yang belum terpenuhi." },
    { name: "Waste Analysis", text: "Ke mana sisa setiap roti pergi: disimpan, diolah, dialihkan, atau dibuang saat tutup hari. Roti yang paling banyak dibuang ada di atas. Grafiknya menjumlahkan semua roti." },
    { name: "Terpenuhi", text: "Roti terjual dibagi roti yang diminta. Contoh: 83 terjual dan 7 lagi masih dicari pembeli berarti 83 dari 90, atau 92,2%. Dibulatkan ke bawah, jadi 100% hanya muncul jika semua permintaan yang tercatat terlayani." },
    { name: "Paling tinggi, dan Belum diketahui", text: "Ada roti yang habis, tetapi berapa roti lagi yang masih dicari pembeli tidak dicatat. Angka sebenarnya bisa lebih rendah." },
    { name: "Tidak ada pembeli", text: "Hari itu tidak ada roti yang terjual dan tidak ada permintaan yang dicatat." },
    { name: "Kalimat perbandingan", text: "Membandingkan dengan hari kerja sebelumnya. Warnanya hijau hanya jika sisa berkurang, yang dibuang tidak bertambah, dan bagian yang terpenuhi tidak turun." },
    { name: "Hasil dan stok keluar olahan", text: "Olahan dari roti hari itu, dan produk olahan yang terjual atau keluar pada hari kerja itu. Menunggu hasil berarti jumlahnya belum dikonfirmasi di Olahan sisa. Gagal berarti hasilnya 0." },
  ],
  notes: ["Laporan hari yang masih berjalan sudah bisa dibuka. Pemilahannya muncul setelah tutup hari."],
};

export const shopTopics = [production, sales, closing];
export const resultTopics = [processed, report];
