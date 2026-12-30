import { useRef, useState } from "react";
import type { BakeryAccount } from "../../../shared/accounts";
import { useConfirmAction } from "../../components/action-confirmation";
import { useToast } from "../../components/action-toast";
import { SubmitButton } from "../../components/submit-button";
import { useJsonAction } from "../../components/use-json-action";
import { EmailField } from "../access/account-fields";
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

/** For an owner who can no longer open the old mailbox and therefore cannot change it alone. */
function EmailForm({ account, onSaved }: { account: BakeryAccount; onSaved: () => void }) {
  const { send, sending, refusalOf, clearFailure } = useJsonAction();
  const showToast = useToast();
  return (
    <form className="operation-editor" onInput={clearFailure} onSubmit={async (event) => {
      event.preventDefault();
      const moved = await send<{ email: string; notified: boolean }>(`/api/accounts/${account.bakeryId}/email`, Object.fromEntries(new FormData(event.currentTarget)), "PUT");
      if (!moved) return;
      const summary = `${account.bakeryName} sekarang masuk dengan ${moved.email}.`;
      if (moved.notified) showToast("success", `${summary} Kedua alamat diberi tahu.`);
      else showToast("warning", `${summary} Emailnya gagal dikirim, jadi beri tahu pemiliknya sendiri.`);
      onSaved();
    }}>
      <EmailField label={`Email baru untuk ${account.bakeryName}`} autoComplete="off" refusal={refusalOf("email")} />
      <small className="field-hint muted">Pastikan yang meminta benar pemilik toko. Kata sandi dan data tokonya tidak berubah.</small>
      <SubmitButton sending={sending}>Simpan email</SubmitButton>
    </form>
  );
}

type Editing = "email" | "password";

function EditButton({ name, opened, bakeryName, onToggle }: { name: string; opened: boolean; bakeryName: string; onToggle: () => void }) {
  const label = `${opened ? "Batal ganti" : "Ganti"} ${name}`;
  return (
    <button className="button button--outline" type="button" aria-expanded={opened} aria-label={`${label} ${bakeryName}`}
      onClick={onToggle}>{label}</button>
  );
}

export function AccountRow({ account, onChanged }: { account: BakeryAccount; onChanged: () => void }) {
  const { bakeryId, bakeryName, email, username, active } = account;
  const [editing, setEditing] = useState<Editing | null>(null);
  const identity = useRef<HTMLElement>(null);
  const confirm = useConfirmAction();
  const { send, sending } = useJsonAction();
  const showToast = useToast();

  const toggle = (form: Editing) => setEditing((open) => open === form ? null : form);

  /** The form is gone after saving, so the focus goes back to the account it belonged to. */
  function finish() {
    setEditing(null);
    identity.current?.focus();
  }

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
        <strong ref={identity} tabIndex={-1}>{bakeryName}</strong>
        <span className="muted">{username ? `${email}, username ${username}` : email}</span>
      </div>
      <span className={`stock-badge ${active ? "stock-badge--ready" : "stock-badge--empty"}`}>{active ? "Aktif" : "Nonaktif"}</span>
      <div className="account-list__actions">
        <EditButton name="email" opened={editing === "email"} bakeryName={bakeryName} onToggle={() => toggle("email")} />
        <EditButton name="kata sandi" opened={editing === "password"} bakeryName={bakeryName} onToggle={() => toggle("password")} />
        <button className="button button--outline" type="button" disabled={sending}
          aria-label={`${active ? "Nonaktifkan" : "Aktifkan"} ${bakeryName}`} onClick={toggleActive}>
          {active ? "Nonaktifkan" : "Aktifkan"}
        </button>
      </div>
      {editing === "email" && <EmailForm account={account} onSaved={() => { finish(); onChanged(); }} />}
      {editing === "password" && <PasswordForm account={account} onSaved={finish} />}
    </li>
  );
}
