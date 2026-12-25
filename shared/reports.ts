import type { Allocation, ClosingData } from "./closing";
import type { ProcessedBatch, ProcessedExitTotal } from "./processed-stock";

export type DayReport = {
  day: ClosingData;
  planned: Record<string, number>;
  outcomes: Allocation;
  wasteCostIdr: number | null;
  processedBatches: ProcessedBatch[];
  processedExits: ProcessedExitTotal[];
};

export type ReportData = { dates: string[]; report: DayReport | null };
