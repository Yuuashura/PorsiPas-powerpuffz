import { useId, useRef, useState, type KeyboardEvent } from "react";
import { flushSync } from "react-dom";
import { addMonths, clampDay, dayForKey, monthOf, monthWeeks } from "../lib/calendar";
import { formatDate, formatMonth, formatWeekday } from "../lib/format";
import "./calendar.css";

/** At the first and last month the button stays in reach of the keyboard, but leads nowhere. */
function MonthButton({ label, arrow, ended, onClick }: { label: string; arrow: string; ended: boolean; onClick: () => void }) {
  return (
    <button className="button button--outline calendar__turn" type="button" aria-label={label} aria-disabled={ended} onClick={ended ? undefined : onClick}>
      <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
        <path d={arrow} />
      </svg>
    </button>
  );
}

type DayProps = { day: string; cursor: string; value: string; today?: string; refused: boolean; onChoose: (day: string) => void };

/** A refused day can still be passed with the arrow keys, but not chosen. */
function CalendarDay({ day, cursor, value, today, refused, onChoose }: DayProps) {
  return (
    <td aria-selected={day === value} data-outside={monthOf(day) !== monthOf(cursor)}>
      <button type="button" tabIndex={day === cursor ? 0 : -1} aria-disabled={refused || undefined} aria-label={formatDate(day)}
        aria-current={day === today ? "date" : undefined} onClick={() => { if (!refused) onChoose(day); }}>{Number(day.slice(-2))}</button>
    </td>
  );
}

export type CalendarProps = {
  /** Empty while nothing is chosen. The calendar then opens on `today`, or on the last day it offers. */
  value: string;
  today?: string; min?: string; max?: string;
  /** Leaves out single days between `min` and `max`. */
  allows?: (day: string) => boolean;
  onChoose: (day: string) => void;
};

const everyDay = () => true;

/**
 * One month. A marker stands on the day that Enter takes and glides along with the arrow keys.
 * The marker and the sliding month follow the Glass Date Picker of deepraj21 on 21st.dev, drawn again in the style of PorsiPas.
 */
export function Calendar({ value, today, min = "", max = "9999-12-31", allows = everyDay, onChoose }: CalendarProps) {
  const titleId = useId();
  const days = useRef<HTMLTableSectionElement>(null);
  const [{ cursor, forward }, setPlace] = useState({ cursor: clampDay(value || (today ?? max), min, max), forward: true });

  function move(day: string) {
    const next = clampDay(day, min, max);
    setPlace({ cursor: next, forward: next > cursor });
  }

  function handleKey(event: KeyboardEvent) {
    const next = dayForKey(cursor, event.key);
    if (!next) return;
    event.preventDefault();
    flushSync(() => move(next));
    days.current?.querySelector<HTMLElement>('[tabindex="0"]')?.focus();
  }

  const weeks = monthWeeks(cursor);
  return (
    <>
      <div className="calendar__header">
        <MonthButton label="Bulan sebelumnya" arrow="m14.5 5-7 7 7 7" ended={monthOf(cursor) <= monthOf(min)} onClick={() => move(addMonths(cursor, -1))} />
        <p className="calendar__title" id={titleId} aria-live="polite"><span key={monthOf(cursor)} data-forward={forward}>{formatMonth(cursor)}</span></p>
        <MonthButton label="Bulan berikutnya" arrow="m9.5 5 7 7-7 7" ended={monthOf(cursor) >= monthOf(max)} onClick={() => move(addMonths(cursor, 1))} />
      </div>
      <table className="calendar" role="grid" aria-labelledby={titleId}>
        <thead><tr>{weeks[0].map((day) => <th key={day} scope="col" aria-label={formatWeekday(day, "long")}>{formatWeekday(day, "short")}</th>)}</tr></thead>
        <tbody ref={days} onKeyDown={handleKey}>
          {weeks.map((week) => <tr key={week[0]}>{week.map((day) => (
            <CalendarDay key={day} day={day} cursor={cursor} value={value} today={today} refused={day < min || day > max || !allows(day)} onChoose={onChoose} />
          ))}</tr>)}
        </tbody>
      </table>
    </>
  );
}
