import { useState } from "react";
import { Link } from "react-router-dom";
import { bakeryTimezones, type BakeryProfile, type Workspace } from "../../../shared/workspace";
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
      const capacity = fields.get("capacity");
      if (await send<BakeryProfile>("/api/profile", {
        name: fields.get("name"), trayCapacity: capacity === "" ? null : Number(capacity),
        timezone: fields.get("timezone"), openingTime: fields.get("opening"), closingTime: fields.get("closing"),
      }, "PUT")) {
        setMessage("Profil bakery tersimpan.");
        onSaved();
      }
    }}>
      <h2>Informasi bakery</h2>
      <label className="stacked-field">Nama bakery<input name="name" required maxLength={100} defaultValue={profile.name} /></label>
      <label className="stacked-field">Kapasitas oven per hari (loyang)
        <input name="capacity" min={1} max={10000} step={1} type="number" defaultValue={profile.trayCapacity ?? ""} />
      </label>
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
  const { data, error, reload } = useApiData<BakeryProfile>("/api/profile");
  const logout = useJsonAction();
  return (
    <>
      <header className="page-heading"><div><h1>Profil bakery</h1><p>Atur identitas toko, kapasitas produksi, dan jam operasional.</p></div></header>
      {error || !data ? <PageState error={error} retry={reload} /> : (
        <div className="sales-layout">
          <ProfileForm profile={data} onSaved={onChanged} />
          <section className="panel operation-editor">
            <h2>Ruang kerja</h2>
            <p>{workspace.email ?? "Ruang kerja demo"}</p>
            <h3>Langkah penyiapan</h3>
            <Link className="button button--outline" to="/produk">Atur produk dan resep</Link>
            <Link className="button button--outline" to="/persediaan">Cek persediaan bahan</Link>
            <Link className="button button--outline" to="/stok-pagi">Konfirmasi stok pagi</Link>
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
