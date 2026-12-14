import { useState } from "react";
import { Link } from "react-router-dom";
import { bakeryTimezones, type BakeryProfile, type Workspace } from "../../../shared/workspace";
import { PageHeading } from "../../components/page-heading";
import { PageState } from "../../components/page-state";
import { useApiData } from "../../lib/api";
import { useJsonAction } from "../../lib/use-json-action";

function ProfileForm({ profile, onSaved }: { profile: BakeryProfile; onSaved: () => void }) {
  const { send, sending, error } = useJsonAction();
  const [message, setMessage] = useState("");
  return (
    <form className="panel operation-editor" onSubmit={async (event) => {
      event.preventDefault();
      const fields = new FormData(event.currentTarget);
      if (await send<BakeryProfile>("/api/profile", {
        name: fields.get("name"),
        timezone: fields.get("timezone"), openingTime: fields.get("opening"), closingTime: fields.get("closing"),
      }, "PUT")) {
        setMessage("Profil bakery tersimpan.");
        onSaved();
      }
    }}>
      <h2>Informasi bakery</h2>
      <label className="stacked-field">Nama bakery<input name="name" required maxLength={100} defaultValue={profile.name} /></label>
      <label className="stacked-field">Zona waktu operasional
        <select name="timezone" defaultValue={profile.timezone}>
          {bakeryTimezones.map(({ id, label }) => <option key={id} value={id}>{label}</option>)}
        </select>
      </label>
      <div className="stage-counts">
        <label className="stacked-field">Jam buka<input name="opening" type="time" required defaultValue={profile.openingTime} /></label>
        <label className="stacked-field">Jam tutup<input name="closing" type="time" required defaultValue={profile.closingTime} /></label>
      </div>
      {error && <p className="notice notice--error" role="alert">{error}</p>}
      {message && !error && <p className="notice notice--success" role="status">{message}</p>}
      <button className="button button--primary" type="submit" disabled={sending}>Simpan profil</button>
    </form>
  );
}

export function ProfilePage({ workspace, onChanged, onLogout }: {
  workspace: Workspace; onChanged: () => void; onLogout: () => void;
}) {
  const { data: profile, error, reload } = useApiData<BakeryProfile>("/api/profile");
  const logout = useJsonAction();
  return (
    <>
      <PageHeading title="Profil bakery" description="Atur identitas toko dan jam operasional." />
      {error || !profile ? <PageState error={error} retry={reload} /> : (
        <div className="two-column-layout">
          <ProfileForm profile={profile} onSaved={onChanged} />
          <section className="panel operation-editor">
            <h2>Ruang kerja</h2>
            <p>{workspace.email ?? "Ruang kerja demo"}</p>
            <h3>Langkah penyiapan</h3>
            <Link className="button button--outline" to="/produk">Atur produk</Link>
            <Link className="button button--outline" to="/persediaan">Cek persediaan bahan</Link>
            <Link className="button button--outline" to="/produksi">Buka produksi</Link>
            {logout.error && <p className="notice notice--error" role="alert">{logout.error}</p>}
            <button className="button button--outline" type="button" disabled={logout.sending} onClick={async () => {
              if (await logout.send<{ signedIn: false }>("/api/session/logout")) onLogout();
            }}>Keluar</button>
          </section>
        </div>
      )}
    </>
  );
}
