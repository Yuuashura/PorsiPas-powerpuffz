import { totalMorningWaste, type Allocation, type ClosingData } from "./closing";
import type { ProcessedBatch, ProcessedExitTotal } from "./processed-stock";

export type DayReport = {
  day: ClosingData;
  planned: Record<string, number>;
  outcomes: Allocation;
  processedBatches: ProcessedBatch[];
  processedExits: ProcessedExitTotal[];
  /** Material of trays without a single good bread. No bread carries this cost, so it stands on its own. */
  failedBatchCostIdr: number;
  /** The latest closed days up to this one, newest first. */
  recentDays: DayOutcome[];
};

/** What was thrown away on a day: bread unfit in the morning or discarded at closing, and failed trays. An unknown part keeps the total cost unknown. */
export function dailyWaste({ day, outcomes, failedBatchCostIdr }: Pick<DayReport, "day" | "outcomes" | "failedBatchCostIdr">) {
  const morning = totalMorningWaste(day.items);
  // Nothing has been discarded at closing while the day is open, which is not the same as an unknown cost.
  const closing = { units: outcomes.discarded, costIdr: day.closed ? day.wasteCostIdr : 0 };
  return {
    morning, closing, units: morning.units + closing.units,
    costIdr: morning.costIdr === null || closing.costIdr === null ? null : morning.costIdr + closing.costIdr + failedBatchCostIdr,
  };
}

/** One closed day in totals. Demand is what was sold plus what is known to be missing, and `incomplete` means that more was missing. */
export type DayOutcome = {
  businessDate: string; soldUnits: number; demandUnits: number; incomplete: boolean; surplusUnits: number; wasteUnits: number;
};

/** The share of the demand that was met. Null when part of the demand is unknown, and on a day when nobody came. */
export function fulfilment({ soldUnits, demandUnits, incomplete }: DayOutcome) {
  return incomplete || demandUnits === 0 ? null : soldUnits / demandUnits;
}

/** Less surplus only counts as progress while buyers are served at least as well as before and no more bread is thrown away. */
export function compareOutcomes(current: DayOutcome, previous: DayOutcome) {
  const [served, servedBefore] = [fulfilment(current), fulfilment(previous)];
  const surplusChange = current.surplusUnits - previous.surplusUnits;
  const wasteChange = current.wasteUnits - previous.wasteUnits;
  if (served === null || servedBefore === null) return { surplusChange, wasteChange, service: "unknown" as const, better: false };
  if (served < servedBefore) return { surplusChange, wasteChange, service: "less" as const, better: false };
  const service = served > servedBefore ? "more" as const : "same" as const;
  return { surplusChange, wasteChange, service, better: surplusChange < 0 && wasteChange <= 0 };
}

export type ReportData = { dates: string[]; report: DayReport | null };
