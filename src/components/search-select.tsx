import { useEffect, useEffectEvent, useId, useRef, useState, type KeyboardEvent, type RefObject } from "react";
import { markedChoice, matchesSearch } from "../lib/search";
import { FieldFrame, useFieldProblem } from "./form-field";
import "./search-select.css";

/** `detail` tells two choices with the same name apart, and can be searched as well. */
type Choice = { value: string; label: string; detail: string };

const steps: Record<string, number> = { ArrowDown: 1, ArrowUp: -1 };

/** What was typed, which choices fit it, and which one is marked. */
function useChoiceSearch(id: string, choices: readonly Choice[], value: string) {
  const [query, setQuery] = useState("");
  const [marked, setMarked] = useState(value);
  const found = choices.filter((choice) => matchesSearch(query, choice.label, choice.detail));

  function mark(choice: string) {
    setMarked(choice);
    document.getElementById(`${id}-${choice}`)?.scrollIntoView({ block: "nearest" });
  }

  return { query, setQuery, found, marked, mark };
}

function ChoiceList({ id, label, found, marked, value, onChoose }: {
  id: string; label: string; found: readonly Choice[]; marked?: Choice; value: string; onChoose: (choice: string) => void;
}) {
  return (
    <>
      <ul id={`${id}-list`} role="listbox" aria-label={label}>
        {found.map((choice) => (
          <li key={choice.value} id={`${id}-${choice.value}`} role="option" aria-selected={choice.value === value}
            data-marked={choice === marked} onClick={() => onChoose(choice.value)}>
            <span>{choice.label}</span><small className="muted">{choice.detail}</small>
          </li>
        ))}
      </ul>
      {found.length === 0 && <p role="status">Tidak ada yang cocok. Coba kata lain.</p>}
    </>
  );
}

type Dropdown = { placeholder: string; value: string; choices: readonly Choice[]; onChange: (value: string) => void };

/** The button and its panel. The focus stays in the search field while the arrow keys move through the list. */
function SearchDropdown({ id, label, emptyLabel, placeholder, value, choices, onChange, button, problemId }: Dropdown & {
  id: string; label: string; emptyLabel?: string; button?: RefObject<HTMLButtonElement | null>; problemId?: string;
}) {
  const panel = useRef<HTMLDivElement>(null);
  const field = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  // Every recipe line has its own dropdown, so a closed one neither searches nor draws its choices.
  const { query, setQuery, found, marked, mark } = useChoiceSearch(id, open ? choices : [], value);
  const current = markedChoice(found, marked);
  const shown = choices.find((choice) => choice.value === value)?.label ?? emptyLabel;

  function choose(choice: string) {
    panel.current?.hidePopover();
    if (choice !== value) onChange(choice);
  }

  function handleKey(event: KeyboardEvent<HTMLInputElement>) {
    // The browser closes the panel on Escape and on a press outside, but not when the focus moves on.
    if (event.key === "Tab") panel.current?.hidePopover();
    if (event.key !== "Enter" && !(event.key in steps)) return;
    event.preventDefault();
    const target = markedChoice(found, marked, steps[event.key]);
    if (!target) return;
    if (event.key === "Enter") choose(target.value);
    else mark(target.value);
  }

  return (
    <div className="search-select">
      <button className="search-select__button" type="button" id={id} ref={button} popoverTarget={`${id}-panel`}
        aria-label={`${label}, ${shown}`} aria-describedby={problemId} data-invalid={problemId ? true : undefined}><span>{shown}</span></button>
      {/* The list is drawn just before the panel shows, so nobody sees it empty and the chosen one can be scrolled to. */}
      <div className="search-select__panel" id={`${id}-panel`} ref={panel} popover="auto"
        onBeforeToggle={(event) => setOpen(event.newState === "open")}
        onToggle={(event) => {
          setQuery("");
          if (event.newState !== "open") return;
          field.current?.focus();
          mark(value);
        }}>
        <input ref={field} type="search" role="combobox" aria-label={placeholder} placeholder={placeholder} autoComplete="off" maxLength={254}
          aria-expanded="true" aria-controls={`${id}-list`} aria-autocomplete="list"
          aria-activedescendant={current && `${id}-${current.value}`}
          value={query} onChange={(event) => setQuery(event.target.value)} onKeyDown={handleKey} />
        {open && <ChoiceList id={id} label={label} found={found} marked={current} value={value} onChoose={choose} />}
      </div>
    </div>
  );
}

/** A dropdown with a search field, for lists that are too long to scroll. */
export function SearchSelect({ label, ...dropdown }: Dropdown & { label: string }) {
  const id = useId();
  return <div className="inline-field"><label htmlFor={id}>{label}</label><SearchDropdown {...dropdown} id={id} label={label} /></div>;
}

const requireChoice = (value: string) => value ? "" : "Pilih salah satu.";

/** The same dropdown in a form. A hidden field carries the value, so the browser still holds back a form in which nothing was chosen. */
export function SearchSelectField({ label, hideLabel = false, emptyLabel, ...dropdown }: Dropdown & {
  label: string; hideLabel?: boolean; emptyLabel: string;
}) {
  const id = useId();
  const button = useRef<HTMLButtonElement>(null);
  // Another screen may have removed the chosen one. The button then says that nothing is chosen, so the field does too.
  const value = dropdown.choices.some((choice) => choice.value === dropdown.value) ? dropdown.value : "";
  const { control, problem, refuse, review } = useFieldProblem<HTMLInputElement>(requireChoice, value);
  // The hidden field holds a new choice once it is drawn. Judging it then settles an earlier complaint for good, also after the form is cleared.
  const settle = useEffectEvent(review);
  useEffect(() => settle(), [value]);
  return (
    <FieldFrame id={id} label={hideLabel ? <span className="sr-only">{label}</span> : label} problem={problem}>
      <SearchDropdown {...dropdown} id={id} label={label} emptyLabel={emptyLabel} button={button} problemId={problem ? `${id}-problem` : undefined} />
      <input className="search-select-value" ref={control} value={value} tabIndex={-1} aria-hidden="true"
        onChange={() => undefined} onInvalid={refuse} onFocus={() => button.current?.focus()} />
    </FieldFrame>
  );
}
