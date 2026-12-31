import { useState } from "react";
import { Link } from "react-router-dom";
import { bakeryNameProblem, openingHoursProblem } from "../../../shared/field-rules";
import { bakeryTimezones, MAX_DAILY_TRAYS, type BakeryProfile, type Workspace } from "../../../shared/workspace";
import { useConfirmAction } from "../../components/action-confirmation";
import { useToast } from "../../components/action-toast";
import { SelectField, TextField } from "../../components/form-field";
import { LogoutButton } from "../../components/logout-button";
import { PageHeading } from "../../components/page-heading";
import { PageState } from "../../components/page-state";
import { QuantityField } from "../../components/quantity-field";
import { SubmitButton } from "../../components/submit-button";
import { useApiData } from "../../lib/api";
import { useJsonAction } from "../../components/use-json-action";
import { AccountSettings } from "./account-settings";
import { ActivityHistory, useActivityLog } from "./activity-history";
import "./profile.css";

function OpeningHours({ profile }: { profile: BakeryProfile }) {
  const [openingTime, setOpeningTime] = useState(profile.openingTime);
  return (
    <div className="field-grid">
      <TextField label="Jam buka" name="opening" type="time" required value={openingTime}
        onChange={(event) => setOpeningTime(event.target.value)} />
      <TextField label="Jam tutup" name="closing" type="time" required defaultValue={profile.closingTime}
        rule={(closingTime) => openingTime && closingTime ? openingHoursProblem(openingTime, closingTime) : ""} />
    </div>
  );
}

function ProfileForm({ profile, onSaved, planning }: { profile: BakeryProfile; onSaved: () => void; planning: boolean }) {
  const confirm = useConfirmAction();
  const { send, sending } = useJsonAction();
  const showToast = useToast();
  return (
    <form className="panel form-stack" onSubmit={async (event) => {
      event.preventDefault();
      const fields = new FormData(event.currentTarget);
      if (!await confirm({
        title: "Simpan perubahan profil bakery?",
        description: "Perubahan akan berlaku untuk ruang kerja bakery ini.",
        confirmLabel: "Simpan perubahan",
      })) return;
      if (await send<BakeryProfile>("/api/profile", {
        name: fields.get("name"),
        timezone: fields.get("timezone"), openingTime: fields.get("opening"), closingTime: fields.get("closing"),
        trayCapacity: planning ? Number(fields.get("capacity")) : null, version: profile.version,
      }, "PUT")) {
        showToast("success", "Profil bakery tersimpan.");
        onSaved();
      }
    }}>
      <h2>Informasi bakery</h2>
      <TextField label="Nama bakery" name="name" required rule={bakeryNameProblem} maxLength={100}
        autoComplete="organization" defaultValue={profile.name} />
      <SelectField label="Zona waktu operasional" name="timezone" required defaultValue={profile.timezone}>
        {bakeryTimezones.map(({ id, label }) => <option key={id} value={id}>{label}</option>)}
      </SelectField>
      <OpeningHours profile={profile} />
      {planning && <QuantityField label="Kapasitas oven per hari (loyang)" name="capacity" min={1} max={MAX_DAILY_TRAYS}
        defaultValue={profile.trayCapacity ?? undefined}
        hint="Total loyang yang bisa dipanggang untuk semua produk dalam sehari. Jika oven memuat 4 loyang dan dipakai 3 kali, isi 12." />}
      <SubmitButton sending={sending}>Simpan profil</SubmitButton>
    </form>
  );
}

function WorkspaceLinks({ planning, onLogout }: { planning: boolean; onLogout: () => void }) {
  return (
    <section className="panel form-stack">
      <h2>Ruang kerja</h2>
      <Link className="button button--outline" to="/produk">Atur produk</Link>
      <Link className="button button--outline" to="/persediaan">Cek persediaan bahan</Link>
      <Link className="button button--outline" to={planning ? "/stok-pagi" : "/produksi"}>
        {planning ? "Periksa stok pagi" : "Buka produksi"}
      </Link>
      <LogoutButton onLogout={onLogout} />
    </section>
  );
}

export function ProfilePage({ workspace, onChanged, onLogout }: {
  workspace: Workspace; onChanged: () => void; onLogout: () => void;
}) {
  const { data: profile, error, reload } = useApiData<BakeryProfile>("/api/profile");
  const log = useActivityLog();
  const planning = workspace.operationMode === "planning";
  function refresh() {
    onChanged();
    log.reload();
  }
  return (
    <>
      <PageHeading title="Profil bakery" description="Atur identitas toko, akun, dan lihat riwayatnya." />
      {error || !profile ? <PageState error={error} retry={reload} /> : (
        <div className="two-column-layout">
          <ProfileForm profile={profile} onSaved={() => { reload(); refresh(); }} planning={planning} />
          <div className="profile-side">
            <AccountSettings workspace={workspace} onChanged={refresh} />
            <WorkspaceLinks planning={planning} onLogout={onLogout} />
          </div>
        </div>
      )}
      <ActivityHistory log={log} timezone={workspace.timezone} />
    </>
  );
}
