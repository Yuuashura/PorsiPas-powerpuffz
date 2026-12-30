import { formatNumber } from "./format";

type Limits = { min: number; max: number; required: boolean };

/** Why the typed text is refused as a whole number, or an empty string. */
export function wholeNumberProblem(text: string, { min, max, required }: Limits) {
  if (!text) return required ? "Wajib diisi dengan bilangan bulat." : "";
  if (/\D/.test(text)) return "Tulis bilangan bulat tanpa titik, koma, atau tanda minus.";
  if (Number(text) > max) return `Maksimal ${formatNumber(max)}.`;
  return Number(text) < min ? `Minimal ${formatNumber(min)}.` : "";
}

/** A number copied from a sheet often brings a space along, and a digit typed behind a 0 replaces it. */
export const tidyDigits = (text: string) => text.trim().replace(/^0+(?=\d)/, "");
