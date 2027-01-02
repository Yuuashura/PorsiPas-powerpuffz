import { MAX_RECORDED_UNIT_COUNT } from "../../../../shared/counts";
import { formatNumber } from "../../../lib/format";
import type { GuideField, GuideSection, GuideTopic } from "../../guide/guide-content";
import {
  correctionFields, correctionNote, materialSearch, movementKind, newMaterialTopic, photoField, productButtons, productCodeField,
  productNameField, productSearch, profileFields, receiptNote, receivedGrams, stockButtons, stockChangeKind, stockReadings,
} from "../../guide/stock-topics";

const physicalStock: GuideField = {
  name: "Stok fisik", rule: `Wajib untuk setiap roti, 0 sampai ${formatNumber(MAX_RECORDED_UNIT_COUNT)}`,
  text: "Roti yang benar-benar ada saat dihitung. Isi 0 jika habis, juga untuk roti yang tidak dibuat hari ini.",
};

const catalog: GuideTopic = {
  id: "produk",
  label: "Produk",
  path: "/produk",
  purpose: "Daftar semua jenis roti. Pilih satu kartu untuk melihat, mengubah, atau menghapusnya.",
  fields: productSearch,
  readings: [
    { name: "Buah dan bungkus", text: "Roti dihitung per buah. Roti kering dihitung per bungkus." },
    { name: "Roti Kering", text: "Dibuat otomatis saat pertama kali ada roti yang diolah. Tidak perlu didaftarkan." },
  ],
};

const productForm: GuideTopic = {
  id: "produk-tambah",
  label: "Tambah atau ubah produk",
  path: "/produk/tambah",
  purpose: "Mendaftarkan jenis roti supaya bisa dipilih di Produksi dan dihitung saat ganti shift.",
  steps: ["Isi nama, jenis, dan kode. Tambahkan varian dan foto jika perlu.", "Pilih Simpan produk."],
  fields: [
    photoField, productNameField,
    { name: "Varian (opsional)", rule: "Opsional, maksimal 100 karakter", text: "Keterangan rasa, misalnya isi cokelat." },
    { name: "Jenis roti", rule: "Pilih satu", text: "Manis atau Gurih. Dipakai untuk menyaring daftar." },
    productCodeField,
  ],
  buttons: productButtons,
  notes: ["Roti yang pernah dicatat di produksi atau ikut dihitung saat ganti shift dan tutup hari tidak bisa dihapus, walau angkanya 0."],
};

const inventory: GuideTopic = {
  id: "persediaan",
  label: "Persediaan",
  path: "/persediaan",
  purpose: "Melihat stok bahan, mencatat bahan yang datang, dan membetulkan stok yang berbeda dari timbangan.",
  steps: [
    "Bahan datang? Di baris bahannya, pilih Ubah stok lalu Catat bahan masuk. Isi beratnya, lalu pilih Simpan bahan masuk.",
    "Stok berbeda dari timbangan? Pilih Ubah stok lalu Koreksi stok. Isi berat yang benar dan alasannya, lalu pilih Simpan koreksi dua kali.",
    "Periksa hasilnya di Riwayat mutasi bahan.",
  ],
  fields: [materialSearch, stockChangeKind, receivedGrams, receiptNote, ...correctionFields, movementKind],
  buttons: [
    ...stockButtons,
    { name: "Tong sampah", text: "Menghapus bahan di baris itu beserta riwayat masuk dan koreksinya. Ditolak jika bahan pernah dipakai produksi." },
  ],
  readings: [...stockReadings, { name: "Pemakaian produksi", text: "Bahan yang dipakai seharian. Tercatat sekali, saat Tutup hari." }],
  notes: [correctionNote],
};

const profile: GuideTopic = {
  id: "pengaturan",
  label: "Pengaturan",
  path: "/pengaturan",
  purpose: "Mengatur nama toko dan waktu. Judul halamannya Profil bakery.",
  steps: ["Periksa nama bakery, zona waktu, jam buka, dan jam tutup.", "Pilih Simpan profil, lalu Simpan perubahan."],
  fields: profileFields,
  notes: ["Email, username, dan kata sandi ada di halaman yang sama. Penjelasannya di Akun dan keamanan."],
};

