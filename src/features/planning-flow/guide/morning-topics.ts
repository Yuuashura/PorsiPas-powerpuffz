import { MAX_RECORDED_UNIT_COUNT } from "../../../../shared/counts";
import { FORECAST_HISTORY_DAYS, TESTED_FORECAST_DAYS } from "../../../../shared/forecast";
import { MAX_PLANNED_TRAYS } from "../../../../shared/production";
import { dailySteps } from "../../../lib/daily-steps";
import { formatNumber } from "../../../lib/format";
import { pageTopic, type GuideTopic } from "../../guide/guide-content";

const [morningStep, forecastStep, planStep] = dailySteps;
const breadCount = `0 sampai ${formatNumber(MAX_RECORDED_UNIT_COUNT)}`;

const dashboard: GuideTopic = {
  id: "dasbor",
  label: "Dasbor hari ini",
  path: "/",
  purpose: "Ringkasan hari yang sedang berjalan dan pintu ke langkah berikutnya. Tidak ada yang diisi di halaman ini.",
  steps: [
    "Pilih tombol besar di bagian atas. Tulisannya mengikuti pekerjaan yang perlu dilakukan sekarang.",
    "Toko baru melihat panel Siapkan bakery. Kerjakan baris yang bertuliskan Perlu diisi. Panelnya hilang setelah ketiganya selesai.",
    "Pakai Alur hari ini jika ingin membuka langkah tertentu. Semua langkah selalu bisa dibuka.",
  ],
  readings: [
    { name: "Rencana produksi", text: "Jumlah roti dari semua loyang yang direncanakan, termasuk yang sudah dibuat." },
    { name: "Kebutuhan oven", text: "Jumlah loyang yang direncanakan untuk semua produk." },
    { name: "Stok pagi layak jual", text: "Roti yang lolos pemeriksaan pagi. Angkanya tidak berkurang saat roti terjual." },
    { name: "Roti yang akan dibuat", text: "Satu kartu untuk setiap produk yang punya rencana. Pilih kartunya untuk membuka detail produk." },
    { name: "Roti terjual dan siap dijual", text: "Penjualan hari ini, dan roti yang masih bisa dijual sekarang." },
    { name: "Stok olahan", text: "Sisa produk olahan dalam satuannya masing-masing." },
    { name: "Langkah berikutnya", text: "Penanda langkah yang disarankan di Alur hari ini." },
    { name: "Hari terakhir", text: "Hasil hari terakhir yang sudah ditutup: bagian permintaan yang terpenuhi, sisa roti, dan yang dibuang." },
    { name: "Permintaan terpenuhi, Sisa roti, Dibuang", text: "Hasil hari ini. Menggantikan tiga angka rencana setelah hari ditutup." },
  ],
};

const morning: GuideTopic = {
  ...pageTopic(morningStep),
  purpose: "Langkah 1. Memeriksa roti yang disimpan kemarin dan menetapkan berapa yang masih layak dijual.",
  before: ["Minimal satu roti sudah terdaftar di Produk & resep."],
  steps: [
    "Lihat roti yang disimpan satu per satu. Catatan tutup menunjukkan jumlah yang seharusnya ada.",
    "Isi Layak jual dengan jumlah yang masih pantas dijual.",
    "Pilih tombol Konfirmasi. Jika ada roti yang tidak layak, periksa lagi jumlahnya di pertanyaan yang muncul, lalu pilih Konfirmasi stok pagi.",
    "Aplikasi langsung membuka Perkiraan permintaan.",
    "Ternyata salah hitung? Buka lagi halaman ini, pilih Ubah hitungan di roti itu, isi Layak jual yang benar, lalu pilih Simpan hitungan.",
  ],
  fields: [{
    name: "Layak jual", rule: "Wajib, 0 sampai angka Catatan tutup",
    text: "Roti yang masih layak dijual hari ini. Kolomnya sudah terisi angka Catatan tutup, jadi hitung rotinya dulu dan ubah angkanya jika berbeda. Isi 0 jika tidak ada. Selisihnya keluar dari stok dan masuk Waste Analysis sebagai limbah. Di Ubah hitungan, angka terkecilnya mengikuti roti yang sudah terjual.",
  }],
  buttons: [
    { name: "Ubah hitungan", text: "Membetulkan satu roti yang sudah dikonfirmasi, selama hari belum ditutup. Stok, limbah, biaya, dan kebutuhan produksinya dihitung ulang. Tombolnya tidak ada jika angkanya memang tidak bisa lain, misalnya Catatan tutupnya 0 atau semua roti simpanan sudah terjual." },
  ],
  readings: [
    { name: "Catatan tutup", text: "Roti yang disimpan saat tutup hari terakhir. Untuk produk baru, angkanya dari Jumlah roti yang sudah ada." },
    { name: "Perlu diperiksa", text: "Stok pagi produk itu belum dikonfirmasi, jadi rotinya belum bisa dijual atau direncanakan." },
    { name: "Terkonfirmasi", text: "Stok pagi sudah tersimpan. Angkanya masih bisa dibetulkan sampai hari ditutup." },
  ],
  notes: [
    "Setelah hari ditutup, angkanya terkunci supaya laporannya tidak berubah.",
    "Hitungan diturunkan, padahal roti paginya sudah tercatat terjual? Aplikasi menganggap yang terjual itu roti dari produksi hari ini.",
    "Hitungan dinaikkan? Catatan stok habis roti itu ikut dihapus, karena rotinya ternyata masih ada. Permintaan yang belum terpenuhi yang sudah kamu isi tetap dihitung.",
    "Rencana yang sudah disimpan tidak berubah sendiri. Buka Rencana produksi untuk menyesuaikan loyangnya.",
    "Produk yang ditambahkan di tengah hari juga perlu diperiksa di sini. Untuk produk baru, selisihnya hanya membetulkan stok awal dan tidak dihitung limbah.",
  ],
};

