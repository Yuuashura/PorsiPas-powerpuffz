import { PAGE_SIZE } from "../../../shared/paging";
import type { GuideSection } from "./guide-content";

/** What works the same way on every page. */
export const screenSection: GuideSection = {
  id: "layar",
  title: "Cara kerja layar",
  intro: "Hal yang sama di semua halaman, dari menu sampai pesan yang muncul.",
  topics: [
    {
      id: "menu",
      label: "Menu, tanggal kerja, dan tombol Panduan",
      purpose: "Berpindah halaman dan mengetahui hari mana yang sedang dicatat.",
      readings: [
        { name: "Menu", text: "Di komputer, menu ada di kiri dan bisa disembunyikan lewat Sembunyikan menu. Di HP, pilih Menu di bagian atas." },
        { name: "Tanggal di bagian atas", text: "Tanggal kerja yang sedang dicatat, bukan selalu tanggal kalender. Tanggal ini tampil di layar lebar." },
        { name: "Lonceng notifikasi", text: "Di sebelah tombol Panduan, atau di sebelah Menu pada HP. Angkanya menunjukkan pengumuman admin yang belum dibaca. Pengumuman yang masih berlaku bisa dibaca lagi di sini." },
        { name: "Panduan", text: "Tombol di bagian atas membuka penjelasan halaman yang sedang kamu lihat, di tab baru supaya isian tidak hilang. Di HP, tombolnya ada di Menu dan juga membuka tab baru." },
      ],
    },
    {
      id: "kalender",
      label: "Memilih tanggal",
      purpose: "Semua tanggal dipilih dari kalender yang sama.",
      readings: [
        { name: "Hari yang pudar", text: "Tidak bisa dipilih, misalnya karena belum terjadi atau tidak punya catatan." },
        { name: "Lingkaran kuning", text: "Hari yang akan dipilih kalau kamu menekan Enter. Lingkaran garis menandai pilihanmu sekarang, dan angka merah bergaris bawah adalah hari ini." },
        { name: "Dengan keyboard", text: "Tombol panah memindahkan hari, Page Up dan Page Down memindahkan bulan, Enter memilih, dan Esc menutup tanpa mengubah tanggal." },
      ],
    },
    {
      id: "isian-angka",
      label: "Isian angka",
      purpose: "Semua jumlah ditulis sebagai bilangan bulat.",
      readings: [
        { name: "Tanpa titik dan koma", text: "Tulis 5000, bukan 5.000 atau 5,5. Titik, koma, tanda minus, dan huruf ditolak." },
        { name: "Gram, bukan kilogram", text: "Stok dan takaran bahan ditulis dalam gram. 5 kg menjadi 5000. Hanya harga yang memakai kilogram." },
        { name: "Isian tetap 40", text: "Ketikan terakhirmu ditolak karena melewati batas atau memuat titik, koma, tanda minus, atau huruf, jadi isian kembali ke angka sebelumnya. Periksa dulu. Tombol simpan mungkin perlu ditekan dua kali." },
        { name: "Kosong dan 0", text: "0 berarti sudah dihitung dan hasilnya nol. Kosong berarti belum diisi atau tidak diketahui." },
        { name: "Menggulir halaman", text: "Angka hanya berubah saat diketik. Menggulir halaman atau menekan tombol panah tidak mengubahnya." },
      ],
    },
    {
      id: "pesan",
      label: "Pesan, notifikasi, dan pertanyaan",
      purpose: "Mengetahui apakah data sudah tersimpan dan apa yang perlu dibetulkan.",
      readings: [
        { name: "Tulisan merah di bawah isian", text: "Alasan isian itu belum bisa disimpan. Kursor pindah ke isian pertama yang perlu dibetulkan." },
        { name: "Pengumuman", text: "Pesan dari admin PorsiPas untuk semua toko, misalnya jadwal server dimatikan. Tampil di atas halaman dan di lonceng notifikasi. Pilih Tutup jika sudah dibaca." },
        { name: "Berhasil", text: "Data sudah tersimpan. Notifikasinya hilang sendiri." },
        { name: "Gagal", text: "Data belum tersimpan. Notifikasinya tetap tampil sampai ditutup. Baca alasannya, lalu coba lagi." },
        { name: "Perlu diperiksa", text: "Data tersimpan, tetapi ada yang perlu ditindaklanjuti, misalnya bahan untuk rencana belum cukup." },
        { name: "Pertanyaan sebelum menyimpan", text: "Muncul untuk tindakan yang penting atau tidak bisa dibatalkan. Tombol Batal menutupnya tanpa menyimpan." },
        { name: "Menyimpan…", text: "Data sedang dikirim. Menekan dua kali tidak menyimpan dua kali." },
      ],
    },
    {
      id: "daftar-panjang",
      label: "Mencari dan menyaring daftar",
      purpose: "Menemukan satu baris di daftar yang panjang.",
      readings: [
        { name: "Kotak cari", text: "Ketik sebagian nama atau kode. Urutan kata bebas, jadi keju roti menemukan Roti Keju." },
        { name: "Tombol saringan", text: "Menampilkan satu jenis saja. Pilih Semua untuk melihat seluruh daftar." },
        { name: "Halaman 1 dari 3", text: `Daftar panjang dibagi ${PAGE_SIZE} catatan per halaman. Pilih Berikutnya atau Sebelumnya.` },
      ],
    },
    {
      id: "koneksi",
      label: "Isian yang belum disimpan dan koneksi putus",
      purpose: "Mencegah isian hilang dan mengetahui apa yang harus dilakukan saat data gagal dimuat.",
      readings: [
        { name: "Pindah halaman", text: "Isian yang belum disimpan hilang saat pindah halaman atau memuat ulang. Simpan dulu, atau buka halaman lain di tab baru." },
        { name: "Data terbaru belum dapat dimuat", text: "Pembaruan gagal, tetapi isianmu masih ada. Pilih Muat ulang data." },
        { name: "PorsiPas tidak dapat terhubung", text: "Internet terputus. Biarkan halaman tetap terbuka, periksa koneksi, lalu tekan simpan lagi tanpa mengubah isiannya. Jika yang pertama ternyata sudah masuk, catatannya tidak menjadi dua." },
        { name: "Data berubah di perangkat lain", text: "Penyimpanan ditolak supaya catatan orang lain tidak tertimpa. Muat ulang, periksa lagi, lalu simpan." },
      ],
    },
  ],
};
