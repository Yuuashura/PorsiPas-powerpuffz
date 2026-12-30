export type BreadLot = {
  id: string;
  originDate: string;
  originAt: string;
  source: "opening" | "production" | "legacy";
  availableUnits: number;
  unitCostIdr: number | null;
};

export type LotPortion = { lotId: string; units: number };

export type RecordedSale = {
  id: string;
  units: number;
  recordedAt: string;
  /** A stock-out was noted at or after this sale, so it cannot be true if the sale never happened. */
  precedesStockout: boolean;
  portions: LotPortion[];
};

export type SaleSources = { lots: BreadLot[]; sales: RecordedSale[] };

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

/** Cost of the oldest units, or null when a lot has no cost or the lots hold too few units. */
export function fifoCostIdr(lots: BreadLot[], units: number) {
  let costIdr = 0;
  let countedUnits = 0;
  for (const { lotId, units: count } of takeFifo(lots, units)) {
    const lotCostIdr = lots.find(({ id }) => id === lotId)?.unitCostIdr;
    if (lotCostIdr == null) return null;
    costIdr += lotCostIdr * count;
    countedUnits += count;
  }
  return countedUnits === units ? costIdr : null;
}

export function removePortions(lots: BreadLot[], portions: LotPortion[]) {
  return restorePortions(lots, portions.map(({ lotId, units }) => ({ lotId, units: -units })));
}

export function restorePortions(lots: BreadLot[], portions: LotPortion[]) {
  const restored = new Map(portions.map(({ lotId, units }) => [lotId, units]));
  return lots.map((lot) => ({ ...lot, availableUnits: lot.availableUnits + (restored.get(lot.id) ?? 0) }));
}

/** Only lots that can still be chosen count. One that sold out in the meantime has no field, so nobody could correct it. */
export function filledPortions(lots: BreadLot[], counts: ReadonlyMap<string, number>): LotPortion[] {
  return lots.map(({ id }) => ({ lotId: id, units: counts.get(id) ?? 0 })).filter(({ units }) => units > 0);
}

export function validPortions(lots: BreadLot[], portions: LotPortion[], units: number) {
  return new Set(portions.map(({ lotId }) => lotId)).size === portions.length
    && portions.reduce((total, portion) => total + portion.units, 0) === units
    && portions.every((portion) => Number.isInteger(portion.units) && portion.units > 0
      && (lots.find(({ id }) => id === portion.lotId)?.availableUnits ?? 0) >= portion.units);
}
