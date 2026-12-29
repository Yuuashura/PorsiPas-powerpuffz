import {
  useEffect, useEffectEvent, useId, useRef, useState, type ChangeEvent, type ComponentPropsWithoutRef, type ReactNode, type RefObject,
} from "react";
import { describedBy, FieldFrame, FieldProblem, rangeProblem, useFieldProblem, wholeNumberOnly } from "./form-field";

type QuantityValue = string | number | undefined;
type QuantityInputProps = Omit<ComponentPropsWithoutRef<"input">, "type" | "inputMode" | "step" | "min" | "max" | "value" | "defaultValue"> & {
  min?: number;
  max: number;
  value?: QuantityValue;
  defaultValue?: QuantityValue;
  unit?: string;
  rule?: (value: string) => string;
};

function keystrokeProblem(input: HTMLInputElement) {
  const { value, validity, max } = input;
  if (validity.badInput || /\D/.test(value)) return wholeNumberOnly;
  return rangeProblem(input) || (value.length > max.length ? `Gunakan maksimal ${max.length} digit.` : "");
}

type Refusal = { reason: string; value: QuantityValue; blocking: boolean };

/** A refused keystroke puts the last valid number back, so its reason ends as soon as another number is shown. */
function useRefusal(value: QuantityValue) {
  const [refusal, setRefusal] = useState<Refusal | null>(null);
  const refused = refusal?.value === value ? refusal : null;
  if (refusal && !refused) setRefusal(null);
  return [refused, setRefusal] as const;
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

export function QuantityInput({ min = 0, max, value, defaultValue, unit, rule, onChange, onBlur, ...props }: QuantityInputProps) {
  const problemId = useId();
  const previousValue = useRef(String(defaultValue ?? ""));
  const [refused, setRefusal] = useRefusal(value);
  // The first attempt to save after a refusal must not send the number that was put back. The next attempt may.
  const { control, problem, recheck, review, refuse } = useFieldProblem<HTMLInputElement>((text) =>
    refused?.blocking ? refused.reason : rule?.(text) ?? "", value);
  const message = refused?.reason ?? problem;
  useFormOutcome(control, () => setRefusal(null), (input) => {
    previousValue.current = input.defaultValue;
    setRefusal(null);
  });

  function edit(event: ChangeEvent<HTMLInputElement>) {
    const field = event.currentTarget;
    const reason = keystrokeProblem(field);
    if (reason) {
      const kept = value === undefined ? previousValue.current : String(value);
      field.value = kept;
      setRefusal({ reason: kept ? `${reason} Isian tetap ${kept}.` : reason, value, blocking: true });
      return;
    }
    setRefusal(null);
    previousValue.current = field.value;
    onChange?.(event);
    recheck();
  }

  const input = (
    <input {...props} ref={control} type="number" inputMode="numeric" step={1} min={min} max={max}
      value={value} defaultValue={defaultValue} aria-invalid={message ? true : props["aria-invalid"]}
      aria-describedby={describedBy(props["aria-describedby"], message && problemId)} onChange={edit}
      onInvalid={(event) => {
        refuse(event);
        if (refused) setRefusal({ ...refused, blocking: false });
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
