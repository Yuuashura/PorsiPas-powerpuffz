import { useEffect } from "react";
import { Link } from "react-router-dom";
import { PASSWORD_MAX_LENGTH } from "../../../shared/accounts";
import { emailProblem } from "../../../shared/field-rules";
import { BreadTray } from "../../components/bread-tray";
import { TextField } from "../../components/form-field";
import { ToastViewport, useToast } from "../../components/action-toast";
import { useJsonAction } from "../../lib/use-json-action";

export function AccessPage({ onSignedIn }: { onSignedIn: () => void }) {
  const { send, sending } = useJsonAction();
  const showToast = useToast();
  useEffect(() => { document.title = "Masuk · PorsiPas"; }, []);

  return (
    <main className="access-layout planning-theme">
      <div className="access-main">
        <Link className="brand" to="/" aria-label="PorsiPas, beranda"><span className="brand-mark" aria-hidden="true" />PorsiPas</Link>
        <div className="access-form">
          <h1>Masuk ke PorsiPas</h1>
          <p className="muted">Buka ruang kerja bakery dan lihat rencana hari ini.</p>
          <form className="operation-editor" onSubmit={async (event) => {
            event.preventDefault();
            const fields = Object.fromEntries(new FormData(event.currentTarget));
            if (!await send<{ signedIn: true }>("/api/session/login", fields)) return;
            showToast("success", "Kamu sudah masuk ke PorsiPas.");
            onSignedIn();
          }}>
            <TextField label="Email" name="email" type="email" required rule={emailProblem} maxLength={254} autoComplete="username" />
            <TextField label="Kata sandi" name="password" type="password" required rule={(value) => value ? "" : "Kata sandi wajib diisi."}
              maxLength={PASSWORD_MAX_LENGTH} autoComplete="current-password" />
            <button className="button button--primary" type="submit" disabled={sending}>{sending ? "Memproses…" : "Masuk"}</button>
          </form>
          <p className="access-help">Belum punya akun atau lupa kata sandi? <Link to="/#kontak">Hubungi admin</Link></p>
        </div>
      </div>
      <aside className="access-photo on-dark">
        <BreadTray />
        <h2>Rencana produksi untuk dapur UMKM</h2>
        <p>Perkirakan permintaan, siapkan bahan, dan manfaatkan sisa roti.</p>
      </aside>
      <ToastViewport />
    </main>
  );
}
