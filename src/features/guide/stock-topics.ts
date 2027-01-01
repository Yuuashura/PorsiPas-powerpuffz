import { MAX_COST_IDR, MAX_STOCK_NOTE_LENGTH } from "../../../shared/inventory";
import { formatNumber } from "../../lib/format";
import type { GuideEntry, GuideField, GuideTopic } from "./guide-content";

// Both modes register products and materials on the same pages. Each guide adds what only its own mode has.

const noteRule = `maksimal ${MAX_STOCK_NOTE_LENGTH} karakter`;
export const priceRule = `Wajib, 0 sampai ${formatNumber(MAX_COST_IDR)}`;

export const materialSearch: GuideField = {
  name: "Cari bahan", rule: "Opsional", text: "Nama atau kode bahan. Kode tidak tampil di tabel, tetapi tetap bisa dicari.",
};
export const stockChangeKind: GuideField = {
  name: "Catat bahan masuk atau Koreksi stok", rule: "Pilih satu",
  text: "Catat bahan masuk menambah stok. Koreksi stok mengganti angkanya dengan hasil timbang. Berpindah pilihan mengosongkan isian.",
};
export const receivedGrams: GuideField = {
  name: "Jumlah bahan masuk (gram)", rule: "Wajib, minimal 1", text: "Berat yang baru diterima, bukan total stok. Membeli 5 kg ditulis 5000.",
};
export const receiptNote: GuideField = {
  name: "Catatan (opsional)", rule: `Opsional, ${noteRule}`, text: "Asal bahan atau keterangan lain, misalnya dibeli di Pasar Pagi. Tampil di riwayat.",
};
export const correctionFields: readonly GuideField[] = [
  { name: "Jumlah stok fisik (gram)", rule: "Wajib, mulai dari 0", text: "Berat yang benar-benar ada saat ditimbang. Isi 0 jika habis." },
  { name: "Alasan koreksi", rule: `Wajib, ${noteRule}`, text: "Kenapa stoknya berbeda, misalnya tumpah atau salah timbang." },
];
export const movementKind: GuideField = {
  name: "Jenis mutasi", rule: "Pilih satu", text: "Menyaring riwayat: Semua, Bahan masuk, Koreksi stok, atau Pemakaian produksi.",
};

export const stockButtons: readonly GuideEntry[] = [
  { name: "Ubah stok", text: "Membuka formulir bahan masuk dan koreksi untuk bahan di baris itu." },
  { name: "Muat ulang stok", text: "Muncul jika penyimpanan gagal, misalnya karena stok sudah diubah dari perangkat lain. Mengambil angka terbaru, lalu kamu bisa mencoba lagi." },
];
export const stockReadings: readonly GuideEntry[] = [
  { name: "Stok", text: "Berat menurut catatan, dalam gram. Tulisan Habis berarti 0 gram." },
  { name: "Stok setelah disimpan", text: "Angka stok yang akan tercatat jika isianmu disimpan." },
  { name: "Riwayat mutasi bahan", text: "Setiap perubahan stok, terbaru di atas, lengkap dengan waktu serta stok sebelum dan sesudahnya. Stok awal tidak tampil di sini." },
];
export const correctionNote = "Catatan mutasi tidak bisa diubah atau dihapus. Jika salah, betulkan dengan Koreksi stok.";

const materialFields: readonly GuideField[] = [
  { name: "Nama bahan", rule: "Wajib, maksimal 80 karakter", text: "Nama yang dikenali staf, misalnya Tepung terigu. Tidak bisa diubah setelah disimpan." },
  { name: "Kode bahan", rule: "Wajib, maksimal 20 karakter", text: "Singkatan unik, misalnya TEPUNG. Pakai huruf, angka, atau tanda hubung tanpa spasi. Tidak bisa diubah setelah disimpan." },
  { name: "Stok awal (gram)", rule: "Wajib, mulai dari 0", text: "Berat yang ada sekarang. 5 kg ditulis 5000. Isi 0 jika belum ada." },
];

/** `extraFields` are what this mode asks on top of the name, the code and the opening stock. */
export const newMaterialTopic = (extraFields: readonly GuideField[] = []): GuideTopic => ({
  id: "persediaan-tambah",
  label: "Tambah bahan baku",
  path: "/persediaan/tambah",
  purpose: "Mendaftarkan bahan yang dipakai toko, satu per satu.",
  steps: ["Di halaman persediaan, pilih Tambah bahan baku.", "Isi semua kolom, lalu pilih Simpan bahan.", "Ulangi untuk bahan lain."],
  fields: [...materialFields, ...extraFields],
  notes: ["Jika nama atau kodenya salah, hapus bahannya selagi belum dipakai, lalu daftarkan lagi."],
});

export const productSearch: readonly GuideField[] = [
  { name: "Cari produk", rule: "Opsional", text: "Nama atau kode produk. Varian tidak ikut dicari." },
  { name: "Semua, Manis, Gurih, Olahan", rule: "Pilih satu", text: "Menampilkan satu jenis produk saja." },
];

export const photoField: GuideField = {
  name: "Foto", rule: "Opsional, JPG atau PNG, maksimal 10 MB", text: "Membantu staf mengenali roti. Foto dikecilkan otomatis dan bisa diganti, tetapi tidak bisa dihapus.",
};
export const productNameField: GuideField = {
  name: "Nama produk", rule: "Wajib, maksimal 80 karakter", text: "Nama roti yang dilihat staf, misalnya Roti Cokelat. Bisa diubah kapan saja.",
};
export const productCodeField: GuideField = {
  name: "Kode produk", rule: "Wajib, maksimal 20 karakter", text: "Singkatan unik, misalnya ROTI-PDN, supaya roti dengan nama mirip tidak tertukar. Tidak bisa diubah setelah disimpan.",
};
export const productButtons: readonly GuideEntry[] = [
  { name: "Simpan produk", text: "Menyimpan produk. Saat mengubah produk lama, aplikasi bertanya dulu sebelum menggantinya." },
  { name: "Hapus produk", text: "Ada di detail produk. Menghapus produk yang belum pernah tercatat. Produk yang dihapus tidak bisa dikembalikan." },
];

/** The part of the profile page that both modes share. The account settings on the same page have their own topics. */
export const profileFields: readonly GuideField[] = [
  { name: "Nama bakery", rule: "Wajib, maksimal 100 karakter", text: "Nama toko yang tampil di menu." },
  { name: "Zona waktu operasional", rule: "Pilih satu", text: "WIB, WITA, atau WIT. Menentukan tanggal hari kerja baru dan jam di semua riwayat." },
  { name: "Jam buka", rule: "Wajib", text: "Jam toko mulai buka, hanya sebagai keterangan. Kamu tetap bisa mencatat sebelum atau sesudah jam ini." },
  { name: "Jam tutup", rule: "Wajib, setelah jam buka", text: "Jam toko tutup, hanya sebagai keterangan. Hari tidak tertutup sendiri pada jam ini." },
];
