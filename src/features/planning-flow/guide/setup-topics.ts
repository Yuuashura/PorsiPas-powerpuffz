import { MAX_RECIPE_LINES, MAX_UNITS_PER_TRAY } from "../../../../shared/catalog";
import { MAX_RECORDED_UNIT_COUNT } from "../../../../shared/counts";
import { MAX_COST_IDR } from "../../../../shared/inventory";
import { MAX_DAILY_TRAYS } from "../../../../shared/workspace";
import { formatNumber } from "../../../lib/format";
import type { GuideField, GuideSection, GuideTopic } from "../../guide/guide-content";
import {
  correctionFields, correctionNote, materialSearch, movementKind, newMaterialTopic, photoField, priceRule, productButtons,
  productCodeField, productNameField, productSearch, profileFields, receiptNote, receivedGrams, stockButtons, stockChangeKind, stockReadings,
} from "../../guide/stock-topics";

const materialPrice: GuideField = {
  name: "Harga per kilogram (Rp)", rule: priceRule,
  text: "Harga beli 1 kg bahan, misalnya 12000. Menjadi dasar biaya resep dan biaya roti yang dibuang.",
};

const profile: GuideTopic = {
  id: "pengaturan",
  label: "Pengaturan & oven",
  path: "/pengaturan",
  purpose: "Mengatur nama toko, waktu, dan kemampuan oven. Judul halamannya Profil bakery.",
  steps: [
    "Periksa nama bakery, zona waktu, jam buka, dan jam tutup.",
    "Isi Kapasitas oven per hari (loyang).",
    "Pilih Simpan profil, lalu Simpan perubahan.",
  ],
  fields: [
    ...profileFields,
    {
      name: "Kapasitas oven per hari (loyang)", rule: `Wajib, 1 sampai ${formatNumber(MAX_DAILY_TRAYS)}`,
      text: "Total loyang yang bisa dipanggang dalam sehari untuk semua roti. Oven yang memuat 4 loyang dan dipakai 3 kali berarti 12.",
    },
  ],
  notes: [
    "Kapasitas oven membatasi rencana dan pencatatan hasil. Selama belum diisi, aplikasi tidak bisa mengingatkan jika loyangnya melebihi kemampuan oven.",
    "Email, username, dan kata sandi ada di halaman yang sama. Penjelasannya di Akun dan keamanan.",
  ],
};

const inventory: GuideTopic = {
  id: "persediaan",
  label: "Persediaan bahan",
  path: "/persediaan",
  purpose: "Melihat stok bahan, mencatat bahan yang datang, dan membetulkan stok yang berbeda dari timbangan.",
  steps: [
    "Bahan datang? Di baris bahannya, pilih Ubah stok lalu Catat bahan masuk. Isi berat dan harganya, lalu pilih Simpan bahan masuk.",
    "Stok berbeda dari timbangan? Pilih Ubah stok lalu Koreksi stok. Isi berat yang benar dan alasannya, lalu pilih Simpan koreksi dua kali.",
    "Hanya harganya yang berubah? Pilih Ubah harga, lalu Simpan harga.",
    "Periksa perubahan stok di Riwayat mutasi bahan. Perubahan harga terlihat di kolom Harga / kg.",
  ],
  fields: [
    materialSearch, stockChangeKind, receivedGrams,
    { name: "Harga beli per kg (Rp)", rule: priceRule, text: "Harga pada pembelian ini. Kolomnya terisi harga terakhir, ubah jika berbeda. Angka ini lalu menjadi harga bahan untuk biaya berikutnya." },
    receiptNote, ...correctionFields,
    { ...materialPrice, name: "Harga per kilogram (Rp) di Ubah harga", text: "Mengganti harga bahan tanpa mencatat pembelian. Stok tidak berubah." },
    movementKind,
  ],
  buttons: [
    ...stockButtons,
    { name: "Ubah harga", text: "Mengganti harga per kg untuk bahan di baris itu." },
    { name: "Tong sampah", text: "Menghapus bahan di baris itu beserta riwayat masuk dan koreksinya. Ditolak jika bahan ada di resep atau pernah dipakai produksi." },
  ],
  readings: [
    ...stockReadings,
    { name: "Total pembelian", text: "Berat bahan masuk dikali harga per kg. Cocokkan dengan nota sebelum menyimpan. Totalnya juga tampil di riwayat." },
    { name: "Harga / kg", text: "Harga terakhir yang dipakai menghitung biaya. Belum diisi berarti hasil produksi yang memakai bahan ini belum bisa dikonfirmasi." },
    { name: "Pemakaian produksi", text: "Bahan yang berkurang saat hasil produksi dikonfirmasi, lengkap dengan nama rotinya." },
  ],
  notes: [correctionNote, "Mengubah harga tidak mengubah biaya yang sudah tercatat."],
};

