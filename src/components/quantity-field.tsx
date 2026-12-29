import { useEffect, useId, useRef, useState, type ComponentPropsWithoutRef, type ReactNode } from "react";
import { formatNumber } from "../lib/format";
import { describedBy, FieldFrame, FieldProblem, useFieldProblem, wholeNumberOnly } from "./form-field";

type QuantityValue = string | number | undefined;
type QuantityInputProps = Omit<ComponentPropsWithoutRef<"input">, "type" | "inputMode" | "step" | "min" | "max" | "value" | "defaultValue"> & {
  min?: number;
  max: number;
  value?: QuantityValue;
  defaultValue?: QuantityValue;
  unit?: string;
  rule?: (value: string) => string;
};

function keystrokeProblem(input: HTMLInputElement, min: number, max: number) {
  const { value, valueAsNumber, validity } = input;
  if (validity.badInput || (value !== "" && !/^\d+$/.test(value))) return wholeNumberOnly;
  if (value === "") return "";
  if (!Number.isFinite(valueAsNumber) || valueAsNumber > max) return `Maksimal ${formatNumber(max)}.`;
  if (valueAsNumber < min) return `Minimal ${formatNumber(min)}.`;
  const maxDigits = String(max).length;
  if (value.length > maxDigits) return `Gunakan maksimal ${maxDigits} digit.`;
  return "";
}

type Refusal = { reason: string; value: QuantityValue; blocking: boolean };

/** A refused keystroke puts the last valid number back, so its reason ends as soon as another number is shown. */
function useRefusal(value: QuantityValue) {
  const [refusal, setRefusal] = useState<Refusal | null>(null);
  const refused = refusal?.value === value ? refusal : null;
  if (refusal && !refused) setRefusal(null);
  return [refused, setRefusal] as const;
}

export function QuantityInput({ min = 0, max, value, defaultValue, unit, rule, onChange, onBlur, ...props }: QuantityInputProps) {
  const problemId = useId();
  const previousValue = useRef(String(defaultValue ?? ""));
  const [refused, setRefusal] = useRefusal(value);
  // The first attempt to save after a refusal must not send the number that was put back. The next attempt may.
  const { control, problem, recheck, review, refuse } = useFieldProblem<HTMLInputElement>((text) =>
    refused?.blocking ? refused.reason : rule?.(text) ?? "");
  const message = refused?.reason ?? problem;

  useEffect(() => {
    const input = control.current;
    const form = input?.form;
    if (!input || !form) return;
    const acceptValue = () => setRefusal(null);
    const resetValue = () => {
      previousValue.current = input.defaultValue;
      setRefusal(null);
    };
    form.addEventListener("submit", acceptValue);
    form.addEventListener("reset", resetValue);
    return () => {
      form.removeEventListener("submit", acceptValue);
      form.removeEventListener("reset", resetValue);
    };
  }, [control, setRefusal]);

  const input = (
    <input {...props} ref={control} type="number" inputMode="numeric" step={1} min={min} max={max}
      value={value} defaultValue={defaultValue} aria-invalid={message ? true : props["aria-invalid"]}
      aria-describedby={describedBy(props["aria-describedby"], message && problemId)}
      onInvalid={(event) => {
        refuse(event);
        if (refused) setRefusal({ ...refused, blocking: false });
      }}
      onChange={(event) => {
        const field = event.currentTarget;
        const reason = keystrokeProblem(field, min, max);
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
