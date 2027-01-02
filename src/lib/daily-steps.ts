/** One working day in the planning mode. The home page, the menu, the dashboard and the guide all name these steps. */
export const dailySteps = [
  { path: "/stok-pagi", label: "Periksa stok pagi", detail: "Hitung roti yang layak dijual." },
  { path: "/perkiraan", label: "Perkiraan permintaan", detail: "Lihat taksiran jumlah roti yang diminta." },
  { path: "/rencana-produksi", label: "Rencana produksi", detail: "Tentukan jumlah loyang dan cek kebutuhan bahannya." },
  { path: "/produksi", label: "Produksi hari ini", detail: "Lihat sisa loyang, lalu catat roti yang jadi." },
  { path: "/penjualan", label: "Catat penjualan", detail: "Catat roti terjual atau stok habis." },
  { path: "/tutup-hari", label: "Tutup hari", detail: "Cocokkan stok dan pilah sisa roti." },
] as const;
