import { accountTerms } from "../../guide/account-topics";
import type { GuideTermGroup } from "../../guide/guide-content";

export const planningTerms: readonly GuideTermGroup[] = [
  {
    title: "Produksi",
    terms: [
      { name: "Hari kerja, atau hari operasional", text: "Tanggal yang sedang dicatat aplikasi. Tanggalnya tidak berganti sendiri saat tengah malam, tetapi saat kamu menutup hari lalu memulai hari berikutnya." },
      { name: "Batch", text: "Satu loyang penuh. Ukurannya adalah jumlah roti yang jadi dari satu loyang." },
      { name: "Loyang", text: "Wadah panggang. Rencana dan kapasitas oven dihitung dalam loyang, sedangkan stok dan penjualan dihitung dalam roti." },
      { name: "Hasil per loyang", text: "Jumlah roti yang jadi dari satu loyang penuh, misalnya 12." },
      { name: "Kapasitas oven per hari", text: "Jumlah loyang terbanyak yang bisa dipanggang dalam sehari untuk semua jenis roti." },
      { name: "Resep per loyang", text: "Daftar bahan dan beratnya dalam gram untuk membuat satu loyang." },
      { name: "Draf rencana", text: "Target loyang yang sudah disimpan tetapi masih bisa diubah." },
      { name: "Rekomendasi", text: "Jumlah loyang yang melayani pembeli paling banyak dengan oven dan bahan yang ada. Jika ada yang sama baik, dipilih yang sisanya paling sedikit. Kamu tetap bisa memakai jumlah lain." },
      { name: "Material Planner", text: "Bagian Rencana produksi yang menjumlahkan kebutuhan bahan dari semua resep dan membandingkannya dengan stok." },
      { name: "Tahap produksi", text: "Satu kali pencatatan setelah sejumlah loyang keluar dari oven." },
    ],
  },
  {
    title: "Stok dan penjualan",
    terms: [
      { name: "Layak jual", text: "Roti simpanan yang setelah dilihat langsung masih pantas dijual." },
      { name: "Stok pagi", text: "Jumlah roti layak jual yang sudah dikonfirmasi di awal hari." },
      { name: "Stok siap jual", text: "Roti yang bisa dijual sekarang, yaitu stok pagi ditambah roti jadi dikurangi yang terjual." },
      { name: "Asal roti", text: "Kelompok roti yang dibuat pada waktu yang sama. Tanggal dan biaya bahannya tetap ikut walau rotinya disimpan ke hari berikutnya." },
      { name: "FIFO", text: "Singkatan dari first in, first out. Roti yang lebih dulu dibuat dianggap lebih dulu keluar." },
      { name: "Mutasi bahan", text: "Setiap naik atau turunnya stok bahan, baik karena bahan masuk, koreksi, maupun pemakaian produksi." },
      { name: "Koreksi stok", text: "Mengganti stok bahan di catatan dengan berat hasil timbang." },
    ],
  },
  {
    title: "Permintaan dan perkiraan",
    terms: [
      { name: "Riwayat penjualan awal", text: "Catatan penjualan dari sebelum memakai PorsiPas. Disalin sekali di Perkiraan permintaan supaya perkiraan otomatis tidak perlu menunggu 7 hari." },
      { name: "Permintaan", text: "Roti yang dicari pembeli, yaitu yang terjual ditambah yang masih dicari setelah stok habis." },
      { name: "Stok habis", text: "Roti sudah tidak ada padahal toko masih buka. Perlu dicatat karena angka terjual hari itu bisa lebih kecil dari permintaannya." },
      { name: "Permintaan yang belum terpenuhi", text: "Roti yang masih dicari pembeli setelah stok habis. 0 berarti yakin tidak ada, kosong berarti tidak tahu. Aplikasi membedakan keduanya." },
      { name: "Terpenuhi", text: "Bagian permintaan yang berhasil dilayani. 100% berarti tidak ada pembeli tercatat yang pulang tanpa roti." },
      { name: "Perkiraan", text: "Taksiran jumlah roti yang diminta dalam satu hari penuh, sebelum dikurangi stok." },
      { name: "WMA", text: "Singkatan dari weighted moving average, rata-rata dengan bobot. Hari terbaru lebih menentukan hasilnya daripada hari yang lebih lama." },
      { name: "SMA", text: "Singkatan dari simple moving average, rata-rata biasa. Setiap hari sama pentingnya. Di PorsiPas hanya menjadi pembanding." },
      { name: "Rata-rata meleset, atau MAE", text: "Rata-rata selisih antara perkiraan dan permintaan yang sebenarnya, dalam roti. Dipakai untuk membandingkan WMA dengan SMA." },
    ],
  },
  {
    title: "Sisa dan biaya",
    terms: [
      { name: "Sisa, atau surplus", text: "Roti yang belum terjual saat toko tutup. Belum tentu terbuang." },
      { name: "Simpan, Olah, Alihkan, Buang", text: "Empat pilihan untuk sisa roti: dijual lagi besok, dijadikan produk lain, dibagikan atau dimakan sendiri, dan menjadi limbah." },
      { name: "Olahan", text: "Produk yang dibuat dari sisa roti, misalnya roti kering atau puding roti. Dihitung per keping, bungkus, atau porsi." },
      { name: "Antrean olahan", text: "Sisa roti yang sudah dipisahkan untuk diolah dan menunggu dihitung hasilnya." },
      { name: "Biaya bahan", text: "Nilai bahan yang terpakai, dari berat dikali harga per kg. Belum termasuk gas, listrik, tenaga, dan untung." },
      { name: "Limbah, atau waste", text: "Roti yang dibuang saat tutup hari ditambah roti simpanan yang tidak layak saat pagi. Sisa yang disimpan, diolah, atau dialihkan bukan limbah." },
      { name: "Waste Analysis", text: "Bagian laporan yang menunjukkan ke mana sisa setiap roti pergi dan dari mana limbahnya berasal." },
    ],
  },
  accountTerms,
];
