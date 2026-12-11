# Panduan kerja AI untuk PorsiPas

PorsiPas adalah aplikasi web tim POWERPUFFZ untuk Lomba Clean Code INFORMIND FEST Vol. II. Bantu pemilik UMKM bakery menjawab **berapa roti yang perlu dibuat hari ini, apakah bahannya cukup, dan apa yang terjadi pada sisanya**. Keberhasilan mengurangi surplus mensyaratkan tingkat pemenuhan permintaan tetap atau meningkat.

## Saat memulai sesi

1. Baca [ai-memory.md](./ai-memory.md), terutama bagian **Posisi terakhir**, lalu cocokkan dengan permintaan terbaru pengguna dan isi folder saat ini. Jika berkas atau keputusan sudah berubah, gunakan bukti terbaru.
2. Kenali jenis tugasnya. Jika pengguna meminta analisis atau perencanaan, tetap pada lingkup itu. Mulai implementasi ketika pengguna memintanya. Jangan menganggap persetujuan satu aturan sebagai persetujuan seluruh rancangan.
3. Gunakan bahasa Indonesia yang jelas. Lanjutkan keputusan yang sudah tercatat tanpa mengulang wawancara. Tanyakan satu hal yang paling berpengaruh hanya jika ada pilihan penting yang belum terjawab.
4. Jika ada direktori `.codegraph/` di akar repositori, gunakan CodeGraph terlebih dahulu untuk memahami kode. Jika tidak ada, lewati CodeGraph. Periksa struktur proyek dan instruksi yang berlaku di folder tujuan.

## Memilih acuan

- **Keputusan produk** mengikuti arahan terbaru pengguna. Gunakan memori proyek untuk melanjutkan pekerjaan dan cek sumber ketika ada keraguan.
- **Proposal resmi tim** mengacu pada PDF lokal `Laporan_Mahasiswa_powerpuffz.pdf`, terutama halaman 2–5. Bedakan isi yang benar-benar tertulis di PDF dari penyempurnaan hasil diskusi.
- **Persyaratan lomba** mengikuti dokumen panitia yang tercantum di memori. Jika isinya berbeda, sebutkan perbedaannya dan cek klarifikasi panitia sebelum menyimpulkan hal yang terpengaruh.
- **Draf Word** hanya pembanding. Jangan menetapkan pembagian tugas, batas fitur, atau klaim hasil hanya dari draf. Pertahankan dokumen asli kecuali pengguna meminta revisi.

## Saat mengerjakan perubahan

- Ikuti pola proyek yang sudah ada. Pisahkan antarmuka, rumus bisnis, dan akses data agar perhitungan bisa diuji serta dijelaskan oleh tim. Hindari menggandakan rumus di beberapa layar.
- Jaga pemisahan data tiap bakery. Periksa izin, jumlah, satuan, ketersediaan stok, dan risiko pencatatan ganda untuk perubahan inventori.
- Bedakan **perkiraan, rencana, realisasi, penjualan, surplus, dan limbah**. Jika salah satunya berubah, cek dampaknya terhadap stok, biaya, dan perkiraan berikutnya.
- Untuk perubahan kode, periksa skrip dan pengelola paket yang benar-benar tersedia. Jalankan pemeriksaan yang relevan, misalnya pengujian, lint, pemeriksaan tipe, dan build. Untuk dokumen, periksa sumber, tautan, contoh hitung, dan konsistensi istilah.
- Laporkan yang dikerjakan, hasil pemeriksaan, dan hal yang belum bisa diverifikasi. Jangan menyajikan angka contoh sebagai hasil uji atau dampak nyata di toko.

## Menjaga ingatan lintas sesi

**Perbarui [ai-memory.md](./ai-memory.md) saat ada perubahan yang penting bagi sesi berikutnya.** Lakukan setelah keputusan pengguna, perubahan cakupan, kemajuan yang terverifikasi, atau temuan yang mengubah langkah berikutnya. Untuk percakapan tanpa perubahan, biarkan berkas tetap ringkas.

1. Revisi aturan di bagian yang sesuai. Ganti aturan lama yang sudah tidak berlaku dan pertahankan alasan singkat bila membantu. Pisahkan usulan dari keputusan.
2. Perbarui tanggal dan **Posisi terakhir** dengan hasil nyata, lokasi berkas relevan, pemeriksaan yang dilakukan, kendala tersisa, dan langkah berikutnya. Jangan menandai rencana sebagai implementasi selesai.
3. Cek apakah contoh hitung dan aturan terkait masih konsisten. Catat konflik penting jika belum terselesaikan. Hindari menyalin seluruh percakapan atau membuat catatan ganda.
4. Simpan hanya konteks proyek yang diperlukan. Jangan tulis kata sandi, token, isi `.env`, data pelanggan, atau identitas pribadi yang tidak diperlukan.

Simpan alur kerja dan cara memperbarui memori di berkas ini. Gunakan [AGENTS.md](./AGENTS.md) sebagai acuan utama Clean Code, rubrik audit, dan pemeriksaan sebelum pengumpulan. Simpan keputusan produk dan kemajuan di [ai-memory.md](./ai-memory.md).
