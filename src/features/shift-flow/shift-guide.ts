import type { GuideContent } from "../guide/guide-content";

export const shiftGuide: GuideContent = {
  description: "Mode shift · Catat hasil produksi, serahkan stok fisik, dan olah sisa roti.",
  start: "Pertama kali memakai PorsiPas? Tambahkan jenis roti dan bahan baku. Setelah siap, gunakan Dasbor untuk melihat produksi aktual, status shift, serta stok dari hitungan terakhir.",
  dailyFlow: "Mulai hari produksi dan catat roti setiap kali selesai dibuat. Hitung stok saat ganti shift atau tutup hari. Setelah sisa roti selesai diolah, catat hasil bungkus dan lihat laporannya.",
  setup: [
    {
      path: "/produk",
      label: "Produk",
      when: "Isi daftar jenis roti sebelum staf mencatat hasil produksi.",
      steps: [
        "Pilih Tambah produk. Isi nama dan kode yang unik, lalu pilih Jenis roti.",
        "Isi Varian jika ingin menjelaskan rasa atau isiannya, misalnya cokelat. Tambahkan foto jika ada, lalu pilih Simpan produk.",
        "Jika produk salah dibuat, buka detailnya lalu pilih Hapus produk. Produk yang sudah tercatat di produksi, olahan, atau laporan tidak bisa dihapus.",
      ],
      result: "Roti muncul sebagai pilihan pada Produksi dan sebagai baris hitung stok saat Ganti shift atau Tutup hari.",
    },
    {
      path: "/persediaan",
      label: "Persediaan",
      when: "Gunakan untuk mendaftarkan bahan, mencatat bahan masuk dari pembelian atau kiriman, atau mencocokkan saldo dengan hitungan fisik.",
      steps: [
        "Pilih Tambah bahan baku. Isi nama, kode bahan yang unik, dan Stok awal (gram), lalu pilih Simpan bahan.",
        "Di baris bahannya, pilih Ubah stok lalu Catat bahan masuk. Isi tambahan berat dalam gram dan tulis asalnya di Catatan jika perlu, misalnya nama pasar atau gudang. Pilih Simpan bahan masuk.",
        "Jika saldo tercatat berbeda, pilih Ubah stok lalu Koreksi stok. Isi berat fisik dan alasan koreksi, lalu pilih Simpan koreksi.",
        "Lihat Riwayat mutasi bahan dan pilih Bahan masuk, Koreksi stok, atau Pemakaian produksi. Bahan yang salah dibuat bisa dihapus selama belum pernah dipakai.",
      ],
      result: "Saldo bahan diperbarui. Saat tutup hari, saldo berkurang sesuai pemakaian yang dicatat.",
    },
    {
      path: "/pengaturan",
      label: "Pengaturan",
      when: "Periksa profil saat menyiapkan bakery atau jika jam kerja berubah.",
      steps: [
        "Periksa nama bakery, zona waktu, dan jam operasional.",
        "Pilih Simpan profil, lalu konfirmasi dengan Simpan perubahan.",
      ],
      result: "Profil diperbarui. Periksa tanggal pada Dasbor sebelum mulai mencatat hari produksi.",
    },
  ],
  operations: [
    {
      path: "/produksi",
      label: "Produksi",
      when: "Buka saat mulai hari produksi dan setiap kali roti selesai dibuat.",
      steps: [
        "Pilih Mulai hari produksi jika belum ada shift aktif.",
        "Pilih produk, masukkan Jumlah roti jadi (buah) yang baru selesai, lalu pilih Simpan hasil produksi.",
        "Untuk hasil berikutnya, masukkan tambahan roti yang baru dibuat. Ulangi untuk tiap jenis.",
      ],
      result: "Dasbor menjumlahkan produksi aktual dari seluruh shift pada hari tersebut. Staf mencatat stok fisik secara terpisah saat serah terima atau tutup hari.",
    },
    {
      path: "/ganti-shift",
      label: "Ganti shift",
      when: "Lakukan saat menyerahkan pekerjaan ke shift berikutnya dalam hari yang sama.",
      steps: [
        "Hitung roti yang masih ada per jenis, lalu isi Stok fisik. Isi 0 jika habis.",
        "Isi Masuk olahan untuk bagian yang ingin langsung dijadikan roti kering. Jumlahnya paling banyak sebesar stok fisik. Periksa jumlah yang diteruskan ke shift berikutnya.",
        "Pilih Konfirmasi ganti shift dan setujui serah terima pada dialog.",
      ],
      result: "Shift berikutnya dibuka dengan stok yang diteruskan. Roti yang dipilih untuk diolah masuk antrean Roti kering.",
    },
    {
      path: "/tutup-hari",
      label: "Tutup hari",
      when: "Lakukan di akhir shift terakhir setelah hasil produksi hari itu sudah tercatat.",
      steps: [
        "Hitung roti fisik per jenis dan isi Stok fisik. Seluruh jumlah yang diisi akan masuk antrean roti kering.",
        "Di Pemakaian bahan hari ini, isi total berat yang benar-benar dipakai sepanjang hari dalam gram per bahan. Isi 0 untuk bahan yang tidak dipakai.",
        "Periksa hitungan, pilih Konfirmasi tutup hari, lalu konfirmasi sekali lagi pada dialog.",
      ],
      result: "Stok bahan berkurang sesuai pemakaian dan laporan harian terbuka. Staf dapat mencatat jumlah bungkus setelah pengolahan selesai.",
    },
  ],
  followUp: [
    {
      path: "/roti-kering",
      label: "Roti kering",
      when: "Buka saat pengolahan sisa roti selesai, termasuk jika hasil baru diketahui setelah tutup hari.",
      steps: [
        "Temukan antrean berstatus Menunggu hasil berdasarkan tanggal dan shift asal. Periksa jumlah roti yang masuk.",
        "Isi Hasil roti kering (bungkus) dengan jumlah yang benar-benar jadi. Pilih Simpan hasil bungkus, lalu pilih Simpan hasil saat diminta mengonfirmasi.",
      ],
      result: "Jumlah bungkus muncul pada laporan tanggal asal roti. Jumlah roti masuk olahan tetap tercatat dalam buah.",
    },
    {
      path: "/laporan",
      label: "Laporan",
      when: "Gunakan untuk memeriksa hasil satu hari atau meninjau serah terima antarshift.",
      steps: [
        "Pilih Tanggal laporan. Lihat Rekap roti harian (buah) untuk jumlah yang dibuat, stok dari hitungan terakhir, dan jumlah masuk olahan.",
        "Periksa rincian tiap shift, pemakaian bahan dalam gram, dan Hasil roti kering dalam bungkus.",
      ],
      result: "Rekap harian menampilkan total dari shift yang tercatat. Olahan yang belum selesai masih bisa ditindaklanjuti dari menu Roti kering.",
    },
  ],
  example: {
    title: "Serah terima roti cokelat dalam dua shift",
    steps: [
      "Shift pertama membuat dan mencatat 80 roti. Saat ganti shift ada 15 roti fisik. Pilih 5 untuk diolah dan serahkan 10 ke shift berikutnya.",
      "Shift kedua membuat dan mencatat tambahan 20 roti. Saat tutup hari ada 4 roti fisik. Keempatnya masuk antrean roti kering. Isi juga total bahan yang dipakai kedua shift hari itu.",
      "Laporan menunjukkan 100 roti diproduksi dan 9 roti masuk olahan. Setelah setiap antrean selesai diolah, isi jumlah bungkus berdasarkan hasilnya.",
    ],
  },
  questions: [
    { question: "Kenapa belum bisa mencatat roti jadi?", answer: "Pastikan produk sudah terdaftar dan hari produksi sudah dimulai dari menu Produksi. Jika hari sudah ditutup, catat hasil setelah hari produksi berikutnya dibuka." },
    { question: "Kenapa tutup hari ditolak saat mengisi pemakaian?", answer: "Periksa apakah pemakaian setiap bahan masih dalam saldo yang tercatat. Jika kiriman belum dicatat atau saldo berbeda dari stok fisik, benahi lewat Persediaan lalu coba tutup hari lagi." },
    { question: "Kenapa jumlah bungkus belum muncul di laporan?", answer: "Cek antrean pada Roti kering. Jika masih Menunggu hasil, isi bungkus ketika olahan selesai dan konfirmasi penyimpanannya." },
  ],
};
