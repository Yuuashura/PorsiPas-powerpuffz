export const MAX_POSTGRES_INTEGER = 2_147_483_647;

export function isIntegerInRange(value: unknown, min: number, max: number): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= min && value <= max;
}

/** The largest number of bread, or grams, that one entry can record. */
export const MAX_RECORDED_UNIT_COUNT = 1_000_000;

export function isRecordedUnitCount(value: unknown): value is number {
  return isIntegerInRange(value, 0, MAX_RECORDED_UNIT_COUNT);
}
