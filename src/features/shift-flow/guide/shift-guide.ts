import { accountSection, accountTerms } from "../../guide/account-topics";
import type { GuideContent } from "../../guide/guide-content";
import { screenSection } from "../../guide/screen-topics";
import { dailySection, resultSection, setupSection } from "./shift-topics";

export const shiftGuide: GuideContent = {
  description: "Penjelasan setiap halaman, isian, tombol, dan angka di mode shift.",
  start: {
    intro: [
      "Mode shift mencatat roti yang benar-benar dibuat, stok yang diserahkan antarshift, dan sisa roti yang diolah menjadi roti kering.",
      "Mode ini tidak memakai perkiraan, rencana loyang, resep, harga, atau catatan penjualan.",
    ],
    firstDay: [
      "Daftarkan jenis roti di Produk.",
      "Daftarkan bahan dan stoknya di Persediaan.",
      "Periksa nama toko dan zona waktu di Pengaturan.",
    ],
    everyDay: [
      "Produksi. Pilih Mulai hari produksi, lalu catat setiap roti yang selesai dibuat.",
      "Ganti shift. Hitung roti dan serahkan ke shift berikutnya. Lewati jika hanya ada satu shift.",
      "Tutup hari. Hitung sisa roti dan isi bahan yang dipakai seharian.",
      "Roti kering. Isi jumlah bungkus setelah pengolahan selesai.",
      "Laporan. Periksa hasil hari itu.",
    ],
  },
  termGroups: [
    {
      title: "Kerja harian",
      terms: [
        { name: "Hari produksi", text: "Satu hari kerja, dari Mulai hari produksi sampai Tutup hari. Tanggalnya tetap tanggal saat dimulai, walau shift malam selesai lewat tengah malam." },
        { name: "Shift", text: "Satu giliran kerja. Nomornya mulai dari 1 setiap hari dan bertambah saat Ganti shift." },
        { name: "Serah terima", text: "Menghitung roti lalu meneruskannya ke shift berikutnya." },
        { name: "Produksi aktual", text: "Roti yang benar-benar selesai dibuat dan sudah dicatat." },
      ],
    },
    {
      title: "Roti dan bahan",
      terms: [
        { name: "Stok fisik", text: "Roti yang benar-benar ada saat dihitung, bukan hasil hitungan aplikasi." },
        { name: "Masuk olahan", text: "Sisa roti yang dipisahkan untuk dijadikan roti kering, dihitung per buah." },
        { name: "Diteruskan", text: "Stok fisik dikurangi roti yang diolah." },
        { name: "Antrean roti kering", text: "Sisa roti yang sudah dipisahkan dan menunggu jumlah bungkusnya." },
        { name: "Bungkus", text: "Satuan hasil roti kering. Berbeda dari buah." },
        { name: "Mutasi bahan", text: "Setiap naik atau turunnya stok bahan, baik karena bahan masuk, koreksi, maupun pemakaian produksi." },
        { name: "Koreksi stok", text: "Mengganti stok bahan di catatan dengan berat hasil timbang." },
      ],
    },
    accountTerms,
  ],
  sections: [setupSection, dailySection, resultSection, accountSection, screenSection],
  example: {
    title: "Roti cokelat dalam dua shift",
    steps: [
      "Shift 1 membuat 80 roti dan mencatatnya di Produksi.",
      "Saat ganti shift ada 15 roti. Isi 15 di Stok fisik dan 5 di Masuk olahan. Sepuluh roti diteruskan ke Shift 2.",
      "Shift 2 membuat 20 roti lagi dan mencatat 20, bukan 100.",
      "Saat tutup hari ada 4 roti. Isi 4 di Stok fisik, lalu isi bahan yang dipakai kedua shift.",
      "Laporan menunjukkan 100 roti dibuat dan 9 masuk olahan.",
      "Setelah pengolahan selesai, isi jumlah bungkusnya di Roti kering. Ada dua kartu, satu untuk setiap shift.",
    ],
  },
  questions: [
    { question: "Kenapa belum bisa mencatat roti jadi?", answer: "Pastikan jenis rotinya sudah terdaftar dan hari produksi sudah dimulai. Jika hari sudah ditutup, hari berikutnya baru bisa dimulai setelah tanggalnya berganti." },
    { question: "Kenapa tutup hari ditolak?", answer: "Baca alasannya di layar. Yang paling sering, pemakaian bahan melebihi stok tercatat. Catat bahan yang datang atau lakukan koreksi di Persediaan, lalu isi Tutup hari lagi dari awal karena isiannya hilang saat pindah halaman." },
    { question: "Saya salah mencatat produksi. Apa yang bisa dibetulkan?", answer: "Catatan produksi tidak bisa diubah atau dihapus, jadi periksa angkanya sebelum menyimpan. Hitungan stok fisik tetap memakai jumlah roti yang benar-benar ada." },
    { question: "Kenapa jumlah bungkus belum muncul di laporan?", answer: "Antreannya masih Menunggu hasil. Isi jumlah bungkusnya di Roti kering." },
    { question: "Apakah roti sisa terbawa ke hari berikutnya?", answer: "Tidak. Saat tutup hari, semua sisa masuk antrean roti kering. Yang terbawa hanya stok bahan dan antrean yang belum diisi hasilnya." },
  ],
};
