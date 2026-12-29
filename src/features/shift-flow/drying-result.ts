import type { DryingBatch } from "../../../shared/shifts";
import { formatNumber } from "../../lib/format";

export function formatDryingResult(batch: DryingBatch) {
  if (batch.outputPackages !== null) return `${formatNumber(batch.outputPackages)} bungkus`;
  if (batch.outputPieces !== null) return `${formatNumber(batch.outputPieces)} keping (riwayat)`;
  return batch.sourceShift === null ? "Riwayat tanpa hasil" : "Menunggu hasil";
}
