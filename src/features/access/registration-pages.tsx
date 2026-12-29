import { Link, Navigate, useLocation, useNavigate } from "react-router-dom";
import { USERNAME_MAX_LENGTH } from "../../../shared/accounts";
import { emailProblem, usernameProblem } from "../../../shared/field-rules";
import { useToast } from "../../components/action-toast";
import { TextField } from "../../components/form-field";
import { useJsonAction } from "../../lib/use-json-action";
import { AccessLayout } from "./access-layout";
import { CodeField, ResendCode } from "./code-fields";
import { readCodeRequest, type CodeRequest } from "./code-request";
import { PasswordField } from "./password-field";

const codePath = "/daftar/kode";

export function RegistrationPage() {
  const { send, sending } = useJsonAction();
  const navigate = useNavigate();
  return (
    <AccessLayout title="Daftarkan bakery" intro="Kami kirim kode ke emailmu untuk memastikan alamatnya benar."
      help={<p>Sudah punya akun? <Link to="/masuk">Masuk</Link></p>}>
      <form className="operation-editor" onSubmit={async (event) => {
        event.preventDefault();
        const fields = Object.fromEntries(new FormData(event.currentTarget));
        const issued = await send<{ token: string }>("/api/registration", fields);
        if (issued) navigate(codePath, { state: { token: issued.token, email: String(fields.email).trim() } satisfies CodeRequest });
      }}>
        <TextField label="Email" name="email" type="email" required rule={emailProblem} maxLength={254} autoComplete="email" />
        <TextField label="Username" name="username" required rule={usernameProblem} maxLength={USERNAME_MAX_LENGTH}
          autoComplete="username" autoCapitalize="none" spellCheck={false}
          hint="Bisa dipakai untuk masuk dan menjadi nama awal toko. Nama toko bisa diganti nanti di Pengaturan." />
        <PasswordField label="Kata sandi" isNew />
        <button className="button button--primary" type="submit" disabled={sending}>{sending ? "Mengirim kode…" : "Kirim kode ke email"}</button>
      </form>
    </AccessLayout>
  );
}

export function RegistrationCodePage({ onSignedIn }: { onSignedIn: () => void }) {
  const { send, sending } = useJsonAction();
  const showToast = useToast();
  const navigate = useNavigate();
  const request = readCodeRequest(useLocation().state);
  if (!request) return <Navigate to="/daftar" replace />;
  const { token, email } = request;
  return (
    <AccessLayout title="Cek emailmu" intro={<>Kode pendaftaran dikirim ke <strong>{email}</strong>.</>}
      help={<>
        <p>Emailnya salah? <Link to="/daftar">Isi ulang pendaftaran</Link></p>
        <p>Jika email ini sudah punya akun, isinya pemberitahuan, bukan kode. <Link to="/masuk">Masuk</Link></p>
      </>}>
      <form className="operation-editor" onSubmit={async (event) => {
        event.preventDefault();
        const code = new FormData(event.currentTarget).get("code");
        if (!await send("/api/registration/confirm", { token, code })) return;
        showToast("success", "Akun siap dipakai. Mulai dari pengaturan toko di dasbor.");
        onSignedIn();
      }}>
        <CodeField />
        <button className="button button--primary" type="submit" disabled={sending}>{sending ? "Memeriksa…" : "Selesaikan pendaftaran"}</button>
        <ResendCode url="/api/registration/resend" body={{ token }}
          onSent={(newToken) => navigate(codePath, { replace: true, state: { token: newToken, email } satisfies CodeRequest })} />
      </form>
    </AccessLayout>
  );
}
