import { addDays } from "../../shared/operations";

export const monthOf = (day: string) => day.slice(0, 7);

/** One month after 31 January is the last day of February. */
export function addMonths(day: string, count: number) {
  const [year, month, date] = day.split("-").map(Number);
  const daysInMonth = new Date(Date.UTC(year, month + count, 0)).getUTCDate();
  return new Date(Date.UTC(year, month - 1 + count, Math.min(date, daysInMonth))).toISOString().slice(0, 10);
}

/** Days are written as 2026-12-30, so they can be compared as text. */
export function clampDay(day: string, min: string, max: string) {
  if (day < min) return min;
  return day > max ? max : day;
}

/** The month of a day in six weeks from Monday to Sunday, so a calendar is equally tall in every month. */
export function monthWeeks(day: string) {
  const first = `${monthOf(day)}-01`;
  const daysSinceMonday = (new Date(first).getUTCDay() + 6) % 7;
  return Array.from({ length: 6 }, (_, week) =>
    Array.from({ length: 7 }, (_, weekday) => addDays(first, week * 7 + weekday - daysSinceMonday)));
}

const steps: Record<string, (day: string) => string> = {
  ArrowLeft: (day) => addDays(day, -1), ArrowRight: (day) => addDays(day, 1),
  ArrowUp: (day) => addDays(day, -7), ArrowDown: (day) => addDays(day, 7),
  PageUp: (day) => addMonths(day, -1), PageDown: (day) => addMonths(day, 1),
};

/** Where a key leads from this day, or undefined when the key does not move through a calendar. */
export const dayForKey = (day: string, key: string) => Object.hasOwn(steps, key) ? steps[key](day) : undefined;