const forecast: GuideTopic = {
  ...pageTopic(forecastStep),
  purpose: "Langkah 2. Menaksir berapa roti yang akan diminta pembeli hari ini, untuk setiap produk.",
  steps: [
    "Pilih produk di bagian atas.",
    `Jika produk itu sudah punya ${FORECAST_HISTORY_DAYS} catatan, baca Perkiraan untuk rencana. Aplikasi sudah menghitungnya.`,
    `Jika catatannya kurang dari ${FORECAST_HISTORY_DAYS}, isi Perkiraan permintaan dengan taksiranmu, lalu pilih Simpan perkiraan.`,
    "Punya catatan penjualan dari sebelum memakai PorsiPas? Buka Masukkan riwayat penjualan awal, isi tanggal dan jumlah terjual, lalu pilih Simpan riwayat. Satu catatan untuk satu hari buka.",
    "Pilih Buka rencana produksi.",
  ],
  fields: [
    { name: "Pilih produk", rule: "Pilih satu", text: "Produk yang riwayat dan perkiraannya ingin dilihat. Ketik sebagian nama atau kodenya di Cari nama atau kode supaya tidak perlu menggulir. Pindah produk menghapus isian yang belum disimpan." },
    { name: "Perkiraan permintaan", rule: `Wajib, ${breadCount} roti`, text: "Taksiranmu untuk satu hari penuh. Jangan dikurangi stok, karena aplikasi yang menguranginya. Berlaku untuk hari ini saja." },
    { name: "Tanggal operasional", rule: "Wajib, sebelum hari ini", text: "Tanggal toko buka di masa lalu. Tanggal yang sudah tercatat di aplikasi ditolak, dan satu tanggal hanya bisa dipilih di satu catatan. Mengisi ulang tanggal riwayat awal menggantikan angka lamanya." },
    { name: "Terjual (roti)", rule: `Wajib, ${breadCount}`, text: "Roti produk ini yang terjual pada tanggal itu." },
    { name: "Stok habis sebelum toko tutup", rule: "Opsional", text: "Centang jika roti ini habis padahal toko masih buka. Pembeli yang datang sesudahnya tidak kebagian, jadi permintaan hari itu bisa lebih besar dari angka terjual." },
    { name: "Permintaan yang belum terpenuhi (opsional)", rule: "Opsional", text: "Muncul setelah Stok habis dicentang. Isi roti yang masih dicari pembeli. 60 terjual dan 5 masih dicari berarti permintaannya 65, dan angka itulah yang dipakai perkiraan. Isi 0 jika yakin tidak ada, kosongkan jika tidak tahu." },
  ],
  buttons: [
    { name: "Tambah tanggal", text: `Menambah satu catatan. Selama catatannya belum ${FORECAST_HISTORY_DAYS}, tanggalnya terisi sehari sebelumnya dan bisa diubah kalau toko sempat libur. Sekali simpan memuat paling banyak ${FORECAST_HISTORY_DAYS} catatan, dan bisa diulang.` },
    { name: "Tong sampah di catatan", text: "Membuang satu catatan dari formulir. Muncul jika ada lebih dari satu. Data yang sudah tersimpan tidak ikut terhapus." },
    { name: "Rincian penjualan dan permintaan", text: "Menampilkan angka di balik grafik. Minimal 60 roti berarti 60 terjual, tetapi roti itu habis dan sisa permintaannya tidak diketahui." },
  ],
  readings: [
    { name: "Riwayat permintaan", text: `Grafik ${FORECAST_HISTORY_DAYS} catatan terbaru, yang terlama di kiri. Tanda * berarti roti habis dan permintaan yang belum terpenuhi tidak diketahui, jadi angka sebenarnya bisa lebih besar.` },
    { name: "WMA", text: "Rata-rata yang lebih mementingkan hari terbaru. Catatan terlama dikali 1, berikutnya dikali 2, sampai yang terbaru dikali 7, lalu jumlahnya dibagi 28. Dari 71, 74, 77, 80, 83, 86, dan 89 hasilnya 83." },
    { name: "SMA pembanding", text: "Rata-rata biasa dari catatan yang sama, yaitu jumlahnya dibagi 7. Contoh tadi menghasilkan 80. WMA di atas SMA berarti permintaan cenderung naik, di bawahnya cenderung turun. SMA tidak dipakai di rencana." },
    { name: "Rata-rata meleset (MAE)", text: `Menguji WMA dan SMA pada paling banyak ${TESTED_FORECAST_DAYS} hari terakhir toko ini. Setiap hari diperkirakan dari ${FORECAST_HISTORY_DAYS} catatan sebelumnya, lalu dibandingkan dengan permintaan yang sebenarnya. Angka yang lebih kecil berarti lebih tepat. Hari yang permintaannya tidak diketahui dilewati.` },
    { name: "Dasar perhitungan", text: "Hitungan WMA dan SMA ditulis lengkap dengan angka dari catatanmu, supaya bisa dihitung ulang." },
    { name: "Perkiraan untuk rencana", text: "WMA yang dibulatkan. Angka inilah yang dipakai Rencana produksi." },
    { name: "Perkiraan manual", text: `Catatannya belum mencapai ${FORECAST_HISTORY_DAYS}, jadi angkanya kamu isi sendiri setiap hari. Data 3 dari 7 hari berarti baru ada 3 catatan.` },
  ],
  notes: [
    "Tanggal catatan boleh tidak berurutan. Hari di aplikasi menjadi catatan setelah ditutup, selama produk itu punya stok, produksi, atau catatan stok habis.",
    "Rencana yang sudah disimpan tidak berubah sendiri saat perkiraan berubah. Buka Rencana produksi untuk memperbaruinya.",
    `Riwayat awal tidak wajib. Tanpa itu, isi perkiraan sendiri setiap hari sampai ada ${FORECAST_HISTORY_DAYS} catatan.`,
    "Riwayat awal tidak bisa dihapus. Jika angkanya salah, isi ulang tanggal yang sama.",
  ],
};

