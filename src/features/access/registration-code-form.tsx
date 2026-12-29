import type { ReactNode } from "react";
import { useToast } from "../../components/action-toast";
import { CodeForm } from "./code-form";
import type { CodeRequest } from "./code-request";

/** Proves the address with the emailed code, opens the account and signs it in. */
export function RegistrationCodeForm({ request, submitLabel, onRequestChange, onSignedIn, children }: {
  request: CodeRequest; submitLabel: string; onRequestChange: (request: CodeRequest) => void; onSignedIn: () => void; children?: ReactNode;
}) {
  const showToast = useToast();
  return (
    <CodeForm url="/api/registration/confirm" resend={{ url: "/api/registration/resend", body: { token: request.token } }}
      request={request} submitLabel={submitLabel} submitWhenFull onRequestChange={onRequestChange}
      onConfirmed={() => {
        showToast("success", "Akun siap dipakai. Mulai dari pengaturan toko di dasbor.");
        onSignedIn();
      }}>
      {children}
    </CodeForm>
  );
}
