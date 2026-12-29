import { useId, useLayoutEffect, useRef, type ReactNode } from "react";
import { ToastAnnouncements, ToastViewport } from "./action-toast";

/** Shows a form over the page. Closing it gives the focus back to the button that opened it. */
export function FormDialog({ title, intro, onClose, children }: {
  title: string; intro: ReactNode; onClose: () => void; children: ReactNode;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const introId = useId();
  useLayoutEffect(() => {
    const element = dialog.current;
    element?.showModal();
    return () => element?.close();
  }, []);

  return (
    <dialog ref={dialog} className="action-dialog panel" aria-labelledby={titleId} aria-describedby={introId}
      onCancel={(event) => { event.preventDefault(); onClose(); }}>
      <h2 id={titleId}>{title}</h2>
      <p id={introId}>{intro}</p>
      {children}
      <ToastAnnouncements />
      <ToastViewport />
    </dialog>
  );
}
