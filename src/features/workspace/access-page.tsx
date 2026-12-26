import { Link, useLocation, useNavigate } from "react-router-dom";
import { ProductPhoto } from "../../components/product-photo";
import { RouteSuccess } from "../../components/route-success";
import { useJsonAction } from "../../lib/use-json-action";

export function AccessPage({ onSignedIn }: { onSignedIn: () => void }) {
  const location = useLocation();
  const navigate = useNavigate();
  const creating = location.pathname === "/siapkan";
  const registeredEmail = typeof location.state?.registeredEmail === "string" ? location.state.registeredEmail : "";
  const { send, sending, error } = useJsonAction();

  async function enter(action: "login" | "register" | "demo", fields: object) {
    if (action === "register") {
      const account = await send<{ email: string }>("/api/session/register", fields);
      if (account) navigate("/masuk", { replace: true, state: { registeredEmail: account.email } });
      return;
    }
    if (await send<{ signedIn: true }>(`/api/session/${action}`, fields)) onSignedIn();
  }

  return (
    <main className="access-layout planning-theme">
      <div className="access-main">
        <Link className="brand" to="/masuk"><span className="brand-mark" aria-hidden="true" />PorsiPas</Link>
        <div className="access-form">
          <h1>{creating ? "Siapkan bakery" : "Masuk ke PorsiPas"}</h1>
          <p className="muted">{creating ? "Buat ruang kerja untuk mengatur produk, persediaan, dan produksi." : "Buka ruang kerja bakery dan lihat rencana hari ini."}</p>
          <RouteSuccess />
          {!creating && registeredEmail && <p className="notice notice--success" role="status">
            Akun bakery berhasil dibuat. Silakan masuk dengan email dan kata sandimu.
          </p>}
          <form className="operation-editor" onSubmit={(event) => {
            event.preventDefault();
            const fields = Object.fromEntries(new FormData(event.currentTarget));
            void enter(creating ? "register" : "login", fields);
          }}>
            {creating && <label className="stacked-field">Nama bakery<input required name="name" maxLength={100} autoComplete="organization" /></label>}
            <label className="stacked-field">Email bakery<input required name="email" type="email" autoComplete="username"
              maxLength={254} defaultValue={creating ? "" : registeredEmail} /></label>
            <label className="stacked-field">Kata sandi
              <input required name="password" type="password" minLength={creating ? 8 : undefined} maxLength={128}
                autoComplete={creating ? "new-password" : "current-password"} />
            </label>
            {error && <p className="notice notice--error" role="alert">{error}</p>}
            <button className="button button--primary" type="submit" disabled={sending}>
              {sending ? "Memproses…" : creating ? "Daftar dan lanjut ke login" : "Masuk"}
            </button>
          </form>
          <div className="access-links">
            <Link className="button button--outline" to={creating ? "/masuk" : "/siapkan"}>{creating ? "Kembali ke masuk" : "Siapkan bakery"}</Link>
            {!creating && <button className="button button--outline" type="button" disabled={sending}
              onClick={() => void enter("demo", {})}>Buka demo</button>}
          </div>
        </div>
      </div>
      <aside className="access-photo">
        <ProductPhoto product={{ name: "Unyil Keju", code: "UNY-KJU", kind: "Manis", variety: "Topping keju", photoIndex: 1 }} />
        <h2>Rencana produksi untuk dapur UMKM</h2>
        <p>Perkirakan permintaan, siapkan bahan, dan manfaatkan sisa roti.</p>
      </aside>
    </main>
  );
}
