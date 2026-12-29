import { Link, Navigate, useLocation, useNavigate } from "react-router-dom";
import { emailProblem } from "../../../shared/field-rules";
import { useToast } from "../../components/action-toast";
import { TextField } from "../../components/form-field";
import { useJsonAction } from "../../lib/use-json-action";
import { AccessLayout } from "./access-layout";
import { CodeForm } from "./code-form";
import { newCodeRequest, readCodeRequest } from "./code-request";
import { PasswordField } from "./password-field";

const codePath = "/lupa-kata-sandi/kode";

export function ForgotPasswordPage() {
  const { send, sending } = useJsonAction();
  const navigate = useNavigate();
  return (
    <AccessLayout title="Buat kata sandi baru" intro="Tulis email akunmu. Kami kirim kode untuk mengganti kata sandinya."
      help={<p>Sudah ingat? <Link to="/masuk">Kembali ke halaman Masuk</Link></p>}>
      <form className="operation-editor" onSubmit={async (event) => {
        event.preventDefault();
        const email = String(new FormData(event.currentTarget).get("email")).trim();
        const issued = await send<{ token: string }>("/api/password-reset", { email });
        if (issued) navigate(codePath, { state: newCodeRequest(issued.token, email) });
      }}>
        <TextField label="Email" name="email" type="email" required rule={emailProblem} maxLength={254} autoComplete="email" />
        <button className="button button--primary" type="submit" disabled={sending}>{sending ? "Mengirim kode…" : "Kirim kode ke email"}</button>
      </form>
    </AccessLayout>
  );
}

export function PasswordResetPage() {
  const showToast = useToast();
  const navigate = useNavigate();
  const request = readCodeRequest(useLocation().state);
  if (!request) return <Navigate to="/lupa-kata-sandi" replace />;
  const { email } = request;
  return (
    <AccessLayout title="Ganti kata sandi" intro={<>Jika <strong>{email}</strong> punya akun, kodenya sudah dikirim ke sana.</>}
      help={<p>Emailnya salah? <Link to="/lupa-kata-sandi">Tulis ulang email</Link></p>}>
      <CodeForm url="/api/password-reset/confirm" resend={{ url: "/api/password-reset", body: { email } }} request={request}
        submitLabel="Simpan kata sandi" fields={<PasswordField label="Kata sandi baru" isNew />}
        onRequestChange={(changed) => navigate(codePath, { replace: true, state: changed })}
        onConfirmed={() => {
          showToast("success", "Kata sandi diganti. Masuk dengan kata sandi yang baru.");
          navigate("/masuk", { replace: true });
        }} />
    </AccessLayout>
  );
}
