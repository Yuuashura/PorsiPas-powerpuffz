import { useState } from "react";
import { Link } from "react-router-dom";
import { bakeryTimezones, type BakeryProfile, type Workspace } from "../../../shared/workspace";
import { useConfirmAction } from "../../components/action-confirmation";
import { LogoutButton } from "../../components/logout-button";
import { PageHeading } from "../../components/page-heading";
import { PageState } from "../../components/page-state";
import { QuantityField } from "../../components/quantity-field";
import { useApiData } from "../../lib/api";
import { useJsonAction } from "../../lib/use-json-action";

function ProfileForm({ profile, onSaved, planning }: { profile: BakeryProfile; onSaved: () => void; planning: boolean }) {
  const confirm = useConfirmAction();
  const { send, sending, error } = useJsonAction();
  const [message, setMessage] = useState("");
  return (
    <form className="panel operation-editor" onSubmit={async (event) => {
      event.preventDefault();
      const fields = new FormData(event.currentTarget);
      if (!await confirm({
        title: "Simpan perubahan profil bakery?",
        description: "Perubahan akan berlaku untuk ruang kerja bakery ini.",
        confirmLabel: "Simpan perubahan",
      })) return;
      setMessage("");
      if (await send<BakeryProfile>("/api/profile", {
        name: fields.get("name"),
        timezone: fields.get("timezone"), openingTime: fields.get("opening"), closingTime: fields.get("closing"),
        trayCapacity: planning ? Number(fields.get("capacity")) : null,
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
      {planning && <>
        <QuantityField label="Kapasitas oven per hari (loyang)" name="capacity" min={1} max={10_000}
          defaultValue={profile.trayCapacity ?? undefined} aria-describedby="oven-capacity-help" />
        <p id="oven-capacity-help" className="muted">Total loyang yang bisa dipanggang untuk semua produk dalam sehari.
          Jika oven memuat 4 loyang dan dipakai 3 kali, isi 12.</p>
      </>}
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
  const planning = workspace.operationMode === "planning";
  return (
    <>
      <PageHeading title="Profil bakery" description="Atur identitas toko dan jam operasional." />
      {error || !profile ? <PageState error={error} retry={reload} /> : (
        <div className="two-column-layout">
          <ProfileForm profile={profile} onSaved={onChanged} planning={planning} />
          <section className="panel operation-editor">
            <h2>Ruang kerja</h2>
            <p>{workspace.email ?? "Ruang kerja demo"}</p>
            <h3>Langkah penyiapan</h3>
            <Link className="button button--outline" to="/produk">Atur produk</Link>
            <Link className="button button--outline" to="/persediaan">Cek persediaan bahan</Link>
            <Link className="button button--outline" to={planning ? "/stok-pagi" : "/produksi"}>
              {planning ? "Periksa stok pagi" : "Buka produksi"}
            </Link>
            <LogoutButton onLogout={onLogout} />
          </section>
        </div>
      )}
    </>
  );
}
