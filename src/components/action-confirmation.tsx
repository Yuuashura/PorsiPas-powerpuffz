import { createContext, useContext, useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { useLocation } from "react-router-dom";

type Confirmation = { title: string; description: string; confirmLabel: string; destructive?: boolean };
type ConfirmAction = (confirmation: Confirmation) => Promise<boolean>;
const ConfirmationContext = createContext<ConfirmAction | null>(null);

export function useConfirmAction() {
  const confirm = useContext(ConfirmationContext);
  if (!confirm) throw new Error("Dialog konfirmasi harus berada di ruang kerja.");
  return confirm;
}

export function ActionConfirmationProvider({ children }: { children: ReactNode }) {
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const pending = useRef<((accepted: boolean) => void) | null>(null);
  const { key: locationKey } = useLocation();
  const labelId = useId();
  const descriptionId = useId();

  function confirm(options: Confirmation) {
    if (pending.current) return Promise.resolve(false);
    return new Promise<boolean>((resolve) => {
      pending.current = resolve;
      setConfirmation(options);
    });
  }

  useLayoutEffect(() => {
    if (!confirmation || !dialog.current) return;
    dialog.current.returnValue = "";
    dialog.current.showModal();
  }, [confirmation]);

  useLayoutEffect(() => {
    dialog.current?.close("cancel");
  }, [locationKey]);

  useEffect(() => () => {
    pending.current?.(false);
    pending.current = null;
  }, []);

  return (
    <ConfirmationContext.Provider value={confirm}>
      {children}
      <dialog ref={dialog} className="action-dialog panel" aria-labelledby={labelId} aria-describedby={descriptionId}
        onClose={(event) => {
          pending.current?.(event.currentTarget.returnValue === "confirm");
          pending.current = null;
          setConfirmation(null);
        }}>
        {confirmation && <>
          <h2 id={labelId}>{confirmation.title}</h2>
          <p id={descriptionId}>{confirmation.description}</p>
          <form method="dialog" className="action-dialog__buttons">
            <button className="button button--outline" type="submit" value="cancel">Batal</button>
            <button className={`button ${confirmation.destructive ? "button--danger" : "button--primary"}`}
              type="submit" value="confirm">{confirmation.confirmLabel}</button>
          </form>
        </>}
      </dialog>
    </ConfirmationContext.Provider>
  );
}
