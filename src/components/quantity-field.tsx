import type { ComponentPropsWithoutRef, ReactNode } from "react";

type QuantityFieldProps = Pick<ComponentPropsWithoutRef<"input">, "aria-label" | "name" | "value" | "defaultValue" | "onChange"> & {
  label: ReactNode;
  min?: number;
  max: number;
};

export function QuantityField({ label, min = 0, max, ...inputProps }: QuantityFieldProps) {
  return (
    <label className="stacked-field">
      {label}
      <input {...inputProps} type="number" inputMode="numeric" step={1} min={min} max={max} required />
    </label>
  );
}
