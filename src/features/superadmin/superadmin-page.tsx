import { useEffect } from "react";
import type { BakeryAccount } from "../../../shared/accounts";
import { bakeryNameProblem, emailProblem } from "../../../shared/field-rules";
import { ActionConfirmationProvider } from "../../components/action-confirmation";
import { ToastViewport, useToast } from "../../components/action-toast";
import { BrandMark } from "../../components/brand-mark";
import { TextField } from "../../components/form-field";
import { LogoutButton } from "../../components/logout-button";
import { PageHeading } from "../../components/page-heading";
import { PageState } from "../../components/page-state";
import { useApiData } from "../../lib/api";
import { useJsonAction } from "../../lib/use-json-action";
import { AccountRow } from "./account-row";
import { NewPasswordField } from "./new-password-field";
import "./superadmin.css";

function RegisterBakeryForm({ onRegistered }: { onRegistered: () => void }) {
  const { send, sending } = useJsonAction();
  const showToast = useToast();
  return (
    <form className="panel operation-editor" onSubmit={async (event) => {
      event.preventDefault();
      const form = event.currentTarget;
      const account = await send<{ email: string }>("/api/accounts", Object.fromEntries(new FormData(form)));
      if (!account) return;
      form.reset();
      showToast("success", `Akun ${account.email} sudah bisa dipakai masuk.`);
      onRegistered();
    }}>
      <h2>Daftarkan bakery</h2>
      <TextField label="Nama bakery" name="name" required rule={bakeryNameProblem} maxLength={100} autoComplete="off" />
      <TextField label="Email bakery" name="email" type="email" required rule={emailProblem} maxLength={254} autoComplete="off" />
      <NewPasswordField label="Kata sandi awal" />
      <button className="button button--primary" type="submit" disabled={sending}>
        {sending ? "Mendaftarkan…" : "Daftarkan bakery"}
      </button>
    </form>
  );
}

function AccountList({ accounts, onChanged }: { accounts: BakeryAccount[]; onChanged: () => void }) {
  if (!accounts.length) return <p>Belum ada akun. Isi formulir Daftarkan bakery untuk membuat akun pertama.</p>;
  return (
    <ul className="account-list">
      {accounts.map((account) => <AccountRow key={account.bakeryId} account={account} onChanged={onChanged} />)}
    </ul>
  );
}

export function SuperadminPage({ email, onLogout }: { email: string; onLogout: () => void }) {
  const { data: accounts, error, reload } = useApiData<BakeryAccount[]>("/api/accounts");
  useEffect(() => { document.title = "Akun bakery · PorsiPas"; }, []);
  return (
    <div className="planning-theme superadmin-layout">
      <ActionConfirmationProvider>
        <a className="skip-link" href="#main-content">Lewati ke konten</a>
        <header className="superadmin-bar">
          <span className="brand"><BrandMark />PorsiPas</span>
          <span className="superadmin-bar__email">{email}</span>
          <LogoutButton onLogout={onLogout} />
        </header>
        <main className="content workspace-page" id="main-content" tabIndex={-1}>
          <PageHeading title="Akun bakery" description="Lihat bakery yang mendaftar dan atur siapa yang bisa masuk." />
          <div className="two-column-layout">
            <section className="panel">
              <h2>Akun terdaftar</h2>
              {error || !accounts ? <PageState error={error} retry={reload} />
                : <AccountList accounts={accounts} onChanged={reload} />}
            </section>
            <RegisterBakeryForm onRegistered={reload} />
          </div>
        </main>
      </ActionConfirmationProvider>
      <ToastViewport />
    </div>
  );
}
