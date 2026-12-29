import { dailySteps } from "../../lib/daily-steps";
import type { GuideContent } from "../guide/guide-content";

const [morning, forecast, plan, production, sales, closing] = dailySteps;

export const planningGuide: GuideContent = {
  description: "Mode perencanaan · Siapkan bakery, tentukan jumlah loyang, lalu catat hasil hingga tutup hari.",
  start: "Katalog toko yang baru didaftarkan masih kosong. Atur oven, daftarkan bahan, lalu tambahkan roti dan resep sesuai toko. Dasbor hari ini menampilkan langkah berikutnya.",
  dailyFlow: "Periksa stok pagi, lihat perkiraan permintaan, lalu simpan rencana dalam loyang. Catat roti yang selesai dibuat dan penjualan selama hari berjalan. Pilah sisa saat tutup hari.",
  setup: [
    {
      path: "/pengaturan",
      label: "Pengaturan & oven",
      when: "Isi profil bakery dan kapasitas produksi sebelum membuat rencana pertama.",
      steps: [
        "Periksa nama bakery, zona waktu, dan jam operasional.",
        "Isi Kapasitas oven per hari (loyang) dengan total loyang yang dapat dipanggang dalam satu hari. Jika oven memuat 4 loyang dan dapat digunakan 5 kali, kapasitasnya 20 loyang.",
        "Pilih Simpan profil, lalu konfirmasi dengan Simpan perubahan.",
      ],
      result: "Rencana produksi memakai kapasitas tersebut sebagai batas total loyang harian untuk semua jenis roti.",
    },
    {
      path: "/persediaan",
      label: "Persediaan bahan",
      when: "Daftarkan bahan sebelum membuat resep. Perbarui saldo saat bahan diterima atau saat hitungan fisik berbeda.",
      steps: [
        "Pilih Tambah bahan baku. Isi nama, kode bahan yang unik, Stok awal (gram), dan Harga per kilogram (Rp). Pilih Simpan bahan.",
        "Di baris bahannya, pilih Ubah stok lalu Catat bahan masuk. Masukkan tambahan berat dalam gram, misalnya 5.000 g untuk 5 kg tepung, dan Harga beli per kg di toko itu. Tulis asalnya di Catatan jika perlu, misalnya Pasar Pagi, lalu pilih Simpan bahan masuk.",
        "Jika saldo berbeda dari hitungan fisik, pilih Ubah stok lalu Koreksi stok. Isi berat fisik yang benar dan alasannya, lalu pilih Simpan koreksi. Harga dapat diperbarui lewat Ubah harga di baris yang sama.",
        "Lihat Riwayat mutasi bahan dan pilih Bahan masuk, Koreksi stok, atau Pemakaian produksi. Bahan yang salah dibuat bisa dihapus selama tidak ada di resep dan belum pernah dipakai produksi.",
      ],
      result: "Persediaan menampilkan saldo terbaru. Rencana memakai saldo itu untuk memeriksa kecukupan bahan. Harga beli terakhir menjadi harga bahan untuk perhitungan biaya berikutnya, sedangkan harga setiap pembelian tetap ada di riwayat.",
    },
    {
      path: "/produk",
      label: "Produk & resep",
      when: "Daftarkan setiap jenis roti yang akan diproduksi. Jika toko akan mengolah sisa, daftarkan produk olahannya sendiri, misalnya Puding Roti per porsi atau Roti Kering per bungkus.",
      steps: [
        "Pilih Tambah produk. Masukkan nama, kode unik, dan jenis produk. Tambahkan foto dan varian rasa atau isian jika diperlukan, misalnya isi cokelat.",
        "Untuk roti yang dipanggang, isi Jumlah roti yang dihasilkan per loyang. Di Resep per loyang, pilih bahan dan tulis gram yang diperlukan untuk satu loyang. Gunakan Tambah baris bahan untuk bahan lain.",
        "Jika sudah punya stok roti, isi Jumlah roti yang sudah ada. Biaya bahan per roti stok awal bersifat opsional dan dipakai untuk menghitung biaya bahan jika roti itu dibuang.",
        "Untuk produk seperti Roti Kering, pilih jenis Olahan dan tentukan Satuan stok olahan, misalnya bungkus. Pilih Simpan produk.",
        "Jika produk salah dibuat, buka detailnya lalu pilih Hapus produk. Produk yang sudah tercatat di produksi, penjualan, olahan, atau laporan tidak bisa dihapus.",
      ],
      result: "Resep membantu aplikasi menghitung bahan dan memperkirakan biayanya. Produk berjenis Olahan tersedia sebagai tujuan pengolahan sisa.",
    },
  ],
  operations: [
    {
      ...morning,
      when: "Lakukan di awal hari sebelum membuat rencana atau mencatat penjualan.",
      steps: [
        "Hitung ulang roti yang masih layak dijual dari stok yang tersimpan untuk setiap produk.",
        "Isi kolom Layak jual. Masukkan 0 jika tidak ada yang layak dijual, lalu pilih Konfirmasi sesuai total yang ditampilkan.",
        "Jika ada sisa simpanan yang tidak layak jual, periksa lagi jumlahnya pada dialog konfirmasi. Angka ini tidak bisa diubah setelah disimpan.",
      ],
      result: "Stok pagi masuk ke stok siap jual dan diperhitungkan dalam kebutuhan produksi. Sisa simpanan yang tidak layak jual keluar dari stok dan tercatat di laporan limbah beserta biaya bahannya. Setelah konfirmasi, aplikasi langsung membuka Perkiraan permintaan.",
    },
    {
      ...forecast,
      when: "Gunakan untuk menjawab berapa roti yang mungkin diminta hari ini. Angka ini menjadi masukan untuk memilih jumlah loyang.",
      steps: [
        "Pilih produk. Jika punya data lama, buka Masukkan riwayat penjualan awal. Isi tanggal dan jumlah terjual. Centang Stok habis jika terjadi, lalu isi permintaan tambahan jika diketahui. Gunakan Tambah tanggal untuk catatan berikutnya dan pilih Simpan riwayat.",
        "Setelah ada 7 catatan hari operasional produk, aplikasi memakai 7 catatan terbaru. WMA memberi bobot 1–7 dari catatan terlama ke terbaru. SMA memakai bobot yang sama untuk semua catatan.",
        "Jika riwayat belum cukup, isi perkiraan secara manual dan pilih Simpan perkiraan. Setelah angka tersedia, pilih Buka rencana produksi.",
      ],
      result: "Perkiraan menampilkan taksiran permintaan dalam roti. Jumlah loyang dipilih pada langkah berikutnya.",
    },
    {
      ...plan,
      when: "Buka setelah stok pagi dikonfirmasi dan perkiraan tersedia. Pastikan kapasitas oven, resep, dan bahan sudah dicatat.",
      steps: [
        "Pilih produk. Aplikasi memperhitungkan stok pagi dan hasil per loyang. Jika kebutuhan tidak pas dengan satuan loyang, bandingkan dua pilihan dan lihat perkiraan kekurangan atau kelebihannya.",
        "Jika kedua pilihan tidak cocok, isi sendiri Loyang yang akan dibuat. Isi 0 jika produk tidak dibuat hari ini. Angka ini belum termasuk loyang yang sudah dicatat di Produksi hari ini.",
        "Periksa total loyang dan kebutuhan bahan untuk semua produk. Jika bahan dipakai bersama dan saldonya kurang, tinjau alternatif yang mengutamakan pemenuhan permintaan. Pilih Pakai alternatif jika sesuai.",
        "Pilih Simpan draf. Jika bahan kurang atau resep belum lengkap, baca peringatan dan centang persetujuan untuk menyimpan draf dalam kondisi tersebut.",
      ],
      result: "Draf menyimpan target loyang. Jika pembeli melebihi perkiraan, buka halaman ini lagi untuk menambah loyang selama rencana produk belum ditutup. Bahan baru berkurang dan stok jual bertambah saat hasil tahap produksi dikonfirmasi.",
    },
    {
      ...production,
      when: "Buka untuk melihat target koki. Bagian Target hari ini menampilkan loyang yang belum dibuat, dan tabelnya merinci sisa loyang tiap produk. Catat hasil saat satu tahap selesai dipanggang. Siapkan jumlah loyang, roti yang benar-benar jadi, dan pemakaian bahan tahap tersebut.",
      steps: [
        "Pilih produk yang punya draf. Isi Loyang tahap ini dan Tambahan roti jadi. Isi hanya hasil baru dari tahap yang selesai.",
        "Cocokkan pemakaian bahan dalam gram. Perbaiki takaran jika pemakaian aktual berbeda dari resep.",
        "Pilih Konfirmasi sesuai jumlah roti yang ditampilkan. Ulangi langkah ini untuk tahap berikutnya.",
      ],
      result: "Stok siap jual bertambah, saldo bahan berkurang, dan biaya bahan tercatat memakai harga saat konfirmasi. Sisa rencana yang belum dikerjakan ditutup bersama hari itu.",
    },
    {
      ...sales,
      when: "Catat setelah stok pagi dikonfirmasi dan ada roti yang terjual, termasuk roti dari produksi yang sudah tercatat.",
      steps: [
        "Pilih produk, masukkan jumlah roti terjual, lalu pilih Simpan penjualan. Aplikasi mengambil roti dari stok tertua lebih dulu (FIFO).",
        "Jika roti yang keluar ternyata berasal dari stok lain, buka penjualannya di Koreksi penjualan lalu pilih Simpan koreksi asal. Jumlah terjual tetap sama.",
        "Jika jumlah atau produknya salah, buka penjualannya di Koreksi penjualan, pilih Hapus penjualan, lalu catat lagi dengan angka yang benar. Ini bisa dilakukan sampai tutup hari.",
        "Saat stok habis, gunakan Catat stok habis dan isi permintaan yang belum terpenuhi selama hari itu jika diketahui. Masukkan 0 jika yakin tidak ada permintaan tambahan, atau kosongkan jika tidak tahu. Pilih Simpan catatan. Jika roti habis lagi setelah produksi tambahan, isi ulang catatan ini.",
      ],
      result: "Penjualan mengurangi stok. Riwayat permintaan memakai penjualan ditambah permintaan yang diketahui. Jika jumlah tambahan kosong, catatan memakai penjualan aktual dengan penanda stok habis.",
    },
    {
      ...closing,
      when: "Lakukan setelah pencatatan produksi dan penjualan hari ini selesai. Hitung sisa fisik per jenis roti dan cocokkan dengan catatan.",
      steps: [
        "Pilah seluruh sisa setiap produk ke Simpan, Olah, Alihkan, atau Buang. Pastikan jumlah pilihan sama dengan sisa yang tercatat.",
        "Jika mengisi Olah, pilih produk di Tujuan olahan. Daftarkan produk berjenis Olahan terlebih dahulu jika pilihannya belum ada.",
        "Pilih Tutup hari dan buka olahan jika ada sisa yang diolah. Jika tidak ada, pilih Simpan dan tutup hari. Akhiri dengan Konfirmasi tutup hari.",
        "Saat toko buka lagi, kembali ke halaman ini dan pilih Mulai hari berikutnya. Jika toko sempat libur, pilih Mulai hari ini. Hari libur tidak masuk laporan dan perkiraan.",
      ],
      result: "Sisa yang disimpan diperiksa ulang besok. Sisa yang dipilih untuk diolah masuk antrean. Kolom Buang dipakai untuk limbah saat tutup hari dan biaya bahannya. Roti yang tidak layak saat pagi sudah tercatat terpisah. Pilih Mulai hari berikutnya saat akan membuka hari baru.",
    },
  ],
  followUp: [
    {
      path: "/roti-kering",
      label: "Olahan sisa",
      when: "Buka antrean untuk melihat roti yang perlu diolah. Tunggu sampai pengolahan selesai agar jumlah hasil bisa dihitung.",
      steps: [
        "Pilih antrean yang sesuai. Isi Jumlah hasil dalam satuan produk, misalnya 2 bungkus Roti Kering, lalu pilih Konfirmasi hasil.",
        "Saat produk olahan terjual atau keluar untuk tujuan lain, isi jumlahnya pada Stok olahan dan pilih Catat stok keluar.",
      ],
      result: "Hasil menambah stok olahan dalam satuan produknya. Setiap pengeluaran mengurangi stok tersebut.",
    },
    {
      path: "/laporan",
      label: "Laporan harian",
      when: "Gunakan setelah tutup hari untuk melihat hasil satu tanggal operasional.",
      steps: [
        "Pilih Tanggal operasional. Bandingkan Rencana dan realisasi untuk melihat jumlah yang direncanakan, dibuat, dan terjual.",
        "Buka Rincian pemilahan untuk melihat ke mana sisa dialokasikan. Angka Dibuang mencakup roti yang tidak layak saat pagi. Rinciannya ada di Asal roti yang dibuang. Periksa juga penggunaan bahan dan Hasil dan stok keluar olahan.",
      ],
      result: "Laporan hari sumber tetap menampilkan status olahan jika hasilnya baru dikonfirmasi kemudian.",
    },
  ],
  example: {
    title: "Unyil Cokelat dari stok pagi sampai roti kering",
    steps: [
      "Konfirmasi 4 roti layak jual. Tujuh catatan permintaan, dari 71, 74, 77, 80, 83, 86, hingga 89 roti, memberi perkiraan WMA 83 roti. Setelah dikurangi stok pagi, perlu 79 roti tambahan.",
      "Satu loyang menghasilkan 12 roti dan memakai 600 g adonan serta 120 g isian. Pilihan 6 loyang menghasilkan 72 roti dan kurang 7. Pilihan 7 loyang menghasilkan 84 roti dan berpotensi sisa 5. Pilih 7 jika oven dan bahan cukup.",
      "Konfirmasi 4 loyang yang menghasilkan 48 roti, lalu 3 loyang berikutnya yang menghasilkan 36 roti. Jika semua hasil sesuai, stok siap jual menjadi 88 roti termasuk stok pagi.",
      "Catat 83 roti terjual. Saat tutup hari, masukkan 5 roti ke Olah dan pilih Roti Kering. Jika pengolahan menghasilkan 2 bungkus, catat 2 bungkus saat hasilnya sudah dihitung.",
    ],
  },
  questions: [
    { question: "Apa bedanya perkiraan, rencana, dan hasil?", answer: "Perkiraan adalah taksiran jumlah yang diminta pelanggan. Rencana adalah target loyang yang dipilih setelah memeriksa stok pagi, oven, dan bahan. Hasil adalah jumlah roti yang benar-benar dibuat dan dikonfirmasi." },
    { question: "Kenapa perkiraan otomatis belum muncul?", answer: "Per produk, diperlukan 7 catatan hari operasional yang memiliki data permintaan. Tanggalnya boleh tidak berurutan. Tambahkan riwayat yang diketahui atau isi perkiraan manual untuk hari ini." },
    { question: "Kenapa rencana atau hasil belum bisa disimpan?", answer: "Untuk rencana, periksa stok pagi, perkiraan, pilihan jumlah loyang, dan batas oven. Draf boleh disimpan dengan peringatan bahan kurang atau resep belum lengkap. Konfirmasi hasil memerlukan resep dan saldo bahan yang cukup untuk tahap tersebut." },
    { question: "Apakah hari harus tetap terbuka sampai olahan selesai?", answer: "Tutup hari setelah seluruh sisa dipilah. Antrean berstatus Menunggu hasil sampai staf menghitung dan mengonfirmasi jumlah olahan." },
  ],
};
