import { useRef, type ReactNode, type SubmitEvent } from "react";
import type { Workspace } from "../../../shared/workspace";
import { useToast } from "../../components/action-toast";
import { SubmitButton } from "../../components/submit-button";
import { useJsonAction } from "../../components/use-json-action";
import { UsernameField } from "../access/account-fields";
import { PasswordField } from "../access/password-field";
import { AccountSetting, closeSetting } from "./account-setting";
import { EmailSetting } from "./email-setting";

function useAccountChange(url: string, onSaved: () => void) {
  const { send, ...action } = useJsonAction();
  async function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    if (!await send(url, Object.fromEntries(new FormData(form)), "PUT")) return;
    form.reset();
    onSaved();
  }
  return { submit, ...action };
}

/** Asks for the current password, because an open screen in the shop must not be enough to take the account over. */
function AccountForm({ change: { submit, sending, refusalOf, clearFailure }, submitLabel, children }: {
  change: ReturnType<typeof useAccountChange>; submitLabel: string; children: ReactNode;
}) {
  return (
    <form className="form-stack" onInput={clearFailure} onSubmit={submit}>
      {children}
      <PasswordField label="Kata sandi sekarang" name="currentPassword" refusal={refusalOf("currentPassword")} />
      <SubmitButton sending={sending} busyLabel="Memproses…">{submitLabel}</SubmitButton>
    </form>
  );
}

function UsernameSetting({ username, onChanged }: { username: string | null; onChanged: () => void }) {
  const showToast = useToast();
  const setting = useRef<HTMLDetailsElement>(null);
  const change = useAccountChange("/api/account/username", () => {
    showToast("success", "Username diganti. Pakai username baru saat masuk berikutnya.");
    closeSetting(setting.current);
    onChanged();
  });
  return (
    <AccountSetting setting={setting} label="Username" value={username ?? "Belum ada"}>
      <AccountForm change={change} submitLabel="Simpan username">
        <UsernameField label="Username baru" refusal={change.refusalOf("username")} />
      </AccountForm>
    </AccountSetting>
  );
}

function PasswordSetting({ onChanged }: { onChanged: () => void }) {
  const showToast = useToast();
  const setting = useRef<HTMLDetailsElement>(null);
  const change = useAccountChange("/api/account/password", () => {
    showToast("success", "Kata sandi diganti. Perangkat lain sudah dikeluarkan.");
    closeSetting(setting.current);
    onChanged();
  });
  return (
    <AccountSetting setting={setting} label="Kata sandi" value="••••••••" className="account-setting--password">
      <AccountForm change={change} submitLabel="Simpan kata sandi">
        <PasswordField label="Kata sandi baru" isNew />
      </AccountForm>
    </AccountSetting>
  );
}

export function AccountSettings({ workspace, onChanged }: { workspace: Workspace; onChanged: () => void }) {
  return (
    <section className="panel">
      <h2>Akun dan keamanan</h2>
      <EmailSetting email={workspace.email} onChanged={onChanged} />
      <UsernameSetting username={workspace.username} onChanged={onChanged} />
      <PasswordSetting onChanged={onChanged} />
    </section>
  );
}
