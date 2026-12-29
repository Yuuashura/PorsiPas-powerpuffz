import type { DashboardData } from "../../../shared/contracts";

export const dailySteps = [
  { path: "/stok-pagi", label: "Periksa stok pagi", detail: "Hitung roti yang layak dijual." },
  { path: "/perkiraan", label: "Perkiraan permintaan", detail: "Lihat taksiran jumlah roti yang diminta." },
  { path: "/rencana-produksi", label: "Rencana produksi", detail: "Tentukan jumlah loyang hari ini." },
  { path: "/produksi", label: "Produksi hari ini", detail: "Lihat sisa loyang, lalu catat roti yang jadi." },
  { path: "/penjualan", label: "Catat penjualan", detail: "Catat roti terjual atau stok habis." },
  { path: "/tutup-hari", label: "Tutup hari", detail: "Cocokkan stok dan pilah sisa roti." },
] as const;

export function bakerySetupSteps(setup: DashboardData["setup"]) {
  return [
    { path: "/pengaturan", label: "Atur kapasitas oven", done: setup.trayCapacity !== null },
    { path: "/persediaan", label: "Daftarkan bahan dan harga", done: setup.hasMaterials },
    { path: "/produk", label: "Daftarkan produk dan resep", done: setup.hasRecipes },
  ];
}

export function nextDailyAction(data: DashboardData): { path: string; label: string } {
  const [morning, forecast, plan, production, sales, closing] = dailySteps;
  if (data.closed) return { path: closing.path, label: "Mulai hari berikutnya" };
  if (!data.morningConfirmed) return bakerySetupSteps(data.setup).find(({ done }) => !done) ?? morning;
  if (data.workflow.remainingTrays > 0) return production;
  if (!data.workflow.hasForecast) return forecast;
  if (data.workflow.needsPlanning) return plan;
  return data.availableUnits > 0 ? sales : closing;
}
