import { isRecordedUnitCount } from "../../../../shared/counts";
import {
  morningCountLimits, stockoutAfterCount, unfitUnits, type DayProduct, type OperationDay,
} from "../../../../shared/operations";
import { formatNumber } from "../../../lib/format";

/** The number of sellable bread per product code, as text because it can still be typed. */
export type MorningCounts = Record<string, string>;

/** A confirmed number comes from the day itself, so a correction shows at once. The others start with everything that was stored. */
export function morningCounts({ products }: OperationDay, typed: Partial<MorningCounts>): MorningCounts {
  return Object.fromEntries(products.map(({ code, morningConfirmed, morningUnits, openingUnits }) =>
    [code, morningConfirmed ? String(morningUnits) : typed[code] ?? String(openingUnits)]));
}

export function assessMorning({ products }: OperationDay, counts: MorningCounts) {
  const confirmed = products.every(({ morningConfirmed }) => morningConfirmed);
  const complete = products.every(({ code, openingUnits }) =>
    counts[code] !== "" && isRecordedUnitCount(Number(counts[code])) && Number(counts[code]) <= openingUnits);
  // Products that were confirmed earlier today already have their waste on record.
  const checked = confirmed ? products : products.filter(({ morningConfirmed }) => !morningConfirmed);
  const unfit = !complete ? [] : checked
    .map((product) => ({ name: product.name, units: unfitUnits(product, Number(counts[product.code])) }))
    .filter(({ units }) => units > 0);
  return {
    confirmed, complete, unfit,
    fitUnits: Object.values(counts).reduce((sum, count) => sum + Number(count), 0),
    unfitTotal: unfit.reduce((sum, { units }) => sum + units, 0),
  };
}

/** A confirmed number can be corrected until the day closes, unless stock and sales leave only one possible number. */
export function canCorrect({ closed }: OperationDay, product: DayProduct) {
  const { min, max } = morningCountLimits(product);
  return !closed && product.morningConfirmed && min < max;
}

/** Why a corrected number is refused, or an empty string. */
export function correctionProblem(product: DayProduct, quantity: string) {
  if (quantity === "") return "";
  const { min } = morningCountLimits(product);
  if (Number(quantity) < min) return `Minimal ${formatNumber(min)}, karena rotinya sudah terjual.`;
  return Number(quantity) === product.morningUnits ? "Jumlah ini sama dengan hitungan sekarang." : "";
}

/** What a corrected number leads to, or null while it cannot be saved. */
export function assessCorrection(product: DayProduct, quantity: string) {
  if (quantity === "" || correctionProblem(product, quantity)) return null;
  const units = Number(quantity);
  return {
    units,
    availableUnits: units + product.producedUnits - product.soldUnits,
    wasteUnits: unfitUnits(product, units),
    stockout: stockoutAfterCount(product, units),
  };
}
