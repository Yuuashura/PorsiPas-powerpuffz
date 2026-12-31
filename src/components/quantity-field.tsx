import {
  useEffect, useEffectEvent, useId, useState, type ChangeEvent, type ComponentPropsWithoutRef, type ReactNode, type RefObject,
} from "react";
import { typeNumber, wholeNumberProblem, type TypedNumber } from "../lib/whole-number";
import { describedBy, FieldFrame, FieldProblem, useFieldProblem } from "./form-field";

type QuantityValue = string | number | undefined;
type QuantityInputProps = Omit<ComponentPropsWithoutRef<"input">, "type" | "inputMode" | "step" | "min" | "max" | "value" | "defaultValue"> & {
  min?: number;
  max: number;
  value?: QuantityValue;
  defaultValue?: QuantityValue;
  unit?: string;
  rule?: (value: string) => string;
};

/** `warned` means that a form was held back once because of the refusal. The next press may send the number that stayed. */
type Typed = TypedNumber & { warned?: boolean };

const shownNumber = (value: QuantityValue): Typed => ({ text: String(value ?? ""), refusal: "", wrongCharacter: false });

/** Another number from outside, for example after a save, ends what was typed. */
function useTypedNumber(value: QuantityValue, defaultValue: QuantityValue) {
  const [typed, setTyped] = useState(() => shownNumber(value ?? defaultValue));
  const current = value === undefined || String(value) === typed.text ? typed : shownNumber(value);
  return [current, setTyped] as const;
}

function describeRefusal({ text, refusal, wrongCharacter }: Typed) {
  if (!refusal || !text) return refusal;
  return `${refusal} Isian tetap ${text}.${wrongCharacter ? " Hapus angkanya untuk menulis ulang." : ""}`;
}

/** Runs when the form around the input is sent or cleared, whichever button did it. */
function useFormOutcome(control: RefObject<HTMLInputElement | null>, onSent: () => void, onCleared: (input: HTMLInputElement) => void) {
  const sent = useEffectEvent(onSent);
  const cleared = useEffectEvent(onCleared);
  useEffect(() => {
    const input = control.current;
    const form = input?.form;
    if (!input || !form) return;
    const listeners = new AbortController();
    form.addEventListener("submit", () => sent(), { signal: listeners.signal });
    form.addEventListener("reset", () => cleared(input), { signal: listeners.signal });
    return () => listeners.abort();
  }, [control]);
}

/** A text field that only takes digits. The number field of the browser would also change its value when someone scrolls or presses an arrow key. */
export function QuantityInput({ min = 0, max, required = false, value, defaultValue, unit, rule, onChange, onBlur, ...props }: QuantityInputProps) {
  const problemId = useId();
  const [typed, setTyped] = useTypedNumber(value, defaultValue);
  const refusal = describeRefusal(typed);
  const { control, problem, recheck, review, refuse } = useFieldProblem<HTMLInputElement>((text) =>
    (!typed.warned && refusal) || wholeNumberProblem(text, { min, max, required }) || (rule?.(text) ?? ""), value);
  const message = refusal || problem;
  useFormOutcome(control, () => setTyped({ ...typed, refusal: "", wrongCharacter: false }), (input) => setTyped(shownNumber(input.defaultValue)));

  function edit(event: ChangeEvent<HTMLInputElement>) {
    const field = event.currentTarget;
    const next = typeNumber(typed, field.value, { min, max });
    field.value = next.text;
    setTyped(next);
    if (next.text === typed.text) return;
    onChange?.(event);
    recheck();
  }

  const input = (
    <input autoComplete="off" {...props} ref={control} type="text" inputMode="numeric" required={required}
      value={value} defaultValue={defaultValue} aria-invalid={message ? true : props["aria-invalid"]}
      aria-describedby={describedBy(props["aria-describedby"], message && problemId)} onChange={edit}
      onInvalid={(event) => {
        refuse(event);
        if (refusal) setTyped({ ...typed, warned: true });
      }}
      onBlur={(event) => {
        onBlur?.(event);
        review();
      }} />
  );

  return <>
    {unit ? <span className="quantity-input">{input}<span aria-hidden="true">{unit}</span></span> : input}
    <FieldProblem id={problemId}>{message}</FieldProblem>
  </>;
}

export function QuantityField({ label, hint, required = true, ...input }: QuantityInputProps & { label: ReactNode; hint?: ReactNode }) {
  const id = useId();
  return (
    <FieldFrame id={id} label={label} hint={hint}>
      <QuantityInput {...input} id={id} required={required}
        aria-describedby={describedBy(input["aria-describedby"], hint ? `${id}-hint` : undefined)} />
    </FieldFrame>
  );
}