const plan: GuideTopic = {
  ...pageTopic(planStep),
  purpose: "Langkah 3. Menentukan berapa loyang yang dibuat untuk setiap roti.",
  before: ["Stok pagi sudah dikonfirmasi dan perkiraannya tersedia.", "Kapasitas oven, stok bahan, dan resep sebaiknya sudah diisi."],
  steps: [
    "Pilih produk di tabel. Aplikasi menghitung roti yang perlu dibuat.",
    "Bandingkan pilihan loyangnya. Yang lebih sedikit mungkin kurang beberapa roti, yang lebih banyak mungkin bersisa. Tulisan Rekomendasi menandai jumlah yang disarankan untuk oven dan bahan yang ada.",
    "Jika keduanya tidak cocok, tulis sendiri Loyang yang akan dibuat.",
    "Ulangi untuk produk lain, lalu periksa pemakaian oven dan kebutuhan bahannya di Material Planner.",
    "Jika bahan atau oven tidak cukup, lihat Alternatif produksi. Pilih Pakai alternatif jika cocok.",
    "Pilih Simpan draf. Rencana semua produk tersimpan sekaligus.",
  ],
  fields: [
    { name: "Pilihan loyang", rule: "Pilih satu", text: "Loyang selalu dihitung penuh. Perlu 79 roti dan satu loyang berisi 12 berarti 6 loyang (72 roti) atau 7 loyang (84 roti). Yang lebih banyak terpilih lebih dulu supaya permintaan terpenuhi. Pilih yang lebih sedikit jika sisa roti lebih kamu hindari. Tulisan Rekomendasi muncul di jumlah yang melayani pembeli paling banyak dengan oven dan bahan yang ada. Jika jumlahnya pas, hanya ada satu pilihan." },
    { name: "Loyang yang akan dibuat", rule: `Wajib, 0 sampai ${formatNumber(MAX_PLANNED_TRAYS)}`, text: "Loyang yang masih akan dibuat mulai sekarang, belum termasuk yang sudah dicatat dapur. Isi 0 jika produk ini tidak dibuat hari ini." },
    { name: "Simpan sebagai draf meski bahan belum cukup atau resep belum lengkap.", rule: "Wajib dicentang jika muncul", text: "Persetujuan bahwa rencana disimpan walau bahannya belum cukup. Persetujuan ini tidak berlaku untuk oven yang penuh." },
  ],
  buttons: [
    { name: "Pakai alternatif", text: "Mengisi jumlah loyang sesuai usulan. Belum tersimpan sampai kamu memilih Simpan draf." },
    { name: "Perbarui stok bahan", text: "Membuka Persediaan bahan. Pilihan loyangmu masih ada saat kembali." },
    { name: "Buka konfirmasi produksi", text: "Membuka Produksi hari ini untuk mencatat hasilnya." },
  ],
  readings: [
    { name: "Perkiraan, Stok, Loyang", text: "Roti yang mungkin diminta hari ini, roti yang siap dijual sekarang, dan loyang yang masih akan dibuat." },
    { name: "Roti perlu dibuat", text: "Perkiraan dikurangi roti yang sudah terjual dan stok siap jual. Contoh: perkiraan 83, stok 4, belum ada yang terjual, jadi perlu 79." },
    { name: "Kurang", text: "Roti yang mungkin dicari pembeli tetapi tidak tersedia." },
    { name: "Surplus, atau roti di atas perkiraan", text: "Roti yang mungkin bersisa jika pembeli sesuai perkiraan." },
    { name: "Pas dengan perkiraan", text: "Roti yang tersedia sama banyak dengan perkiraan." },
    { name: "Terpenuhi", text: "Berapa roti dari perkiraan yang bisa dilayani, dijumlahkan untuk semua produk. Jika Roti Cokelat lebih 5 dan Roti Keju kurang 5, tetap dihitung kurang 5." },
    { name: "Akan dibuat, telah dipakai, Oven terpakai", text: "Loyang baru untuk semua roti, loyang yang sudah dicatat dapur, dan jumlah keduanya dibanding batas oven." },
    { name: "Material Planner", text: "Kebutuhan bahan gabungan, yaitu berat tiap bahan untuk semua roti yang memakainya, dibandingkan dengan stok. Tulisan Kurang menunjukkan berapa gram yang belum ada. Rincian per resep menunjukkan roti mana yang memakainya." },
    { name: "Alternatif produksi", text: "Muncul jika bahan, resep, atau oven tidak cukup untuk pilihanmu. Aplikasi mencari jumlah loyang lain yang paling banyak melayani pembeli, lalu yang sisanya paling sedikit. Usulannya ditulis dari pilihanmu menjadi jumlah yang baru." },
    { name: "Loyangnya melebihi kapasitas oven", text: "Kurangi dulu jumlah loyangnya sebelum menyimpan." },
    { name: "Rencana ini belum bisa dibuat semua", text: "Ada bahan yang kurang atau resep yang belum diisi. Angka terpenuhi di bawahnya baru berlaku jika semuanya bisa dibuat." },
    { name: "Ditutup", text: "Rencana produk itu sudah dihentikan dan tidak bisa diubah lagi hari ini." },
  ],
  notes: [
    "Menyimpan draf belum mengurangi bahan dan belum menambah stok roti.",
    "Produk yang belum kamu buka ikut tersimpan dengan pilihan loyang yang lebih banyak. Lihat kolom Loyang di tabel sebelum memilih Simpan draf.",
    "Draf bisa diubah selama hari dan rencana produknya belum ditutup, misalnya menambah loyang saat pembeli lebih ramai. Loyang yang sudah dicatat dapur tidak bisa dikurangi.",
    "Pilihan yang belum disimpan tetap ada saat kamu membuka halaman lain, kecuali kebutuhan rotinya berubah. Memuat ulang halaman menghapusnya.",
  ],
};

export const morningTopics = [dashboard, morning, forecast, plan];
