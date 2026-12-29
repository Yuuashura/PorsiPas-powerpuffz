import { isRecordedUnitCount } from "../../../../shared/counts";
import { unfitUnits, type OperationDay } from "../../../../shared/operations";

/** The typed number of sellable bread per product code. */
export type MorningCounts = Record<string, string>;

export function startMorningCounts(day: OperationDay): MorningCounts {
  return Object.fromEntries(day.products.map(({ code, morningConfirmed, morningUnits, openingUnits }) =>
    [code, String(morningConfirmed ? morningUnits : openingUnits)]));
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
