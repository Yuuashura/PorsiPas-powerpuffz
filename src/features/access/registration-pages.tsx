import { Link, Navigate, useLocation, useNavigate } from "react-router-dom";
import { USERNAME_MAX_LENGTH } from "../../../shared/accounts";
import { emailProblem, usernameProblem } from "../../../shared/field-rules";
import { TextField } from "../../components/form-field";
import { useJsonAction } from "../../lib/use-json-action";
import { AccessLayout } from "./access-layout";
import { newCodeRequest, readCodeRequest } from "./code-request";
import { PasswordField } from "./password-field";
import { RegistrationCodeForm } from "./registration-code-form";

const codePath = "/daftar/kode";

export function RegistrationPage() {
  const { send, sending, refusalOf, clearFailure } = useJsonAction();
  const navigate = useNavigate();
  return (
    <AccessLayout title="Daftarkan bakery" intro="Kami kirim kode ke emailmu untuk memastikan alamatnya benar."
      help={<p>Sudah punya akun? <Link to="/masuk">Masuk</Link></p>}>
      <form className="operation-editor" onInput={clearFailure} onSubmit={async (event) => {
        event.preventDefault();
        const fields = Object.fromEntries(new FormData(event.currentTarget));
        const issued = await send<{ token: string }>("/api/registration", fields);
        if (issued) navigate(codePath, { state: newCodeRequest(issued.token, String(fields.email).trim()) });
      }}>
        <TextField label="Email" name="email" type="email" required rule={emailProblem} maxLength={254} autoComplete="email" />
        <TextField label="Username" name="username" required rule={usernameProblem} refusal={refusalOf("username")} maxLength={USERNAME_MAX_LENGTH}
          autoComplete="username" autoCapitalize="none" spellCheck={false}
          hint="Bisa dipakai untuk masuk dan menjadi nama awal toko. Nama toko bisa diganti nanti di Pengaturan." />
        <PasswordField label="Kata sandi" isNew />
        <button className="button button--primary" type="submit" disabled={sending}>{sending ? "Mengirim kode…" : "Kirim kode ke email"}</button>
      </form>
    </AccessLayout>
  );
}

export function RegistrationCodePage({ onSignedIn }: { onSignedIn: () => void }) {
  const navigate = useNavigate();
  const request = readCodeRequest(useLocation().state);
  if (!request) return <Navigate to="/daftar" replace />;
  return (
    <AccessLayout title="Cek emailmu" intro={<>Kode pendaftaran dikirim ke <strong>{request.email}</strong>.</>}
      help={<>
        <p>Emailnya salah? <Link to="/daftar">Isi ulang pendaftaran</Link></p>
        <p>Jika email ini sudah punya akun, isinya pemberitahuan, bukan kode. <Link to="/masuk">Masuk</Link></p>
      </>}>
      <RegistrationCodeForm request={request} submitLabel="Selesaikan pendaftaran" onSignedIn={onSignedIn}
        onRequestChange={(changed) => navigate(codePath, { replace: true, state: changed })} />
    </AccessLayout>
  );
}
