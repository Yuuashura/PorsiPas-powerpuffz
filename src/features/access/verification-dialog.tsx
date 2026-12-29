import { useId, useLayoutEffect, useRef } from "react";
import { ToastViewport } from "../../components/action-toast";
import type { CodeRequest } from "./code-request";
import { RegistrationCodeForm } from "./registration-code-form";

/** Opens over the sign-in form when the password is right but the address was never proven. */
export function VerificationDialog({ request, onRequestChange, onSignedIn, onClose }: {
  request: CodeRequest; onRequestChange: (request: CodeRequest) => void; onSignedIn: () => void; onClose: () => void;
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
      <h2 id={titleId}>Akun belum diverifikasi</h2>
      <p id={introId}>Masukkan kode OTP yang baru kami kirim ke <strong>{request.email}</strong> untuk mulai memakai akun ini.</p>
      <RegistrationCodeForm request={request} submitLabel="Verifikasi akun" onRequestChange={onRequestChange} onSignedIn={onSignedIn}>
        <button className="button button--outline" type="button" onClick={onClose}>Nanti saja</button>
      </RegistrationCodeForm>
      <ToastViewport />
    </dialog>
  );
}