const dashboard: GuideTopic = {
  id: "dasbor",
  label: "Dasbor",
  path: "/",
  purpose: "Ringkasan hari yang sedang berjalan. Judul halamannya Produksi hari ini. Tidak ada yang diisi di sini.",
  steps: ["Pilih tombol besar di bagian atas. Tulisannya Mulai produksi, Catat hasil produksi, atau Buka laporan, sesuai keadaan hari itu."],
  buttons: [{ name: "Hitung stok shift", text: "Muncul saat shift berjalan. Membuka Ganti shift. Untuk shift terakhir hari itu, pakai Tutup hari." }],
  readings: [
    { name: "Produksi aktual", text: "Semua roti yang dicatat selesai hari itu, dari semua shift." },
    { name: "Hasil per jenis roti", text: "Satu kartu untuk setiap roti, dengan jumlah yang dibuat hari itu. Pilih kartunya untuk membuka detail produk." },
    { name: "Operasional", text: "Belum dimulai, nomor shift yang sedang berjalan, atau Hari ditutup." },
    { name: "Olahan menunggu hasil", text: "Jumlah antrean yang bungkusnya belum diisi, dari semua tanggal. Satu antrean berisi semua roti dari satu shift." },
    { name: "Stok setelah pemilahan", text: "Roti yang tersisa setelah sebagian dipisahkan untuk diolah, menurut hitungan terakhir. Ini bukan stok saat ini. Angkanya berubah setelah Ganti shift atau Tutup hari berikutnya." },
    { name: "Belum dihitung", text: "Roti itu belum pernah dihitung stok fisiknya hari ini." },
  ],
};

const production: GuideTopic = {
  id: "produksi",
  label: "Produksi",
  path: "/produksi",
  purpose: "Memulai hari produksi dan mencatat roti yang selesai dibuat.",
  before: ["Minimal satu jenis roti sudah terdaftar di Produk."],
  steps: [
    "Pilih Mulai hari produksi jika hari belum dimulai. Shift 1 langsung terbuka.",
    "Setiap kali roti selesai dibuat, pilih Jenis roti dan isi Jumlah roti jadi (buah).",
    "Pilih Simpan hasil produksi. Ulangi untuk roti berikutnya.",
  ],
  fields: [
    { name: "Jenis roti", rule: "Pilih satu", text: "Roti yang baru selesai dibuat. Ketik sebagian nama atau kodenya untuk mencari." },
    { name: "Jumlah roti jadi (buah)", rule: `Wajib, 1 sampai ${formatNumber(MAX_RECORDED_UNIT_COUNT)}`, text: "Tambahan roti yang baru selesai, bukan jumlah sejak pagi. Tadi 40 lalu jadi 20 lagi, isi 20." },
  ],
  readings: [{ name: "Hasil shift", text: "Roti yang dicatat pada shift ini saja. Jumlah sehari ada di Dasbor." }],
  notes: [
    "Catatan langsung tersimpan tanpa pertanyaan dan tidak bisa diubah atau dihapus. Periksa angkanya sebelum menekan.",
    "Mencatat produksi belum mengurangi stok bahan. Pemakaian bahan diisi sekali saat Tutup hari.",
  ],
};

