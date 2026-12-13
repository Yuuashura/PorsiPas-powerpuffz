import type { Allocation, ClosingData } from "./closing";

export type DayReport = {
  day: ClosingData;
  planned: Record<string, number>;
  outcomes: Allocation;
  wasteCostIdr: number | null;
  outputPieces: number | null;
  batchId: string | null;
};

export type ReportData = { dates: string[]; report: DayReport | null };
