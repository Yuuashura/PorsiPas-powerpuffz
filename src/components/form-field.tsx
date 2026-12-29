import {
  useEffect, useId, useRef, useState,
  type ChangeEvent, type ComponentPropsWithoutRef, type FocusEvent, type FormEvent, type ReactNode,
} from "react";
import { formatNumber } from "../lib/format";

type FieldControl = HTMLInputElement | HTMLSelectElement;
type Rule = (value: string) => string;

export const wholeNumberOnly = "Tulis bilangan bulat tanpa titik, koma, atau tanda minus.";
const missingValue: Record<string, string> = {
  checkbox: "Centang untuk melanjutkan.",
  date: "Pilih tanggal.",
  number: "Wajib diisi dengan bilangan bulat.",
  "select-one": "Pilih salah satu.",
  time: "Isi jam.",
};
const malformedValue: Record<string, string> = {
  date: "Tanggal belum lengkap.",
  number: wholeNumberOnly,
  time: "Jam belum lengkap.",
};

function rangeProblem(control: FieldControl) {
  if (!(control instanceof HTMLInputElement) || control.type !== "number") return "";
  const { validity, min, max } = control;
  if (validity.rangeOverflow) return `Maksimal ${formatNumber(Number(max))}.`;
  return validity.rangeUnderflow ? `Minimal ${formatNumber(Number(min))}.` : "";
}

function describeProblem(control: FieldControl) {
  const { type, validity, validationMessage } = control;
  if (validity.valid) return "";
  if (validity.customError) return validationMessage;
  if (validity.valueMissing && !validity.badInput) return missingValue[type] ?? "Kolom ini wajib diisi.";
  return (validity.badInput ? malformedValue[type] : rangeProblem(control)) || "Periksa kembali isian ini.";
}

/** The browser reports every invalid field. Only the first one takes the focus. */
export function focusFirstInvalid(field: FieldControl) {
  if (field.form?.querySelector("input:invalid, select:invalid") === field) field.focus();
}

/** The browser decides what is valid. This shows the reason beside the field, in Indonesian, instead of in a browser bubble. */
export function useFieldProblem<Control extends FieldControl>(rule?: Rule) {
  const control = useRef<Control>(null);
  const [problem, setProblem] = useState("");

  function assess() {
    const field = control.current;
    if (!field) return "";
    if (rule) field.setCustomValidity(rule(field.value));
    return describeProblem(field);
  }

  function recheck() {
    const current = assess();
    if (problem) setProblem(current);
  }

  // A rule can depend on another field, so check again after every render.
  useEffect(() => { recheck(); });

  return {
    control,
    problem,
    recheck,
    review() {
      const field = control.current;
      if (field && (field.value || field.validity.badInput || problem)) setProblem(assess());
    },
    refuse(event: FormEvent<Control>) {
      event.preventDefault();
      setProblem(assess());
      focusFirstInvalid(event.currentTarget);
    },
  };
}

export function describedBy(...ids: (string | false | undefined)[]) {
  return ids.filter(Boolean).join(" ") || undefined;
}

export function FieldProblem({ id, children }: { id: string; children: string }) {
  return children ? <small className="field-problem" id={id}>{children}</small> : null;
}

type FieldText = { label: ReactNode; hint?: ReactNode };

export function FieldFrame({ id, label, hint, problem = "", children }: FieldText & { id: string; problem?: string; children: ReactNode }) {
  return (
    <div className="stacked-field">
      <label htmlFor={id}>{label}</label>
      {children}
      <FieldProblem id={`${id}-problem`}>{problem}</FieldProblem>
      {hint && <small className="field-hint muted" id={`${id}-hint`}>{hint}</small>}
    </div>
  );
}

function useField<Control extends FieldControl>({ hint, rule, refusal = "", onChange, onBlur }: {
  hint?: ReactNode; rule?: Rule; refusal?: string;
  onChange?: (event: ChangeEvent<Control>) => void; onBlur?: (event: FocusEvent<Control>) => void;
}) {
  const id = useId();
  const { control, problem: ownProblem, recheck, review, refuse } = useFieldProblem<Control>(rule);
  const problem = ownProblem || refusal;
  useEffect(() => { if (refusal) control.current?.focus(); }, [refusal, control]);
  return {
    id, problem,
    attributes: {
      id, ref: control, onInvalid: refuse,
      "aria-invalid": problem ? true : undefined,
      "aria-describedby": describedBy(problem && `${id}-problem`, hint ? `${id}-hint` : undefined),
      onChange(event: ChangeEvent<Control>) { onChange?.(event); recheck(); },
      onBlur(event: FocusEvent<Control>) { onBlur?.(event); review(); },
    },
  };
}

/** `refusal` is the reason the server gave. An action such as showing a password sits inside the right edge of the input. */
export function TextField({ label, hint, rule, refusal, action, onChange, onBlur, ...input }:
FieldText & { rule?: Rule; refusal?: string; action?: ReactNode } & ComponentPropsWithoutRef<"input">) {
  const { id, problem, attributes } = useField<HTMLInputElement>({ hint, rule, refusal, onChange, onBlur });
  return (
    <FieldFrame id={id} label={label} hint={hint} problem={problem}>
      {action ? <div className="field-with-action"><input {...input} {...attributes} />{action}</div> : <input {...input} {...attributes} />}
    </FieldFrame>
  );
}

export function SelectField({ label, hint, rule, onChange, onBlur, ...select }:
FieldText & { rule?: Rule } & ComponentPropsWithoutRef<"select">) {
  const { id, problem, attributes } = useField<HTMLSelectElement>({ hint, rule, onChange, onBlur });
  return <FieldFrame id={id} label={label} hint={hint} problem={problem}><select {...select} {...attributes} /></FieldFrame>;
}
