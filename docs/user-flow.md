# Alur produksi PorsiPas

Staf bakery mencatat jumlah roti yang selesai dibuat, menghitung stok fisik saat serah terima dan closing, serta mengolah sisa menjadi roti kering.

```mermaid
flowchart TD
  A[Daftarkan roti dan terima bahan dari gudang pusat] --> B[Mulai hari produksi]
  B --> C[Catat hasil roti yang selesai per jenis]
  C --> D{Waktu menghitung stok fisik}
  D -->|Ganti shift| E[Pilih jumlah roti untuk diolah]
  E --> F[Serahkan sisa stok ke shift berikutnya]
  F --> C
  D -->|Tutup hari| G[Isi pemakaian bahan aktual per bahan]
  G --> H[Kurangi saldo bahan dan kirim seluruh sisa ke antrean]
  E --> I[Antrean roti kering]
  H --> I
  I --> J[Catat hasil bungkus saat selesai]
  H --> K[Laporan harian]
  J --> K
```

## Aturan pencatatan

- Produksi dicatat dalam buah per jenis dan bisa ditambahkan beberapa kali pada shift aktif. Dasbor menunjukkan produksi aktual satu hari serta stok setelah pemilahan terakhir.
- Staf memasukkan stok fisik setiap kali berganti shift atau menutup hari. Angka ganti shift adalah hasil hitung pada saat itu. Pada ganti shift, stok yang diteruskan adalah hitungan fisik dikurangi jumlah masuk olahan. Pada closing, semua stok fisik masuk olahan.
- Penerimaan dari gudang pusat menambah saldo bahan. Pemakaian dicatat satu kali saat closing, dalam gram per bahan. Jika saldo kurang, closing tetap terbuka dan staf dapat memperbaiki catatan.
- Setiap penutupan shift dengan input olahan positif membuat satu antrean. Antrean tetap **Menunggu hasil** hingga jumlah bungkus dikonfirmasi. Laporan mengaitkan hasil dengan tanggal dan shift sumber. Riwayat olahan versi sebelumnya tetap memakai satuan keping.
- Laporan menjumlahkan produksi dan jumlah yang masuk olahan. Untuk stok, laporan menampilkan hasil hitung terakhir dan rincian tiap shift.

## Contoh dua shift

Shift pertama membuat 80 roti cokelat. Staf menghitung 15 roti fisik, memilih 5 untuk diolah, dan menyerahkan 10 ke shift berikutnya. Shift kedua membuat 20. Saat closing, ada 4 roti fisik dan semuanya masuk olahan. Laporan hari itu mencatat **100 roti diproduksi** dan **9 roti masuk olahan**. Jumlah bungkus disimpan saat tiap olahan selesai.
