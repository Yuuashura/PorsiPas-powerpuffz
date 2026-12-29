import { useRef, useState } from "react";
import type { BakeryAccount } from "../../../shared/accounts";
import { useConfirmAction } from "../../components/action-confirmation";
import { useToast } from "../../components/action-toast";
import { SubmitButton } from "../../components/submit-button";
import { useJsonAction } from "../../components/use-json-action";
import { NewPasswordField } from "./new-password-field";

function PasswordForm({ account, onSaved }: { account: BakeryAccount; onSaved: () => void }) {
  const { send, sending } = useJsonAction();
  const showToast = useToast();
  return (
    <form className="operation-editor" onSubmit={async (event) => {
      event.preventDefault();
      const fields = Object.fromEntries(new FormData(event.currentTarget));
      if (!await send(`/api/accounts/${account.bakeryId}/password`, fields, "PUT")) return;
      showToast("success", `Kata sandi ${account.bakeryName} diganti. Bakery perlu masuk lagi.`);
      onSaved();
    }}>
      <NewPasswordField label={`Kata sandi baru untuk ${account.bakeryName}`} />
      <SubmitButton sending={sending}>Simpan kata sandi</SubmitButton>
    </form>
  );
}

export function AccountRow({ account, onChanged }: { account: BakeryAccount; onChanged: () => void }) {
  const { bakeryId, bakeryName, email, username, active } = account;
  const [editingPassword, setEditingPassword] = useState(false);
  const passwordButton = useRef<HTMLButtonElement>(null);
  const confirm = useConfirmAction();
  const { send, sending } = useJsonAction();
  const showToast = useToast();

  async function toggleActive() {
    if (active && !await confirm({
      title: `Nonaktifkan ${bakeryName}?`,
      description: "Bakery langsung keluar dan tidak bisa masuk. Data tokonya tetap tersimpan dan bisa dibuka lagi setelah akun diaktifkan.",
      confirmLabel: "Nonaktifkan akun", destructive: true,
    })) return;
    if (!await send(`/api/accounts/${bakeryId}/active`, { active: !active }, "PUT")) return;
    showToast("success", active ? `Akun ${bakeryName} dinonaktifkan.` : `Akun ${bakeryName} aktif lagi.`);
    onChanged();
  }

  return (
    <li>
      <div className="account-list__identity">
        <strong>{bakeryName}</strong>
        <span className="muted">{username ? `${email}, username ${username}` : email}</span>
      </div>
      <span className={`stock-badge ${active ? "stock-badge--ready" : "stock-badge--empty"}`}>{active ? "Aktif" : "Nonaktif"}</span>
      <div className="account-list__actions">
        <button ref={passwordButton} className="button button--outline" type="button" aria-expanded={editingPassword}
          aria-label={`${editingPassword ? "Batal ganti" : "Ganti"} kata sandi ${bakeryName}`} onClick={() => setEditingPassword((open) => !open)}>
          {editingPassword ? "Batal ganti" : "Ganti kata sandi"}
        </button>
        <button className="button button--outline" type="button" disabled={sending}
          aria-label={`${active ? "Nonaktifkan" : "Aktifkan"} ${bakeryName}`} onClick={toggleActive}>
          {active ? "Nonaktifkan" : "Aktifkan"}
        </button>
      </div>
      {editingPassword && <PasswordForm account={account} onSaved={() => {
        setEditingPassword(false);
        passwordButton.current?.focus();
      }} />}
    </li>
  );
}
