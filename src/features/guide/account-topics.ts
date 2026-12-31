import {
  EMAIL_CODE_LENGTH, EMAIL_CODE_MINUTES, PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH, RESEND_SECONDS, USERNAME_MAX_LENGTH,
} from "../../../shared/accounts";
import type { GuideEntry, GuideField, GuideSection, GuideTermGroup, GuideTopic } from "./guide-content";

const passwordRule = `Wajib, ${PASSWORD_MIN_LENGTH} sampai ${PASSWORD_MAX_LENGTH} karakter`;
const usernameRule = `Wajib, 3 sampai ${USERNAME_MAX_LENGTH} karakter`;
const codeName = `Kode ${EMAIL_CODE_LENGTH} angka`;
const codeRule = `Wajib, berlaku ${EMAIL_CODE_MINUTES} menit`;

const currentPassword: GuideField = {
  name: "Kata sandi sekarang", rule: "Wajib",
  text: "Bukti bahwa kamu pemilik akunnya, bukan orang yang kebetulan memakai layar yang terbuka. Setelah 30 kali salah, ganti username dan kata sandi terkunci paling lama 15 menit.",
};

const resend: GuideEntry = {
  name: "Kirim ulang kode", text: `Meminta kode baru setelah hitungan ${RESEND_SECONDS} detik selesai. Kode yang lama tidak bisa dipakai lagi.`,
};

const registration: GuideTopic = {
  id: "daftar",
  label: "Mendaftarkan bakery",
  purpose: "Membuat akun toko dari halaman Daftar. Satu akun dipakai untuk satu toko.",
  steps: [
    "Di beranda atau halaman Masuk, pilih Daftarkan bakery.",
    "Isi email, username, dan kata sandi, lalu pilih Kirim kode ke email.",
    `Buka email dari PorsiPas dan masukkan ${EMAIL_CODE_LENGTH} angkanya. Kode langsung diperiksa begitu angka terakhir terisi.`,
    "Setelah kotaknya hijau, kamu langsung masuk. Lanjutkan ke Siapkan toko.",
  ],
  fields: [
    { name: "Email", rule: "Wajib, alamat lengkap", text: "Alamat yang bisa kamu buka sekarang, misalnya toko@contoh.com. Dipakai untuk masuk dan untuk membuat kata sandi baru." },
    { name: "Username", rule: usernameRule, text: "Nama singkat untuk masuk. Pakai huruf, angka, titik, garis bawah, atau tanda hubung tanpa spasi. Username juga menjadi nama awal toko, yang bisa diganti nanti." },
    { name: "Kata sandi", rule: passwordRule, text: "Pilih Tampilkan untuk memeriksa ketikannya. Kata sandi tidak boleh diawali atau diakhiri spasi." },
    { name: codeName, rule: codeRule, text: "Angka yang dikirim ke emailmu. Boleh ditempel sekaligus. Cek folder spam jika belum terlihat." },
  ],
  buttons: [
    resend,
    { name: "Isi ulang pendaftaran", text: "Kembali ke formulir, misalnya karena emailnya salah ketik." },
  ],
  notes: [
    "Akun baru bisa dipakai setelah kodenya benar. Jika terputus di tengah jalan, masuk dengan email dan kata sandi yang sama, lalu masukkan kode baru yang dikirim.",
    "Admin bisa menutup pendaftaran untuk sementara. Halaman Daftar lalu menampilkan kontak admin.",
    "Jika email itu sudah punya toko, kode yang benar membuka toko tersebut dan mengganti kata sandinya. Data tokonya tidak berubah.",
  ],
};

const signIn: GuideTopic = {
  id: "masuk",
  label: "Masuk ke toko",
  purpose: "Membuka ruang kerja toko. Kamu tetap masuk di perangkat itu selama 7 hari.",
  steps: [
    "Isi email atau username, lalu kata sandi.",
    "Pilih Masuk. Halaman yang tadinya ingin kamu buka langsung terbuka.",
    "Jika muncul Akun belum diverifikasi, masukkan kode yang baru dikirim ke emailmu. Kode langsung diperiksa begitu angka terakhir terisi, lalu kamu masuk.",
  ],
  fields: [
    { name: "Email atau username", rule: "Wajib", text: "Isi salah satu saja. Huruf besar dan kecil dianggap sama." },
    { name: "Kata sandi", rule: "Wajib", text: "Kata sandi akun. Huruf besar dan kecil dibedakan." },
  ],
  readings: [
    { name: "Terlalu banyak percobaan", text: "Setelah 30 kali salah, tombol Masuk terkunci sampai hitungan di layar selesai, paling lama 15 menit." },
    { name: "Diblokir 2 jam", text: `${codeName} sudah salah dimasukkan 30 kali dalam sehari. Tunggu sampai blokirnya selesai.` },
    { name: "Terlalu banyak kode diminta", text: "Satu email hanya bisa menerima 5 kode dalam satu jam untuk keperluan yang sama. Cek folder spam dulu, lalu coba lagi satu jam kemudian." },
    { name: "Akun ini dinonaktifkan", text: "Admin menutup akses akun. Data toko tetap tersimpan. Hubungi admin PorsiPas." },
  ],
};

