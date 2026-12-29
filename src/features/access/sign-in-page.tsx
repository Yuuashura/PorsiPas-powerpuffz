import { Link } from "react-router-dom";
import { useToast } from "../../components/action-toast";
import { TextField } from "../../components/form-field";
import { useJsonAction } from "../../lib/use-json-action";
import { AccessLayout } from "./access-layout";
import { PasswordField } from "./password-field";

export function SignInPage({ onSignedIn }: { onSignedIn: () => void }) {
  const { send, sending } = useJsonAction();
  const showToast = useToast();
  return (
    <AccessLayout title="Masuk" intro="Buka ruang kerja bakery dan lihat rencana hari ini."
      help={<>
        <p>Belum punya akun? <Link to="/daftar">Daftarkan bakery</Link></p>
        <p>Tidak ingat kata sandi? <Link to="/lupa-kata-sandi">Buat kata sandi baru</Link></p>
      </>}>
      <form className="operation-editor" onSubmit={async (event) => {
        event.preventDefault();
        const fields = Object.fromEntries(new FormData(event.currentTarget));
        if (!await send("/api/session/login", fields)) return;
        showToast("success", "Kamu sudah masuk ke PorsiPas.");
        onSignedIn();
      }}>
        <TextField label="Email atau username" name="identifier" required rule={(value) => value.trim() ? "" : "Email atau username wajib diisi."}
          maxLength={254} autoComplete="username" autoCapitalize="none" spellCheck={false} />
        <PasswordField label="Kata sandi" />
        <button className="button button--primary" type="submit" disabled={sending}>{sending ? "Memproses…" : "Masuk"}</button>
      </form>
    </AccessLayout>
  );
}
