import { useEffect, useEffectEvent, useState, type ReactNode } from "react";
import { useJsonAction } from "../../lib/use-json-action";
import { CodeField } from "./code-field";
import { newLock, type CodeRequest } from "./code-request";
import { CountdownButton } from "./countdown-button";
import { ResendCode } from "./resend-code";

/**
 * Every place that asks for an emailed code. `fields` sit between the boxes and the button, and are sent along with the code.
 * `onRequestChange` stores the request, because a new code or a limit has to survive a reload.
 */
export function CodeForm({ url, resend, request, submitLabel, submitWhenFull, fields, children, onRequestChange, onConfirmed }: {
  url: string; resend: { url: string; body: object }; request: CodeRequest; submitLabel: string; submitWhenFull?: boolean;
  fields?: ReactNode; children?: ReactNode; onRequestChange: (request: CodeRequest) => void; onConfirmed: () => void;
}) {
  const { send, sending, refusal, clearFailure } = useJsonAction();
  const [confirmed, setConfirmed] = useState(false);
  const { token, lock } = request;
  const lockKey = `${token} ${lock?.until}`;

  const startLock = useEffectEvent((message: string, seconds: number) => onRequestChange({ ...request, lock: newLock(message, seconds) }));
  useEffect(() => { if (refusal?.retryAfter) startLock(refusal.message, refusal.retryAfter); }, [refusal]);

  return (
    <form className="operation-editor" onSubmit={async (event) => {
      event.preventDefault();
      const answer = Object.fromEntries(new FormData(event.currentTarget));
      if (await send(url, { ...answer, token })) setConfirmed(true);
    }}>
      <CodeField key={lockKey} refusal={refusal?.retryAfter ? "" : refusal?.message ?? ""} lock={lock} confirmed={confirmed} readOnly={sending}
        submitWhenFull={submitWhenFull} onEdit={clearFailure} onConfirmed={onConfirmed} />
      {fields}
      <CountdownButton key={`submit ${lockKey}`} sending={sending} busyLabel="Memeriksa…" disabled={confirmed} lockedUntil={lock?.until}>{submitLabel}</CountdownButton>
      <ResendCode key={`resend ${lockKey}`} {...resend} request={request} onRenewed={onRequestChange} />
      {children}
    </form>
  );
}
