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

/** What stands in a number field, and why the last change was refused. */
export type TypedNumber = { text: string; refusal: string; wrongCharacter: boolean };

/** One change of a number field. A refused text puts the number before it back. */
export function typeNumber({ text: kept, refusal, wrongCharacter }: TypedNumber, typed: string, limits: Omit<Limits, "required">): TypedNumber {
  const text = tidyDigits(typed);
  // What follows a refused comma or dot belongs to that number. Taken alone, 12.000,00 would end as 1200000.
  const goesOn = wrongCharacter && typed.length > kept.length && typed.startsWith(kept);
  if (goesOn && kept) return { text: kept, refusal, wrongCharacter };
  const problem = wholeNumberProblem(text, { ...limits, required: false });
  if (problem) return { text: kept, refusal: problem, wrongCharacter: /\D/.test(text) };
  return { text, refusal: goesOn ? refusal : "", wrongCharacter: false };
}
