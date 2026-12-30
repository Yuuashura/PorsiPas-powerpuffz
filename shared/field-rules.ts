import { EMAIL_CODE_LENGTH, EMAIL_MAX_LENGTH, PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH, USERNAME_MAX_LENGTH } from "./accounts";
import { isCatalogCode, normalizeCatalogCode } from "./catalog";
import { MAX_STOCK_NOTE_LENGTH } from "./inventory";
import { MAX_ANNOUNCEMENT_LENGTH, MAX_HOURS_LENGTH, MAX_NOTICE_LENGTH } from "./site";

/** Returns why a value is refused, or an empty string. Forms show the reason beside the field and the API sends the same words. */
export type FieldRule = (value: unknown) => string;

// Control, zero-width, direction and filler characters. Nobody can see or fix them in a form, and PostgreSQL cannot store the
// null character at all. The joiner used inside emoji stays allowed.
const invisibleCharacter = /[\p{Cc}\u200b\u2060\u202a-\u202e\u2066-\u2069\ufeff\u115f\u1160\u3164\uffa0]/u;
const letterOrDigit = /[\p{L}\p{N}]/u;
const emailShape = /^[^\s@,;]+@[^\s@.,;]+(?:\.[^\s@.,;]+)+$/;
// An "@" stays forbidden, because the sign-in form accepts an email or a username in one field.
const usernameShape = new RegExp(`^[a-z0-9][a-z0-9._-]{2,${USERNAME_MAX_LENGTH - 1}}$`, "i");
const emailCodeShape = new RegExp(`^\\d{${EMAIL_CODE_LENGTH}}$`);
const clockTime = /^(?:[01]\d|2[0-3]):[0-5]\d$/;

function readText(value: unknown) {
  if (value === undefined || value === null) return "";
  return typeof value === "string" ? value.trim() : null;
}

function textRule(label: string, maxLength: number, required: boolean): FieldRule {
  return (value) => {
    const text = readText(value);
    if (text === null) return `${label} harus berupa teks.`;
    if (!text) return required ? `${label} wajib diisi.` : "";
    if (text.length > maxLength) return `${label} maksimal ${maxLength} karakter.`;
    if (invisibleCharacter.test(text)) return `${label} memuat karakter yang tidak terlihat. Ketik ulang teksnya.`;
    return letterOrDigit.test(text) ? "" : `${label} harus memuat huruf atau angka.`;
  };
}

function shapeRule(label: string, fits: (text: string) => boolean, advice: string): FieldRule {
  return (value) => {
    const text = readText(value);
    if (text === "") return `${label} wajib diisi.`;
    return text !== null && fits(text) ? "" : advice;
  };
}

export const bakeryNameProblem = textRule("Nama bakery", 100, true);
export const productNameProblem = textRule("Nama produk", 80, true);
export const materialNameProblem = textRule("Nama bahan", 80, true);
export const varietyProblem = textRule("Varian", 100, false);

const receiptNoteProblem = textRule("Catatan", MAX_STOCK_NOTE_LENGTH, false);
const correctionNoteProblem = textRule("Alasan koreksi", MAX_STOCK_NOTE_LENGTH, true);
export const stockNoteProblem = (isCorrection: boolean) => isCorrection ? correctionNoteProblem : receiptNoteProblem;

export const catalogCodeProblem: FieldRule = (value) => {
  const code = normalizeCatalogCode(value);
  if (!code) return "Kode wajib diisi.";
  return isCatalogCode(code) ? ""
    : "Kode memakai huruf A sampai Z, angka, atau tanda hubung, tanpa spasi. Awali dengan huruf atau angka, maksimal 20 karakter.";
};

// The product with this code could never be opened because /produk/tambah is the form for a new product.
export const productCodeProblem: FieldRule = (value) => catalogCodeProblem(value)
  || (normalizeCatalogCode(value) === "TAMBAH" ? "Kode TAMBAH sudah dipakai menu. Pilih kode lain." : "");

export const emailProblem = shapeRule("Email",
  (email) => email.length <= EMAIL_MAX_LENGTH && emailShape.test(email) && !invisibleCharacter.test(email), "Tulis email lengkap, misalnya toko@contoh.com.");

/** A contact on the home page may stay empty. */
const optional = (rule: FieldRule): FieldRule => (value) => readText(value) === "" ? "" : rule(value);

export const contactEmailProblem = optional(emailProblem);
export const whatsappProblem = optional(shapeRule("Nomor WhatsApp", (number) => /^(?:0|62(?!0)|\+(?!620))\d{7,14}$/.test(number.replace(/[\s()-]/g, "")),
  "Tulis nomor WhatsApp lengkap, misalnya 0812-3456-7890 atau +62 812-3456-7890."));
export const serviceHoursProblem = textRule("Jam layanan", MAX_HOURS_LENGTH, false);
export const homeNoticeProblem = textRule("Pemberitahuan", MAX_NOTICE_LENGTH, false);
export const announcementProblem = textRule("Isi pengumuman", MAX_ANNOUNCEMENT_LENGTH, true);

export const usernameProblem = shapeRule("Username", (username) => usernameShape.test(username),
  `Username 3 sampai ${USERNAME_MAX_LENGTH} karakter, memakai huruf a sampai z, angka, titik, garis bawah, atau tanda hubung, tanpa spasi.`);

export const emailCodeProblem = shapeRule("Kode", (code) => emailCodeShape.test(code), `Kode terdiri dari ${EMAIL_CODE_LENGTH} angka.`);

export const newPasswordProblem: FieldRule = (value) => {
  if (typeof value !== "string" || !value) return "Kata sandi wajib diisi.";
  if (value !== value.trim()) return "Kata sandi tidak boleh diawali atau diakhiri spasi.";
  if (value.length < PASSWORD_MIN_LENGTH) return `Kata sandi minimal ${PASSWORD_MIN_LENGTH} karakter.`;
  if (value.length > PASSWORD_MAX_LENGTH) return `Kata sandi maksimal ${PASSWORD_MAX_LENGTH} karakter.`;
  return invisibleCharacter.test(value) ? "Kata sandi memuat karakter yang tidak terlihat. Ketik ulang." : "";
};

function isClockTime(value: unknown): value is string {
  return typeof value === "string" && clockTime.test(value);
}

export function openingHoursProblem(opening: unknown, closing: unknown) {
  if (!isClockTime(opening) || !isClockTime(closing)) return "Isi jam buka dan jam tutup.";
  return opening < closing ? "" : "Jam tutup harus setelah jam buka.";
}
