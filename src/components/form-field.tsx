import {
  useEffect, useId, useRef, useState,
  type ChangeEvent, type ComponentPropsWithoutRef, type InvalidEvent, type ReactNode,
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

export function rangeProblem(control: FieldControl) {
  if (!(control instanceof HTMLInputElement) || control.type !== "number") return "";
  const { validity, min, max } = control;
  if (validity.rangeOverflow) return `Maksimal ${formatNumber(Number(max))}.`;
  return validity.rangeUnderflow ? `Minimal ${formatNumber(Number(min))}.` : "";
}

function browserReason(control: FieldControl) {
  const { type, validity } = control;
  if (validity.valid) return "";
  if (validity.valueMissing && !validity.badInput) return missingValue[type] ?? "Kolom ini wajib diisi.";
  return (validity.badInput ? malformedValue[type] : rangeProblem(control)) || "Periksa kembali isian ini.";
}

/** The browser reports every invalid field. Only the first one takes the focus. */
export function focusFirstInvalid(field: FieldControl) {
  if (field.form?.querySelector("input:invalid, select:invalid") === field) field.focus();
}

const noRule: Rule = () => "";

/**
 * The browser decides what is valid. This shows the reason beside the field, in Indonesian, instead of in a browser bubble.
 * Pass the value of a controlled field, so a refusal ends when the value changes without anyone typing.
 */
export function useFieldProblem<Control extends FieldControl>(rule = noRule, value?: unknown) {
  const control = useRef<Control>(null);
  const [refusal, setRefusal] = useState<{ value: string; reason: string } | null>(null);
  const standing = value === undefined || String(value) === refusal?.value ? refusal : null;
  // A rule can depend on another field, so it is asked again on every render.
  const problem = standing ? rule(standing.value) || standing.reason : "";

  function applyRule(field: Control) {
    const answer = rule(field.value);
    field.setCustomValidity(answer);
    return answer;
  }

  function judge(field: Control) {
    field.setCustomValidity("");
    const reason = browserReason(field);
    setRefusal(applyRule(field) || reason ? { value: field.value, reason } : null);
  }

  // The browser holds back the form for as long as the rule has an objection.
  useEffect(() => { if (control.current) applyRule(control.current); });

  return {
    control,
    problem,
    recheck() {
      if (!control.current) return;
      if (problem) judge(control.current);
      else applyRule(control.current);
    },
    review() {
      const field = control.current;
      if (field && (field.value || field.validity.badInput || problem)) judge(field);
    },
    refuse(event: InvalidEvent<Control>) {
      event.preventDefault();
      judge(event.currentTarget);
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

function useField<Control extends FieldControl>({ value, hint, rule, refusal = "", onChange }: {
  value?: unknown; hint?: ReactNode; rule?: Rule; refusal?: string; onChange?: (event: ChangeEvent<Control>) => void;
}) {
  const id = useId();
  const { control, problem: ownProblem, recheck, review, refuse } = useFieldProblem<Control>(rule, value);
  const problem = ownProblem || refusal;
  useEffect(() => { if (refusal) control.current?.focus(); }, [refusal, control]);
  return {
    id, problem,
    attributes: {
      id, ref: control, onInvalid: refuse, onBlur: review,
      "aria-invalid": problem ? true : undefined,
      "aria-describedby": describedBy(problem && `${id}-problem`, hint ? `${id}-hint` : undefined),
      onChange(event: ChangeEvent<Control>) { onChange?.(event); recheck(); },
    },
  };
}

/** `refusal` is the reason the server gave. An action such as showing a password sits inside the right edge of the input. */
export function TextField({ label, hint, rule, refusal, action, onChange, ...input }:
FieldText & { rule?: Rule; refusal?: string; action?: ReactNode } & ComponentPropsWithoutRef<"input">) {
  const { id, problem, attributes } = useField<HTMLInputElement>({ value: input.value, hint, rule, refusal, onChange });
  const control = <input type="text" {...input} {...attributes} />;
  return (
    <FieldFrame id={id} label={label} hint={hint} problem={problem}>
      {action ? <div className="field-with-action">{control}{action}</div> : control}
    </FieldFrame>
  );
}

export function SelectField({ label, onChange, ...select }: { label: ReactNode } & ComponentPropsWithoutRef<"select">) {
  const { id, problem, attributes } = useField<HTMLSelectElement>({ value: select.value, onChange });
  return <FieldFrame id={id} label={label} problem={problem}><select {...select} {...attributes} /></FieldFrame>;
}
