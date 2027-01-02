import { productionExample } from "./production-example";

const { forecastUnits, sma, availableUnits, neededUnits, unitsPerTray, choices } = productionExample;
const [smaller, larger] = choices;

/** `node` names a part of toko.glb. `point` is where its number floats and where the camera looks, in model coordinates with Y pointing up. */
export const areas = [
  {
    node: "Area01", label: "Rak bahan", point: [-2.2, 2.35, -2.4],
    detail: "Material Planner menjumlahkan takaran dari semua resep. Kalau tepung kurang, tambah stok atau kurangi loyang sebelum memanggang.",
  },
  {
    node: "Area02", label: "Meja adonan", point: [0, 1.85, -1.45],
    detail: `Misalnya, satu loyang Roti Cokelat menghasilkan ${unitsPerTray} roti. Tulis kebutuhan tiap bahan dalam gram per loyang supaya takarannya ikut berubah saat jumlah loyang diganti.`,
  },
  {
    node: "Area03", label: "Papan rencana", point: [1.8, 2.95, -3.07],
    detail: `Contoh Roti Cokelat. Perkiraan WMA (rata-rata tertimbang) ${forecastUnits} roti, pembanding SMA (rata-rata biasa) ${sma} roti. Dengan stok pagi ${availableUnits} roti, perlu dibuat ${neededUnits} roti. ${smaller.trays} loyang kurang ${smaller.shortage} roti. ${larger.trays} loyang berpotensi menyisakan ${larger.surplus} roti. Cek oven dan bahan dulu.`,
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

type Area = (typeof areas)[number];
export type BakeryView = { open: boolean; area: Area | null; angle: number; elevation: number; zoom: number };
export type BakeryAction = Area | "roof" | "reset" | "kitchen" | { turn: number; tilt?: number } | { zoom: number };

export const storefront: BakeryView = { open: false, area: null, angle: 24, elevation: 20, zoom: 1 };
/** A camera button that has reached its limit is shown as used up. */
export const cameraLimits = { elevation: { min: 10, max: 76 }, zoom: { min: 0.8, max: 2.4 } };

const clamp = (value: number, { min, max }: { min: number; max: number }) => Math.max(min, Math.min(max, value));

export function changeView(view: BakeryView, action: BakeryAction): BakeryView {
  if (action === "reset" || (action === "roof" && view.open)) return storefront;
  if (typeof action === "string") {
    return { ...storefront, open: true, angle: 14, elevation: action === "kitchen" ? 62 : 46 };
  }
  if ("zoom" in action) return { ...view, zoom: clamp(view.zoom + action.zoom, cameraLimits.zoom) };
  if ("turn" in action) {
    return { ...view, angle: view.angle + action.turn, elevation: clamp(view.elevation + (action.tilt ?? 0), cameraLimits.elevation) };
  }
  return { open: true, area: action, angle: 12, elevation: 39, zoom: 1.65 };
}
