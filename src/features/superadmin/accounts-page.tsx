import { useEffect } from "react";
import type { BakeryAccount } from "../../../shared/accounts";
import { bakeryNameProblem } from "../../../shared/field-rules";
import { useToast } from "../../components/action-toast";
import { TextField } from "../../components/form-field";
import { PageHeading } from "../../components/page-heading";
import { PagedList } from "../../components/paged-list";
import { SearchField, useSearchText } from "../../components/search-field";
import { SubmitButton } from "../../components/submit-button";
import { useJsonAction } from "../../components/use-json-action";
import { usePages, type Pages } from "../../lib/use-pages";
import { EmailField } from "../access/account-fields";
import { AccountRow } from "./account-row";
import { NewPasswordField } from "./new-password-field";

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
      <EmailField label="Email bakery" autoComplete="off" />
      <NewPasswordField label="Kata sandi awal" />
      <SubmitButton sending={sending} busyLabel="Mendaftarkan…">Daftarkan bakery</SubmitButton>
    </form>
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

export function AccountsPage() {
  const searchText = useSearchText();
  const list = usePages<BakeryAccount>("/api/accounts", { search: searchText });
  useEffect(() => { document.title = "Akun bakery · PorsiPas"; }, []);
  return (
    <>
      <PageHeading title="Akun bakery" description="Lihat bakery yang mendaftar dan atur siapa yang bisa masuk." />
      <div className="two-column-layout">
        <section className="panel">
          <h2>Akun terdaftar</h2>
          <SearchField label="Cari akun" placeholder="Nama, email, atau username" />
          <AccountList list={list} searching={Boolean(searchText)} />
        </section>
        <RegisterBakeryForm onRegistered={list.reload} />
      </div>
    </>
  );
}