const handover: GuideTopic = {
  id: "ganti-shift",
  label: "Ganti shift",
  path: "/ganti-shift",
  purpose: "Menghitung roti yang ada, lalu menyerahkannya ke shift berikutnya pada hari yang sama.",
  before: ["Semua roti yang dibuat shift ini sudah dicatat di Produksi."],
  steps: [
    "Hitung setiap jenis roti, lalu isi Stok fisik.",
    "Isi Masuk olahan untuk roti yang akan dijadikan roti kering.",
    "Periksa Diteruskan, yaitu roti yang diterima shift berikutnya.",
    "Pilih Konfirmasi ganti shift, lalu setujui sekali lagi. Shift berikutnya langsung terbuka.",
  ],
  fields: [
    physicalStock,
    { name: "Masuk olahan", rule: "Wajib, 0 sampai Stok fisik", text: "Bagian dari stok fisik yang dipisahkan untuk diolah. Isi 0 jika tidak ada." },
  ],
  buttons: [{ name: "Muat ulang data", text: "Muncul jika penyimpanan gagal. Jika ada produksi baru dari perangkat lain, isiannya dikosongkan dan roti perlu dihitung ulang. Jika penyebabnya hal lain, isianmu tetap ada." }],
  readings: [
    { name: "Diteruskan", text: "Stok fisik dikurangi Masuk olahan. Contoh: 15 roti dikurangi 5 menjadi 10." },
    { name: "Serah terima sebelumnya", text: "Roti yang diterima dari shift sebelumnya. Hanya untuk dibandingkan." },
  ],
  notes: [
    "Shift yang sudah diakhiri tidak bisa dibuka lagi.",
    "Aplikasi tidak membandingkan stok fisik dengan jumlah produksi. Jika selisihnya besar, periksa lagi hitungannya.",
  ],
};

const closing: GuideTopic = {
  id: "tutup-hari",
  label: "Tutup hari",
  path: "/tutup-hari",
  purpose: "Mengakhiri shift terakhir, mencatat bahan yang dipakai seharian, dan mengirim semua sisa roti untuk diolah.",
  before: ["Semua hasil produksi hari itu sudah dicatat.", "Semua bahan yang datang sudah dicatat di Persediaan."],
  steps: [
    "Hitung setiap jenis roti, lalu isi Stok fisik. Semuanya akan masuk antrean roti kering.",
    "Isi Pemakaian bahan hari ini dengan berat yang dipakai semua shift, bukan hanya shift terakhir.",
    "Pilih Konfirmasi tutup hari, lalu setujui sekali lagi. Laporan hari itu langsung terbuka.",
  ],
  fields: [
    physicalStock,
    { name: "Pemakaian bahan hari ini", rule: "Wajib untuk setiap bahan, 0 sampai stok tercatat", text: "Berat yang benar-benar dipakai sepanjang hari, dalam gram. Isi 0 untuk bahan yang tidak dipakai." },
  ],
  buttons: [{ name: "Muat ulang data", text: "Muncul jika penyimpanan gagal. Mengambil daftar roti, bahan, dan stok terbaru." }],
  readings: [
    { name: "Masuk olahan", text: "Sama dengan Stok fisik, karena semua sisa diolah saat hari ditutup." },
    { name: "Stok tercatat", text: "Berat bahan di Persediaan sebelum dikurangi pemakaian hari ini. Jika pemakaianmu lebih besar, biasanya ada bahan datang yang belum dicatat. Catat dulu di Persediaan, lalu isi Tutup hari lagi." },
    { name: "Serah terima sebelumnya", text: "Roti yang diterima dari shift sebelumnya. Hanya untuk dibandingkan." },
  ],
  notes: [
    "Hari yang sudah ditutup tidak bisa dibuka lagi. Hari berikutnya bisa dimulai setelah tanggalnya berganti.",
    "Jika satu isian ditolak, tidak ada yang tersimpan dan hari tetap terbuka.",
    "Lupa menutup hari kemarin? Tutup dulu sebelum mencatat apa pun, lalu pilih Mulai hari produksi. Selama belum ditutup, semua roti yang kamu catat masuk ke tanggal kemarin.",
  ],
};

