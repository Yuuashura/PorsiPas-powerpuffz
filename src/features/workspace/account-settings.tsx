import { useRef, type ReactNode, type RefObject, type SubmitEvent } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { USERNAME_MAX_LENGTH } from "../../../shared/accounts";
import { emailProblem, usernameProblem } from "../../../shared/field-rules";
import type { Workspace } from "../../../shared/workspace";
import { useToast } from "../../components/action-toast";
import { TextField } from "../../components/form-field";
import { SubmitButton } from "../../components/submit-button";
import { useJsonAction } from "../../components/use-json-action";
import { CodeForm } from "../access/code-form";
import { newCodeRequest, readCodeRequest, type CodeRequest } from "../access/code-request";
import { PasswordField } from "../access/password-field";

/** Settings share a name, so the browser keeps only one of them open. */
function AccountSetting({ setting, label, value, open, children }: {
  setting: RefObject<HTMLDetailsElement | null>; label: string; value: string; open?: boolean; children: ReactNode;
}) {
  return (
    <details className="account-setting animated-details" name="account-setting" ref={setting} open={open}>
      <summary><span>{label}</span><strong>{value}</strong><span className="account-setting__action">Ganti</span></summary>
      {children}
    </details>
  );
}

function closeSetting(setting: HTMLDetailsElement | null) {
  if (!setting) return;
  setting.open = false;
  setting.querySelector("summary")?.focus();
}

function useAccountChange<Answer>(url: string, method: "PUT" | "POST", onSaved: (answer: Answer, fields: FormData) => void) {
  const { send, ...action } = useJsonAction();
  async function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const fields = new FormData(form);
    const answer = await send<Answer>(url, Object.fromEntries(fields), method);
    if (!answer) return;
    form.reset();
    onSaved(answer, fields);
  }
  return { submit, ...action };
}

/** Asks for the current password, because an open screen in the shop must not be enough to take the account over. */
function AccountForm({ change: { submit, sending, refusalOf, clearFailure }, submitLabel, children }: {
  change: ReturnType<typeof useAccountChange>; submitLabel: string; children: ReactNode;
}) {
  return (
    <form className="operation-editor" onInput={clearFailure} onSubmit={submit}>
      {children}
      <PasswordField label="Kata sandi sekarang" name="currentPassword" refusal={refusalOf("currentPassword")} />
      <SubmitButton sending={sending} busyLabel="Memproses…">{submitLabel}</SubmitButton>
    </form>
  );
}

function UsernameSetting({ username, onChanged }: { username: string | null; onChanged: () => void }) {
  const showToast = useToast();
  const setting = useRef<HTMLDetailsElement>(null);
  const change = useAccountChange("/api/account/username", "PUT", () => {
    showToast("success", "Username diganti. Pakai username baru saat masuk berikutnya.");
    closeSetting(setting.current);
    onChanged();
  });
  return (
    <AccountSetting setting={setting} label="Username" value={username ?? "Belum ada"}>
      <AccountForm change={change} submitLabel="Simpan username">
        <TextField label="Username baru" name="username" required rule={usernameProblem} refusal={change.refusalOf("username")}
          maxLength={USERNAME_MAX_LENGTH} autoComplete="username" autoCapitalize="none" spellCheck={false} />
      </AccountForm>
    </AccountSetting>
  );
}

function EmailCodeStep({ request, onRequestChange, onConfirmed }: {
  request: CodeRequest; onRequestChange: (request: CodeRequest | null) => void; onConfirmed: () => void;
}) {
  return (
    <>
      <p>Kode dikirim ke <strong>{request.email}</strong>. Emailmu baru berganti setelah kodenya benar.
        Jika alamat itu sudah punya akun, isinya pemberitahuan, bukan kode.</p>
      <CodeForm url="/api/account/email/confirm" resend={{ url: "/api/account/email/resend", body: { token: request.token } }}
        request={request} submitLabel="Ganti email" submitWhenFull onRequestChange={onRequestChange} onConfirmed={onConfirmed}>
        <button className="button button--outline" type="button" onClick={() => onRequestChange(null)}>Batal ganti email</button>
      </CodeForm>
    </>
  );
}

function EmailSetting({ email, onChanged }: { email: string; onChanged: () => void }) {
  const showToast = useToast();
  const navigate = useNavigate();
  const { pathname, search, state } = useLocation();
  const setting = useRef<HTMLDetailsElement>(null);
  const request = readCodeRequest(state);
  const keep = (next: CodeRequest | null) => navigate({ pathname, search }, { replace: true, state: next });
  const change = useAccountChange<{ token: string }>("/api/account/email", "POST", ({ token }, fields) =>
    keep(newCodeRequest(token, String(fields.get("email")).trim())));

  function confirmed() {
    showToast("success", "Email diganti. Pakai email baru saat masuk berikutnya.");
    keep(null);
    closeSetting(setting.current);
    onChanged();
  }

  return (
    <AccountSetting setting={setting} label="Email" value={email} open={request !== null}>
      {request ? <EmailCodeStep request={request} onRequestChange={keep} onConfirmed={confirmed} /> : (
        <AccountForm change={change} submitLabel="Kirim kode ke email baru">
          <TextField label="Email baru" name="email" type="email" required rule={emailProblem} refusal={change.refusalOf("email")}
            maxLength={254} autoComplete="email" />
        </AccountForm>
      )}
    </AccountSetting>
  );
}

function PasswordSetting({ onChanged }: { onChanged: () => void }) {
  const showToast = useToast();
  const setting = useRef<HTMLDetailsElement>(null);
  const change = useAccountChange("/api/account/password", "PUT", () => {
    showToast("success", "Kata sandi diganti. Perangkat lain sudah dikeluarkan.");
    closeSetting(setting.current);
    onChanged();
  });
  return (
    <AccountSetting setting={setting} label="Kata sandi" value="••••••••">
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
