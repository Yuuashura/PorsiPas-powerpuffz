import assert from "node:assert/strict";
import { test } from "node:test";
import { isBusinessDate, todayIn } from "../shared/operations";
import { addMonths, clampDay, dayForKey, monthOf, monthWeeks } from "../src/lib/calendar";

test("a calendar shows every day of its month in six weeks from Monday", () => {
  for (const [day, first, last] of [["2026-12-30", "2026-11-30", "2027-01-10"], ["2027-02-14", "2027-02-01", "2027-03-14"], ["2028-02-29", "2028-01-31", "2028-03-12"]]) {
    const days = monthWeeks(day).flat();
    assert.deepEqual([days.length, days[0], days.at(-1)], [42, first, last], day);
    assert.equal(new Date(days[0]).getUTCDay(), 1, "the first column is Monday");
    const inMonth = days.filter((item) => monthOf(item) === monthOf(day));
    assert.equal(inMonth.length, new Date(Date.UTC(Number(day.slice(0, 4)), Number(day.slice(5, 7)), 0)).getUTCDate());
  }
});

test("the last day of a long month turns into the last day of a short one", () => {
  assert.deepEqual([addMonths("2027-01-31", 1), addMonths("2028-01-31", 1), addMonths("2027-01-15", -1), addMonths("2026-12-31", 2)],
    ["2027-02-28", "2028-02-29", "2026-12-15", "2027-02-28"]);
});

test("arrow and page keys move by day, week and month, and every other key stays free", () => {
  const moves = Object.fromEntries(["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "PageUp", "PageDown"].map((key) => [key, dayForKey("2027-01-01", key)]));
  assert.deepEqual(moves, { ArrowLeft: "2026-12-31", ArrowRight: "2027-01-02", ArrowUp: "2026-12-25", ArrowDown: "2027-01-08", PageUp: "2026-12-01", PageDown: "2027-02-01" });
  for (const key of ["Enter", "Tab", "a", "toString"]) assert.equal(dayForKey("2027-01-01", key), undefined, key);
});

test("a day outside the limits becomes the nearest one inside", () => {
  assert.deepEqual(["2026-12-01", "2026-12-15", "2027-01-05"].map((day) => clampDay(day, "2026-12-10", "2026-12-31")), ["2026-12-10", "2026-12-15", "2026-12-31"]);
});

test("only a day that exists is a date, and today is written the same way", () => {
  assert.deepEqual(["2026-12-30", "2028-02-29", "2027-02-29", "0202-12-30", "30-12-2026", "", null].map(isBusinessDate), [true, true, false, false, false, false, false]);
  assert.equal(isBusinessDate(todayIn("Asia/Jayapura")), true);
});
