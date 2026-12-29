import type { ProductionDashboard } from "../../../shared/shifts";

export function shiftStatus(shift: ProductionDashboard["shift"]) {
  if (!shift) return {
    label: "Belum dimulai",
    description: "Buka shift pertama untuk mencatat hasil produksi.",
    nextAction: { path: "/produksi", label: "Mulai produksi" },
  };
  if (shift.endedAt) return {
    label: "Hari ditutup",
    description: "Hari produksi sudah ditutup.",
    nextAction: { path: "/laporan", label: "Buka laporan" },
  };
  return {
    label: `Shift ${shift.shiftNumber}`,
    description: `Shift ${shift.shiftNumber} sedang berjalan.`,
    nextAction: { path: "/produksi", label: "Catat hasil produksi" },
  };
}