const drying: GuideTopic = {
  id: "roti-kering",
  label: "Roti kering",
  path: "/roti-kering",
  purpose: "Mencatat jumlah bungkus yang jadi dari sisa roti.",
  before: ["Ada roti yang masuk olahan saat ganti shift atau tutup hari."],
  steps: [
    "Cari kartu bertuliskan Menunggu hasil sesuai tanggal dan shift asalnya.",
    "Isi Hasil roti kering (bungkus), pilih Simpan hasil bungkus, lalu Simpan hasil.",
  ],
  fields: [{ name: "Hasil roti kering (bungkus)", rule: "Wajib, mulai dari 0", text: "Bungkus yang jadi dari semua roti di kartu itu. 20 roti tidak berarti 20 bungkus. Isi 0 jika tidak ada yang jadi." }],
  readings: [
    { name: "Menunggu hasil", text: "Rotinya sudah dipisahkan, tetapi jumlah bungkusnya belum diisi." },
    { name: "Riwayat", text: "Catatan lama sebelum toko memakai pencatatan per shift, sebagian dihitung per keping. Hanya bisa dilihat." },
  ],
  notes: ["Jumlah bungkus tidak bisa diubah setelah disimpan.", "Hasil bisa diisi beberapa hari kemudian, dan tetap masuk laporan tanggal asal rotinya."],
};

const report: GuideTopic = {
  id: "laporan",
  label: "Laporan",
  path: "/laporan",
  purpose: "Memeriksa hasil satu hari dan serah terima antarshift. Tidak ada data yang berubah di halaman ini.",
  steps: ["Pilih Tanggal laporan.", "Baca Rekap roti harian, lalu rincian setiap shift di bawahnya."],
  fields: [{ name: "Tanggal laporan", rule: "Pilih satu", text: "Hanya tanggal yang punya catatan yang bisa dipilih. Awalnya tampil yang terbaru." }],
  readings: [
    { name: "Dibuat", text: "Roti yang dicatat di Produksi. Rekap harian menjumlahkan semua shift." },
    { name: "Stok fisik", text: "Hitungan dari shift terakhir, bukan jumlah semua shift." },
    { name: "Masuk olahan", text: "Roti yang diolah dari semua shift. Contoh: Shift 1 mengolah 5 dan Shift 2 mengolah 4, jadi angkanya 9 walau Stok fisik di baris itu 4." },
    { name: "Stok akhir", text: "Stok fisik dikurangi roti yang diolah. Setelah tutup hari selalu 0." },
    { name: "Masuk dan Dipakai", text: "Bahan yang dicatat lewat Catat bahan masuk pada tanggal itu, dan bahan yang dipakai menurut Tutup hari. Stok awal dan koreksi tidak ikut dihitung." },
    { name: "Status shift", text: "Sedang berjalan berarti belum diakhiri. Serah terima selesai berarti diakhiri lewat Ganti shift. Tutup hari berarti shift terakhir hari itu." },
    { name: "Hasil roti kering", text: "Jumlah bungkus dari sisa roti setiap shift. Menunggu hasil berarti belum diisi di halaman Roti kering." },
    { name: "Riwayat dari alur sebelumnya", text: "Catatan lama sebelum toko memakai pencatatan per shift. Angkanya tidak ikut dijumlahkan ke rekap." },
    { name: "Tanda garis", text: "Belum ada angkanya. Berbeda dari 0, yang berarti sudah dihitung dan hasilnya nol." },
  ],
};

export const setupSection: GuideSection = {
  id: "persiapan",
  title: "Siapkan toko",
  intro: "Dikerjakan sekali di awal, lalu diperbarui saat ada yang berubah.",
  topics: [catalog, productForm, inventory, newMaterialTopic(), profile],
};

export const dailySection: GuideSection = {
  id: "operasional",
  title: "Jalankan hari ini",
  intro: "Mulai hari, catat produksi, ganti shift jika ada, lalu tutup hari.",
  topics: [dashboard, production, handover, closing],
};

export const resultSection: GuideSection = {
  id: "olahan-laporan",
  title: "Olahan dan laporan",
  intro: "Dikerjakan setelah hari ditutup, atau kapan pun hasilnya sudah ada.",
  topics: [drying, report],
};
