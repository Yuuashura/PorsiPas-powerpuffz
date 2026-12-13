import { Link, useLocation } from "react-router-dom";
import { ProductPhoto } from "../../components/product-photo";
import { useJsonAction } from "../../lib/use-json-action";

export function AccessPage({ onSignedIn }: { onSignedIn: (creating: boolean) => void }) {
  const creating = useLocation().pathname === "/siapkan";
  const { send, sending, error } = useJsonAction();

  async function enter(action: "login" | "register" | "demo", fields: object) {
    if (await send<{ signedIn: true }>(`/api/session/${action}`, fields)) onSignedIn(action === "register");
  }

  return (
    <main className="access-layout">
      <div className="access-main">
        <Link className="brand" to="/masuk"><span className="brand-mark" aria-hidden="true" />PorsiPas</Link>
        <div className="access-form">
          <h1>{creating ? "Siapkan bakery" : "Masuk ke PorsiPas"}</h1>
          <p className="muted">{creating ? "Buat ruang kerja untuk mengatur produk, persediaan, dan produksi." : "Buka ruang kerja bakery dan lihat rencana panggangan hari ini."}</p>
          <form className="operation-editor" onSubmit={(event) => {
            event.preventDefault();
            const fields = Object.fromEntries(new FormData(event.currentTarget));
            void enter(creating ? "register" : "login", fields);
          }}>
            {creating && <label className="stacked-field">Nama bakery<input required name="name" maxLength={100} autoComplete="organization" /></label>}
            <label className="stacked-field">Email bakery<input required name="email" type="email" autoComplete="username" maxLength={254} /></label>
            <label className="stacked-field">Kata sandi
              <input required name="password" type="password" minLength={creating ? 8 : undefined} maxLength={128}
                autoComplete={creating ? "new-password" : "current-password"} />
            </label>
            {error && <p className="notice notice--error" role="alert">{error}</p>}
            <button className="button button--primary" type="submit" disabled={sending}>
              {sending ? "Memproses…" : creating ? "Buat ruang kerja" : "Masuk"}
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
        <h2>Rencana produksi untuk dapur unyil</h2>
        <p>Lihat roti yang akan dibuat dan catat hasilnya sampai penutupan.</p>
      </aside>
    </main>
  );
}
