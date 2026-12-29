import { useRef, type ReactNode } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { USERNAME_MAX_LENGTH } from "../../../shared/accounts";
import { emailProblem, usernameProblem } from "../../../shared/field-rules";
import type { Workspace } from "../../../shared/workspace";
import { useToast } from "../../components/action-toast";
import { TextField } from "../../components/form-field";
import { useJsonAction } from "../../lib/use-json-action";
import { CodeForm } from "../access/code-form";
import { newCodeRequest, readCodeRequest, type CodeRequest } from "../access/code-request";
import { PasswordField } from "../access/password-field";

/** Settings share a name, so the browser keeps only one of them open. */
function AccountSetting({ label, value, open, children }: {
  label: string; value: string; open?: boolean; children: (close: () => void) => ReactNode;
}) {
  const details = useRef<HTMLDetailsElement>(null);
  function close() {
    if (!details.current) return;
    details.current.open = false;
    details.current.querySelector("summary")?.focus();
  }
  return (
    <details className="account-setting animated-details" name="account-setting" ref={details} open={open}>
      <summary><span>{label}</span><strong>{value}</strong><span className="account-setting__action">Ganti</span></summary>
      {children(close)}
    </details>
  );
}

/** Asks for the current password, because an open screen in the shop must not be enough to take the account over. */
function AccountForm<Answer>({ url, method, submitLabel, field, onSaved }: {
  url: string; method: "PUT" | "POST"; submitLabel: string;
  field: (refusalOf: (name: string) => string) => ReactNode; onSaved: (answer: Answer, fields: FormData) => void;
}) {
  const { send, sending, refusalOf, clearFailure } = useJsonAction();
  return (
    <form className="operation-editor" onInput={clearFailure} onSubmit={async (event) => {
      event.preventDefault();
      const form = event.currentTarget;
      const fields = new FormData(form);
      const answer = await send<Answer>(url, Object.fromEntries(fields), method);
      if (!answer) return;
      form.reset();
      onSaved(answer, fields);
    }}>
      {field(refusalOf)}
      <PasswordField label="Kata sandi sekarang" name="currentPassword" refusal={refusalOf("currentPassword")} />
      <button className="button button--primary" type="submit" disabled={sending}>{sending ? "Memproses…" : submitLabel}</button>
    </form>
  );
}

function UsernameSetting({ username, onChanged }: { username: string | null; onChanged: () => void }) {
  const showToast = useToast();
  return (
    <AccountSetting label="Username" value={username ?? "Belum ada"}>
      {(close) => (
        <AccountForm url="/api/account/username" method="PUT" submitLabel="Simpan username" onSaved={() => {
          showToast("success", "Username diganti. Pakai username baru saat masuk berikutnya.");
          close();
          onChanged();
        }} field={(refusalOf) => (
          <TextField label="Username baru" name="username" required rule={usernameProblem} refusal={refusalOf("username")}
            maxLength={USERNAME_MAX_LENGTH} autoComplete="username" autoCapitalize="none" spellCheck={false} />
        )} />
      )}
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
  const request = readCodeRequest(state);
  const keep = (next: CodeRequest | null) => navigate({ pathname, search }, { replace: true, state: next });
  return (
    <AccountSetting label="Email" value={email} open={request !== null}>
      {(close) => request ? (
        <EmailCodeStep request={request} onRequestChange={keep} onConfirmed={() => {
          showToast("success", "Email diganti. Pakai email baru saat masuk berikutnya.");
          keep(null);
          close();
          onChanged();
        }} />
      ) : (
        <AccountForm<{ token: string }> url="/api/account/email" method="POST" submitLabel="Kirim kode ke email baru"
          onSaved={({ token }, fields) => keep(newCodeRequest(token, String(fields.get("email")).trim()))} field={(refusalOf) => (
            <TextField label="Email baru" name="email" type="email" required rule={emailProblem} refusal={refusalOf("email")}
              maxLength={254} autoComplete="email" />
          )} />
      )}
    </AccountSetting>
  );
}

function PasswordSetting({ onChanged }: { onChanged: () => void }) {
  const showToast = useToast();
  return (
    <AccountSetting label="Kata sandi" value="••••••••">
      {(close) => (
        <AccountForm url="/api/account/password" method="PUT" submitLabel="Simpan kata sandi" onSaved={() => {
          showToast("success", "Kata sandi diganti. Perangkat lain sudah dikeluarkan.");
          close();
          onChanged();
        }} field={() => <PasswordField label="Kata sandi baru" isNew />} />
      )}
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
