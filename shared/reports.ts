import { totalMorningWaste, type Allocation, type ClosingData } from "./closing";
import type { ProcessedBatch, ProcessedExitTotal } from "./processed-stock";

export type DayReport = {
  day: ClosingData;
  planned: Record<string, number>;
  outcomes: Allocation;
  wasteCostIdr: number | null;
  processedBatches: ProcessedBatch[];
  processedExits: ProcessedExitTotal[];
};

/** Bread thrown away on a day, unfit in the morning or discarded at closing. An unknown part keeps the total cost unknown. */
export function dailyWaste({ day, outcomes, wasteCostIdr }: Pick<DayReport, "day" | "outcomes" | "wasteCostIdr">) {
  const morning = totalMorningWaste(day.items);
  // Nothing has been discarded at closing while the day is open, which is not the same as an unknown cost.
  const closing = { units: outcomes.discarded, costIdr: day.closed ? wasteCostIdr : 0 };
  return {
    morning, closing, units: morning.units + closing.units,
    costIdr: morning.costIdr === null || closing.costIdr === null ? null : morning.costIdr + closing.costIdr,
  };
}

export type ReportData = { dates: string[]; report: DayReport | null };
