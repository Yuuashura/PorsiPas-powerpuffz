export const processedStockUnits = ["keping", "bungkus", "porsi"] as const;
export type ProcessedStockUnit = (typeof processedStockUnits)[number];

export function processedStockUnit(value: unknown) {
  return processedStockUnits.find(unit => unit === value) ?? null;
}

export type ProcessedStock = { code: string; name: string; unit: ProcessedStockUnit; availableUnits: number };

export type ProcessedBatch = {
  id: string;
  businessDate: string;
  productCode: string;
  productName: string;
  unit: ProcessedStockUnit;
  outputUnits: number | null;
  inputs: { name: string; units: number }[];
};

export type ProcessedStockData = { products: ProcessedStock[]; batches: ProcessedBatch[] };
export type ProcessedExitKind = "sale" | "other";
export type ProcessedExitTotal = { productCode: string; name: string; unit: ProcessedStockUnit; soldUnits: number; otherUnits: number };
