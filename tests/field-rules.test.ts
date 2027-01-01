import assert from "node:assert/strict";
import { test } from "node:test";
import {
  bakeryNameProblem, catalogCodeProblem, emailCodeProblem, emailProblem, materialNameProblem, newPasswordProblem, openingHoursProblem,
  productCodeProblem, productNameProblem, stockNoteProblem, usernameProblem, varietyProblem, type FieldRule,
} from "../shared/field-rules";

function accepts(rule: FieldRule, values: unknown[]) {
  for (const value of values) assert.equal(rule(value), "", JSON.stringify(value));
}

function refuses(rule: FieldRule, values: unknown[], reason: RegExp) {
  for (const value of values) assert.match(rule(value), reason, JSON.stringify(value));
}

test("names need visible letters or digits and explain what is missing", () => {
  accepts(bakeryNameProblem, ["Roti Melati", " Toko 24 ", "a".repeat(100), "Bäckerei Ünal", "面包店"]);
  refuses(bakeryNameProblem, ["", "   ", undefined, null], /^Nama bakery wajib diisi\.$/);
  refuses(bakeryNameProblem, ["---", "...", "🍞"], /memuat huruf atau angka/);
  accepts(bakeryNameProblem, ["Roti 👩‍🍳 Melati"]);
  refuses(bakeryNameProblem, ["Roti\u0000Melati", "Roti\nMelati", "Roti\tMelati", "\u200b", "Roti\u202eMelati", "\u3164"], /karakter yang tidak terlihat/);
  refuses(bakeryNameProblem, ["a".repeat(101)], /maksimal 100 karakter/);
  refuses(bakeryNameProblem, [12, ["Roti"], { name: "Roti" }], /harus berupa teks/);
  refuses(productNameProblem, ["a".repeat(81)], /^Nama produk maksimal 80 karakter\.$/);
  refuses(materialNameProblem, [" "], /^Nama bahan wajib diisi\.$/);
});

test("optional text may be empty but still refuses hidden or oversized content", () => {
  accepts(varietyProblem, ["", "  ", undefined, "Isi cokelat"]);
  refuses(varietyProblem, ["a".repeat(101)], /maksimal 100 karakter/);
  refuses(varietyProblem, ["isi\u0000cokelat"], /tidak terlihat/);
  accepts(stockNoteProblem(false), ["", "Dibeli di Pasar Pagi"]);
  accepts(stockNoteProblem(true), ["Hitungan fisik"]);
  refuses(stockNoteProblem(true), ["", "   "], /^Alasan koreksi wajib diisi\.$/);
  refuses(stockNoteProblem(false), ["a".repeat(241)], /maksimal 240 karakter/);
});

test("catalog codes are checked after normalizing the case, as the API stores them", () => {
  accepts(catalogCodeProblem, ["TEPUNG", "tepung", " roti-pdn ", "9", "A".repeat(20)]);
  refuses(catalogCodeProblem, ["", " "], /^Kode wajib diisi\.$/);
  refuses(catalogCodeProblem, ["TEPUNG TERIGU", "-ROTI", "ROTI_1", "A".repeat(21), "KÉJU"], /huruf A sampai Z, angka, atau tanda hubung/);
  accepts(productCodeProblem, ["ROTI-CKT"]);
  refuses(productCodeProblem, ["tambah", "TAMBAH"], /sudah dipakai menu/);
});

test("email and passwords match what the login form can send", () => {
  accepts(emailProblem, ["toko@contoh.com", " Toko@Contoh.com "]);
  refuses(emailProblem, ["", undefined], /^Email wajib diisi\.$/);
  refuses(emailProblem, ["toko", "toko@contoh", "toko @contoh.com", "a\u0000b@contoh.com", "toko@contoh..com", "a,b@contoh.com", `${"a".repeat(250)}@b.co`], /email lengkap/);
  accepts(newPasswordProblem, ["12345678", "kata sandi panjang", "a".repeat(128)]);
  refuses(newPasswordProblem, ["", undefined], /^Kata sandi wajib diisi\.$/);
  refuses(newPasswordProblem, ["1234567"], /minimal 8 karakter/);
  refuses(newPasswordProblem, ["a".repeat(129)], /maksimal 128 karakter/);
  refuses(newPasswordProblem, [" 12345678", "12345678 ", "        "], /spasi/);
});

test("usernames never look like an email and codes keep their leading zeros", () => {
  accepts(usernameProblem, ["roti", "Roti.Melati", " toko_24 ", "a-b", "24jam", "a".repeat(30)]);
  refuses(usernameProblem, ["", undefined], /^Username wajib diisi\.$/);
  refuses(usernameProblem, ["ab", "a".repeat(31), "roti melati", "roti@melati", ".roti", "róti", 123], /3 sampai 30 karakter/);
  accepts(emailCodeProblem, ["012345", " 999999 "]);
  refuses(emailCodeProblem, ["12345", "1234567", "12a456", 123456], /6 angka/);
});

test("closing time has to follow opening time", () => {
  assert.equal(openingHoursProblem("07:00", "16:00"), "");
  for (const closing of ["07:00", "06:59", "00:00"]) assert.match(openingHoursProblem("07:00", closing), /setelah jam buka/);
  for (const [opening, closing] of [["", "16:00"], ["07:00", ""], ["7:00", "16:00"], ["25:00", "26:00"], [undefined, 16]]) {
    assert.match(openingHoursProblem(opening, closing), /jam buka dan jam tutup/);
  }
});