const forgottenPassword: GuideTopic = {
  id: "lupa-kata-sandi",
  label: "Lupa kata sandi",
  purpose: "Membuat kata sandi baru lewat kode di email.",
  steps: [
    "Di halaman Masuk, pilih Buat kata sandi baru.",
    "Tulis email akunmu, lalu pilih Kirim kode ke email. Username tidak bisa dipakai di sini.",
    `Masukkan kode ${EMAIL_CODE_LENGTH} angka dan kata sandi baru, lalu pilih Simpan kata sandi.`,
    "Masuk lagi dengan kata sandi yang baru.",
  ],
  fields: [
    { name: "Email", rule: "Wajib", text: "Email yang terdaftar. Layar tidak memberi tahu jika email itu belum punya akun, supaya orang lain tidak bisa menebaknya." },
    { name: codeName, rule: codeRule, text: "Kode dari email. Jika tidak datang, cek folder spam dan pastikan alamatnya benar." },
    { name: "Kata sandi baru", rule: passwordRule, text: "Pengganti kata sandi lama." },
  ],
  buttons: [resend, { name: "Tulis ulang email", text: "Kembali ke isian Email jika alamatnya salah ketik." }],
  notes: ["Semua perangkat yang sedang masuk ke akun ini dikeluarkan."],
};

const emailChange: GuideTopic = {
  id: "ganti-email",
  label: "Ganti email",
  path: "/pengaturan",
  purpose: "Memindahkan akun ke alamat email lain. PorsiPas memeriksa dua alamat: yang lama untuk memastikan kamu pemiliknya, yang baru untuk memastikan alamat itu bisa dibuka.",
  steps: [
    "Di bagian Akun dan keamanan, pilih Ganti pada baris Email.",
    `Pilih Kirim kode ke email sekarang, lalu masukkan ${EMAIL_CODE_LENGTH} angka yang masuk ke email lama.`,
    "Tulis Email baru, lalu pilih Kirim kode ke email baru.",
    `Masukkan ${EMAIL_CODE_LENGTH} angka yang masuk ke email baru. Email akun berganti saat itu juga.`,
  ],
  fields: [
    { name: codeName, rule: `Wajib, dua kali, masing-masing berlaku ${EMAIL_CODE_MINUTES} menit`, text: "Kode pertama dikirim ke email sekarang. Kode kedua dikirim ke email baru." },
    { name: "Email baru", rule: "Wajib, belum dipakai akun lain", text: `Tulis dalam ${EMAIL_CODE_MINUTES} menit setelah kode pertama benar. Lewat dari itu, prosesnya diulang dari awal.` },
  ],
  buttons: [
    { name: "Tulis alamat lain", text: "Kembali ke isian Email baru, misalnya karena salah ketik. Kode pertama tidak perlu diulang selama belum kedaluwarsa." },
    { name: "Batal ganti email", text: "Menghentikan proses. Email lama tetap dipakai. Saat diminta kode dari email baru, pilih Tulis alamat lain dulu supaya tombol ini muncul." },
    { name: "Lanjut ke email baru dan Ganti email", text: "Memeriksa kode yang kamu ketik. Biasanya tidak perlu ditekan, karena kode langsung diperiksa begitu angka terakhir terisi." },
    resend,
  ],
  notes: [
    "Jika alamat baru sudah dipakai akun lain, kodenya tidak akan datang. Yang masuk ke sana hanya pemberitahuan. Pilih Tulis alamat lain dan pakai email yang belum punya akun.",
    "Setelah berganti, email lama menerima pemberitahuan. Perangkat yang sedang masuk tidak dikeluarkan.",
    "Email tidak bisa diganti sendiri tanpa kode dari email lama. Jika email lama tidak bisa dibuka lagi, minta admin PorsiPas menggantinya. Kedua alamat akan menerima pemberitahuan.",
  ],
};

