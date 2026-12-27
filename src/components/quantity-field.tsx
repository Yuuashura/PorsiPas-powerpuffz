import { useEffect, useRef, type ComponentPropsWithoutRef, type ReactNode } from "react";
import { formatNumber } from "../lib/format";

type QuantityInputProps = Omit<ComponentPropsWithoutRef<"input">, "type" | "inputMode" | "step" | "min" | "max" | "value" | "defaultValue"> & {
  min?: number;
  max: number;
  value?: string | number;
  defaultValue?: string | number;
};

function quantityError(input: HTMLInputElement, min: number, max: number) {
  const { value, valueAsNumber, validity } = input;
  if (validity.badInput || (value !== "" && !/^\d+$/.test(value))) return "Masukkan bilangan bulat tanpa tanda atau desimal.";
  if (value === "") return "";
  if (!Number.isFinite(valueAsNumber) || valueAsNumber > max) return `Maksimal ${formatNumber(max)}.`;
  if (valueAsNumber < min) return `Minimal ${formatNumber(min)}.`;
  const maxDigits = String(max).length;
  if (value.length > maxDigits) return `Gunakan maksimal ${maxDigits} digit.`;
  return "";
}

export function QuantityInput({ min = 0, max, value, defaultValue, onChange, onBlur, ...props }: QuantityInputProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const previousValue = useRef(String(defaultValue ?? ""));

  useEffect(() => {
    const input = inputRef.current;
    const form = input?.form;
    if (!input || !form) return;
    const resetValue = () => {
      previousValue.current = input.defaultValue;
      input.setCustomValidity("");
    };
    form.addEventListener("reset", resetValue);
    return () => form.removeEventListener("reset", resetValue);
  }, []);

  return (
    <input {...props} ref={inputRef} type="number" inputMode="numeric" step={1} min={min} max={max}
      value={value} defaultValue={defaultValue}
      onChange={(event) => {
        const input = event.currentTarget;
        const error = quantityError(input, min, max);
        input.setCustomValidity(error);
        if (error) {
          input.value = value === undefined ? previousValue.current : String(value);
          input.reportValidity();
          return;
        }
        previousValue.current = input.value;
        onChange?.(event);
      }}
      onBlur={(event) => {
        event.currentTarget.setCustomValidity("");
        onBlur?.(event);
      }} />
  );
}

type QuantityFieldProps = Pick<QuantityInputProps, "aria-label" | "aria-describedby" | "name" | "value" | "defaultValue" | "onChange" | "min" | "max"> & {
  label: ReactNode;
};

export function QuantityField({ label, ...inputProps }: QuantityFieldProps) {
  return (
    <label className="stacked-field">
      {label}
      <QuantityInput {...inputProps} required />
    </label>
  );
}
