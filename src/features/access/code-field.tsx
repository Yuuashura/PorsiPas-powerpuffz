import { useEffect, useEffectEvent, useId, useRef, useState, type ChangeEvent, type SyntheticEvent } from "react";
import { flushSync } from "react-dom";
import { EMAIL_CODE_LENGTH, EMAIL_CODE_MINUTES } from "../../../shared/accounts";
import { emailCodeProblem } from "../../../shared/field-rules";
import { describedBy, FieldFrame, focusFirstInvalid } from "../../components/form-field";
import type { Lock } from "./code-request";
import { useLockMessage } from "./use-seconds-left";
import "./code-field.css";

const boxes = Array.from({ length: EMAIL_CODE_LENGTH }, (_, index) => index);

/** Typing always continues after the last digit, because the boxes cannot show a cursor between two digits. */
function keepCursorAtEnd({ currentTarget: input }: SyntheticEvent<HTMLInputElement>) {
  const { selectionStart, selectionEnd, value } = input;
  if (selectionStart === selectionEnd && selectionEnd !== value.length) input.setSelectionRange(value.length, value.length);
}

/** Runs `onFinished` once every animation inside the returned element has ended. */
function useFinishedAnimation(started: boolean, onFinished: () => void) {
  const frame = useRef<HTMLDivElement>(null);
  const finish = useEffectEvent(onFinished);
  useEffect(() => {
    if (!started) return;
    let waiting = true;
    // Without motion there is nothing to wait for, and the next page opens at once.
    const animations = frame.current?.getAnimations({ subtree: true }) ?? [];
    Promise.allSettled(animations.map(({ finished }) => finished)).then(() => { if (waiting) finish(); });
    return () => { waiting = false; };
  }, [started]);
  return frame;
}

/** The digits typed so far. A refused code stays visible but selected, so the next digit starts a new one. */
function useCodeEntry({ refusal, submitWhenFull, onEdit }: { refusal: string; submitWhenFull: boolean; onEdit: () => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [code, setCode] = useState("");
  const [incomplete, setIncomplete] = useState("");

  useEffect(() => { input.current?.setCustomValidity(emailCodeProblem(code)); }, [code]);
  useEffect(() => {
    if (!refusal) return;
    input.current?.focus();
    input.current?.select();
  }, [refusal]);

  function edit({ currentTarget: { value, form } }: ChangeEvent<HTMLInputElement>) {
    const digits = value.replace(/\D/g, "").slice(0, EMAIL_CODE_LENGTH);
    // The form reads the input itself, so the cleaned digits have to be on the page before it is sent.
    flushSync(() => {
      setCode(digits);
      setIncomplete("");
      onEdit();
    });
    if (submitWhenFull && digits.length === EMAIL_CODE_LENGTH && digits !== code) form?.requestSubmit();
  }

  return { input, code, edit, incomplete, showIncomplete: () => setIncomplete(emailCodeProblem(code)) };
}

/**
 * Six boxes drawn over one real input, so pasting, code suggestions from the phone and screen readers keep working.
 * `refusal` is the reason the server gave, and `lock` keeps the boxes closed until its moment. `onConfirmed` runs once the boxes have turned green.
 */
export function CodeField({ refusal, lock, confirmed, readOnly, submitWhenFull = false, onEdit, onConfirmed }: {
  refusal: string; lock: Lock | null; confirmed: boolean; readOnly: boolean; submitWhenFull?: boolean; onEdit: () => void; onConfirmed: () => void;
}) {
  const id = useId();
  const { input, code, edit, incomplete, showIncomplete } = useCodeEntry({ refusal, submitWhenFull, onEdit });
  const frame = useFinishedAnimation(confirmed, onConfirmed);
  const lockMessage = useLockMessage(lock);
  const problem = lockMessage || incomplete || refusal;

  return (
    <FieldFrame id={id} label={`Kode ${EMAIL_CODE_LENGTH} angka`} problem={problem} hint={`Berlaku ${EMAIL_CODE_MINUTES} menit. Cek juga folder spam.`}>
      <div className="code-boxes" ref={frame} data-confirmed={confirmed}>
        <input id={id} ref={input} name="code" value={code} autoFocus readOnly={readOnly || confirmed || lockMessage !== ""} inputMode="numeric" autoComplete="one-time-code"
          aria-invalid={problem ? true : undefined} aria-describedby={describedBy(problem && `${id}-problem`, `${id}-hint`)}
          onChange={edit} onSelect={keepCursorAtEnd}
          onInvalid={(event) => {
            event.preventDefault();
            showIncomplete();
            focusFirstInvalid(event.currentTarget);
          }} />
        {boxes.map((index) => (
          <span className="code-boxes__box" aria-hidden="true" key={index} data-filled={index < code.length}
            data-active={index === Math.min(code.length, EMAIL_CODE_LENGTH - 1)}>{code[index]}</span>
        ))}
      </div>
    </FieldFrame>
  );
}
