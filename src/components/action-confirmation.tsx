import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { useLocation } from "react-router-dom";
import { FormDialog } from "./form-dialog";

type Confirmation = { title: string; description: string; confirmLabel: string; destructive?: boolean };
type ConfirmAction = (confirmation: Confirmation) => Promise<boolean>;
const ConfirmationContext = createContext<ConfirmAction | null>(null);

export function useConfirmAction() {
  const confirm = useContext(ConfirmationContext);
  if (!confirm) throw new Error("Dialog konfirmasi harus berada di ruang kerja.");
  return confirm;
}

/** Lets any form in the workspace ask before it changes something. The answer is true only when the confirm button was pressed. */
export function ActionConfirmationProvider({ children }: { children: ReactNode }) {
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null);
  const pending = useRef<((accepted: boolean) => void) | null>(null);
  const { key: locationKey } = useLocation();

  const answer = useCallback((accepted: boolean) => {
    pending.current?.(accepted);
    pending.current = null;
    setConfirmation(null);
  }, []);

  const confirm = useCallback((question: Confirmation) => {
    if (pending.current) return Promise.resolve(false);
    setConfirmation(question);
    return new Promise<boolean>((resolve) => { pending.current = resolve; });
  }, []);

  // Leaving the page counts as no, so a question never outlives the form that asked it.
  useEffect(() => () => answer(false), [answer, locationKey]);

  return (
    <ConfirmationContext value={confirm}>
      {children}
      {confirmation && (
        <FormDialog title={confirmation.title} intro={confirmation.description} onClose={() => answer(false)}>
          <div className="action-dialog__buttons">
            <button className="button button--outline" type="button" onClick={() => answer(false)}>Batal</button>
            <button className={`button ${confirmation.destructive ? "button--danger" : "button--primary"}`} type="button"
              onClick={() => answer(true)}>{confirmation.confirmLabel}</button>
          </div>
        </FormDialog>
      )}
    </ConfirmationContext>
  );
}
