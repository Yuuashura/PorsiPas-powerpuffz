import { useId, useRef, useState, type FocusEvent } from "react";
import { isBusinessDate } from "../../shared/operations";
import { formatDate, formatMediumDate } from "../lib/format";
import { Calendar, type CalendarProps } from "./calendar";
import { DropdownField, type ButtonTexts } from "./dropdown-field";
import "./date-field.css";

type DateChoice = Omit<CalendarProps, "onChoose"> & { required?: boolean; onChange: (day: string) => void };

/** The button and its calendar. A required date can be changed, but not taken away. */
function DatePicker({ id, label, shown, descriptionIds, invalid = false, required = false, onChange, ...calendar }: DateChoice & ButtonTexts & {
  id: string; label: string; shown: string;
}) {
  const panel = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);

  function choose(day: string) {
    panel.current?.hidePopover();
    onChange(day);
  }

  function closeWhenLeft({ currentTarget, relatedTarget }: FocusEvent<HTMLElement>) {
    if (relatedTarget && !currentTarget.contains(relatedTarget)) panel.current?.hidePopover();
  }

  return (
    <div className="dropdown">
      <button className="dropdown__button date-field__button" type="button" id={id} popoverTarget={`${id}-panel`}
        aria-label={`${label}, ${shown}`} aria-describedby={descriptionIds} data-invalid={invalid || undefined}>
        <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M4 6.5h16V20H4zM4 10.5h16M8.5 3.5v5M15.5 3.5v5" />
        </svg>
        <span>{shown}</span>
      </button>
      {/* The calendar is there before the panel shows and stays until it is gone, so the focus can move in and return to the button. */}
      <div className="dropdown__panel date-field__panel" id={`${id}-panel`} ref={panel} popover="auto" role="dialog" aria-label={`Kalender ${label}`}
        onBlur={closeWhenLeft}
        onBeforeToggle={(event) => { if (event.newState === "open") setOpen(true); }}
        onToggle={(event) => {
          if (event.newState === "closed") setOpen(false);
          else panel.current?.querySelector<HTMLElement>('td > [tabindex="0"]')?.focus();
        }}>
        {open && <Calendar {...calendar} onChoose={choose} />}
        {!required && calendar.value && <button className="text-action" type="button" onClick={() => choose("")}>Hapus tanggal</button>}
      </div>
    </div>
  );
}

const emptyText = "Pilih tanggal";
const acceptEveryDay = () => "";

/** A date in a form or a filter. `rule` gives the reason why a day is refused, for limits that depend on another field. */
export function DateField({ label, hint, name, rule = acceptEveryDay, ...choice }: DateChoice & {
  label: string; hint?: string; name?: string; rule?: (day: string) => string;
}) {
  const id = useId();
  const { value, required } = choice;
  return (
    <DropdownField id={id} label={label} hint={hint} name={name} value={value} rule={(day) => required && !day ? `${emptyText}.` : rule(day)}>
      {(texts) => <DatePicker {...choice} {...texts} id={id} label={label} shown={value ? formatMediumDate(value) : emptyText} />}
    </DropdownField>
  );
}

/** Which recorded day a page shows, with the latest one first in `dates`. An address can ask for a day that does not exist. */
export function DateSelect({ label, dates, asked, onChange }: { label: string; dates: string[]; asked: string | null; onChange: (day: string) => void }) {
  const id = useId();
  const day = asked ?? dates[0], value = isBusinessDate(day) ? day : "";
  return (
    <div className="inline-field">
      <label htmlFor={id}>{label}</label>
      <DatePicker id={id} label={label} shown={value ? formatDate(value) : emptyText} value={value} min={dates.at(-1)} max={dates[0]}
        allows={(item) => dates.includes(item)} required onChange={onChange} />
    </div>
  );
}
