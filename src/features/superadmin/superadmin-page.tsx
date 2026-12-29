import { useEffect, useState } from "react";
import type { BakeryAccount } from "../../../shared/accounts";
import { bakeryNameProblem, emailProblem } from "../../../shared/field-rules";
import { ActionConfirmationProvider } from "../../components/action-confirmation";
import { ToastViewport, useToast } from "../../components/action-toast";
import { BrandMark } from "../../components/brand-mark";
import { TextField } from "../../components/form-field";
import { LogoutButton } from "../../components/logout-button";
import { PageHeading } from "../../components/page-heading";
import { PagedList } from "../../components/paged-list";
import { useJsonAction } from "../../lib/use-json-action";
import { useListAddress, usePages, type Pages } from "../../lib/use-pages";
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

const searchParameter = "cari";

function AccountSearch() {
  const { search, setFilter } = useListAddress();
  const [text, setText] = useState(search.get(searchParameter) ?? "");
  return (
    <TextField label="Cari akun" type="search" placeholder="Nama, email, atau username" maxLength={254} value={text}
      onChange={(event) => {
        setText(event.target.value);
        setFilter(searchParameter, event.target.value.trim());
      }} />
  );
}

function AccountList({ list, searching }: { list: Pages<BakeryAccount>; searching: boolean }) {
  return (
    <PagedList list={list} label="akun bakery" empty={
      <p>{searching ? "Tidak ada akun yang cocok. Coba kata lain." : "Belum ada akun. Isi formulir Daftarkan bakery untuk membuat akun pertama."}</p>
    }>
      {(accounts) => <ul className="account-list">
        {accounts.map((account) => <AccountRow key={account.bakeryId} account={account} onChanged={list.reload} />)}
      </ul>}
    </PagedList>
  );
}

export function SuperadminPage({ email, onLogout }: { email: string; onLogout: () => void }) {
  const searchText = useListAddress().search.get(searchParameter);
  const list = usePages<BakeryAccount>("/api/accounts", { search: searchText });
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
              <AccountSearch />
              <AccountList list={list} searching={Boolean(searchText)} />
            </section>
            <RegisterBakeryForm onRegistered={list.reload} />
          </div>
        </main>
      </ActionConfirmationProvider>
      <ToastViewport />
    </div>
  );
}
