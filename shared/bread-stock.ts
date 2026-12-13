export type BreadLot = {
  id: string;
  originDate: string;
  originAt: string;
  source: "opening" | "production" | "legacy";
  availableUnits: number;
  unitCostIdr: number | null;
};

export type LotPortion = { lotId: string; units: number };

export type SaleSources = {
  lots: BreadLot[];
  sales: { id: string; units: number; recordedAt: string; portions: LotPortion[] }[];
};

export function takeFifo(lots: BreadLot[], units: number): LotPortion[] {
  let remaining = units;
  const portions: LotPortion[] = [];
  for (const lot of lots) {
    const count = Math.min(remaining, lot.availableUnits);
    if (count > 0) portions.push({ lotId: lot.id, units: count });
    remaining -= count;
    if (!remaining) break;
  }
  return portions;
}

export function restorePortions(lots: BreadLot[], portions: LotPortion[]) {
  const restored = new Map(portions.map(({ lotId, units }) => [lotId, units]));
  return lots.map((lot) => ({ ...lot, availableUnits: lot.availableUnits + (restored.get(lot.id) ?? 0) }));
}

export function validPortions(lots: BreadLot[], portions: LotPortion[], units: number) {
  return new Set(portions.map(({ lotId }) => lotId)).size === portions.length
    && portions.reduce((total, portion) => total + portion.units, 0) === units
    && portions.every((portion) => Number.isInteger(portion.units) && portion.units > 0
      && (lots.find(({ id }) => id === portion.lotId)?.availableUnits ?? 0) >= portion.units);
}
