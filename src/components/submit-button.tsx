import type { ReactNode } from "react";

/**
 * The main button of a form. While the request is on its way it says so and refuses a second press.
 * It is not disabled then, because the browser would take the focus away from someone who works with the keyboard.
 */
export function SubmitButton({ sending, disabled, busyLabel = "Menyimpan…", children }: {
  sending: boolean; disabled?: boolean; busyLabel?: string; children: ReactNode;
}) {
  return (
    <button className="button button--primary" type="submit" disabled={disabled} aria-disabled={sending || undefined}
      onClick={(event) => { if (sending) event.preventDefault(); }}>
      {sending ? busyLabel : children}
    </button>
  );
}

/** The same for a button that sends on its own, outside a form. */
export function SendButton({ sending, busyLabel, onSend, className = "button button--outline", children }: {
  sending: boolean; busyLabel: string; onSend: () => void; className?: string; children: ReactNode;
}) {
  return (
    <button className={className} type="button" aria-disabled={sending || undefined} onClick={() => { if (!sending) onSend(); }}>
      {sending ? busyLabel : children}
    </button>
  );
}