const catalog: GuideTopic = {
  id: "produk",
  label: "Produk & resep",
  path: "/produk",
  purpose: "Daftar semua roti dan produk olahan toko. Pilih satu kartu untuk melihat, mengubah, atau menghapusnya.",
  fields: productSearch,
  readings: [
    { name: "12 roti / loyang", text: "Jumlah roti yang jadi dari satu loyang penuh." },
    { name: "Per bungkus, per keping, per porsi", text: "Satuan produk olahan." },
  ],
};

const productForm: GuideTopic = {
  id: "produk-tambah",
  label: "Tambah atau ubah produk",
  path: "/produk/tambah",
  purpose: "Mendaftarkan roti yang dipanggang beserta resepnya, atau produk yang dibuat dari sisa roti.",
  before: ["Bahan untuk resepnya sudah ada di Persediaan bahan."],
  steps: [
    "Isi nama, kode, jenis, dan varian. Tambahkan foto jika ada.",
    "Untuk roti, isi jumlah roti per loyang, lalu pilih bahan dan tulis beratnya untuk satu loyang.",
    "Jika roti itu sudah ada di toko, isi Jumlah roti yang sudah ada.",
    "Untuk produk seperti roti kering atau puding roti, pilih jenis Olahan, lalu pilih satuannya.",
    "Pilih Simpan produk.",
  ],
  fields: [
    photoField, productNameField, productCodeField,
    { name: "Jenis produk", rule: "Pilih satu", text: "Manis dan Gurih untuk roti yang dipanggang. Olahan untuk produk yang dibuat dari sisa roti. Roti tidak bisa diubah menjadi Olahan, dan sebaliknya." },
    { name: "Varian rasa atau isian (opsional)", rule: "Opsional, maksimal 100 karakter", text: "Keterangan rasa, misalnya isi cokelat." },
    { name: "Jumlah roti yang dihasilkan per loyang", rule: `Wajib, 1 sampai ${formatNumber(MAX_UNITS_PER_TRAY)}`, text: "Roti yang jadi dari satu loyang penuh, misalnya 12. Dipakai untuk mengubah kebutuhan roti menjadi jumlah loyang." },
    { name: "Bahan", rule: `Wajib di setiap baris, maksimal ${MAX_RECIPE_LINES} bahan`, text: "Bahan yang dipakai untuk satu loyang, diambil dari Persediaan. Ketik sebagian nama atau kodenya untuk mencari. Satu bahan cukup dipilih sekali." },
    { name: "Takaran bahan", rule: "Wajib, minimal 1 g", text: "Berat bahan untuk satu loyang, misalnya 400 g tepung. Untuk 3 loyang, aplikasi menghitung 1.200 g." },
    { name: "Jumlah roti yang sudah ada", rule: `Wajib, 0 sampai ${formatNumber(MAX_RECORDED_UNIT_COUNT)}`, text: "Hanya muncul saat produk dibuat. Isi roti yang sudah ada di toko, atau 0. Rotinya diperiksa lagi di Periksa stok pagi." },
    { name: "Biaya bahan per roti stok awal (Rp, opsional)", rule: `Opsional, 0 sampai ${formatNumber(MAX_COST_IDR)}`, text: "Muncul setelah Jumlah roti yang sudah ada lebih dari 0. Dipakai untuk menghitung biaya jika roti itu dibuang, dan tidak bisa diisi belakangan." },
    { name: "Satuan stok olahan", rule: "Wajib untuk Olahan", text: "Keping, bungkus, atau porsi. Terkunci begitu ada roti yang diolah menjadi produk ini, walau hasilnya belum dikonfirmasi." },
  ],
  buttons: [
    { name: "Tambah baris bahan", text: "Menambah satu bahan ke resep. Tombolnya mati jika masih ada baris yang bahannya belum dipilih, atau semua bahan di Persediaan sudah masuk resep." },
    { name: "Tong sampah di baris resep", text: "Membuang satu bahan dari formulir. Resepnya baru berubah setelah kamu memilih Simpan produk." },
    ...productButtons,
  ],
  readings: [
    { name: "Perkiraan biaya bahan per loyang", text: "Jumlah dari berat setiap bahan dikali harga per kg. Muncul jika semua baris terisi dan semua bahannya punya harga." },
    { name: "Biaya per roti", text: "Biaya satu loyang dibagi jumlah roti per loyang. Belum termasuk gas, listrik, dan tenaga." },
  ],
  notes: [
    "Produk boleh disimpan tanpa resep, tetapi hasil produksinya belum bisa dikonfirmasi sampai resepnya diisi.",
    "Stok awal hanya diterima selama hari kerja masih terbuka.",
    "Produk yang sudah tercatat di produksi, penjualan, olahan, atau laporan tidak bisa dihapus, supaya catatannya tetap utuh.",
  ],
};

export const setupSection: GuideSection = {
  id: "persiapan",
  title: "Siapkan toko",
  intro: "Dikerjakan sekali di awal, lalu diperbarui saat ada yang berubah. Kerjakan berurutan dari atas.",
  topics: [profile, inventory, newMaterialTopic([materialPrice]), catalog, productForm],
};
