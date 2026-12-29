import { totalMorningWaste, type Allocation, type ClosingData } from "./closing";
import type { ProcessedBatch, ProcessedExitTotal } from "./processed-stock";

export type DayReport = {
  day: ClosingData;
  planned: Record<string, number>;
  outcomes: Allocation;
  processedBatches: ProcessedBatch[];
  processedExits: ProcessedExitTotal[];
  /** The latest closed days up to this one, newest first. */
  recentDays: DayOutcome[];
};

/** Bread thrown away on a day, unfit in the morning or discarded at closing. An unknown part keeps the total cost unknown. */
export function dailyWaste({ day, outcomes }: Pick<DayReport, "day" | "outcomes">) {
  const morning = totalMorningWaste(day.items);
  // Nothing has been discarded at closing while the day is open, which is not the same as an unknown cost.
  const closing = { units: outcomes.discarded, costIdr: day.closed ? day.wasteCostIdr : 0 };
  return {
    morning, closing, units: morning.units + closing.units,
    costIdr: morning.costIdr === null || closing.costIdr === null ? null : morning.costIdr + closing.costIdr,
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

/** Less surplus only counts as progress while buyers are served at least as well as before. */
export function compareOutcomes(current: DayOutcome, previous: DayOutcome) {
  const [served, servedBefore] = [fulfilment(current), fulfilment(previous)];
  const surplusChange = current.surplusUnits - previous.surplusUnits;
  if (served === null || servedBefore === null) return { surplusChange, verdict: "unknown" as const };
  if (served < servedBefore) return { surplusChange, verdict: "less-served" as const };
  return { surplusChange, verdict: surplusChange < 0 ? "better" as const : "same-or-more" as const };
}

export type ReportData = { dates: string[]; report: DayReport | null };