const signInDetails: GuideTopic = {
  id: "ganti-kata-sandi",
  label: "Ganti username atau kata sandi",
  path: "/pengaturan",
  purpose: "Mengganti nama dan kata sandi yang dipakai untuk masuk.",
  steps: [
    "Di bagian Akun dan keamanan, pilih Ganti pada baris Username atau Kata sandi.",
    "Isi yang baru, tulis kata sandi sekarang, lalu pilih Simpan username atau Simpan kata sandi.",
  ],
  fields: [
    { name: "Username baru", rule: usernameRule, text: "Harus berbeda dari username toko lain. Username lama tidak bisa dipakai masuk lagi. Nama toko tidak ikut berubah." },
    { name: "Kata sandi baru", rule: passwordRule, text: "Semua perangkat lain langsung keluar. Perangkat ini tetap masuk." },
    currentPassword,
  ],
  readings: [{ name: "Belum ada", text: "Akunmu didaftarkan admin dan belum punya username. Masuk memakai email, atau pilih Ganti untuk membuatnya." }],
};

const activity: GuideTopic = {
  id: "riwayat-akun",
  label: "Riwayat akun",
  path: "/pengaturan",
  purpose: "Melihat siapa yang masuk, dari perangkat apa, dan data apa yang berubah. Letaknya di bagian bawah halaman Pengaturan.",
  steps: [
    "Pilih Semua, Login, Akun, atau Data toko untuk menyaring catatan.",
    "Mencari tanggal tertentu? Pilih Dari, Sampai, atau keduanya, lalu tekan harinya di kalender. Untuk melihat satu hari penuh, pilih tanggal yang sama di kedua kolom.",
    "Baca catatannya dari atas. Yang terbaru tampil lebih dulu.",
  ],
  fields: [
    { name: "Jenis riwayat", rule: "Pilih satu", text: "Login berisi masuk dan percobaan yang gagal. Akun berisi pembuatan akun, perubahan email, username, dan kata sandi, serta tindakan admin. Data toko berisi perubahan profil toko, produk, bahan, dan catatan harian." },
    { name: "Dari", rule: "Opsional, tidak setelah Sampai", text: "Tanggal pertama yang ingin dilihat, menurut zona waktu toko. Kosongkan untuk melihat catatan sejak awal." },
    { name: "Sampai", rule: "Opsional, tidak sebelum Dari", text: "Tanggal terakhir yang ingin dilihat. Catatan sepanjang hari itu ikut tampil. Kosongkan untuk melihat sampai catatan terbaru." },
  ],
  buttons: [
    { name: "Hapus tanggal", text: "Mengosongkan kolom itu. Tombolnya ada di bawah kalender setelah sebuah tanggal dipilih." },
  ],
  readings: [
    { name: "Dari … menjadi …", text: "Nilai sebelum dan sesudah diubah." },
    { name: "Perangkat dan alamat IP", text: "Peramban, jenis perangkat, dan nomor jaringan yang dipakai. Jika ada yang tidak kamu kenali, segera ganti kata sandi." },
    { name: "Admin PorsiPas", text: "Tindakan yang dilakukan admin, misalnya mengganti kata sandi akunmu." },
  ],
  notes: [
    "Riwayat tidak bisa diubah atau dihapus.",
    "Halaman admin tidak menampilkan data toko maupun riwayat ini. Admin bisa mengganti kata sandimu jika kamu meminta. Semua perangkatmu lalu dikeluarkan, dan penggantiannya tercatat di sini.",
  ],
};

const signOut: GuideTopic = {
  id: "keluar",
  label: "Keluar",
  purpose: "Mengakhiri sesi di perangkat yang sedang dipakai, misalnya komputer bersama.",
  steps: ["Pilih Keluar di bagian bawah menu, lalu Ya, keluar."],
  notes: ["Perangkat lain tetap masuk. Untuk mengeluarkan semuanya, ganti kata sandi."],
};

export const accountSection: GuideSection = {
  id: "akun",
  title: "Akun dan keamanan",
  intro: "Cara mendaftar, masuk, dan menjaga akun toko. Sama untuk semua toko.",
  topics: [registration, signIn, forgottenPassword, emailChange, signInDetails, activity, signOut],
};

export const accountTerms: GuideTermGroup = {
  title: "Akun",
  terms: [
    { name: "Username", text: "Nama singkat akun. Bisa dipakai masuk sebagai pengganti email." },
    { name: `${codeName}, atau OTP`, text: "Angka sekali pakai yang dikirim ke email untuk membuktikan bahwa email itu milikmu. Jangan berikan kepada siapa pun, termasuk yang mengaku admin." },
    { name: "Admin PorsiPas", text: "Pengelola aplikasi. Admin bisa membuat akun toko, mengganti email dan kata sandinya, dan menonaktifkan akun. Data toko tidak tampil di halaman admin." },
  ],
};
