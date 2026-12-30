import { Link, Navigate, useLocation, useNavigate } from "react-router-dom";
import type { SiteSettings } from "../../../shared/site";
import { SubmitButton } from "../../components/submit-button";
import { useJsonAction } from "../../components/use-json-action";
import { useApiData, type ApiData } from "../../lib/api";
import { AdminContactList } from "../site/admin-contact-list";
import { AccessLayout } from "./access-layout";
import { EmailField, UsernameField } from "./account-fields";
import { newCodeRequest, readCodeRequest } from "./code-request";
import { PasswordField } from "./password-field";
import { RegistrationCodeForm } from "./registration-code-form";

const codePath = "/daftar/kode";

function ClosedRegistration({ site }: { site: ApiData<SiteSettings> }) {
  return (
    <AccessLayout title="Pendaftaran sedang ditutup" intro="Akun baru belum bisa dibuat sendiri. Hubungi admin PorsiPas jika kamu membutuhkannya."
      help={<p>Sudah punya akun? <Link to="/masuk">Masuk</Link></p>}>
      <AdminContactList site={site} />
    </AccessLayout>
  );
}

/** The form does not wait for the answer. The server refuses a new account as well while the registration is closed. */
export function RegistrationPage() {
  const site = useApiData<SiteSettings>("/api/site");
  return site.data?.registrationOpen === false ? <ClosedRegistration site={site} /> : <RegistrationForm />;
}

function RegistrationForm() {
  const { send, sending, refusalOf, clearFailure } = useJsonAction();
  const navigate = useNavigate();
  return (
    <AccessLayout title="Daftarkan bakery" intro="Kami kirim kode ke emailmu untuk memastikan alamatnya benar."
      help={<p>Sudah punya akun? <Link to="/masuk">Masuk</Link></p>}>
      <form className="operation-editor" onInput={clearFailure} onSubmit={async (event) => {
        event.preventDefault();
        const fields = Object.fromEntries(new FormData(event.currentTarget));
        const issued = await send<{ token: string }>("/api/registration", fields);
        if (issued) navigate(codePath, { state: newCodeRequest(issued.token, String(fields.email).trim()) });
      }}>
        <EmailField />
        <UsernameField refusal={refusalOf("username")}
          hint="Bisa dipakai untuk masuk dan menjadi nama awal toko. Nama toko bisa diganti nanti di Pengaturan." />
        <PasswordField label="Kata sandi" isNew />
        <SubmitButton sending={sending} busyLabel="Mengirim kode…">Kirim kode ke email</SubmitButton>
      </form>
    </AccessLayout>
  );
}

export function RegistrationCodePage({ onSignedIn }: { onSignedIn: () => void }) {
  const navigate = useNavigate();
  const request = readCodeRequest(useLocation().state);
  if (!request) return <Navigate to="/daftar" replace />;
  return (
    <AccessLayout title="Cek emailmu" intro={<>Kode pendaftaran dikirim ke <strong>{request.email}</strong>.</>}
      help={<>
        <p>Emailnya salah? <Link to="/daftar">Isi ulang pendaftaran</Link></p>
        <p>Jika email ini sudah punya akun, kodenya membuka toko yang sudah ada dengan kata sandi barumu.</p>
      </>}>
      <RegistrationCodeForm request={request} submitLabel="Selesaikan pendaftaran" onSignedIn={onSignedIn}
        onRequestChange={(changed) => navigate(codePath, { replace: true, state: changed })} />
    </AccessLayout>
  );
}
