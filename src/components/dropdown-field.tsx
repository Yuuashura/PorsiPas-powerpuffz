import { useEffect, useEffectEvent, type ReactNode } from "react";
import { describedBy, FieldFrame, useFieldProblem } from "./form-field";
import "./dropdown.css";

export type ButtonTexts = { descriptionIds?: string; invalid?: boolean };

type DropdownFieldProps = {
  /** The id of the button that opens the panel. */
  id: string; label: ReactNode; hint?: string; name?: string; value: string; rule: (value: string) => string;
  /** Draws the button and its panel. The button points at the hint and the complaint, so a screen reader reads them too. */
  children: (texts: ButtonTexts) => ReactNode;
};

/** A hidden input carries the value, so the browser sends it with the form and holds the form back while the rule refuses it. */
export function DropdownField({ id, label, hint, name, value, rule, children }: DropdownFieldProps) {
  const { control, problem, refuse, review } = useFieldProblem<HTMLInputElement>(rule, value);
  // The hidden input holds a new choice once it is drawn. Judging it then settles an earlier complaint for good, also after the form is cleared.
  const settle = useEffectEvent(review);
  useEffect(() => settle(), [value]);
  return (
    <FieldFrame id={id} label={label} hint={hint} problem={problem}>
      {children({ descriptionIds: describedBy(problem && `${id}-problem`, hint && `${id}-hint`), invalid: problem !== "" })}
      <input className="dropdown-value" type="text" ref={control} name={name} value={value} tabIndex={-1} aria-hidden="true"
        onChange={() => undefined} onInvalid={refuse} onFocus={() => document.getElementById(id)?.focus()} />
    </FieldFrame>
  );
}
