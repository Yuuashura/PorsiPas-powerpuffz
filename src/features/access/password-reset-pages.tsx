import { Link, Navigate, useLocation, useNavigate } from "react-router-dom";
import { emailProblem } from "../../../shared/field-rules";
import { useToast } from "../../components/action-toast";
import { TextField } from "../../components/form-field";
import { useJsonAction } from "../../lib/use-json-action";
import { AccessLayout } from "./access-layout";
import { CodeField, ResendCode } from "./code-fields";
import { readCodeRequest, type CodeRequest } from "./code-request";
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
        if (issued) navigate(codePath, { state: { token: issued.token, email } satisfies CodeRequest });
      }}>
        <TextField label="Email" name="email" type="email" required rule={emailProblem} maxLength={254} autoComplete="email" />
        <button className="button button--primary" type="submit" disabled={sending}>{sending ? "Mengirim kode…" : "Kirim kode ke email"}</button>
      </form>
    </AccessLayout>
  );
}

export function PasswordResetPage() {
  const { send, sending } = useJsonAction();
  const showToast = useToast();
  const navigate = useNavigate();
  const request = readCodeRequest(useLocation().state);
  if (!request) return <Navigate to="/lupa-kata-sandi" replace />;
  const { token, email } = request;
  return (
    <AccessLayout title="Ganti kata sandi" intro={<>Jika <strong>{email}</strong> punya akun, kodenya sudah dikirim ke sana.</>}
      help={<p>Emailnya salah? <Link to="/lupa-kata-sandi">Tulis ulang email</Link></p>}>
      <form className="operation-editor" onSubmit={async (event) => {
        event.preventDefault();
        const fields = Object.fromEntries(new FormData(event.currentTarget));
        if (!await send("/api/password-reset/confirm", { ...fields, token })) return;
        showToast("success", "Kata sandi diganti. Masuk dengan kata sandi yang baru.");
        navigate("/masuk", { replace: true });
      }}>
        <CodeField />
        <PasswordField label="Kata sandi baru" isNew />
        <button className="button button--primary" type="submit" disabled={sending}>{sending ? "Menyimpan…" : "Simpan kata sandi"}</button>
        <ResendCode url="/api/password-reset" body={{ email }}
          onSent={(newToken) => navigate(codePath, { replace: true, state: { token: newToken, email } satisfies CodeRequest })} />
      </form>
    </AccessLayout>
  );
}
