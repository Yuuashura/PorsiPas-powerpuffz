import { productionExample } from "./production-example";

const { forecastUnits, sma, availableUnits, neededUnits, unitsPerTray, choices } = productionExample;
const [smaller, larger] = choices;

/** The names and positions are in toko.glb coordinates, with Y pointing up. */
export const areas = [
  {
    node: "Area01", label: "Rak bahan", point: [-2.2, 2.35, -2.4],
    detail: "Material Planner menjumlahkan takaran dari semua resep. Kalau tepung kurang, tambah stok atau kurangi loyang sebelum memanggang.",
  },
  {
    node: "Area02", label: "Meja adonan", point: [0, 1.85, -1.45],
    detail: `Satu loyang Roti Cokelat menghasilkan ${unitsPerTray} roti. Tulis kebutuhan tiap bahan dalam gram per loyang supaya takarannya ikut berubah saat jumlah loyang diganti.`,
  },
  {
    node: "Area03", label: "Papan rencana", point: [1.8, 2.95, -3.07],
    detail: `Perkiraan WMA ${forecastUnits} roti, pembanding SMA ${sma} roti. Dengan stok pagi ${availableUnits} roti, perlu dibuat ${neededUnits} roti. ${smaller.trays} loyang kurang ${smaller.shortage} roti. ${larger.trays} loyang berpotensi menyisakan ${larger.surplus} roti. Cek oven dan bahan dulu.`,
  },
  {
    node: "Area04", label: "Oven", point: [2.24, 2.21, 1.49],
    detail: "Menyimpan rencana belum mengurangi stok. Setelah roti matang, konfirmasi jumlah yang jadi dan bahan yang benar-benar dipakai. Kedua stok berubah bersama.",
  },
  {
    node: "Area05", label: "Etalase roti", point: [0.1, 2.26, 1.51],
    detail: "Catat roti yang terjual. Saat stok habis, catat juga berapa roti lagi yang dicari pembeli. Kalau jumlahnya tidak diketahui, biarkan kosong.",
  },
  {
    node: "Area06", label: "Pemilahan sisa", point: [-2.27, 1.36, -0.14],
    detail: "Simpan, olah, alihkan, atau buang roti yang tersisa. Waste Analysis memisahkan surplus dari limbah. Roti yang disimpan diperiksa lagi besok pagi.",
  },
] as const;

export type Area = (typeof areas)[number];
export type BakeryView = { open: boolean; area: Area | null; angle: number; elevation: number; zoom: number };
export const storefront: BakeryView = { open: false, area: null, angle: 24, elevation: 20, zoom: 1 };

type Action = Area | "roof" | "reset" | "kitchen" | { turn: number; tilt?: number } | { zoom: number };

export function changeView(view: BakeryView, action: Action): BakeryView {
  if (action === "reset" || (action === "roof" && view.open)) return storefront;
  if (typeof action === "string") {
    return { ...storefront, open: true, angle: 14, elevation: action === "kitchen" ? 62 : 46 };
  }
  if ("zoom" in action) return { ...view, zoom: Math.max(0.8, Math.min(2.4, view.zoom + action.zoom)) };
  if ("turn" in action) {
    const elevation = Math.max(10, Math.min(76, view.elevation + (action.tilt ?? 0)));
    return { ...view, angle: view.angle + action.turn, elevation };
  }
  return { open: true, area: action, angle: 12, elevation: 39, zoom: 1.65 };
}
