import { dailySteps } from "../../../lib/daily-steps";
import { accountSection } from "../../guide/account-topics";
import type { GuideContent } from "../../guide/guide-content";
import { screenSection } from "../../guide/screen-topics";
import { morningTopics } from "./morning-topics";
import { planningTerms } from "./planning-terms";
import { setupSection } from "./setup-topics";
import { resultTopics, shopTopics } from "./shop-topics";

export const planningGuide: GuideContent = {
  description: "Penjelasan setiap halaman, isian, tombol, dan angka di mode perencanaan.",
  start: {
    intro: [
      "PorsiPas membantu toko yang memanggang sendiri menentukan jumlah loyang setiap hari. Hitungannya memakai catatan penjualan, stok pagi, kapasitas oven, dan bahan yang ada.",
      "Tujuannya mengurangi roti sisa tanpa membuat pembeli kehabisan.",
    ],
    firstDay: [
      "Atur kapasitas oven di Pengaturan & oven.",
      "Daftarkan bahan beserta stok dan harganya di Persediaan bahan.",
      "Daftarkan roti dan resepnya di Produk & resep. Tambahkan juga produk olahan, misalnya roti kering, jika sisa roti akan diolah.",
      "Jika punya catatan penjualan lama, isi di Perkiraan permintaan supaya perkiraan otomatis lebih cepat muncul.",
    ],
    everyDay: dailySteps.map(({ label, detail }) => `${label}. ${detail}`),
  },
  termGroups: planningTerms,
  sections: [
    setupSection,
    {
      id: "operasional", title: "Jalankan hari ini", intro: "Enam langkah dari pagi sampai toko tutup. Dasbor selalu menunjukkan langkah berikutnya.",
      topics: [...morningTopics, ...shopTopics],
    },
    { id: "olahan-laporan", title: "Olahan dan laporan", intro: "Dikerjakan setelah hari ditutup, atau kapan pun hasilnya sudah ada.", topics: resultTopics },
    accountSection,
    screenSection,
  ],
  example: {
    title: "Unyil Cokelat dari stok pagi sampai roti kering",
    steps: [
      "Pagi hari ada 4 roti yang masih layak dijual. Isi 4 di Layak jual, lalu konfirmasi.",
      "Tujuh catatan permintaannya 71, 74, 77, 80, 83, 86, dan 89 roti. WMA menghasilkan perkiraan 83 roti. Setelah dikurangi stok pagi, perlu 79 roti lagi.",
      "Satu loyang menghasilkan 12 roti. Pilihan 6 loyang menghasilkan 72 roti dan kurang 7. Pilihan 7 loyang menghasilkan 84 roti dan mungkin sisa 5. Pilih 7 jika oven dan bahannya cukup, lalu simpan draf.",
      "Koki mencatat 4 loyang yang menghasilkan 48 roti, lalu 3 loyang berikutnya yang menghasilkan 36 roti. Bersama stok pagi, roti yang siap dijual menjadi 88.",
      "Sepanjang hari terjual 83 roti. Sisa tercatat menjadi 5.",
      "Saat tutup hari, kelima roti diisi di Olah dengan tujuan Roti Kering.",
      "Besoknya pengolahan selesai dan menjadi 2 bungkus. Isi 2 di Jumlah hasil pada halaman Olahan sisa.",
      "Laporan hari itu menunjukkan 83 terjual, sisa 5, dibuang 0, dan hasil olahan 2 bungkus.",
    ],
  },
  questions: [
    { question: "Apa bedanya perkiraan, rencana, dan hasil?", answer: "Perkiraan adalah taksiran jumlah roti yang diminta pembeli. Rencana adalah jumlah loyang yang kamu pilih setelah melihat stok pagi, oven, dan bahan. Hasil adalah roti yang benar-benar jadi." },
    { question: "Kenapa perkiraan otomatis belum muncul?", answer: "Setiap produk butuh 7 catatan. Hari di aplikasi baru dihitung setelah ditutup, selama produk itu punya stok, produksi, atau catatan stok habis. Sementara itu, isi riwayat penjualan awal atau perkiraan manual." },
    { question: "Kenapa rencana belum bisa disimpan?", answer: "Kapasitas oven mungkin terlampaui, kolom Loyang yang akan dibuat masih kosong, atau belum ada yang perlu dibuat karena stok pagi belum dikonfirmasi, perkiraannya belum ada, atau stoknya sudah cukup. Jika bahannya kurang atau resepnya belum ada, centang persetujuan di atas tombol Simpan draf." },
    { question: "Kenapa hasil produksi belum bisa dikonfirmasi?", answer: "Periksa empat hal: produknya punya rencana yang belum ditutup, resepnya sudah diisi, semua bahannya punya harga, dan stok bahannya cukup untuk tahap itu." },
    { question: "Saya salah menghitung stok pagi. Apa masih bisa dibetulkan?", answer: "Bisa, selama hari belum ditutup. Buka Periksa stok pagi, pilih Ubah hitungan di roti itu, lalu isi jumlah yang benar. Roti lain tidak perlu dikonfirmasi ulang." },
    { question: "Saya salah mencatat tahap produksi. Apa yang bisa dibetulkan?", answer: "Berat bahan bisa dibetulkan lewat Koreksi stok di Persediaan bahan. Jumlah roti jadi dan biaya tahap itu tidak bisa diubah, jadi periksa angkanya sebelum menekan Konfirmasi." },
    { question: "Kenapa hari belum bisa ditutup?", answer: "Stok pagi semua produk harus sudah dikonfirmasi, termasuk produk yang baru ditambahkan. Jumlah Simpan, Olah, Alihkan, dan Buang setiap roti harus sama dengan sisanya. Roti yang diolah juga perlu punya tujuan." },
    { question: "Hitungan di toko berbeda dari Sisa tercatat. Apa yang harus dilakukan?", answer: "Mungkin ada penjualan yang salah atau belum dicatat. Betulkan di Catat penjualan. Jika stok paginya yang salah hitung, pilih Ubah hitungan di Periksa stok pagi. Jika ada loyang yang belum dicatat, tambahkan di Produksi hari ini. Tahap produksi yang sudah dikonfirmasi tidak bisa diubah." },
    { question: "Apakah hari harus tetap terbuka sampai olahan selesai?", answer: "Tidak. Tutup hari setelah semua sisa dipilah. Hasil olahannya bisa diisi kapan saja di Olahan sisa." },
    { question: "Toko libur beberapa hari. Tombol mana yang dipilih?", answer: "Pilih Mulai hari ini untuk melompati hari libur. Pilih tombol Mulai yang diikuti tanggal hanya jika toko sebenarnya buka dan catatannya ingin disusulkan." },
    { question: "Kenapa produk atau bahan tidak bisa dihapus?", answer: "Produk yang sudah tercatat di produksi, penjualan, olahan, atau laporan tetap disimpan supaya laporannya utuh. Bahan tidak bisa dihapus selama ada di resep atau sudah pernah dipakai produksi." },
    { question: "Kenapa biaya roti yang dibuang belum tersedia?", answer: "Sebagian roti yang dibuang berasal dari stok awal yang biaya bahannya tidak diisi saat produk didaftarkan, jadi totalnya tidak bisa dihitung. Roti dari produksi selalu punya biaya." },
  ],
};
