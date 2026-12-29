import { FormDialog } from "../../components/form-dialog";
import type { CodeRequest } from "./code-request";
import { RegistrationCodeForm } from "./registration-code-form";

/** Opens over the sign-in form when the password is right but the address was never proven. */
export function VerificationDialog({ request, onRequestChange, onSignedIn, onClose }: {
  request: CodeRequest; onRequestChange: (request: CodeRequest) => void; onSignedIn: () => void; onClose: () => void;
}) {
  return (
    <FormDialog title="Akun belum diverifikasi" onClose={onClose}
      intro={<>Masukkan kode OTP yang baru kami kirim ke <strong>{request.email}</strong> untuk mulai memakai akun ini.</>}>
      <RegistrationCodeForm request={request} submitLabel="Verifikasi akun" onRequestChange={onRequestChange} onSignedIn={onSignedIn}>
        <button className="button button--outline" type="button" onClick={onClose}>Nanti saja</button>
      </RegistrationCodeForm>
    </FormDialog>
  );
}
